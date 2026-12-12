require("dotenv").config();
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const path = require("path");
const localAdmin = require("./services/localAdmin");

// Initialize DB schema + seed (idempotent)
require("./seed");

const app = express();
const PORT = process.env.PORT || 8080;

app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));
app.use(express.json({ limit: "60mb" })); // local medical file attachments (base64)
app.use(morgan("dev"));

app.get("/api/health", (_req, res) => {
  const { getConfig } = require("./drive/config");
  res.json({
    status: "ok",
    service: "pashusahay-backend",
    db: "sqlite",
    storage: getConfig().mode,
  });
});

app.get("/api/health/services", async (_req, res) => {
  const probe = async (name, url) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    try {
      const r = await fetch(url, { signal: controller.signal });
      return { name, online: r.ok, status: r.status };
    } catch (err) {
      return { name, online: false, error: err.name === "AbortError" ? "timeout" : err.message };
    } finally {
      clearTimeout(timer);
    }
  };
  const voicePort = Number(process.env.VOICE_PORT || 5055);
  const fileAiPort = Number(process.env.FILE_AI_PORT || 8090);
  const llamaPort = Number(process.env.LLAMA_PORT || 8081);
  const [voice, fileAi, llama] = await Promise.all([
    probe("voice-service", `http://127.0.0.1:${voicePort}/api/health`),
    probe("file-ai", `http://127.0.0.1:${fileAiPort}/health`),
    probe("llama-server", `http://127.0.0.1:${llamaPort}/health`),
  ]);
  res.json({
    status: "ok",
    container: "pashusahay-all-in-one",
    services: {
      backend: { name: "backend", online: true, port: Number(PORT) },
      voice,
      fileAi,
      llama,
    },
  });
});

app.use("/api/auth", require("./routes/auth"));
app.use("/api/incidents", require("./routes/incidents"));
app.use("/api/teams", require("./routes/teams"));
app.use("/api/rescues", require("./routes/rescues"));
app.use("/api/ledger", require("./routes/ledger"));
app.use("/api/fleet", require("./routes/fleet"));
app.use("/api/shelters", require("./routes/shelters"));
app.use("/api/vets", require("./routes/vets"));
app.use("/api/government", require("./routes/government"));
app.use("/api/citizen", require("./routes/citizen"));
app.use("/api/advisories", require("./routes/advisories"));
app.use("/api/metrics", require("./routes/metrics"));
app.use("/api/reports", require("./routes/reports"));

// Local GGUF model (llama.cpp) proxy for the floating AI assistant
app.use("/api/ai", require("./routes/ai"));

// Local Windows speech synthesis for reading AI replies aloud (no cloud TTS)
app.use("/api/speech", require("./routes/speech"));

// Google Drive-backed storage + per-client content management
app.use("/api/storage", require("./routes/storage"));
app.use("/api/content", require("./routes/content"));
app.use("/api/containers", require("./routes/containers"));

// WhatsApp bridge — always routes chat through the local Anaya model and
// mirrors chats/media into the "whatsapp" Drive/local folder tree.
app.use("/api/whatsapp", require("./routes/whatsapp"));

// Gmail Automated Email Dispatch Service (Pashusahaya.in@gmail.com)
app.use("/api/email", require("./routes/email"));

// Storage admin console (vanilla, no build required). The same-device cookie
// issued here lets its Save/Upload/Delete buttons reach the guarded APIs.
app.get("/storage-admin", (_req, res) => {
  localAdmin.setCookie(res);
  res.sendFile(path.join(__dirname, "..", "public", "storage-admin.html"));
});

// Serve built frontend (single-port mode)
const frontendDist = path.join(__dirname, "..", "..", "Frontent", "dist");
app.use(express.static(frontendDist));
app.get(/^\/(?!api).*/, (_req, res) => {
  res.sendFile(path.join(frontendDist, "index.html"), (err) => {
    if (err) res.status(404).json({ error: "Frontend not built. Run npm run build in Frontent/" });
  });
});

app.use((_req, res) => res.status(404).json({ error: "Not found" }));

app.use((err, _req, res, _next) => {
  // Malformed JSON is a client error, not a server failure.
  if (err && (err.type === "entity.parse.failed" || (err instanceof SyntaxError && "body" in err))) {
    return res.status(400).json({ error: "Invalid JSON body" });
  }
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`PashuSahay backend listening on http://localhost:${PORT}`);

  const { getConfig } = require("./drive/config");
  const store = require("./drive/store");
  const cfg = getConfig();
  console.log(
    `[storage] mode=${cfg.mode} root=${cfg.rootFolderId} local=${cfg.localRoot}`
  );

  if (cfg.autoBootstrap) {
    store
      .bootstrapTree()
      .then((result) => {
        const failed = result.warnings.length;
        console.log(
          `[storage] folder tree ready (${result.folders.length} paths${failed ? `, ${failed} warnings` : ""})`
        );
      })
      .catch((err) => console.warn("[storage] bootstrap failed:", err.message));
  }

  // Always create the WhatsApp tree locally (and in Drive when enabled).
  // This is idempotent and keeps the folder ready before the first message.
  require("./services/whatsappIntegration")
    .ensureFolders()
    .then((folders) => console.log(`[whatsapp] folder tree ready (${folders.length} paths, persona=Anaya)`))
    .catch((err) => console.warn("[whatsapp] folder setup failed:", err.message));

  // Always create the AI chat tree locally (and in Drive only when enabled).
  // It powers the saved-chat list and per-session transcripts.
  require("./services/aiStorage")
    .ensureFolders()
    .then((folders) => console.log(`[ai] folder tree ready (${folders.length} paths)`))
    .catch((err) => console.warn("[ai] folder setup failed:", err.message));

  // Automatically bootstrap Local llama.cpp AI Engine (AI/models local GGUF)
  const { autoBootstrapAI } = require("./services/aiEngine");
  autoBootstrapAI().catch((err) => console.warn("[aiEngine] bootstrap notice:", err.message));
});