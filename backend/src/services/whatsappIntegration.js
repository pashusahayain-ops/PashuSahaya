const crypto = require("crypto");
const path = require("path");
const store = require("../drive/store");
const { getConfig } = require("../drive/config");

/**
 * WhatsApp <-> PashuSahay backend bridge.
 *
 * Every WhatsApp chat and media item is mirrored into a logical Drive folder
 * tree. When Drive is disabled (the offline-first default) the same tree is
 * created in backend/storage, so enabling Drive later does not lose paths.
 */
const ROOT_FOLDER = "whatsapp";
const CHAT_FOLDER = `${ROOT_FOLDER}/chats`;
const MEDIA_FOLDER = `${ROOT_FOLDER}/media`;
const FOLDERS = [ROOT_FOLDER, CHAT_FOLDER, MEDIA_FOLDER];

function fingerprint(value) {
  return crypto
    .createHash("sha256")
    .update(String(value || "unknown"))
    .digest("hex")
    .slice(0, 16);
}

function fileStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return [
    d.getFullYear(),
    pad(d.getMonth() + 1),
    pad(d.getDate()),
    "-",
    pad(d.getHours()),
    pad(d.getMinutes()),
    pad(d.getSeconds()),
  ].join("");
}

function safeName(name) {
  const base = path.basename(String(name || "media.bin").replace(/\\/g, "/"));
  return base.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 120) || "media.bin";
}

async function ensureFolders() {
  const folders = [];
  for (const folder of FOLDERS) {
    // Sequential so parent folders exist before their children.
    folders.push(await store.ensureFolder(folder));
  }
  return folders;
}

async function archiveChat({ uid, message, reply, persona, source, model }) {
  const stamp = fileStamp();
  const name = `chat-${fingerprint(uid)}-${stamp}.json`;
  const body = {
    source: "whatsapp",
    persona: persona || "Anaya",
    model: model || "Arjun_Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf",
    answer_source: source || "unknown",
    uid_hash: fingerprint(uid),
    sent_at: new Date().toISOString(),
    message: String(message || "").slice(0, 4000),
    reply: String(reply || "").slice(0, 8000),
  };
  return store.upload({
    folderPath: CHAT_FOLDER,
    name,
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(body, null, 2), "utf8"),
  });
}

async function archiveMedia({ uid, name, mimeType, buffer }) {
  const finalName = `wa-${fingerprint(uid)}-${fileStamp()}-${safeName(name)}`;
  return store.upload({
    folderPath: MEDIA_FOLDER,
    name: finalName,
    mimeType: mimeType || "application/octet-stream",
    buffer,
  });
}

async function status() {
  const cfg = getConfig();
  const folders = store
    .listFolders()
    .filter((folder) => folder.path === ROOT_FOLDER || folder.path.startsWith(`${ROOT_FOLDER}/`));
  return {
    ok: true,
    backend: "pashusahay-backend",
    ai: {
      persona: "Anaya",
      model: "Arjun_Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf",
      endpoint: "/api/ai/chat",
    },
    storage: {
      mode: cfg.mode,
      driveEnabled: !cfg.disabled,
      rootFolderId: cfg.rootFolderId,
      localRoot: cfg.localRoot,
    },
    folderRoot: ROOT_FOLDER,
    folders,
  };
}

module.exports = {
  ROOT_FOLDER,
  CHAT_FOLDER,
  MEDIA_FOLDER,
  FOLDERS,
  ensureFolders,
  archiveChat,
  archiveMedia,
  status,
};
