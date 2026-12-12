const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const db = require("../db");
const drive = require("./client");
const { getConfig } = require("./config");

/**
 * Logical folder tree stored in Google Drive (and mirrored locally).
 *
 *   <root>/
 *     citizen/
 *       mobile/{content,uploads}
 *       desktop/{content,uploads}
 *     veterinary/desktop/{content,uploads}
 *     ngo/
 *       mobile/{content,uploads}
 *       desktop/{content,uploads}
 *     government/desktop/{content,uploads}
 *     shared/{assets,exports}
 *     system/backups
 *     whatsapp/{chats,media}
 *     ai/{chats,sessions,media}
 */
const CLIENT_TREE = {
  citizen: ["mobile", "desktop"],
  veterinary: ["desktop"],
  ngo: ["mobile", "desktop"],
  government: ["desktop"],
  shared: ["assets", "exports"],
  system: ["backups"],
  whatsapp: ["chats", "media"],
  ai: ["chats", "sessions", "media"],
};

let lastDriveError = null;
let lastUploadError = null;

function httpError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function normalizeFolder(input) {
  const parts = String(input || "")
    .replace(/\\/g, "/")
    .split("/")
    .filter(Boolean);
  for (const part of parts) {
    if (part === "." || part === ".." || part.includes("\0")) {
      throw httpError(`Invalid folder path: ${input}`);
    }
  }
  return parts.join("/");
}

function normalizeName(input) {
  const name = path.basename(String(input || "").replace(/\\/g, "/")).trim();
  if (!name || name === "." || name === ".." || name.includes("\0")) {
    throw httpError("A valid file name is required");
  }
  return name;
}

function resolveLocal(folderPath, name = "") {
  const base = getConfig().localRoot;
  const full = path.resolve(base, folderPath || "", name || "");
  if (full !== base && !full.startsWith(base + path.sep)) {
    throw httpError("Path escapes the storage root");
  }
  return full;
}

