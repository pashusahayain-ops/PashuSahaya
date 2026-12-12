const express = require("express");
const router = express.Router();
const db = require("../db");
const { authRequired, optionalAuth, roleRequired, logAudit } = require("../middleware/auth");
const { pickEnum } = require("../utils/enums");

/**
 * GET /api/shelters
 * Returns shelters with live capacity calculations and quarantine counts
 */
router.get("/", optionalAuth, (_req, res) => {
  const shelters = db.prepare(`
    SELECT 
      s.*,
      (SELECT COUNT(*) FROM shelter_intake_records r WHERE r.shelter_id = s.id AND r.disposition = 'In Care') AS current_intake_count,
      (SELECT COUNT(*) FROM shelter_intake_records r WHERE r.shelter_id = s.id AND r.disposition = 'Quarantined') AS current_quarantine_count
    FROM shelters s
    ORDER BY s.id
  `).all();
  res.json(shelters);
});

/**
 * GET /api/shelters/:id/intake
 * Intake admissions roster joined with originating incident and rescue
 */
router.get("/:id/intake", optionalAuth, (req, res) => {
  const records = db.prepare(`
    SELECT 
      r.*,
      i.case_number AS incident_case_number,
      i.location AS incident_location,
      res.rescue_number
    FROM shelter_intake_records r
    LEFT JOIN incidents i ON r.incident_id = i.id
    LEFT JOIN rescues res ON r.rescue_id = res.id
    WHERE r.shelter_id = ?
    ORDER BY r.id DESC
  `).all(req.params.id);
  res.json(records);
});

/**
 * POST /api/shelters/:id/intake
 * Logs animal intake into shelter stall
 */
router.post("/:id/intake", authRequired, roleRequired("GOVERNMENT", "NGO", "VETERINARY"), (req, res) => {
  const b = req.body || {};
  if (!b.animal_species || !b.stall_identifier || !b.health_status_on_intake) {
    return res.status(400).json({ error: "animal_species, stall_identifier, and health_status_on_intake required" });
  }

  const intakeNo = b.intake_number || `IN-${Date.now()}`;
  const info = db.prepare(`
    INSERT INTO shelter_intake_records (
      intake_number, shelter_id, incident_id, rescue_id,
      animal_species, stall_identifier, health_status_on_intake, disposition, notes
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    intakeNo,
    req.params.id,
    b.incident_id || null,
    b.rescue_id || null,
    b.animal_species,
    b.stall_identifier,
    b.health_status_on_intake,
    pickEnum(b.disposition, ["In Care", "Quarantined", "Adopted", "Reunited", "Transferred to Vet ICU", "Deceased"], "In Care"),
    b.notes || null
  );

  const row = db.prepare("SELECT * FROM shelter_intake_records WHERE id = ?").get(info.lastInsertRowid);

  logAudit(req, {
    action: "ADMIT_SHELTER_ANIMAL",
    entity_type: "SHELTER_INTAKE",
    entity_id: row.id,
    details: { stall: row.stall_identifier, species: row.animal_species },
  });

  res.status(201).json(row);
});

module.exports = router;
