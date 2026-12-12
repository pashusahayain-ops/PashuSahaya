const express = require("express");
const router = express.Router();
const db = require("../db");
const { authRequired, optionalAuth, roleRequired, logAudit } = require("../middleware/auth");
const { pickEnum } = require("../utils/enums");

router.get("/", optionalAuth, (_req, res) => {
  const rows = db.prepare(`
    SELECT 
      f.*,
      u.name AS driver_full_name,
      u.phone AS driver_phone_number
    FROM fleet f
    LEFT JOIN users u ON f.driver_id = u.id
    ORDER BY f.id
  `).all();
  res.json(rows);
});

router.patch("/:id", authRequired, roleRequired("GOVERNMENT"), (req, res) => {
  const existing = db.prepare("SELECT * FROM fleet WHERE id = ? OR vehicle_id = ?").get(req.params.id, req.params.id);
  if (!existing) return res.status(404).json({ error: "Vehicle not found" });

  const b = req.body || {};
  const fields = ["type", "plate_number", "location", "driver", "driver_id", "driver_phone", "kit", "fuel_pct", "battery_pct", "lat", "lng", "status"];
  const sets = [];
  const vals = [];

  for (const f of fields) {
    if (Object.prototype.hasOwnProperty.call(b, f)) {
      sets.push(`${f} = ?`);
      vals.push(f === "status"
        ? pickEnum(b.status, ["Ready", "En Route", "At Location", "In Transit", "On Mission", "Maintenance", "Offline"], existing.status)
        : b[f]);
    }
  }

  if (sets.length === 0) return res.json(existing);

  sets.push("updated_at = datetime('now')");
  vals.push(existing.id);

  db.prepare(`UPDATE fleet SET ${sets.join(", ")} WHERE id = ?`).run(...vals);

  logAudit(req, {
    action: "UPDATE_FLEET_STATUS",
    entity_type: "FLEET",
    entity_id: existing.id,
    details: { status: b.status || existing.status },
  });

  res.json(db.prepare("SELECT * FROM fleet WHERE id = ?").get(existing.id));
});

module.exports = router;
