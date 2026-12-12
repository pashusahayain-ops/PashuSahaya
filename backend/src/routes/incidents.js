const express = require("express");
const router = express.Router();
const db = require("../db");
const { authRequired, optionalAuth, roleRequired, logAudit } = require("../middleware/auth");
const { sendIncidentAlert, sendCitizenConfirmation } = require("../email/mailer");

/**
 * GET /api/incidents
 * Relational join across:
 * - teams (assigned emergency squad)
 * - fleet (assigned GPS ambulance)
 * - vets (destination apex polyclinic)
 * - shelters (destination municipal stall)
 * - rescues (active field rescue mission)
 *
 * Supports mobile vs desktop filtering:
 * ?platform=mobile OR ?platform=desktop
 */
router.get("/", optionalAuth, (req, res) => {
  const { priority, status, species, platform, q, limit = 100, offset = 0 } = req.query;
  const safeInt = (value, fallback, min, max) => {
    const number = Number(value);
    return Number.isInteger(number) && number >= min && number <= max ? number : fallback;
  };
  const parsedLimit = safeInt(limit, 100, 1, 500);
  const parsedOffset = safeInt(offset, 0, 0, 1000000);

  let sql = `
    SELECT 
      i.*,
      t.name AS assigned_team_name,
      t.role AS assigned_team_role,
      t.phone AS assigned_team_phone,
      f.vehicle_id AS fleet_vehicle_code,
      f.type AS fleet_vehicle_type,
      f.driver AS fleet_driver_name,
      f.fuel_pct AS fleet_fuel_pct,
      v.name AS target_vet_name,
      v.phone AS target_vet_phone,
      v.facility_type AS target_vet_type,
      s.name AS target_shelter_name,
      s.shelter_type AS target_shelter_type,
      r.id AS rescue_mission_id,
      r.rescue_number,
      r.stage AS rescue_stage,
      r.status AS rescue_status,
      r.elapsed AS rescue_elapsed
    FROM incidents i
    LEFT JOIN teams t ON i.assigned_team_id = t.id
    LEFT JOIN fleet f ON i.assigned_vehicle_id = f.id
    LEFT JOIN vets v ON i.target_vet_id = v.id
    LEFT JOIN shelters s ON i.target_shelter_id = s.id
    LEFT JOIN rescues r ON r.incident_id = i.id
    WHERE 1=1
  `;
  const params = [];

  if (platform) {
    sql += " AND i.client_platform = ?";
    params.push(platform.toLowerCase());
  }
  if (priority) {
    sql += " AND i.priority = ?";
    params.push(priority);
  }
  if (status) {
    sql += " AND i.status = ?";
    params.push(status);
  }
  if (species) {
    sql += " AND (i.species_type = ? OR i.species LIKE ?)";
    params.push(species, `%${species}%`);
  }
  if (q) {
    sql += " AND (i.case_number LIKE ? OR i.location LIKE ? OR i.species LIKE ? OR i.description LIKE ?)";
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }

  sql += " ORDER BY i.id DESC LIMIT ? OFFSET ?";
  params.push(parsedLimit, parsedOffset);

  const rows = db.prepare(sql).all(...params);

  // Platform separated statistics summary
  const platformCounts = db.prepare(`
    SELECT client_platform, COUNT(*) AS count
    FROM incidents
    GROUP BY client_platform
  `).all();

  const total = db.prepare("SELECT COUNT(*) AS c FROM incidents").get().c;

  res.json({
    data: rows,
    total,
    platform_breakdown: platformCounts.reduce((acc, row) => {
      acc[row.client_platform] = row.count;
      return acc;
    }, { mobile: 0, desktop: 0 }),
  });
});

/**
 * GET /api/incidents/:id
 * Returns complete relational view of the incident:
 * Incident + Team + Fleet + Vet Poly-clinic + Shelter + Rescue Mission + Vet Patient record
 */
router.get("/:id", optionalAuth, (req, res) => {
  const incidentSql = `
    SELECT 
      i.*,
      t.name AS assigned_team_name,
      t.role AS assigned_team_role,
      t.phone AS assigned_team_phone,
      f.vehicle_id AS fleet_vehicle_code,
      f.type AS fleet_vehicle_type,
      f.driver AS fleet_driver_name,
      f.lat AS fleet_lat,
      f.lng AS fleet_lng,
      f.fuel_pct AS fleet_fuel_pct,
      v.name AS target_vet_name,
      v.phone AS target_vet_phone,
      v.address AS target_vet_address,
      v.operating_hours AS target_vet_hours,
      s.name AS target_shelter_name,
      s.shelter_type AS target_shelter_type,
      s.slots AS target_shelter_slots
    FROM incidents i
    LEFT JOIN teams t ON i.assigned_team_id = t.id
    LEFT JOIN fleet f ON i.assigned_vehicle_id = f.id
    LEFT JOIN vets v ON i.target_vet_id = v.id
    LEFT JOIN shelters s ON i.target_shelter_id = s.id
    WHERE i.id = ? OR i.case_number = ?
  `;

  const incident = db.prepare(incidentSql).get(req.params.id, req.params.id);
  if (!incident) return res.status(404).json({ error: "Incident not found" });

  // Cross-fetch connected rescues
  const rescue = db.prepare(`
    SELECT * FROM rescues WHERE incident_id = ? OR linked_case = ?
  `).get(incident.id, incident.case_number);

  // Cross-fetch connected clinical patient admission if any
  const patient = db.prepare(`
    SELECT p.*, v.name AS clinic_name
    FROM vet_patients p
    LEFT JOIN vets v ON p.vet_facility_id = v.id
    WHERE p.incident_id = ?
  `).get(incident.id);

  // Cross-fetch statutory PCA enforcement if any
  const enforcement = db.prepare(`
    SELECT * FROM pca_enforcement WHERE incident_id = ?
  `).get(incident.id);

  res.json({
    ...incident,
    rescue: rescue || null,
    patient_admission: patient || null,
    pca_enforcement: enforcement || null,
  });
});

