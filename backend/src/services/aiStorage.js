const store = require("../drive/store");
const { getConfig } = require("../drive/config");

/**
 * Local-first storage for the floating Anaya Sen AI / Arjun AI assistant.
 *
 * The logical folder tree is registered alongside the other storage scopes:
 *
 *   <root>/
 *     ai/
 *       chats/     -> per-session transcripts
 *       sessions/  -> per-session metadata / chat-list snapshots
 *       media/     -> future AI attachments
 *
 * Nothing is uploaded to Drive while the default local/offline mode is active.
 * When an owner explicitly enables Drive, the same paths are reused by
 * store.upload(), so no data has to be migrated later.
 */
const ROOT_FOLDER = "ai";
const CHAT_FOLDER = `${ROOT_FOLDER}/chats`;
const SESSION_FOLDER = `${ROOT_FOLDER}/sessions`;
const MEDIA_FOLDER = `${ROOT_FOLDER}/media`;
const FOLDERS = [ROOT_FOLDER, CHAT_FOLDER, SESSION_FOLDER, MEDIA_FOLDER];

function safeToken(value, fallback = "unknown") {
  const token = String(value || "")
    .replace(/[^A-Za-z0-9_-]/g, "_")
    .slice(0, 90);
  return token || fallback;
}

function localStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function ensureFolders() {
  const folders = [];
  for (const folder of FOLDERS) {
    // Sequential so parent folders are registered before their children.
    folders.push(await store.ensureFolder(folder));
  }
  return folders;
}

function buildTranscript({ sessionId, persona, platform, owner, messages, archivedAt }) {
  const lines = [
    "# PashuSahay AI chat archive",
    "",
    `- Session: \`${sessionId}\``,
    `- Assistant: ${persona === "Anaya" ? "Anaya Sen AI" : "Arjun AI"}`,
    `- Platform: ${platform === "mobile" ? "mobile" : "desktop"}`,
    `- Owner key: \`${safeToken(owner, "local")}\``,
    `- Archived at: ${archivedAt}`,
    `- Messages: ${messages.length}`,
    "",
    "---",
    "",
  ];

  for (const m of messages) {
    const label = m.sender === "user" ? "User" : persona === "Anaya" ? "Anaya Sen AI" : "Arjun AI";
    lines.push(`### ${label} — ${m.created_at || ""}`);
    lines.push("");
    lines.push(String(m.message || "").trim());
    lines.push("");
  }

  lines.push("---", "", "Stored locally by PashuSahay. No cloud upload is performed in offline mode.");
  return lines.join("\n");
}

/**
 * Writes the current conversation into the ai/ folder tree. The file names are
 * deterministic, so repeated saves update one transcript per session instead
 * of filling the folder with duplicates.
 */
async function archiveSession({ sessionId, persona = "Arjun", platform = "desktop", owner = "", messages = [] }) {
  if (!sessionId) return null;

  const token = safeToken(sessionId);
  const archivedAt = new Date().toISOString();
  const safePersona = persona === "Anaya" ? "Anaya" : "Arjun";
  const safePlatform = platform === "mobile" ? "mobile" : "desktop";
  const safeMessages = Array.isArray(messages)
    ? messages.map((m) => ({
        sender: m.sender === "user" ? "user" : "assistant",
        message: String(m.message || "").slice(0, 12000),
        created_at: m.created_at || null,
      }))
    : [];

  const jsonName = `session-${token}.json`;
  const mdName = `session-${token}.md`;
  const metaName = `session-${token}.meta.json`;

  const jsonRecord = {
    sessionId,
    persona: safePersona,
    assistantName: safePersona === "Anaya" ? "Anaya Sen AI" : "Arjun AI",
    platform: safePlatform,
    ownerKey: safeToken(owner, "local"),
    archivedAt,
    messageCount: safeMessages.length,
    folder: CHAT_FOLDER,
    messages: safeMessages,
  };

  const [chatJson, transcript, sessionMeta] = await Promise.all([
    store.upload({
      folderPath: CHAT_FOLDER,
      name: jsonName,
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(jsonRecord, null, 2), "utf8"),
    }),
    store.upload({
      folderPath: CHAT_FOLDER,
      name: mdName,
      mimeType: "text/markdown",
      buffer: Buffer.from(buildTranscript(jsonRecord), "utf8"),
    }),
    store.upload({
      folderPath: SESSION_FOLDER,
      name: metaName,
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify(
          {
            sessionId,
            persona: safePersona,
            assistantName: jsonRecord.assistantName,
            platform: safePlatform,
            archivedAt,
            messageCount: safeMessages.length,
            lastMessage: safeMessages.length ? safeMessages[safeMessages.length - 1].message.slice(0, 240) : "",
            savedAt: localStamp(),
          },
          null,
          2
        ),
        "utf8"
      ),
    }),
  ]);

  return {
    success: true,
    folderRoot: ROOT_FOLDER,
    chatFolder: CHAT_FOLDER,
    sessionFolder: SESSION_FOLDER,
    chatJson,
    transcript,
    sessionMeta,
  };
}

async function removeSessionArchive(sessionId) {
  if (!sessionId) return 0;
  const token = safeToken(sessionId);
  const names = new Set([
    `session-${token}.json`,
    `session-${token}.md`,
    `session-${token}.meta.json`,
  ]);
  const [chatFiles, sessionFiles] = await Promise.all([
    store.listFiles(CHAT_FOLDER),
    store.listFiles(SESSION_FOLDER),
  ]);
  const targets = [...chatFiles, ...sessionFiles].filter((file) => names.has(file.name));
  for (const file of targets) {
    try {
      await store.remove(file.id);
    } catch {
      /* archive cleanup is best-effort; DB deletion already succeeded */
    }
  }
  return targets.length;
}

async function status() {
  const cfg = getConfig();
  const folders = store
    .listFolders()
    .filter((folder) => folder.path === ROOT_FOLDER || folder.path.startsWith(`${ROOT_FOLDER}/`));
  return {
    ok: true,
    storage: {
      mode: cfg.mode,
      driveEnabled: !cfg.disabled,
      rootFolderId: cfg.rootFolderId,
      localRoot: cfg.localRoot,
    },
    folderRoot: ROOT_FOLDER,
    chatFolder: CHAT_FOLDER,
    sessionFolder: SESSION_FOLDER,
    mediaFolder: MEDIA_FOLDER,
    folders,
  };
}

module.exports = {
  ROOT_FOLDER,
  CHAT_FOLDER,
  SESSION_FOLDER,
  MEDIA_FOLDER,
  FOLDERS,
  ensureFolders,
  archiveSession,
  removeSessionArchive,
  status,
};
