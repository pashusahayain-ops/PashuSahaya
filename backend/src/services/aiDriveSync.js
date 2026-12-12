const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");
const util = require("util");
const execFilePromise = util.promisify(execFile);
const db = require("../db");
const { getConfig } = require("../drive/config");

function driveEnabled() {
  const cfg = getConfig();
  // GOOGLE_DRIVE_ENABLED can be true while no credentials are configured;
  // getConfig() then leaves mode="local". Never report cloud sync in that case.
  return !cfg.disabled && cfg.mode !== "local";
}

// Google Drive folder ID for ai_chat_records under PashuSahay root
const AI_CHAT_RECORDS_ROOT_ID = "1swFOKiQWtrCBqvI7_CiWkx9pbjSJixfZ";
const LOCAL_STORAGE_ROOT = path.resolve(__dirname, "..", "..", "storage", "ai_chat_records");

// In-memory cache for date folder IDs (e.g. "2026-11-19" -> "1abc...")
const dateFolderCache = new Map();
const pendingSyncTimers = new Map();

/**
 * Returns formatted date strings in Indian Standard Time (IST, UTC+5:30)
 */
function getIstDateInfo(date = new Date()) {
  const utc = date.getTime() + date.getTimezoneOffset() * 60000;
  const istOffset = 5.5 * 3600000;
  const istDate = new Date(utc + istOffset);

  const yyyy = istDate.getFullYear();
  const mm = String(istDate.getMonth() + 1).padStart(2, "0");
  const dd = String(istDate.getDate()).padStart(2, "0");
  const hh = String(istDate.getHours()).padStart(2, "0");
  const min = String(istDate.getMinutes()).padStart(2, "0");
  const ss = String(istDate.getSeconds()).padStart(2, "0");

  return {
    dateStr: `${yyyy}-${mm}-${dd}`,
    timeStr: `${hh}:${min}:${ss}`,
    isoIst: `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss} IST`,
    fileTimeStr: `${hh}-${min}-${ss}`,
  };
}

/**
 * Resolves or creates a date folder (e.g. "2026-11-19") on Google Drive under ai_chat_records
 */
async function getOrCreateDateFolder(dateStr) {
  if (dateFolderCache.has(dateStr)) {
    return dateFolderCache.get(dateStr);
  }

  // Ensure local date directory exists
  const localDateDir = path.join(LOCAL_STORAGE_ROOT, dateStr);
  fs.mkdirSync(localDateDir, { recursive: true });

  try {
    // 1. Check if folder already exists in Google Drive
    const { stdout: listOut } = await execFilePromise("gdrive", [
      "readonly", "ls", AI_CHAT_RECORDS_ROOT_ID, "--json",
    ]);
    let items = [];
    try {
      items = JSON.parse(listOut || "[]");
    } catch {
      items = [];
    }

    const existing = items.find((f) => f.name === dateStr && (f.mimeType?.includes("folder") || f.type === "folder"));
    if (existing && existing.id) {
      dateFolderCache.set(dateStr, existing.id);
      return existing.id;
    }

    // 2. Create the date folder if not found
    const { stdout: mkdirOut } = await execFilePromise("gdrive", [
      "mutate", "mkdir", dateStr, "--parent", AI_CHAT_RECORDS_ROOT_ID, "--json",
    ]);
    const match = mkdirOut.match(/\(ID:\s*([a-zA-Z0-9_-]+)\)/i);
    const folderId = match ? match[1] : null;

    if (folderId) {
      dateFolderCache.set(dateStr, folderId);
      return folderId;
    }
  } catch (err) {
    console.warn(`[aiDriveSync] Could not resolve Drive date folder ${dateStr}:`, err.message);
  }

  return null;
}

/**
 * Compiles and synchronizes an AI chat session to local storage and Google Drive
 */
function safeFileToken(value, fallback = "unknown") {
  const token = String(value || "").replace(/[^a-zA-Z0-9_-]/g, "");
  return token || fallback;
}