/**
 * POST /api/incidents
 * Creates a new incident with platform tracking (mobile vs desktop),
 * auto-links teams/fleet/vets if specified, and records audit trail.
 */
router.post("/", authRequired, (req, res) => {
  const b = req.body || {};
  if (!b.species || !b.location) {
    return res.status(400).json({ error: "species and location required" });
  }

  const caseNumber = b.case_number || `PS-${Date.now()}`;
  const platform = (b.client_platform === "mobile" || b.client_platform === "desktop")
    ? b.client_platform
    : (req.clientPlatform || "desktop");

  const stmt = db.prepare(`
    INSERT INTO incidents (
      case_number, user_id, priority, species, species_type, location, landmark, pin_code,
      geo, lat, lng, description, assigned, assigned_team_id, assigned_vehicle_id,
      eta, eta_minutes, status, hospital, target_vet_id, shelter_stall, target_shelter_id,
      reporter, reporter_phone, client_platform, photo_url, stage
    )
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);

  const info = stmt.run(
    caseNumber,
    req.user?.id || null,
    b.priority || "Medium",
    b.species,
    b.species_type || null,
    b.location,
    b.landmark || null,
    b.pin_code || null,
    b.geo || null,
    b.lat || null,
    b.lng || null,
    b.description || null,
    b.assigned || null,
    b.assigned_team_id || null,
    b.assigned_vehicle_id || null,
    b.eta || null,
    b.eta_minutes || null,
    b.status || "New",
    b.hospital || null,
    b.target_vet_id || null,
    b.shelter_stall || null,
    b.target_shelter_id || null,
    b.reporter || req.user.name,
    b.reporter_phone || b.phone || null,
    platform,
    b.photo_url || null,
    b.stage || 1
  );

  const row = db.prepare("SELECT * FROM incidents WHERE id = ?").get(info.lastInsertRowid);

  logAudit(req, {
    action: "CREATE_INCIDENT",
    entity_type: "INCIDENT",
    entity_id: row.id,
    details: { case_number: row.case_number, platform, species: row.species },
  });

  // Automated Email Dispatch from Pashusahaya.in@gmail.com
  sendIncidentAlert(row).catch((err) => console.warn("[email dispatch alert error]", err.message));
  const reporterEmail = b.reporter_email || b.email || req.user?.email;
  if (reporterEmail) {
    sendCitizenConfirmation(row, reporterEmail).catch((err) => console.warn("[citizen email confirm error]", err.message));
  }

  res.status(201).json(row);
});

/**
 * PATCH /api/incidents/:id
 * Secure parameterized update of incident fields + audit logging
 */
router.patch("/:id", authRequired, roleRequired("GOVERNMENT", "NGO", "VETERINARY"), (req, res) => {
  const existing = db.prepare("SELECT * FROM incidents WHERE id = ? OR case_number = ?").get(req.params.id, req.params.id);
  if (!existing) return res.status(404).json({ error: "Incident not found" });

  const b = req.body || {};
  const allowed = [
    "priority", "species", "species_type", "location", "landmark", "pin_code",
    "geo", "lat", "lng", "description", "assigned", "assigned_team_id",
    "assigned_vehicle_id", "eta", "eta_minutes", "status", "hospital",
    "target_vet_id", "shelter_stall", "target_shelter_id", "reporter",
    "reporter_phone", "client_platform", "photo_url", "stage",
  ];

  const sets = [];
  const vals = [];

  for (const f of allowed) {
    if (Object.prototype.hasOwnProperty.call(b, f)) {
      sets.push(`${f} = ?`);
      vals.push(b[f]);
    }
  }

  if (sets.length === 0) return res.json(existing);

  sets.push("updated_at = datetime('now')");
  vals.push(existing.id);

  db.prepare(`UPDATE incidents SET ${sets.join(", ")} WHERE id = ?`).run(...vals);

  const updated = db.prepare("SELECT * FROM incidents WHERE id = ?").get(existing.id);

  logAudit(req, {
    action: "UPDATE_INCIDENT",
    entity_type: "INCIDENT",
    entity_id: existing.id,
    details: { updated_fields: Object.keys(b), status: updated.status },
  });

  res.json(updated);
});

/**
 * DELETE /api/incidents/:id
 * Deletes incident safely and logs audit
 */
router.delete("/:id", authRequired, roleRequired("GOVERNMENT"), (req, res) => {
  const existing = db.prepare("SELECT * FROM incidents WHERE id = ? OR case_number = ?").get(req.params.id, req.params.id);
  if (!existing) return res.status(404).json({ error: "Incident not found" });

  db.prepare("DELETE FROM incidents WHERE id = ?").run(existing.id);

  logAudit(req, {
    action: "DELETE_INCIDENT",
    entity_type: "INCIDENT",
    entity_id: existing.id,
    details: { case_number: existing.case_number },
  });

  res.json({ deleted: true, id: existing.id });
});

module.exports = router;
