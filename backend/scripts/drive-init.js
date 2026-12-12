/**
 * One-shot Google Drive setup/verification.
 *
 *   npm run drive:init
 *
 * - prints storage mode / credentials status
 * - creates the separated folder tree (citizen/mobile, citizen/desktop, ...)
 * - pulls remote Drive metadata into SQLite when credentials are configured
 */
require("dotenv").config();
require("../src/seed");

const store = require("../src/drive/store");
const { getConfig } = require("../src/drive/config");

(async () => {
  const cfg = getConfig();
  console.log("Google Drive storage");
  console.log("  mode          :", cfg.mode);
  console.log("  root folder   :", cfg.rootFolderId);
  console.log("  local mirror  :", cfg.localRoot);

  const before = await store.status();
  console.log("  root name     :", before.rootName || "(not reachable yet)");
  console.log("  reachable     :", before.reachable);

  if (before.error) console.log("  error         :", before.error);

  const tree = await store.bootstrapTree();
  console.log(`\nFolder tree: ${tree.folders.length} paths`);
  for (const folder of tree.folders) {
    console.log(`  ${folder.path || "/"}${folder.driveId ? `  -> ${folder.driveId}` : "  (local only)"}`);
  }
  if (tree.warnings.length) {
    console.log("\nWarnings:");
    for (const warning of tree.warnings) console.log(`  ${warning.path}: ${warning.error}`);
  }

  if (cfg.mode !== "local") {
    try {
      const sync = await store.syncFromDrive();
      console.log(
        `\nSynced from Drive: ${sync.syncedFolders} folders, ${sync.syncedFiles} files`
      );
    } catch (err) {
      console.log("\nDrive sync failed:", err.message);
    }

    try {
      const content = require("../src/drive/content");
      const pushed = await content.pushAllToDrive();
      console.log(
        `Pushed content documents: ${pushed.pushed}/${pushed.total}` +
          (pushed.failed.length ? ` (${pushed.failed.length} failed)` : "")
      );
    } catch (err) {
      console.log("Content push failed:", err.message);
    }
  } else {
    console.log(
      "\nDrive is not configured. Add backend/secrets/service-account.json and share the Drive folder with the service account as Editor."
    );
  }

  const after = await store.status();
  console.log("\nCounts:", after.counts);
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
