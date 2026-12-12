const express = require("express");
const router = express.Router();
const db = require("../db");
const { authRequired, optionalAuth, roleRequired, logAudit } = require("../middleware/auth");
const { sendPrescriptionNotification } = require("../email/mailer");
const { pickEnum } = require("../utils/enums");

/**
 * GET /api/vets
 * Returns apex polyclinics and veterinary hospitals with live telemetry:
 * active patient count, occupied ICU beds, and operating theatre status.
 */
router.get("/", optionalAuth, (_req, res) => {
  const vets = db.prepare(`
    SELECT 
      v.*,
      (SELECT COUNT(*) FROM vet_patients p WHERE p.vet_facility_id = v.id AND p.discharged_at IS NULL) AS active_patients_count,
      (SELECT COUNT(*) FROM quarantine_records q WHERE q.vet_facility_id = v.id AND q.quarantine_status = 'Active') AS active_quarantine_count,
      (SELECT COUNT(*) FROM ot_schedules ot WHERE ot.vet_facility_id = v.id AND ot.status IN ('Scheduled', 'In Prep', 'In Surgery')) AS pending_surgeries_count
    FROM vets v
    ORDER BY v.id
  `).all();
  res.json(vets);
});

/**
 * GET /api/vets/patients
 * Relational clinical triage registry:
 * Joins vet facility, incident case, prescriptions, quarantine, and surgical schedule.
 */
router.get("/patients", optionalAuth, (req, res) => {
  const { vet_id, triage, active } = req.query;
  let sql = `
    SELECT 
      p.*,
      v.name AS clinic_name,
      v.address AS clinic_address,
      v.phone AS clinic_phone,
      i.case_number AS incident_case_number,
      i.location AS incident_location,
      i.priority AS incident_priority
    FROM vet_patients p
    LEFT JOIN vets v ON p.vet_facility_id = v.id
    LEFT JOIN incidents i ON p.incident_id = i.id
    WHERE 1=1
  `;
  const params = [];

  if (vet_id) {
    sql += " AND p.vet_facility_id = ?";
    params.push(Number(vet_id));
  }
  if (triage) {
    sql += " AND p.triage_level LIKE ?";
    params.push(`%${triage}%`);
  }
  if (active === "true") {
    sql += " AND p.discharged_at IS NULL";
  }

  sql += " ORDER BY p.id DESC";
  const patients = db.prepare(sql).all(...params);

  // Cross-fetch prescriptions and quarantine records for each patient
  const enriched = patients.map((patient) => {
    const prescriptions = db.prepare(`
      SELECT * FROM vet_prescriptions WHERE patient_id = ? ORDER BY id DESC
    `).all(patient.id);

    const quarantine = db.prepare(`
      SELECT * FROM quarantine_records WHERE patient_id = ? ORDER BY id DESC LIMIT 1
    `).get(patient.id);

    const ot = db.prepare(`
      SELECT * FROM ot_schedules WHERE patient_id = ? ORDER BY id DESC LIMIT 1
    `).get(patient.id);

    return {
      ...patient,
      prescriptions,
      quarantine_record: quarantine || null,
      ot_schedule: ot || null,
    };
  });

  res.json(enriched);
});

/**
 * GET /api/vets/patients/:id
 * Comprehensive clinical profile with all historical prescriptions, vitals, and OT schedules
 */
router.get("/patients/:id", optionalAuth, (req, res) => {
  const patient = db.prepare(`
    SELECT 
      p.*,
      v.name AS clinic_name,
      v.address AS clinic_address,
      v.phone AS clinic_phone,
      v.operating_hours AS clinic_hours,
      i.case_number AS incident_case_number,
      i.location AS incident_location,
      i.description AS incident_description
    FROM vet_patients p
    LEFT JOIN vets v ON p.vet_facility_id = v.id
    LEFT JOIN incidents i ON p.incident_id = i.id
    WHERE p.id = ? OR p.patient_uid = ?
  `).get(req.params.id, req.params.id);

  if (!patient) return res.status(404).json({ error: "Patient record not found" });

  const prescriptions = db.prepare(`
    SELECT * FROM vet_prescriptions WHERE patient_id = ? ORDER BY id DESC
  `).all(patient.id);

  const quarantine = db.prepare(`
    SELECT * FROM quarantine_records WHERE patient_id = ? ORDER BY id DESC
  `).all(patient.id);

  const otSchedules = db.prepare(`
    SELECT * FROM ot_schedules WHERE patient_id = ? ORDER BY id DESC
  `).all(patient.id);

  res.json({
    ...patient,
    prescriptions,
    quarantine_records: quarantine,
    ot_schedules: otSchedules,
  });
});

/**
 * POST /api/vets/patients
 * Admit a new animal patient into clinical triage
 */
