const express = require("express");
const router = express.Router();
const db = require("../db");
const { authRequired, optionalAuth, roleRequired, detectPlatform, logAudit } = require("../middleware/auth");

const PAGE_TABLE_MAP = {
  landing: "landing_page_containers",
  citizen: "citizen_page_containers",
  veterinary: "veterinary_page_containers",
  ngo: "ngo_page_containers",
  government: "government_page_containers",
};

function safeParse(val) {
  if (!val) return null;
  try {
    return JSON.parse(val);
  } catch {
    return val;
  }
}

function formatRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    page_name: row.page_name || undefined,
    client_platform: row.client_platform,
    container_slug: row.container_slug,
    container_title: row.container_title,
    container_type: row.container_type,
    display_order: row.display_order,
    is_active: Boolean(row.is_active),
    headline: row.headline,
    subheading: row.subheading,
    badge_text: row.badge_text,
    content: safeParse(row.content_json),
    action_buttons: safeParse(row.action_buttons_json),
    telemetry_metrics: safeParse(row.telemetry_metrics_json),
    metadata: safeParse(row.metadata_json),
    updated_at: row.updated_at,
  };
}

/**
 * GET /api/containers
 * Returns catalog of all pages with separated container counts by platform
 */
router.get("/", optionalAuth, (req, res) => {
  const pages = ["landing", "citizen", "veterinary", "ngo", "government"];
  const summary = pages.map((page) => {
    const table = PAGE_TABLE_MAP[page];
    const total = db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get().c;
    const desktop = db.prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE client_platform IN ('desktop', 'all')`).get().c;
    const mobile = db.prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE client_platform IN ('mobile', 'all')`).get().c;
    const containers = db.prepare(`SELECT container_slug, container_title, container_type, client_platform, display_order FROM ${table} ORDER BY display_order ASC`).all();
    return {
      page,
      table,
      total_containers: total,
      desktop_containers_count: desktop,
      mobile_containers_count: mobile,
      containers,
    };
  });

  res.json({
    pages: summary,
    detected_client_platform: req.clientPlatform || detectPlatform(req),
  });
});

/**
 * GET /api/containers/:page
 * Returns all containers for a specific page, separated by mobile or desktop platform
 * Query params: ?platform=mobile OR ?platform=desktop
 */
router.get("/:page", optionalAuth, (req, res) => {
  const page = req.params.page.toLowerCase();
  const table = PAGE_TABLE_MAP[page];
  if (!table) {
    return res.status(404).json({ error: `Unknown page '${page}'. Valid pages: ${Object.keys(PAGE_TABLE_MAP).join(", ")}` });
  }

  const requestedPlatform = req.query.platform ? req.query.platform.toLowerCase() : (req.clientPlatform || detectPlatform(req));

  let sql = `SELECT * FROM ${table} WHERE is_active = 1`;
  const params = [];

  if (requestedPlatform && requestedPlatform !== "all") {
    sql += " AND client_platform IN (?, 'all')";
    params.push(requestedPlatform);
  }

  sql += " ORDER BY display_order ASC, id ASC";
  const rows = db.prepare(sql).all(...params);

  res.json({
    page,
    table,
    platform: requestedPlatform,
    count: rows.length,
    containers: rows.map(formatRow),
  });
});

/**
 * GET /api/containers/:page/:container_slug
 * Returns a specific container's complete payload
 */
router.get("/:page/:container_slug", optionalAuth, (req, res) => {
  const page = req.params.page.toLowerCase();
  const table = PAGE_TABLE_MAP[page];
  if (!table) return res.status(404).json({ error: "Page not found" });

  const slug = req.params.container_slug;
  const platform = req.query.platform ? req.query.platform.toLowerCase() : null;

  let row;
  if (platform) {
    row = db.prepare(`SELECT * FROM ${table} WHERE container_slug = ? AND client_platform IN (?, 'all')`).get(slug, platform);
  } else {
    row = db.prepare(`SELECT * FROM ${table} WHERE container_slug = ?`).get(slug);
  }

  if (!row) {
    // Check fallback in master page_containers table
    row = db.prepare("SELECT * FROM page_containers WHERE page_name = ? AND container_slug = ?").get(page, slug);
  }

  if (!row) return res.status(404).json({ error: "Container not found" });
  res.json(formatRow(row));
});

/**
 * PUT /api/containers/:page/:container_slug
 * Updates a container's content safely with audit logging
 */
router.put("/:page/:container_slug", authRequired, roleRequired("GOVERNMENT"), (req, res) => {
  const page = req.params.page.toLowerCase();
  const table = PAGE_TABLE_MAP[page];
  if (!table) return res.status(404).json({ error: "Page not found" });

  const slug = req.params.container_slug;
  const existing = db.prepare(`SELECT * FROM ${table} WHERE container_slug = ?`).get(slug);
  if (!existing) return res.status(404).json({ error: "Container not found" });

  const b = req.body || {};
  const headline = b.headline !== undefined ? b.headline : existing.headline;
  const subheading = b.subheading !== undefined ? b.subheading : existing.subheading;
  const badge_text = b.badge_text !== undefined ? b.badge_text : existing.badge_text;
  const contentJson = b.content !== undefined ? JSON.stringify(b.content) : existing.content_json;
  const actionsJson = b.action_buttons !== undefined ? JSON.stringify(b.action_buttons) : existing.action_buttons_json;
  const is_active = b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active;

  db.prepare(`
    UPDATE ${table} SET
      headline = ?, subheading = ?, badge_text = ?,
      content_json = ?, action_buttons_json = ?, is_active = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(headline, subheading, badge_text, contentJson, actionsJson, is_active, existing.id);

  // Sync to master table
  db.prepare(`
    UPDATE page_containers SET
      headline = ?, subheading = ?, badge_text = ?,
      content_json = ?, action_buttons_json = ?, is_active = ?,
      updated_at = datetime('now')
    WHERE page_name = ? AND container_slug = ?
  `).run(headline, subheading, badge_text, contentJson, actionsJson, is_active, page, slug);

  logAudit(req, {
    action: "UPDATE_PAGE_CONTAINER",
    entity_type: "PAGE_CONTAINER",
    entity_id: `${page}/${slug}`,
    details: { headline, updated_fields: Object.keys(b) },
  });

  const updated = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(existing.id);
  res.json(formatRow(updated));
});

module.exports = router;
