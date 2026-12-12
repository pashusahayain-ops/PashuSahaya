const express = require("express");
const router = express.Router();
const db = require("../db");
const { authRequired, optionalAuth, roleRequired, logAudit } = require("../middleware/auth");

/**
 * GET /api/rescues
 * Relational view linking rescue mission to:
 * - incidents (originating citizen case)
 * - teams (assigned emergency squad)
 * - fleet (assigned GPS ambulance)
 */
router.get("/", optionalAuth, (req, res) => {
  const { status, stage, platform } = req.query;

  let sql = `
    SELECT 
      r.*,
      i.case_number AS incident_case_number,
      i.priority AS incident_priority,
      i.client_platform AS incident_platform,
      i.reporter AS incident_reporter,
      i.hospital AS incident_hospital,
      t.name AS team_name,
      t.role AS team_role,
      t.phone AS team_phone,
      f.vehicle_id AS fleet_vehicle_code,
      f.type AS fleet_vehicle_type,
      f.driver AS fleet_driver,
      f.lat AS fleet_lat,
      f.lng AS fleet_lng
    FROM rescues r
    LEFT JOIN incidents i ON r.incident_id = i.id
    LEFT JOIN teams t ON r.team_id = t.id
    LEFT JOIN fleet f ON r.vehicle_id = f.id
    WHERE 1=1
  `;
  const params = [];

  if (status) {
    sql += " AND r.status = ?";
    params.push(status);
  }
  if (stage) {
    sql += " AND r.stage LIKE ?";
    params.push(`%${stage}%`);
  }
  if (platform) {
    sql += " AND i.client_platform = ?";
    params.push(platform.toLowerCase());
  }

  sql += " ORDER BY r.id DESC";
  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

router.get("/:id", optionalAuth, (req, res) => {
  const rescue = db.prepare(`
    SELECT 
      r.*,
      i.case_number AS incident_case_number,
      i.priority AS incident_priority,
      i.description AS incident_description,
      t.name AS team_name,
      t.role AS team_role,
      f.vehicle_id AS fleet_vehicle_code,
      f.driver AS fleet_driver
    FROM rescues r
    LEFT JOIN incidents i ON r.incident_id = i.id
    LEFT JOIN teams t ON r.team_id = t.id
    LEFT JOIN fleet f ON r.vehicle_id = f.id
    WHERE r.id = ? OR r.rescue_number = ?
  `).get(req.params.id, req.params.id);

  if (!rescue) return res.status(404).json({ error: "Rescue record not found" });
  res.json(rescue);
});

router.post("/", authRequired, roleRequired("GOVERNMENT", "NGO", "VETERINARY"), (req, res) => {
  const b = req.body || {};
  if (!b.species || !b.location) {
    return res.status(400).json({ error: "species and location required" });
  }

  const rn = b.rescue_number || `RO-${Date.now()}`;
  const info = db.prepare(`
    INSERT INTO rescues (
      rescue_number, incident_id, team_id, vehicle_id, species, location,
      stage, status, elapsed, linked_case, dispatch_time
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(
    rn,
    b.incident_id || null,
    b.team_id || null,
    b.vehicle_id || null,
    b.species,
    b.location,
    b.stage || "Dispatch Initiated",
    b.status || "In Progress",
    b.elapsed || null,
    b.linked_case || null
  );

  const created = db.prepare("SELECT * FROM rescues WHERE id = ?").get(info.lastInsertRowid);

  logAudit(req, {
    action: "CREATE_RESCUE",
    entity_type: "RESCUE",
    entity_id: created.id,
    details: { rescue_number: created.rescue_number, location: created.location },
  });

  res.status(201).json(created);
});

router.patch("/:id", authRequired, roleRequired("GOVERNMENT", "NGO", "VETERINARY"), (req, res) => {
  const existing = db.prepare("SELECT * FROM rescues WHERE id = ? OR rescue_number = ?").get(req.params.id, req.params.id);
  if (!existing) return res.status(404).json({ error: "Rescue not found" });

  const b = req.body || {};
  const fields = ["incident_id", "team_id", "vehicle_id", "species", "location", "stage", "status", "elapsed", "linked_case", "arrival_time", "completion_time"];
  const sets = [];
  const vals = [];

  for (const f of fields) {
    if (Object.prototype.hasOwnProperty.call(b, f)) {
      sets.push(`${f} = ?`);
      vals.push(b[f]);
    }
  }

  if (sets.length === 0) return res.json(existing);

  sets.push("updated_at = datetime('now')");
  vals.push(existing.id);

  db.prepare(`UPDATE rescues SET ${sets.join(", ")} WHERE id = ?`).run(...vals);

  const updated = db.prepare("SELECT * FROM rescues WHERE id = ?").get(existing.id);

  logAudit(req, {
    action: "UPDATE_RESCUE",
    entity_type: "RESCUE",
    entity_id: existing.id,
    details: { stage: updated.stage, status: updated.status },
  });

  res.json(updated);
});

module.exports = router;
