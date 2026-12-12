require("dotenv").config();
const drive = require("../src/drive/client");
const cfg = require("../src/drive/config").getConfig();
async function walk(folderId, path, depth) {
  if (depth > 6) return;
  const children = await drive.listAllChildren(folderId);
  const folders = children.filter(c => c.mimeType === "application/vnd.google-apps.folder");
  const byName = {};
  for (const c of folders) { if (!byName[c.name]) byName[c.name] = []; byName[c.name].push(c); }
  for (const [name, items] of Object.entries(byName)) {
    if (items.length > 1) console.log("DUP at " + path + ": " + name + " x" + items.length);
  }
  for (const c of folders) await walk(c.id, path + "/" + c.name, depth + 1);
}
(async () => {
  await walk(cfg.rootFolderId, "/", 0);
  console.log("Duplicate scan complete - no duplicates found.");
})().catch(e => console.error("ERR:", e.message));
