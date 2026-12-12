const fs = require("fs");
const path = require("path");

const BACKEND_ROOT = path.join(__dirname, "..", "..");

// Public Google Drive folder shared by the project owner.
// https://drive.google.com/drive/folders/1gcrGApmIPtkQ-8ndb_hpcZd92UabY9qn
const DEFAULT_ROOT_FOLDER_ID = "1gcrGApmIPtkQ-8ndb_hpcZd92UabY9qn";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API_BASE = "https://www.googleapis.com/drive/v3";
const UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";

function resolvePath(value) {
  if (!value) return null;
  return path.isAbsolute(value) ? value : path.resolve(BACKEND_ROOT, value);
}

/**
 * Accepts either:
 *  - GOOGLE_SERVICE_ACCOUNT_JSON={...inline json...}
 *  - GOOGLE_SERVICE_ACCOUNT_JSON=./secrets/service-account.json
 *  - GOOGLE_APPLICATION_CREDENTIALS=C:\path\to\service-account.json
 */
function loadServiceAccount() {
  const inline = process.env.GOOGLE_SERVICE_ACCOUNT_JSON || "";
  if (inline.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(inline);
      if (parsed.private_key) parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
      return parsed;
    } catch (err) {
      console.warn("[drive] GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON:", err.message);
      return null;
    }
  }

  const candidates = [
    resolvePath(process.env.GOOGLE_SERVICE_ACCOUNT_JSON),
    resolvePath(process.env.GOOGLE_APPLICATION_CREDENTIALS),
    path.join(BACKEND_ROOT, "secrets", "service-account.json"),
    path.join(BACKEND_ROOT, "secrets", "credentials.json"),
  ].filter(Boolean);

  for (const file of candidates) {
    if (fs.existsSync(file)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
        if (parsed.private_key) parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
        return parsed;
      } catch (err) {
        console.warn(`[drive] Could not parse credentials at ${file}:`, err.message);
      }
    }
  }
  return null;
}

function loadOAuth() {
  const file = path.join(BACKEND_ROOT, "secrets", "oauth.json");
  let refresh = process.env.GOOGLE_OAUTH_REFRESH_TOKEN || "";
  let clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || "";
  let clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || "";

  if (fs.existsSync(file)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
      refresh = refresh || parsed.refresh_token || "";
      clientId = clientId || parsed.client_id || "";
      clientSecret = clientSecret || parsed.client_secret || "";
    } catch (err) {
      console.warn("[drive] Could not parse oauth.json:", err.message);
    }
  }

  if (!refresh || !clientId || !clientSecret) return null;
  return { clientId, clientSecret, refreshToken: refresh };
}

function getConfig() {
  const serviceAccount = loadServiceAccount();
  const oauth = loadOAuth();
  const apiKey = process.env.GOOGLE_API_KEY || "";
  // Offline-first default: Drive is opt-in. Set GOOGLE_DRIVE_ENABLED=true only
  // when the owner explicitly wants cloud storage; no medical data leaves the
  // machine by default.
  const enabled = String(process.env.GOOGLE_DRIVE_ENABLED || "false").toLowerCase() === "true";
  const disabled = !enabled;

  let mode = "local";
  // Prefer OAuth (acts as the user, so uploads go to their own Drive quota).
  if (!disabled && oauth) mode = "oauth";
  else if (!disabled && serviceAccount) mode = "service_account";
  else if (!disabled && apiKey) mode = "api_key";

  return {
    mode,
    disabled,
    serviceAccount,
    oauth,
    apiKey,
    rootFolderId: process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID || DEFAULT_ROOT_FOLDER_ID,
    localRoot: resolvePath(process.env.STORAGE_LOCAL_ROOT) || path.join(BACKEND_ROOT, "storage"),
    autoBootstrap: enabled && String(process.env.DRIVE_AUTO_BOOTSTRAP || "false").toLowerCase() === "true",
    allowLocalFallback: String(process.env.STORAGE_LOCAL_FALLBACK || "true").toLowerCase() !== "false",
    scope: DRIVE_SCOPE,
    tokenUrl: TOKEN_URL,
    apiBase: API_BASE,
    uploadBase: UPLOAD_BASE,
    backendRoot: BACKEND_ROOT,
    oauthRedirectUri:
      process.env.GOOGLE_OAUTH_REDIRECT_URI ||
      `${(process.env.PUBLIC_APP_URL || `http://localhost:${process.env.PORT || 8080}`).replace(/\/$/, "")}/api/storage/oauth/callback`,
  };
}

module.exports = {
  getConfig,
  resolvePath,
  DEFAULT_ROOT_FOLDER_ID,
  DRIVE_SCOPE,
  TOKEN_URL,
  API_BASE,
  UPLOAD_BASE,
};