function ensureLocalDir(folderPath) {
  const dir = resolveLocal(folderPath);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const stmt = {
  getFolder: db.prepare("SELECT * FROM drive_folders WHERE path = ?"),
  upsertFolder: db.prepare(`
    INSERT INTO drive_folders (path, drive_id) VALUES (?, ?)
    ON CONFLICT(path) DO UPDATE SET
      drive_id = COALESCE(excluded.drive_id, drive_folders.drive_id),
      updated_at = datetime('now')
  `),
  listFolders: db.prepare("SELECT * FROM drive_folders ORDER BY path"),
  getFile: db.prepare("SELECT * FROM drive_files WHERE id = ?"),
  getFileByName: db.prepare("SELECT * FROM drive_files WHERE folder_path = ? AND name = ?"),
  listFiles: db.prepare("SELECT * FROM drive_files WHERE folder_path = ? ORDER BY name"),
  upsertFile: db.prepare(`
    INSERT INTO drive_files
      (drive_id, folder_path, name, mime_type, size, md5, web_view_link, source, local_path)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(folder_path, name) DO UPDATE SET
      drive_id = COALESCE(excluded.drive_id, drive_files.drive_id),
      mime_type = excluded.mime_type,
      size = excluded.size,
      md5 = excluded.md5,
      web_view_link = COALESCE(excluded.web_view_link, drive_files.web_view_link),
      source = excluded.source,
      local_path = excluded.local_path,
      updated_at = datetime('now')
  `),
  deleteFile: db.prepare("DELETE FROM drive_files WHERE id = ?"),
  event: db.prepare("INSERT INTO storage_events (action, detail) VALUES (?, ?)"),
  listEvents: db.prepare("SELECT * FROM storage_events ORDER BY id DESC LIMIT ?"),
  counts: db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM drive_folders) AS folders,
      (SELECT COUNT(*) FROM drive_files) AS files,
      (SELECT COUNT(*) FROM content_items) AS content
  `),
};

function logEvent(action, detail) {
  try {
    stmt.event.run(action, typeof detail === "string" ? detail : JSON.stringify(detail));
  } catch {
    /* audit logging must never break the request */
  }
}

function mapFile(row) {
  if (!row) return null;
  return {
    id: row.id,
    driveId: row.drive_id,
    folderPath: row.folder_path,
    name: row.name,
    mimeType: row.mime_type,
    size: row.size,
    md5: row.md5,
    webViewLink: row.web_view_link,
    source: row.source,
    localPath: row.local_path,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getClientTree() {
  return CLIENT_TREE;
}

/**
 * Creates (or reuses) the Drive folder for a logical path.
 * Falls back to a local-only folder when Drive is not configured or unreachable.
 */
async function ensureFolder(folderPath) {
  const normalized = normalizeFolder(folderPath);
  ensureLocalDir(normalized);

  const cfg = getConfig();

  if (!normalized) {
    const rootDriveId = cfg.mode === "local" ? null : cfg.rootFolderId;
    stmt.upsertFolder.run("", rootDriveId);
    return { path: "", driveId: rootDriveId };
  }

  const existing = stmt.getFolder.get(normalized);
  if (existing?.drive_id) return { path: normalized, driveId: existing.drive_id };

  const segments = normalized.split("/");
  const name = segments.pop();
  const parent = await ensureFolder(segments.join("/"));

  let driveId = null;
  if (cfg.mode !== "local" && parent.driveId) {
    try {
      const found = await drive.findChild(parent.driveId, name);
      const folder = found || (await drive.createFolder(name, parent.driveId));
      driveId = folder.id;
      lastDriveError = null;
    } catch (err) {
      lastDriveError = err.message;
      if (!cfg.allowLocalFallback) throw err;
    }
  }

  stmt.upsertFolder.run(normalized, driveId);
  return { path: normalized, driveId };
}

const CONTENT_SCOPES = new Set(["citizen", "veterinary", "ngo", "government"]);

function treePaths() {
  const paths = [""];
  for (const [scope, clients] of Object.entries(CLIENT_TREE)) {
    for (const client of clients) {
      const base = `${scope}/${client}`;
      paths.push(base);
      if (CONTENT_SCOPES.has(scope)) paths.push(`${base}/content`, `${base}/uploads`);
    }
  }
  return [...new Set(paths)];
}

async function bootstrapTree() {
  const created = [];
  const warnings = [];
  for (const folderPath of treePaths()) {
    try {
      const folder = await ensureFolder(folderPath);
      created.push(folder);
    } catch (err) {
      warnings.push({ path: folderPath, error: err.message });
    }
  }
  const result = { mode: getConfig().mode, rootFolderId: getConfig().rootFolderId, folders: created, warnings };
  logEvent("bootstrap", { folders: created.length, warnings: warnings.length });
  return result;
}

function upsertFileRecord(record) {
  stmt.upsertFile.run(
    record.driveId || null,
    record.folderPath,
    record.name,
    record.mimeType || "application/octet-stream",
    record.size || 0,
    record.md5 || null,
    record.webViewLink || null,
    record.source || "local",
    record.localPath || null
  );
  return mapFile(stmt.getFileByName.get(record.folderPath, record.name));
}

/** Adds files that exist only in the local mirror to the metadata table. */
function scanLocalFolder(folderPath) {
  const normalized = normalizeFolder(folderPath);
  const dir = resolveLocal(normalized);
  if (!fs.existsSync(dir)) return [];
  const added = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const existing = stmt.getFileByName.get(normalized, entry.name);
    if (existing) continue;
    const full = path.join(dir, entry.name);
    const stat = fs.statSync(full);
    added.push(
      upsertFileRecord({
        folderPath: normalized,
        name: entry.name,
        mimeType: guessMime(entry.name),
        size: stat.size,
        localPath: full,
        source: "local",
      })
    );
  }
  return added;
}

function guessMime(name) {
  const ext = path.extname(name).toLowerCase();
  return (
    {
      ".json": "application/json",
      ".txt": "text/plain",
      ".csv": "text/csv",
      ".md": "text/markdown",
      ".pdf": "application/pdf",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".webp": "image/webp",
      ".svg": "image/svg+xml",
      ".gif": "image/gif",
      ".mp4": "video/mp4",
      ".zip": "application/zip",
    }[ext] || "application/octet-stream"
  );
}

async function listFiles(folderPath, { scan = true } = {}) {
  const normalized = normalizeFolder(folderPath);
  if (scan) scanLocalFolder(normalized);
  return stmt.listFiles.all(normalized).map(mapFile);
}

async function upload({ folderPath, name, mimeType, buffer }) {
  const folder = normalizeFolder(folderPath);
  const fileName = normalizeName(name);
  const data = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || "");
  const folderInfo = await ensureFolder(folder);
  const localPath = resolveLocal(folder, fileName);

  fs.mkdirSync(path.dirname(localPath), { recursive: true });
  fs.writeFileSync(localPath, data);

  const md5 = crypto.createHash("md5").update(data).digest("hex");
  const cfg = getConfig();
  const previous = stmt.getFileByName.get(folder, fileName);

  let driveId = previous?.drive_id || null;
  let webViewLink = previous?.web_view_link || null;
  let source = "local";
  let warning = null;

  if (cfg.mode !== "local" && folderInfo.driveId) {
    try {
      const result = previous?.drive_id
        ? await drive.updateFileMedia(previous.drive_id, mimeType, data)
        : await drive.uploadFile({ parentId: folderInfo.driveId, name: fileName, mimeType, buffer: data });
      driveId = result?.id || driveId;
      webViewLink = result?.webViewLink || webViewLink;
      source = "drive";
      lastDriveError = null;
      lastUploadError = null;
    } catch (err) {
      lastDriveError = err.message;
      lastUploadError = err.message;
      warning = err.message;
      if (!cfg.allowLocalFallback) throw err;
    }
  }

  const record = upsertFileRecord({
    driveId,
    folderPath: folder,
    name: fileName,
    mimeType,
    size: data.length,
    md5,
    webViewLink,
    source,
    localPath,
  });

  logEvent("upload", `${folder}/${fileName} -> ${source}`);
  return { ...record, warning };
}

async function download(fileId) {
  const row = stmt.getFile.get(Number(fileId));
  if (!row) throw httpError("File not found", 404);

  let buffer = null;
  if (row.drive_id) {
    try {
      buffer = await drive.downloadFile(row.drive_id);
      lastDriveError = null;
    } catch (err) {
      lastDriveError = err.message;
      if (!row.local_path) throw err;
    }
  }

  if (!buffer) {
    const localPath = row.local_path || resolveLocal(row.folder_path, row.name);
    if (!fs.existsSync(localPath)) throw httpError("File content is not available locally", 404);
    buffer = fs.readFileSync(localPath);
  }

  return { file: mapFile(row), buffer };
}

async function remove(fileId) {
  const row = stmt.getFile.get(Number(fileId));
  if (!row) throw httpError("File not found", 404);

  if (row.drive_id) {
    try {
      await drive.deleteFile(row.drive_id);
    } catch (err) {
      lastDriveError = err.message;
      if (!getConfig().allowLocalFallback) throw err;
    }
  }

  const localPath = row.local_path || resolveLocal(row.folder_path, row.name);
  try {
    if (fs.existsSync(localPath)) fs.unlinkSync(localPath);
  } catch {
    /* local mirror cleanup is best-effort */
  }

  stmt.deleteFile.run(row.id);
  logEvent("delete", `${row.folder_path}/${row.name}`);
  return true;
}

/**
 * Recursively pulls the Drive tree into SQLite so the API can serve fast
 * local lookups while Drive remains the source of truth.
 */
async function syncFromDrive() {
  const cfg = getConfig();
  if (cfg.mode === "local") {
    return { mode: "local", syncedFolders: 0, syncedFiles: 0, message: "Drive is not configured" };
  }

  const root = await ensureFolder("");
  if (!root.driveId) throw httpError("Drive root folder is not reachable", 503);

  let syncedFolders = 0;
  let syncedFiles = 0;

  async function walk(folderId, folderPath, depth) {
    if (depth > 8) return;
    const children = await drive.listAllChildren(folderId);
    for (const child of children) {
      const childPath = folderPath ? `${folderPath}/${child.name}` : child.name;
      if (child.mimeType === "application/vnd.google-apps.folder") {
        stmt.upsertFolder.run(childPath, child.id);
        syncedFolders += 1;
        await walk(child.id, childPath, depth + 1);
      } else {
        const localPath = resolveLocal(folderPath, child.name);
        upsertFileRecord({
          driveId: child.id,
          folderPath,
          name: child.name,
          mimeType: child.mimeType,
          size: Number(child.size || 0),
          md5: child.md5Checksum || null,
          webViewLink: child.webViewLink || null,
          source: "drive",
          localPath: fs.existsSync(localPath) ? localPath : null,
        });
        syncedFiles += 1;
      }
    }
  }

  await walk(root.driveId, "", 0);
  lastDriveError = null;
  logEvent("sync", { syncedFolders, syncedFiles });
  return { mode: cfg.mode, syncedFolders, syncedFiles, rootFolderId: cfg.rootFolderId };
}

async function status() {
  const cfg = getConfig();
  const counts = stmt.counts.get();
  let root = null;
  let reachable = false;
  let error = lastDriveError;

  if (cfg.mode !== "local") {
    try {
      root = await drive.verifyRoot();
      reachable = true;
      error = null;
    } catch (err) {
      error = err.message;
    }
  } else {
    // Offline mode still has a real, writable local mirror. Report that
    // honestly instead of showing false "not reachable/not writable" in admin.
    try {
      fs.mkdirSync(cfg.localRoot, { recursive: true });
      fs.accessSync(cfg.localRoot, fs.constants.W_OK);
      reachable = true;
      error = null;
    } catch (err) {
      error = err.message;
    }
  }

  return {
    mode: cfg.mode,
    configured: cfg.mode !== "local",
    writable: cfg.mode === "local" || cfg.mode === "oauth" || cfg.mode === "service_account",
    rootFolderId: cfg.rootFolderId,
    rootName: root?.name || null,
    reachable,
    error,
    uploadError: lastUploadError,
    localRoot: cfg.localRoot,
    counts,
    folderTree: CLIENT_TREE,
  };
}

function listEvents(limit = 50) {
  return stmt.listEvents.all(Math.min(Number(limit) || 50, 200));
}

function listFolders() {
  return stmt.listFolders.all().map((row) => ({
    id: row.id,
    path: row.path,
    driveId: row.drive_id,
    updatedAt: row.updated_at,
  }));
}

module.exports = {
  CLIENT_TREE,
  getClientTree,
  normalizeFolder,
  normalizeName,
  ensureFolder,
  bootstrapTree,
  treePaths,
  listFiles,
  listFolders,
  upload,
  download,
  remove,
  syncFromDrive,
  status,
  listEvents,
  mapFile,
  logEvent,
};