async function syncChatSessionToDrive(sessionId, persona = "Arjun", platform = "desktop") {
  if (!sessionId || !driveEnabled()) return null;
  // These values end up in file names and command arguments — whitelist them.
  persona = ["Anaya", "Arjun"].includes(persona) ? persona : "Arjun";
  platform = ["mobile", "desktop"].includes(platform) ? platform : "desktop";

  try {
    // 1. Fetch all messages for this session
    const messages = db.prepare(`
      SELECT sender, message, created_at 
      FROM ai_chat_messages 
      WHERE session_id = ? 
      ORDER BY id ASC
    `).all(sessionId);

    if (!messages || messages.length === 0) return null;

    const { dateStr, timeStr, isoIst } = getIstDateInfo();
    const cleanSession = String(sessionId).replace(/[^a-zA-Z0-9_-]/g, "_");
    const localDateDir = path.join(LOCAL_STORAGE_ROOT, dateStr);
    fs.mkdirSync(localDateDir, { recursive: true });

    // File names
    const mdFileName = `chat_${persona}_${cleanSession}.md`;
    const jsonFileName = `chat_${persona}_${cleanSession}.json`;
    const mdLocalPath = path.join(localDateDir, mdFileName);
    const jsonLocalPath = path.join(localDateDir, jsonFileName);

    // 2. Build Markdown Transcript
    let mdContent = `# PashuSahay AI Telemetry & Clinical Record\n\n`;
    mdContent += `**Date:** ${dateStr}  \n`;
    mdContent += `**Time:** ${timeStr} IST  \n`;
    mdContent += `**Session ID:** \`${sessionId}\`  \n`;
    mdContent += `**Persona:** ${persona} (${persona === "Arjun" ? "Emergency Visual Triage & First Aid Clinician" : "Public Animal Welfare & Citizen Responder Support"})  \n`;
    mdContent += `**Client Platform:** ${platform}  \n`;
    mdContent += `**Total Messages:** ${messages.length}  \n`;
    mdContent += `**Google Drive Storage Folder:** \`PashuSahay / ai_chat_records / ${dateStr} /\`  \n`;
    mdContent += `**Last Sync Timestamp:** ${isoIst}  \n\n`;
    mdContent += `---\n\n`;
    mdContent += `### 💬 Conversation Transcript\n\n`;

    messages.forEach((m, idx) => {
      const isUser = m.sender === "user";
      const senderLabel = isUser ? "👤 User" : `🤖 ${persona} (PashuSahay AI)`;
      mdContent += `#### [${m.created_at || timeStr}] ${senderLabel}:\n`;
      mdContent += `${m.message.trim()}\n\n`;
      if (idx < messages.length - 1) {
        mdContent += `---\n\n`;
      }
    });

    mdContent += `\n---\n*Archived automatically under PashuSahay National Digital Livestock Welfare Grid (Google Drive Storage Integration).*\n`;

    // 3. Build JSON Structured Record
    const jsonRecord = {
      sessionId,
      persona,
      clientPlatform: platform,
      date: dateStr,
      time: timeStr,
      syncedAt: isoIst,
      totalMessages: messages.length,
      driveFolder: `ai_chat_records/${dateStr}`,
      messages: messages.map((m) => ({
        sender: m.sender,
        message: m.message,
        timestamp: m.created_at,
      })),
    };

    // Write locally
    fs.writeFileSync(mdLocalPath, mdContent, "utf8");
    fs.writeFileSync(jsonLocalPath, JSON.stringify(jsonRecord, null, 2), "utf8");

    // 4. Upload / Update on Google Drive
    const dateFolderId = await getOrCreateDateFolder(dateStr);
    let driveFileId = null;
    let webViewLink = null;

    // Check if previously uploaded in SQLite
    const prevRecord = db.prepare(`
      SELECT * FROM ai_chat_drive_records 
      WHERE session_id = ? AND date_folder = ? AND file_name = ?
      ORDER BY id DESC LIMIT 1
    `).get(sessionId, dateStr, mdFileName);

    if (dateFolderId) {
      try {
        if (prevRecord?.drive_file_id) {
          // In-place update to preserve Drive link
          await execFilePromise("gdrive", [
            "mutate", "update", safeFileToken(prevRecord.drive_file_id), mdLocalPath,
          ]);
          driveFileId = prevRecord.drive_file_id;
          webViewLink = prevRecord.web_view_link || `https://drive.google.com/file/d/${driveFileId}/view`;
        } else {
          // Upload new file to date folder
          const { stdout: uploadOut } = await execFilePromise("gdrive", [
            "mutate", "upload", mdLocalPath, "--parent", safeFileToken(dateFolderId), "--json",
          ]);
          const match = uploadOut.match(/\(ID:\s*([a-zA-Z0-9_-]+)\)/i);
          if (match) {
            driveFileId = match[1];
            webViewLink = `https://drive.google.com/file/d/${driveFileId}/view`;
          }
        }
      } catch (driveErr) {
        console.warn(`[aiDriveSync] Drive upload warning for session ${sessionId}:`, driveErr.message);
      }
    }

    const stat = fs.statSync(mdLocalPath);

    // 5. Upsert into ai_chat_drive_records
    db.prepare(`
      INSERT INTO ai_chat_drive_records (session_id, persona, date_folder, file_name, drive_file_id, web_view_link, local_path, file_size, message_count, synced_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(
      sessionId,
      persona,
      dateStr,
      mdFileName,
      driveFileId,
      webViewLink,
      mdLocalPath,
      stat.size,
      messages.length
    );

    return {
      success: true,
      sessionId,
      persona,
      dateFolder: dateStr,
      fileName: mdFileName,
      driveFileId,
      webViewLink,
      localPath: mdLocalPath,
      messagesCount: messages.length,
      syncedAt: isoIst,
    };
  } catch (err) {
    console.error(`[aiDriveSync] Error syncing chat session ${sessionId}:`, err);
    return null;
  }
}

/**
 * Non-blocking debounced queue: schedules a Drive sync 1.5s after the turn completes.
 */
function queueChatSync(sessionId, persona = "Arjun", platform = "desktop") {
  if (!sessionId || !driveEnabled()) return;

  if (pendingSyncTimers.has(sessionId)) {
    clearTimeout(pendingSyncTimers.get(sessionId));
  }

  const timer = setTimeout(async () => {
    pendingSyncTimers.delete(sessionId);
    try {
      await syncChatSessionToDrive(sessionId, persona, platform);
    } catch (err) {
      console.warn("[aiDriveSync:queued_error]", err.message);
    }
  }, 1500);

  pendingSyncTimers.set(sessionId, timer);
}

/**
 * Returns list of AI chat records saved on Google Drive & local mirror
 */
function listDriveRecords(limit = 50, dateFolder = null) {
  try {
    let sql = `
      SELECT id, session_id, persona, date_folder, file_name, drive_file_id, web_view_link, local_path, file_size, message_count, synced_at
      FROM ai_chat_drive_records
      WHERE 1=1
    `;
    const params = [];
    if (dateFolder) {
      sql += " AND date_folder = ?";
      params.push(dateFolder);
    }
    sql += " ORDER BY id DESC LIMIT ?";
    params.push(Number(limit) || 50);

    return db.prepare(sql).all(...params);
  } catch (err) {
    console.error("[aiDriveSync:listError]", err);
    return [];
  }
}

/**
 * Returns overall statistics for Google Drive AI chat storage
 */
async function getDriveStorageStats() {
  if (!driveEnabled()) {
    return { service: "Local-only AI chat storage", status: "DISABLED", driveEnabled: false };
  }
  const { dateStr } = getIstDateInfo();
  const totalRecords = db.prepare("SELECT COUNT(*) AS c FROM ai_chat_drive_records").get()?.c || 0;
  const uniqueSessions = db.prepare("SELECT COUNT(DISTINCT session_id) AS c FROM ai_chat_drive_records").get()?.c || 0;
  const todayRecords = db.prepare("SELECT COUNT(*) AS c FROM ai_chat_drive_records WHERE date_folder = ?").get(dateStr)?.c || 0;
  const withDriveLink = db.prepare("SELECT COUNT(*) AS c FROM ai_chat_drive_records WHERE drive_file_id IS NOT NULL").get()?.c || 0;

  return {
    service: "Google Drive AI Chat Archival Service",
    status: "CONNECTED",
    account: "deyaniketh320@gmail.com",
    rootFolderId: AI_CHAT_RECORDS_ROOT_ID,
    rootFolderName: "ai_chat_records (PashuSahay)",
    todayDateFolder: dateStr,
    statistics: {
      totalSyncEvents: totalRecords,
      totalUniqueSessions: uniqueSessions,
      todayRecordsCount: todayRecords,
      cloudDriveSyncedCount: withDriveLink,
    },
  };
}

module.exports = {
  AI_CHAT_RECORDS_ROOT_ID,
  getIstDateInfo,
  getOrCreateDateFolder,
  syncChatSessionToDrive,
  queueChatSync,
  listDriveRecords,
  getDriveStorageStats,
};
