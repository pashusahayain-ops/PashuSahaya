const express = require("express");
const router = express.Router();
const db = require("../db");
const { authRequired, logAudit } = require("../middleware/auth");

/**
 * GET /api/citizen/my-cases
 * Real-time tracking of cases reported by the logged-in citizen
 * with joined emergency squad, ambulance, and hospital info
 */
router.get("/my-cases", authRequired, (req, res) => {
  const sql = `
    SELECT 
      i.*,
      t.name AS assigned_team_name,
      t.role AS assigned_team_role,
      t.phone AS assigned_team_phone,
      f.vehicle_id AS fleet_vehicle_code,
      f.driver AS fleet_driver,
      v.name AS target_vet_name,
      v.address AS target_vet_address,
      s.name AS target_shelter_name,
      r.stage AS rescue_stage,
      r.status AS rescue_status,
      r.elapsed AS rescue_elapsed
    FROM incidents i
    LEFT JOIN teams t ON i.assigned_team_id = t.id
    LEFT JOIN fleet f ON i.assigned_vehicle_id = f.id
    LEFT JOIN vets v ON i.target_vet_id = v.id
    LEFT JOIN shelters s ON i.target_shelter_id = s.id
    LEFT JOIN rescues r ON r.incident_id = i.id
    WHERE i.user_id = ? OR i.reporter = ? OR i.reporter = ?
    ORDER BY i.id DESC
  `;

  const rows = db.prepare(sql).all(req.user.id, req.user.name, req.user.username);
  res.json(rows);
});

/**
 * GET /api/citizen/livestock-logs
 * Livestock health telemetry logs submitted by the citizen
 * Filterable by platform (mobile vs desktop)
 */
router.get("/livestock-logs", authRequired, (req, res) => {
  const { platform } = req.query;
  let sql = "SELECT * FROM citizen_livestock_health_logs WHERE user_id = ?";
  const params = [req.user.id];

  if (platform) {
    sql += " AND client_platform = ?";
    params.push(platform.toLowerCase());
  }

  sql += " ORDER BY id DESC";
  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

/**
 * POST /api/citizen/livestock-logs
 * Logs daily livestock telemetry (milk yield, temperature, symptoms)
 * Tracks mobile vs desktop platform source securely
 */
router.post("/livestock-logs", authRequired, (req, res) => {
  const b = req.body || {};
  if (!b.animal_tag || !b.species || !b.symptoms) {
    return res.status(400).json({ error: "animal_tag, species, and symptoms required" });
  }

  const platform = (b.client_platform === "mobile" || b.client_platform === "desktop")
    ? b.client_platform
    : (req.clientPlatform || "mobile");

  const info = db.prepare(`
    INSERT INTO citizen_livestock_health_logs (
      user_id, animal_tag, species, breed, age, symptoms,
      milk_yield_liters, temperature_f, deworming_date, vaccination_status, client_platform
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id,
    b.animal_tag,
    b.species,
    b.breed || null,
    b.age || null,
    b.symptoms,
    b.milk_yield_liters || null,
    b.temperature_f || null,
    b.deworming_date || null,
    b.vaccination_status || "Up to Date",
    platform
  );

  const row = db.prepare("SELECT * FROM citizen_livestock_health_logs WHERE id = ?").get(info.lastInsertRowid);

  logAudit(req, {
    action: "LOG_LIVESTOCK_HEALTH",
    entity_type: "LIVESTOCK_LOG",
    entity_id: row.id,
    details: { tag: row.animal_tag, platform },
  });

  res.status(201).json(row);
});

module.exports = router;
