const express = require("express");
const db = require("../db");
const { INTERNAL_AI_HEADER, INTERNAL_AI_TOKEN } = require("../services/internalAiAuth");
const wa = require("../services/whatsappIntegration");

const router = express.Router();
const rawBody = express.raw({ type: () => true, limit: "50mb" });

/**
 * The WhatsApp bot runs on the same machine, so loopback calls are trusted.
 * For a remote bot, set WA_INTEGRATION_TOKEN in backend/.env and send the same
 * value in the x-wa-token header.
 */
function waGuard(req, _res, next) {
  const address = req.socket?.remoteAddress || req.ip || "";
  const loopback =
    address === "127.0.0.1" ||
    address === "::1" ||
    address === "::ffff:127.0.0.1";
  const expected = process.env.WA_INTEGRATION_TOKEN || "";
  const supplied = String(req.headers["x-wa-token"] || "");
  if (loopback || (expected && supplied === expected)) return next();
  return _res.status(403).json({ error: "WhatsApp bridge is local-only" });
}

router.use(waGuard);

router.get("/status", async (_req, res) => {
  try {
    res.json(await wa.status());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/folders/ensure", async (_req, res) => {
  try {
    const folders = await wa.ensureFolders();
    res.json({
      ok: true,
      folderRoot: wa.ROOT_FOLDER,
      folders,
      status: await wa.status(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * Chat through the same Anaya engine used by the web assistant.
 * Persona is forced here so the WhatsApp bot can never silently fall back to
 * another model.
 */
router.post("/chat", async (req, res) => {
  const uid = String(req.body?.uid || req.headers["x-wa-uid"] || "unknown");
  const message = String(req.body?.message || req.body?.q || "").trim();
  if (!message) return res.status(400).json({ error: "message is required" });

  const port = process.env.PORT || 8080;
  const origin = `http://127.0.0.1:${port}`;

  try {
    const r = await fetch(`${origin}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", [INTERNAL_AI_HEADER]: INTERNAL_AI_TOKEN },
      body: JSON.stringify({
        message: message.slice(0, 4000),
        persona: "Anaya",
        platform: "mobile",
        session_id: `whatsapp:${uid}`,
      }),
      signal: AbortSignal.timeout(60000),
    });

    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.reply) {
      return res.status(r.ok ? 502 : r.status).json({
        error: data.error || "Anaya did not return a reply",
      });
    }

    let archive = null;
    let archiveWarning = null;
    try {
      archive = await wa.archiveChat({
        uid,
        message,
        reply: data.reply,
        persona: data.persona || "Anaya",
        source: data.source,
        model: data.model || "Arjun_Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf",
      });
    } catch (err) {
      archiveWarning = err.message;
    }

    res.json({
      reply: data.reply,
      persona: "Anaya",
      model: data.model || "Arjun_Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf",
      source: data.source,
      session_id: data.session_id,
      drive_folder: wa.CHAT_FOLDER,
      archive,
      archiveWarning,
    });
  } catch (err) {
    res.status(502).json({
      error: `Could not reach the PashuSahay AI backend: ${err.message}`,
    });
  }
});

/** Clear the backend-side Anaya session for a WhatsApp sender. */
router.post("/clear", (req, res) => {
  const uid = String(req.body?.uid || req.headers["x-wa-uid"] || "unknown");
  const sessionId = `whatsapp:${uid}`;
  try {
    db.prepare("DELETE FROM ai_chat_messages WHERE session_id = ?").run(sessionId);
    db.prepare("DELETE FROM ai_chat_sessions WHERE session_id = ?").run(sessionId);
    res.json({ cleared: true, session_id: sessionId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * Raw upload used by the bot for WhatsApp photos/documents.
 * Example: POST /api/whatsapp/media?name=photo.jpg
 *          Content-Type: image/jpeg
 */
router.post("/media", rawBody, async (req, res) => {
  const uid = String(req.headers["x-wa-uid"] || req.query.uid || "unknown");
  const name = String(req.query.name || req.headers["x-file-name"] || "media.bin");
  const mimeType = String(
    req.query.type || req.headers["x-file-type"] || req.headers["content-type"] || "application/octet-stream"
  );
  const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
  if (!buffer.length) return res.status(400).json({ error: "Empty media body" });

  try {
    await wa.ensureFolders();
    const file = await wa.archiveMedia({ uid, name, mimeType, buffer });
    res.status(201).json({
      file,
      drive_folder: wa.MEDIA_FOLDER,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
