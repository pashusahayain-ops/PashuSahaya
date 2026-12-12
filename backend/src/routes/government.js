const express = require("express");
const router = express.Router();
const db = require("../db");
const { authRequired, optionalAuth, roleRequired, logAudit } = require("../middleware/auth");
const { pickEnum } = require("../utils/enums");

/**
 * GET /api/government/surveillance
 * State disease surveillance grid:
 * Tracks Zoonotic & livestock pathogens (FMD, Anthrax, Rabies, Parvo, Bird Flu)
 */
router.get("/surveillance", optionalAuth, (req, res) => {
  const { district, risk } = req.query;
  let sql = "SELECT * FROM disease_surveillance WHERE 1=1";
  const params = [];

  if (district) {
    sql += " AND district LIKE ?";
    params.push(`%${district}%`);
  }
  if (risk) {
    sql += " AND risk_level = ?";
    params.push(risk.toUpperCase());
  }

  sql += " ORDER BY CASE risk_level WHEN 'CRITICAL' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END, id ASC";
  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

/**
 * POST /api/government/surveillance
 * Add or update disease outbreak containment telemetry
 */
router.post("/surveillance", authRequired, roleRequired("GOVERNMENT"), (req, res) => {
  const b = req.body || {};
  if (!b.disease_name || !b.district || !b.risk_level) {
    return res.status(400).json({ error: "disease_name, district, and risk_level required" });
  }

  const code = b.outbreak_code || `EPI-${b.district.substring(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`;
  const info = db.prepare(`
    INSERT INTO disease_surveillance (
      outbreak_code, disease_name, district, risk_level, confirmed_cases,
      mortality_count, quarantine_zone_active, ring_vaccination_target, ring_vaccination_completed
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    code,
    b.disease_name,
    b.district,
    pickEnum(b.risk_level, ["CRITICAL", "HIGH", "MEDIUM", "LOW", "CONTAINED"], "MEDIUM"),
    b.confirmed_cases || 0,
    b.mortality_count || 0,
    b.quarantine_zone_active !== undefined ? (b.quarantine_zone_active ? 1 : 0) : 1,
    b.ring_vaccination_target || 1000,
    b.ring_vaccination_completed || 0
  );

  const row = db.prepare("SELECT * FROM disease_surveillance WHERE id = ?").get(info.lastInsertRowid);

  logAudit(req, {
    action: "CREATE_SURVEILLANCE_ENTRY",
    entity_type: "DISEASE_SURVEILLANCE",
    entity_id: row.id,
    details: { outbreak_code: row.outbreak_code, disease: row.disease_name, district: row.district },
  });

  res.status(201).json(row);
});

/**
 * GET /api/government/enforcement
 * PCA 1960 Statutory Cruelty Enforcement:
 * Joins incident case and custody shelter / gaushala
 */
router.get("/enforcement", optionalAuth, (req, res) => {
  const { status, district } = req.query;
  let sql = `
    SELECT 
      pca.*,
      i.case_number AS incident_case_number,
      i.location AS incident_location,
      i.species AS incident_species,
      s.name AS custody_facility_name,
      s.address AS custody_facility_address
    FROM pca_enforcement pca
    LEFT JOIN incidents i ON pca.incident_id = i.id
    LEFT JOIN shelters s ON pca.custody_facility_id = s.id
    WHERE 1=1
  `;
  const params = [];

  if (status) {
    sql += " AND pca.prosecution_status = ?";
    params.push(status);
  }
  if (district) {
    sql += " AND pca.district LIKE ?";
    params.push(`%${district}%`);
  }

  sql += " ORDER BY pca.id DESC";
  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

/**
 * POST /api/government/enforcement
 * File a statutory FIR / PCA enforcement inspection report
 */
router.post("/enforcement", authRequired, roleRequired("GOVERNMENT"), (req, res) => {
  const b = req.body || {};
  if (!b.district || !b.violation_clause || !b.accused_party) {
    return res.status(400).json({ error: "district, violation_clause, and accused_party required" });
  }

  const caseFile = b.case_file_number || `PCA-${Date.now().toString().slice(-6)}`;
  const info = db.prepare(`
    INSERT INTO pca_enforcement (
      case_file_number, incident_id, district, violation_clause, accused_party,
      investigating_officer, police_station, fir_number, animals_seized_count,
      custody_facility_id, prosecution_status, hearing_date
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    caseFile,
    b.incident_id || null,
    b.district,
    b.violation_clause,
    b.accused_party,
    b.investigating_officer || req.user.name,
    b.police_station || null,
    b.fir_number || null,
    b.animals_seized_count || 0,
    b.custody_facility_id || null,
    pickEnum(b.prosecution_status, ["Investigation Active", "Charge-sheet Filed", "Seized in Gaushala", "Compounded with Fine", "Convicted", "Disposed"], "Investigation Active"),
    b.hearing_date || null
  );

  const row = db.prepare("SELECT * FROM pca_enforcement WHERE id = ?").get(info.lastInsertRowid);

  logAudit(req, {
    action: "FILE_PCA_ENFORCEMENT",
    entity_type: "PCA_ENFORCEMENT",
    entity_id: row.id,
    details: { case_file: row.case_file_number, accused: row.accused_party },
  });

  res.status(201).json(row);
});

/**
 * GET /api/government/municipal-stats
 * Monthly cross-ward aggregates (ABC, Anti-rabies, MVD response)
 */
router.get("/municipal-stats", optionalAuth, (req, res) => {
  const { district } = req.query;
  let sql = "SELECT * FROM municipal_statistics WHERE 1=1";
  const params = [];
  if (district) {
    sql += " AND district LIKE ?";
    params.push(`%${district}%`);
  }
  sql += " ORDER BY id ASC";
  res.json(db.prepare(sql).all(...params));
});

/**
 * GET /api/government/audit-logs
 * Security audit review separated by mobile and desktop clients
 */
router.get("/audit-logs", authRequired, roleRequired("GOVERNMENT"), (req, res) => {
  const { platform, limit = 50 } = req.query;
  let sql = "SELECT * FROM audit_logs WHERE 1=1";
  const params = [];

  if (platform) {
    sql += " AND platform = ?";
    params.push(platform.toLowerCase());
  }

  sql += " ORDER BY id DESC LIMIT ?";
  params.push(Number(limit));

  res.json(db.prepare(sql).all(...params));
});

module.exports = router;
