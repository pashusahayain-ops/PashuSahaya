const { getConfig } = require("./config");
const { getAccessToken } = require("./auth");

class DriveError extends Error {
  constructor(message, status = 500, details = null) {
    super(message);
    this.name = "DriveError";
    this.status = status;
    this.details = details;
  }
}

function escapeQuery(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function driveRequest(pathname, options = {}) {
  const cfg = getConfig();
  if (cfg.mode === "local") {
    throw new DriveError(
      "Google Drive is not configured. Add a service account key (GOOGLE_SERVICE_ACCOUNT_JSON) or GOOGLE_API_KEY.",
      503
    );
  }

  const base = options.upload ? cfg.uploadBase : cfg.apiBase;
  const url = new URL(base + pathname);
  for (const [key, value] of Object.entries(options.query || {})) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }

  const headers = { ...(options.headers || {}) };
  if (cfg.mode === "service_account" || cfg.mode === "oauth") {
    headers.Authorization = `Bearer ${await getAccessToken()}`;
  } else if (cfg.apiKey) {
    url.searchParams.set("key", cfg.apiKey);
  }

  const res = await fetch(url, {
    method: options.method || "GET",
    headers,
    body: options.body,
  });

  if (!res.ok) {
    const text = await res.text();
    let payload = null;
    try {
      payload = JSON.parse(text);
    } catch {
      /* non-JSON error body */
    }
    const message =
      payload?.error?.message || payload?.error_description || text || `Drive request failed (${res.status})`;
    throw new DriveError(message, res.status, payload);
  }
  return res;
}

async function readJson(res) {
  if (res.status === 204) return null;
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

const FILE_FIELDS =
  "id,name,mimeType,size,md5Checksum,webViewLink,modifiedTime,createdTime,parents";

async function getFile(fileId) {
  const res = await driveRequest(`/files/${encodeURIComponent(fileId)}`, {
    query: { fields: FILE_FIELDS, supportsAllDrives: true },
  });
  return readJson(res);
}

async function verifyRoot() {
  const cfg = getConfig();
  return getFile(cfg.rootFolderId);
}

async function listChildren(folderId, pageToken) {
  const res = await driveRequest("/files", {
    query: {
      q: `'${escapeQuery(folderId)}' in parents and trashed = false`,
      fields: `nextPageToken,files(${FILE_FIELDS})`,
      pageSize: 1000,
      orderBy: "folder,name",
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      ...(pageToken ? { pageToken } : {}),
    },
  });
  const data = await readJson(res);
  return { files: data?.files || [], nextPageToken: data?.nextPageToken || null };
}

async function listAllChildren(folderId) {
  const files = [];
  let pageToken = null;
  do {
    const page = await listChildren(folderId, pageToken);
    files.push(...page.files);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return files;
}

async function findChild(parentId, name) {
  const res = await driveRequest("/files", {
    query: {
      q: `name = '${escapeQuery(name)}' and '${escapeQuery(parentId)}' in parents and trashed = false`,
      fields: `files(${FILE_FIELDS})`,
      pageSize: 10,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    },
  });
  const data = await readJson(res);
  return data?.files?.[0] || null;
}

async function createFolder(name, parentId) {
  const res = await driveRequest("/files", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    query: { fields: FILE_FIELDS, supportsAllDrives: true },
    body: JSON.stringify({
      name,
      mimeType: "application/vnd.google-apps.folder",
      parents: parentId ? [parentId] : undefined,
    }),
  });
  return readJson(res);
}

function buildMultipart(metadata, mimeType, buffer) {
  const boundary = `pashusahay_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const head = Buffer.from(
    `--${boundary}\r\n` +
      "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${mimeType || "application/octet-stream"}\r\n\r\n`,
    "utf8"
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`, "utf8");
  return {
    boundary,
    body: Buffer.concat([head, buffer, tail]),
  };
}

async function uploadFile({ parentId, name, mimeType, buffer }) {
  const metadata = {
    name,
    mimeType: mimeType || "application/octet-stream",
    parents: parentId ? [parentId] : undefined,
  };
  const { boundary, body } = buildMultipart(metadata, metadata.mimeType, buffer);
  const res = await driveRequest("/files", {
    method: "POST",
    upload: true,
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    query: { uploadType: "multipart", fields: FILE_FIELDS, supportsAllDrives: true },
    body,
  });
  return readJson(res);
}

async function updateFileMedia(fileId, mimeType, buffer) {
  const res = await driveRequest(`/files/${encodeURIComponent(fileId)}`, {
    method: "PATCH",
    upload: true,
    headers: { "Content-Type": mimeType || "application/octet-stream" },
    query: { uploadType: "media", fields: FILE_FIELDS, supportsAllDrives: true },
    body: buffer,
  });
  return readJson(res);
}

async function updateFileMetadata(fileId, metadata) {
  const res = await driveRequest(`/files/${encodeURIComponent(fileId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    query: { fields: FILE_FIELDS, supportsAllDrives: true },
    body: JSON.stringify(metadata),
  });
  return readJson(res);
}

async function downloadFile(fileId) {
  const res = await driveRequest(`/files/${encodeURIComponent(fileId)}`, {
    query: { alt: "media", supportsAllDrives: true },
  });
  return Buffer.from(await res.arrayBuffer());
}

async function deleteFile(fileId) {
  try {
    await driveRequest(`/files/${encodeURIComponent(fileId)}`, {
      method: "DELETE",
      query: { supportsAllDrives: true },
    });
    return true;
  } catch (err) {
    if (err.status === 404) return false;
    throw err;
  }
}

module.exports = {
  DriveError,
  escapeQuery,
  getFile,
  verifyRoot,
  listChildren,
  listAllChildren,
  findChild,
  createFolder,
  uploadFile,
  updateFileMedia,
  updateFileMetadata,
  downloadFile,
  deleteFile,
  FILE_FIELDS,
};