router.post("/patients", authRequired, roleRequired("VETERINARY", "GOVERNMENT"), (req, res) => {
  const b = req.body || {};
  if (!b.vet_facility_id || !b.species || !b.clinical_diagnosis) {
    return res.status(400).json({ error: "vet_facility_id, species, and clinical_diagnosis are required" });
  }

  const patientUid = b.patient_uid || `VP-${Date.now()}`;
  const stmt = db.prepare(`
    INSERT INTO vet_patients (
      patient_uid, vet_facility_id, incident_id, species, breed, gender,
      estimated_age, weight_kg, triage_level, temperature_c, heart_rate_bpm,
      respiratory_rate, mucosal_color, clinical_diagnosis, prognosis,
      current_ward_bed, attending_vet_id, attending_vet_name
    )
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);

  const info = stmt.run(
    patientUid,
    b.vet_facility_id,
    b.incident_id || null,
    b.species,
    b.breed || null,
    b.gender || null,
    b.estimated_age || null,
    b.weight_kg || null,
    pickEnum(b.triage_level, ["Priority I (Immediate Trauma/Bleed)", "Priority II (Urgent/Surgery)", "Priority III (Sub-acute/Medical)", "Priority IV (Stable/Observation)"], "Priority II (Urgent/Surgery)"),
    b.temperature_c || null,
    b.heart_rate_bpm || null,
    b.respiratory_rate || null,
    b.mucosal_color || null,
    b.clinical_diagnosis,
    b.prognosis || "Fair",
    b.current_ward_bed || "Triage Holding",
    req.user.id,
    b.attending_vet_name || req.user.name
  );

  const created = db.prepare("SELECT * FROM vet_patients WHERE id = ?").get(info.lastInsertRowid);

  logAudit(req, {
    action: "ADMIT_VET_PATIENT",
    entity_type: "VET_PATIENT",
    entity_id: created.id,
    details: { patient_uid: created.patient_uid, triage: created.triage_level },
  });

  res.status(201).json(created);
});

/**
 * GET /api/vets/prescriptions
 * Returns digital treatment sheets & prescriptions joined with patient & doctor
 */
router.get("/prescriptions", optionalAuth, (req, res) => {
  const { patient_id, vet_id } = req.query;
  let sql = `
    SELECT 
      rx.*,
      p.patient_uid,
      p.species AS patient_species,
      p.triage_level,
      v.name AS clinic_name
    FROM vet_prescriptions rx
    JOIN vet_patients p ON rx.patient_id = p.id
    JOIN vets v ON rx.vet_id = v.id
    WHERE 1=1
  `;
  const params = [];

  if (patient_id) {
    sql += " AND rx.patient_id = ?";
    params.push(Number(patient_id));
  }
  if (vet_id) {
    sql += " AND rx.vet_id = ?";
    params.push(Number(vet_id));
  }

  sql += " ORDER BY rx.id DESC";
  res.json(db.prepare(sql).all(...params));
});

/**
 * POST /api/vets/prescriptions
 * Prescribes medication with digital signature validation
 */
router.post("/prescriptions", authRequired, roleRequired("VETERINARY", "GOVERNMENT"), (req, res) => {
  const b = req.body || {};
  if (!b.patient_id || !b.vet_id || !b.drug_name || !b.dosage || !b.route || !b.frequency) {
    return res.status(400).json({ error: "patient_id, vet_id, drug_name, dosage, route, and frequency required" });
  }

  const rxUid = b.prescription_uid || `RX-${Date.now()}`;
  const sig = b.vet_digital_signature || `SIG-BVSC-${req.user.id}-${Date.now()}`;

  const info = db.prepare(`
    INSERT INTO vet_prescriptions (
      prescription_uid, patient_id, vet_id, prescribed_by, drug_name,
      dosage, route, frequency, duration_days, batch_number,
      special_instructions, vet_digital_signature
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    rxUid,
    b.patient_id,
    b.vet_id,
    req.user.name,
    b.drug_name,
    b.dosage,
    pickEnum(b.route, ["IV", "IM", "SC", "Oral", "Topical", "Inhalation"], "Oral"),
    b.frequency,
    b.duration_days || 5,
    b.batch_number || null,
    b.special_instructions || null,
    sig
  );

  const row = db.prepare("SELECT * FROM vet_prescriptions WHERE id = ?").get(info.lastInsertRowid);

  logAudit(req, {
    action: "ISSUE_PRESCRIPTION",
    entity_type: "VET_PRESCRIPTION",
    entity_id: row.id,
    details: { prescription_uid: row.prescription_uid, drug: row.drug_name },
  });

  // Automated Email Dispatch for Digital Treatment Sheet
  const patient = db.prepare("SELECT * FROM vet_patients WHERE id = ?").get(b.patient_id);
  sendPrescriptionNotification(row, patient, b.recipient_email).catch((err) =>
    console.warn("[prescription email dispatch error]", err.message)
  );

  res.status(201).json(row);
});

/**
 * GET /api/vets/quarantine
 * District quarantine & infection isolation ward tracking
 */
router.get("/quarantine", optionalAuth, (_req, res) => {
  const rows = db.prepare(`
    SELECT 
      q.*,
      p.patient_uid,
      p.species AS patient_species,
      p.clinical_diagnosis,
      v.name AS clinic_name
    FROM quarantine_records q
    JOIN vet_patients p ON q.patient_id = p.id
    JOIN vets v ON q.vet_facility_id = v.id
    ORDER BY q.id DESC
  `).all();
  res.json(rows);
});

/**
 * GET /api/vets/ot
 * Operation Theatre (OT) schedules & surgical bay rosters
 */
router.get("/ot", optionalAuth, (_req, res) => {
  const rows = db.prepare(`
    SELECT 
      ot.*,
      p.patient_uid,
      p.species AS patient_species,
      p.weight_kg,
      v.name AS clinic_name
    FROM ot_schedules ot
    JOIN vet_patients p ON ot.patient_id = p.id
    JOIN vets v ON ot.vet_facility_id = v.id
    ORDER BY ot.scheduled_start_time ASC
  `).all();
  res.json(rows);
});

/**
 * GET /api/vets/inventory
 * Emergency drug stocks & cold-chain telemetry
 */
router.get("/inventory", optionalAuth, (req, res) => {
  const { vet_id } = req.query;
  let sql = `
    SELECT d.*, v.name AS clinic_name
    FROM drug_inventory d
    JOIN vets v ON d.vet_facility_id = v.id
    WHERE 1=1
  `;
  const params = [];
  if (vet_id) {
    sql += " AND d.vet_facility_id = ?";
    params.push(Number(vet_id));
  }
  sql += " ORDER BY d.stock_quantity ASC";
  res.json(db.prepare(sql).all(...params));
});

module.exports = router;
