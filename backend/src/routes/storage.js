const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const store = require("../drive/store");
const { getConfig } = require("../drive/config");
const { clearTokenCache } = require("../drive/auth");
const localAdmin = require("../services/localAdmin");

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});
const rawBody = express.raw({ type: () => true, limit: "50mb" });

const writeGuard = localAdmin.writeGuard;
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const OAUTH_STATE_COOKIE = "psl_oauth_state";
function readCookie(header, name) {
  for (const part of String(header || "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

/* ------------------------------- status ------------------------------- */

router.get(
  "/status",
  wrap(async (_req, res) => {
    res.json(await store.status());
  })
);

router.get("/events", (req, res) => {
  res.json({ events: store.listEvents(req.query.limit) });
});

/* ------------------------------- folders ------------------------------ */

router.get("/clients", (_req, res) => {
  res.json({ clients: store.getClientTree() });
});

router.get("/folders", (_req, res) => {
  res.json({ folders: store.listFolders() });
});

router.get(
  "/tree",
  wrap(async (req, res) => {
    const path = store.normalizeFolder(req.query.path || "");
    const prefix = path ? `${path}/` : "";
    const folders = store
      .listFolders()
      .filter((folder) => {
        if (!folder.path || !folder.path.startsWith(prefix)) return false;
        return !folder.path.slice(prefix.length).includes("/");
      })
      .map((folder) => ({ ...folder, name: folder.path.split("/").pop() }));
    const files = await store.listFiles(path);
    res.json({ path, folders, files });
  })
);

router.post(
  "/bootstrap",
  writeGuard,
  wrap(async (_req, res) => {
    res.json(await store.bootstrapTree());
  })
);

router.post(
  "/folders",
  writeGuard,
  wrap(async (req, res) => {
    const folder = await store.ensureFolder(req.body?.path || "");
    res.status(201).json({ folder });
  })
);

/* -------------------------------- files ------------------------------- */

router.get(
  "/files/:id",
  wrap(async (req, res) => {
    const { file } = await store.download(req.params.id);
    res.json({ file });
  })
);

router.get(
  "/files/:id/download",
  wrap(async (req, res) => {
    const { file, buffer } = await store.download(req.params.id);
    const safeName = String(file.name || "download").replace(/["\r\n]/g, "");
    res.setHeader("Content-Type", file.mimeType || "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(file.name || "download")}`
    );
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  })
);

router.post(
  "/upload",
  writeGuard,
  upload.single("file"),
  wrap(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: "Attach the file in the 'file' multipart field" });
    }
    const folderPath = req.body?.path || req.query.path || "";
    const file = await store.upload({
      folderPath,
      name: req.body?.name || req.file.originalname,
      mimeType: req.file.mimetype,
      buffer: req.file.buffer,
    });
    res.status(201).json({ file });
  })
);

router.post(
  "/upload-raw",
  writeGuard,
  rawBody,
  wrap(async (req, res) => {
    const folderPath = req.query.path || "";
    const name = req.query.name || req.headers["x-file-name"];
    const mimeType =
      req.query.type ||
      req.headers["x-file-type"] ||
      req.headers["content-type"] ||
      "application/octet-stream";
    if (!name) return res.status(400).json({ error: "Provide ?name= or x-file-name header" });
    const buffer = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? ""));
    const file = await store.upload({ folderPath, name, mimeType, buffer });
    res.status(201).json({ file });
  })
);

router.delete(
  "/files/:id",
  writeGuard,
  wrap(async (req, res) => {
    await store.remove(req.params.id);
    res.json({ deleted: true, id: Number(req.params.id) });
  })
);

/* -------------------------------- sync -------------------------------- */

router.post(
  "/sync",
  writeGuard,
  wrap(async (_req, res) => {
    res.json(await store.syncFromDrive());
  })
);

/* ------------------------------ OAuth (optional) ------------------------------ */
router.get("/oauth/start", (req, res) => {
  const cfg = getConfig();
  const clientId = cfg.oauth?.clientId || process.env.GOOGLE_OAUTH_CLIENT_ID;
  if (!clientId) {
    return res
      .status(400)
      .send("Set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET first.");
  }
  const redirect = cfg.oauthRedirectUri;
  const scope = encodeURIComponent("https://www.googleapis.com/auth/drive");
  // CSRF protection: bind the callback to a short-lived, HttpOnly state cookie.
  const state = crypto.randomBytes(24).toString("hex");
  res.cookie(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 5 * 60 * 1000,
    secure: String(process.env.NODE_ENV || "").toLowerCase() === "production",
  });
  const url =
    "https://accounts.google.com/o/oauth2/v2/auth" +
    `?client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(redirect)}` +
    "&response_type=code" +
    `&scope=${scope}` +
    "&access_type=offline&prompt=consent" +
    `&state=${encodeURIComponent(state)}`;
  res.redirect(url);
});

router.get(
  "/oauth/callback",
  wrap(async (req, res) => {
    const code = req.query.code;
    if (!code) return res.status(400).send("Missing authorization code");

    const expectedState = readCookie(req.headers.cookie, OAUTH_STATE_COOKIE);
    if (!expectedState || !req.query.state || req.query.state !== expectedState) {
      return res.status(403).send("OAuth state mismatch. Please restart the connection flow.");
    }
    res.clearCookie(OAUTH_STATE_COOKIE, { sameSite: "lax" });

    const cfg = getConfig();
    const clientId = cfg.oauth?.clientId || process.env.GOOGLE_OAUTH_CLIENT_ID;
    const clientSecret = cfg.oauth?.clientSecret || process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    const redirect = cfg.oauthRedirectUri;

    const tokenRes = await fetch(cfg.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: String(code),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirect,
        grant_type: "authorization_code",
      }),
    });

    const data = await tokenRes.json();
    if (!tokenRes.ok || !data.refresh_token) {
      return res
        .status(400)
        .send(
          "OAuth failed: " + (data.error_description || data.error || "no refresh token returned")
        );
    }

    const file = path.join(cfg.backendRoot, "secrets", "oauth.json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      JSON.stringify(
        { client_id: clientId, client_secret: clientSecret, refresh_token: data.refresh_token },
        null,
        2
      )
    );
    clearTokenCache();
    res.send(
      "<h1>Google Drive connected</h1><p>Refresh token saved to backend/secrets/oauth.json. Restart the backend to switch to OAuth mode (uploads will use your own Drive quota).</p>"
    );
  })
);

router.use((err, _req, res, _next) => {
  const status = err.status || 500;
  res.status(status).json({ error: err.message || "Storage operation failed" });
});

module.exports = router;
