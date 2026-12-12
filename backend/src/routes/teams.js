const express = require("express");
const router = express.Router();
const db = require("../db");
const { authRequired, optionalAuth, roleRequired, logAudit } = require("../middleware/auth");
const { pickEnum } = require("../utils/enums");

router.get("/", optionalAuth, (_req, res) => {
  const rows = db.prepare(`
    SELECT 
      t.*,
      f.vehicle_id AS fleet_vehicle_code,
      f.type AS fleet_vehicle_type,
      f.fuel_pct AS fleet_fuel_pct,
      f.battery_pct AS fleet_battery_pct
    FROM teams t
    LEFT JOIN fleet f ON t.assigned_vehicle_id = f.id
    ORDER BY t.id
  `).all();
  res.json(rows);
});

router.patch("/:id", authRequired, roleRequired("GOVERNMENT"), (req, res) => {
  const existing = db.prepare("SELECT * FROM teams WHERE id = ?").get(req.params.id);
  if (!existing) return res.status(404).json({ error: "Not found" });
  const b = req.body || {};
  const fields = ["name", "role", "phone", "area", "status", "vehicle", "assigned_vehicle_id", "lat", "lng"];
  const sets = [];
  const vals = [];
  for (const f of fields) {
    if (Object.prototype.hasOwnProperty.call(b, f)) {
      sets.push(`${f} = ?`);
      vals.push(f === "status"
        ? pickEnum(b.status, ["Available", "En Route", "At Location", "Busy", "Off-duty"], existing.status)
        : b[f]);
    }
  }
  if (sets.length === 0) return res.json(existing);
  sets.push("updated_at = datetime('now')");
  vals.push(existing.id);
  db.prepare(`UPDATE teams SET ${sets.join(", ")} WHERE id = ?`).run(...vals);

  logAudit(req, {
    action: "UPDATE_TEAM",
    entity_type: "TEAM",
    entity_id: existing.id,
    details: { status: b.status || existing.status },
  });

  res.json(db.prepare("SELECT * FROM teams WHERE id = ?").get(existing.id));
});

router.post("/", authRequired, roleRequired("GOVERNMENT"), (req, res) => {
  const b = req.body || {};
  if (!b.name) return res.status(400).json({ error: "name required" });
  const info = db.prepare(`
    INSERT INTO teams (name, role, phone, area, status, vehicle, assigned_vehicle_id, lat, lng)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    b.name,
    b.role || null,
    b.phone || null,
    b.area || null,
    b.status || "Available",
    b.vehicle || null,
    b.assigned_vehicle_id || null,
    b.lat || null,
    b.lng || null
  );

  const created = db.prepare("SELECT * FROM teams WHERE id = ?").get(info.lastInsertRowid);

  logAudit(req, {
    action: "CREATE_TEAM",
    entity_type: "TEAM",
    entity_id: created.id,
    details: { name: created.name },
  });

  res.status(201).json(created);
});

module.exports = router;
