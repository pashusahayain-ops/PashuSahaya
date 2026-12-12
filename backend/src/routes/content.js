const express = require("express");
const content = require("../drive/content");
const localAdmin = require("../services/localAdmin");

const router = express.Router();

const writeGuard = localAdmin.writeGuard;
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get("/scopes", (_req, res) => {
  res.json({ scopes: content.listScopes() });
});

router.post(
  "/seed",
  writeGuard,
  wrap(async (_req, res) => {
    const created = content.seedDefaults();
    res.json({ created });
  })
);

router.post(
  "/push",
  writeGuard,
  wrap(async (_req, res) => {
    res.json(await content.pushAllToDrive());
  })
);

router.post(
  "/pull",
  writeGuard,
  wrap(async (_req, res) => {
    res.json(await content.pullAllFromDrive());
  })
);

router.get(
  "/:scope/:client",
  wrap(async (req, res) => {
    res.json({
      scope: req.params.scope,
      client: req.params.client,
      sections: content.listSections(req.params.scope, req.params.client),
    });
  })
);

router.get(
  "/:scope/:client/:section",
  wrap(async (req, res) => {
    const item = content.getSection(req.params.scope, req.params.client, req.params.section);
    if (!item) return res.status(404).json({ error: "Content section not found" });
    res.json({ item });
  })
);

router.put(
  "/:scope/:client/:section",
  writeGuard,
  wrap(async (req, res) => {
    const { title, body } = req.body || {};
    const item = await content.saveSection(req.params.scope, req.params.client, req.params.section, {
      title,
      body,
    });
    res.json({ item });
  })
);

router.delete(
  "/:scope/:client/:section",
  writeGuard,
  wrap(async (req, res) => {
    await content.deleteSection(req.params.scope, req.params.client, req.params.section);
    res.json({ deleted: true });
  })
);

router.use((err, _req, res, _next) => {
  const status = err.status || 500;
  res.status(status).json({ error: err.message || "Content operation failed" });
});

module.exports = router;
