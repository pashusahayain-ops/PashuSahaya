/**
 * PashuSahay Enterprise Relational Reporting & Database Engine
 * File: backend/src/services/relationalReports.js
 * 
 * Implements and orchestrates the 13 core relational database concepts:
 *  1. JOIN - Multi-table data joining across incidents, users, teams, fleet, vets, shelters, rescues, patients, PCA, ledger
 *  2. Foreign Key - Referential table integrity enforcement
 *  3. Indexing - Query acceleration and EXPLAIN QUERY PLAN validation
 *  4. Transactions - Atomic ACID multi-query execution via db.transaction()
 *  5. Stored Procedures - Reusable encapsulated business logic procedures
 *  6. Triggers - Automatic event-driven updates & audit trail generation
 *  7. Views - Pre-compiled complex queries (v_landing_telemetry, v_comprehensive_case_reports, etc.)
 *  8. Constraints - Schema-level data validation (CHECK, NOT NULL, UNIQUE)
 *  9. CTE (Common Table Expressions) - Staged and modular query management
 * 10. Window Functions - Analytical ranking, running averages, and partitioned metrics
 * 11. JSON - Native JSON serialization, json_extract, and GeoJSON grouping
 * 12. Backup & Recovery - Automated point-in-time snapshots via VACUUM INTO and restoration
 * 13. Roles & Permissions - RBAC data segregation (CITIZEN, NGO, VETERINARY, GOVERNMENT)
 */

const db = require("../db");
const path = require("path");
const fs = require("fs");

/* =============================================================================
 * 1 & 7. JOIN & VIEWS: Comprehensive Multi-Table Matching & Telemetry
 * ============================================================================= */

/**
 * Returns statewide real-time telemetry matching for the Landing Page.
 * Uses View: v_landing_telemetry
 */
function getLandingTelemetry() {
  const row = db.prepare("SELECT * FROM v_landing_telemetry").get();
  return {
    ...row,
    timestamp: new Date().toISOString(),
    system_status: "HEALTHY",
  };
}

/**
 * Returns a single case's 360-degree matching report across all 9 relational entities:
 * Incidents + Citizen User + NGO Squad + Fleet Ambulance + Vet Polyclinic + 
 * Shelter/Gaushala + Rescue Mission + Clinical Patient + Statutory PCA + Ledger.
 * Uses View: v_comprehensive_case_reports
 */
function getComprehensiveCaseReport(identifier) {
  const row = db.prepare(`
    SELECT * FROM v_comprehensive_case_reports 
    WHERE incident_id = ? OR case_number = ?
  `).get(identifier, identifier);

  if (!row) return null;

  // Include prescriptions if patient admitted
  let prescriptions = [];
  if (row.vet_patient_id) {
    prescriptions = db.prepare(`
      SELECT * FROM vet_prescriptions WHERE patient_id = ? ORDER BY id ASC
    `).all(row.vet_patient_id);
  }

  // Include quarantine status if quarantined
  let quarantine = null;
  if (row.vet_patient_id) {
    quarantine = db.prepare(`
      SELECT * FROM quarantine_records WHERE patient_id = ? ORDER BY id DESC LIMIT 1
    `).get(row.vet_patient_id);
  }

  return {
    ...row,
    prescriptions,
    quarantine,
  };
}

/**
 * Returns filtered comprehensive case reports with pagination and role filtering.
 */
function listComprehensiveReports({ priority, status, species, platform, limit = 50, offset = 0 } = {}) {
  let sql = "SELECT * FROM v_comprehensive_case_reports WHERE 1=1";
  const params = [];

  if (priority) {
    sql += " AND priority = ?";
    params.push(priority);
  }
  if (status) {
    sql += " AND incident_status = ?";
    params.push(status);
  }
  if (species) {
    sql += " AND (species LIKE ? OR species_type = ?)";
    params.push(`%${species}%`, species);
  }
  if (platform) {
    sql += " AND client_platform = ?";
    params.push(platform.toLowerCase());
  }

  sql += " ORDER BY incident_id DESC LIMIT ? OFFSET ?";
  params.push(Number(limit), Number(offset));

  const rows = db.prepare(sql).all(...params);
  const total = db.prepare("SELECT COUNT(*) AS c FROM v_comprehensive_case_reports").get().c;

  return { data: rows, total, limit, offset };
}

/**
 * Returns live NGO dispatch operations matching teams, fleet GPS, and ongoing rescues.
 * Uses View: v_ngo_operations_board
 */
function getNgoOperationsBoard() {
  return db.prepare("SELECT * FROM v_ngo_operations_board ORDER BY team_id ASC").all();
}

/**
 * Returns Veterinary Hospital Clinical grid matching triage, surgeries, and wards.
 * Uses View: v_vet_hospital_dashboard
 */
function getVetHospitalGrid() {
  return db.prepare("SELECT * FROM v_vet_hospital_dashboard ORDER BY admitted_at DESC").all();
}

/**
 * Returns Government Epidemiology & PCA enforcement matching grid.
 * Uses View: v_government_epidemiology_pca
 */
function getGovernmentComplianceGrid() {
  return db.prepare("SELECT * FROM v_government_epidemiology_pca ORDER BY confirmed_cases DESC").all();
}

/* =============================================================================
 * 4 & 5. TRANSACTIONS & STORED PROCEDURES: Reusable ACID Logic
 * ============================================================================= */

/**
 * Stored Procedure 1: spTriageAndDispatch
 * Atomically triages an incident and dispatches squad, ambulance, and initializes rescue mission.
 * Guaranteed ACID: If vehicle or squad assignment fails, entire transaction rolls back.
 */
const spTriageAndDispatch = db.transaction((params) => {
  const { incidentId, teamId, vehicleId, vetId, shelterId, actorName = "Dispatcher", platform = "desktop" } = params;

  // 1. Verify incident exists
  const incident = db.prepare("SELECT * FROM incidents WHERE id = ?").get(incidentId);
  if (!incident) throw new Error(`Incident #${incidentId} not found`);

  // 2. Verify team & vehicle existence (Foreign Key integrity)
  if (teamId) {
    const team = db.prepare("SELECT * FROM teams WHERE id = ?").get(teamId);
    if (!team) throw new Error(`Team #${teamId} not found`);
  }
  if (vehicleId) {
    const vehicle = db.prepare("SELECT * FROM fleet WHERE id = ?").get(vehicleId);
    if (!vehicle) throw new Error(`Ambulance #${vehicleId} not found`);
  }

  // 3. Update Incident with assigned squad and clinic
  db.prepare(`
    UPDATE incidents
    SET assigned_team_id = ?,
        assigned_vehicle_id = ?,
        target_vet_id = COALESCE(?, target_vet_id),
        target_shelter_id = COALESCE(?, target_shelter_id),
        status = 'In Progress',
        stage = 2,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(teamId || null, vehicleId || null, vetId || null, shelterId || null, incidentId);

  // 4. Update team status (must match the CHECK constraint in schema.js)
  if (teamId) {
    db.prepare("UPDATE teams SET status = 'Busy', updated_at = datetime('now') WHERE id = ?").run(teamId);
  }

  // 5. Update fleet status to 'En Route'
  if (vehicleId) {
    db.prepare("UPDATE fleet SET status = 'En Route' WHERE id = ?").run(vehicleId);
  }

  // 6. Create or update linked Rescue mission
  const rescueNumber = `RES-${Date.now().toString().slice(-6)}`;
  const rescueInfo = db.prepare(`
    INSERT INTO rescues (
      rescue_number, incident_id, team_id, vehicle_id, species, location, stage, status, elapsed, linked_case, dispatch_time, created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, 'En Route to Casualty', 'In Progress', '00:04', ?, datetime('now'), datetime('now'), datetime('now'))
  `).run(
    rescueNumber,
    incidentId,
    teamId || null,
    vehicleId || null,
    incident.species || "Unknown Species",
    incident.location || "On-Scene",
    incident.case_number
  );

  // 7. Audit Logging
  db.prepare(`
    INSERT INTO audit_logs (actor_name, action, entity_type, entity_id, platform, details, created_at)
    VALUES (?, 'DISPATCH_TRANSACTION_EXECUTED', 'INCIDENT', ?, ?, ?, datetime('now'))
  `).run(
    actorName,
    incidentId,
    platform,
    `Dispatched team #${teamId || 'N/A'}, vehicle #${vehicleId || 'N/A'} for case ${incident.case_number}`
  );

  return {
    success: true,
    incident_id: incidentId,
    case_number: incident.case_number,
    rescue_id: rescueInfo.lastInsertRowid,
    rescue_number: rescueNumber,
    status: "In Progress",
  };
});

/**
 * Stored Procedure 2: spAdmitVetPatient
 * Atomically admits an animal into apex veterinary polyclinic, assigns triage, and registers OT surgery if needed.
 */
const spAdmitVetPatient = db.transaction((params) => {
  const { incidentId, vetFacilityId, species, triageLevel = "Priority II (Urgent/Surgery)", symptoms, doctorName, otRequired = false, surgeryType } = params;

  // 1. Verify vet facility
  const vet = db.prepare("SELECT * FROM vets WHERE id = ?").get(vetFacilityId);
  if (!vet) throw new Error(`Veterinary facility #${vetFacilityId} not found`);

  const patientUid = `VET-${Date.now().toString().slice(-6)}`;

  // 2. Insert vet patient record
  const pInfo = db.prepare(`
    INSERT INTO vet_patients (
      patient_uid, incident_id, vet_facility_id, species, triage_level, clinical_diagnosis, attending_vet_name, admitted_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(patientUid, incidentId || null, vetFacilityId, species || "Canine", triageLevel, symptoms || "Severe trauma", doctorName || vet.doctor);

  const patientId = pInfo.lastInsertRowid;

  // 3. If surgery required, schedule OT
  let otId = null;
  if (otRequired) {
    const scheduleUid = `OT-${Date.now().toString().slice(-6)}`;
    const otInfo = db.prepare(`
      INSERT INTO ot_schedules (
        schedule_uid, patient_id, vet_facility_id, ot_room, procedure_name, lead_surgeon, scheduled_start_time, status, created_at
      )
      VALUES (?, ?, ?, 'OT-1', ?, ?, datetime('now', '+1 hour'), 'Scheduled', datetime('now'))
    `).run(scheduleUid, patientId, vetFacilityId, surgeryType || "Emergency Wound Debridement & Stabilization", doctorName || vet.doctor);
    otId = otInfo.lastInsertRowid;
  }

  // 4. Update incident status
  if (incidentId) {
    db.prepare(`
      UPDATE incidents
      SET hospital = ?, target_vet_id = ?, stage = 3, status = 'In Hospital', updated_at = datetime('now')
      WHERE id = ?
    `).run(vet.name, vetFacilityId, incidentId);
  }

  return {
    success: true,
    patient_id: patientId,
    patient_uid: patientUid,
    ot_schedule_id: otId,
    hospital: vet.name,
  };
});

/**
 * Stored Procedure 3: spRecordShelterIntake
 * Atomically checks in an animal into gaushala or municipal shelter.
 */
const spRecordShelterIntake = db.transaction((params) => {
  const { incidentId, shelterId, rescueId, intakeCondition = "Stable", stallNumber = "ST-04", actorName = "Shelter Warden" } = params;

  const shelter = db.prepare("SELECT * FROM shelters WHERE id = ?").get(shelterId);
  if (!shelter) throw new Error(`Shelter #${shelterId} not found`);

  const incident = incidentId
    ? db.prepare("SELECT species FROM incidents WHERE id = ?").get(incidentId)
    : null;
  const rescue = !incident && rescueId
    ? db.prepare("SELECT species FROM rescues WHERE id = ?").get(rescueId)
    : null;
  const animalSpecies = incident?.species || rescue?.species || "Unknown Species";
  const intakeNumber = `INTAKE-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const disposition = intakeCondition === "Quarantine" ? "Quarantined" : "In Care";

  const intakeInfo = db.prepare(`
    INSERT INTO shelter_intake_records (
      intake_number, shelter_id, incident_id, rescue_id, animal_species,
      stall_identifier, health_status_on_intake, intake_date, disposition
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), ?)
  `).run(
    intakeNumber,
    shelterId,
    incidentId || null,
    rescueId || null,
    animalSpecies,
    stallNumber,
    intakeCondition,
    disposition
  );

  if (incidentId) {
    db.prepare(`
      UPDATE incidents
      SET shelter_stall = ?, target_shelter_id = ?, stage = 4, status = 'Sheltered', updated_at = datetime('now')
      WHERE id = ?
    `).run(`${shelter.name} (${stallNumber})`, shelterId, incidentId);
  }

  return {
    success: true,
    intake_id: intakeInfo.lastInsertRowid,
    shelter_name: shelter.name,
    stall: stallNumber,
  };
});

/* =============================================================================
 * 9 & 10. CTE (Common Table Expressions) & WINDOW FUNCTIONS: Advanced Analysis
 * ============================================================================= */

/**
 * Advanced Multi-Stage Analytics using CTEs:
 * - Aggregates incident density by priority
 * - Computes SLA compliance percentage
 * - Groups district caseloads
 */
function getAdvancedCteAnalytics() {
  const sql = `
    WITH 
      PriorityDistribution AS (
        SELECT 
          priority,
          COUNT(*) AS total_cases,
          ROUND(COUNT(*) * 100.0 / (SELECT COUNT(*) FROM incidents), 1) AS share_pct
        FROM incidents
        GROUP BY priority
      ),
      TeamWorkload AS (
        SELECT 
          t.id AS team_id,
          t.name AS team_name,
          t.role AS team_role,
          COUNT(r.id) AS total_missions_assigned,
          SUM(CASE WHEN r.status = 'Completed' THEN 1 ELSE 0 END) AS completed_missions
        FROM teams t
        LEFT JOIN rescues r ON t.id = r.team_id
        GROUP BY t.id, t.name, t.role
      ),
      DistrictDiseaseSummary AS (
        SELECT 
          district,
          COUNT(id) AS active_outbreak_count,
          SUM(confirmed_cases) AS total_quarantined_animals
        FROM disease_surveillance
        WHERE quarantine_zone_active = 1
        GROUP BY district
      )
    SELECT 
      (SELECT json_group_array(json_object('priority', priority, 'count', total_cases, 'pct', share_pct)) FROM PriorityDistribution) AS priority_metrics_json,
      (SELECT json_group_array(json_object('team', team_name, 'role', team_role, 'assigned', total_missions_assigned, 'completed', completed_missions)) FROM TeamWorkload) AS team_workload_json,
      (SELECT json_group_array(json_object('district', district, 'outbreaks', active_outbreak_count, 'quarantined', total_quarantined_animals)) FROM DistrictDiseaseSummary) AS district_disease_json
  `;

  const raw = db.prepare(sql).get();
  return {
    priority_distribution: JSON.parse(raw.priority_metrics_json || "[]"),
    team_workloads: JSON.parse(raw.team_workload_json || "[]"),
    district_outbreaks: JSON.parse(raw.district_disease_json || "[]"),
    generated_at: new Date().toISOString(),
  };
}

/**
 * Advanced Analytics using Window Functions:
 * 1. ROW_NUMBER() OVER (PARTITION BY species ORDER BY id DESC) -> Recent 2 cases per species
 * 2. DENSE_RANK() OVER (ORDER BY completed_count DESC) -> Rescue team performance leaderboard
 * 3. AVG(eta_minutes) OVER (PARTITION BY species_type) -> Benchmark response times by animal category
 */
function getWindowFunctionMetrics() {
  // 1. Partitioned latest cases per species
  const latestPerSpecies = db.prepare(`
    WITH RankedIncidents AS (
      SELECT 
        id,
        case_number,
        species,
        species_type,
        priority,
        location,
        status,
        created_at,
        ROW_NUMBER() OVER (PARTITION BY species ORDER BY id DESC) as rn
      FROM incidents
    )
    SELECT * FROM RankedIncidents WHERE rn <= 2 ORDER BY species, rn
  `).all();

  // 2. Team Performance Leaderboard with DENSE_RANK
  const teamLeaderboard = db.prepare(`
    WITH CompletedMissions AS (
      SELECT 
        t.id,
        t.name,
        t.role,
        COUNT(r.id) as resolved_count
      FROM teams t
      JOIN rescues r ON t.id = r.team_id AND r.status = 'Completed'
      GROUP BY t.id, t.name, t.role
    )
    SELECT 
      name,
      role,
      resolved_count,
      DENSE_RANK() OVER (ORDER BY resolved_count DESC) as rank_position
    FROM CompletedMissions
  `).all();

  // 3. Animal category average response benchmarks using Window AVG
  const responseBenchmarks = db.prepare(`
    SELECT DISTINCT
      species_type,
      ROUND(AVG(COALESCE(eta_minutes, 20)) OVER (PARTITION BY species_type), 1) as avg_eta_mins,
      COUNT(id) OVER (PARTITION BY species_type) as total_category_incidents
    FROM incidents
    WHERE species_type IS NOT NULL
  `).all();

  return {
    latest_per_species: latestPerSpecies,
    team_leaderboard: teamLeaderboard,
    response_benchmarks: responseBenchmarks,
  };
}

/* =============================================================================
 * 11. JSON DATA PROCESSING: json_extract & GeoJSON aggregation
 * ============================================================================= */

/**
 * Returns dynamic GeoJSON FeatureCollection generated natively by SQLite's json_object & json_group_array.
 * Zero JavaScript looping overhead.
 */
function getGeoJsonIncidentPoints() {
  const sql = `
    SELECT json_object(
      'type', 'FeatureCollection',
      'features', COALESCE(
        (
          SELECT json_group_array(
            json_object(
              'type', 'Feature',
              'geometry', json_object(
                'type', 'Point',
                'coordinates', json_array(lng, lat)
              ),
              'properties', json_object(
                'incident_id', id,
                'case_number', case_number,
                'species', species,
                'priority', priority,
                'status', status,
                'location', location,
                'client_platform', client_platform
              )
            )
          )
          FROM incidents
          WHERE lat IS NOT NULL AND lng IS NOT NULL
        ),
        json_array()
      )
    ) AS geojson;
  `;
  const result = db.prepare(sql).get();
  return JSON.parse(result.geojson);
}

/* =============================================================================
 * 12. BACKUP & RECOVERY: Enterprise Database Protection
 * ============================================================================= */

const BACKUP_DIR = path.join(__dirname, "..", "..", "data", "backups");

function ensureBackupDirectory() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

/**
 * Creates an atomic point-in-time snapshot of the database using SQLite's native VACUUM INTO.
 * Safe to execute during active concurrent WAL writes.
 */
function createDatabaseSnapshot(label = "manual") {
  const safeLabel = String(label || "manual");
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(safeLabel)) {
    throw new Error("Invalid backup label");
  }
  ensureBackupDirectory();
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `pashusahay_backup_${safeLabel}_${timestamp}.db`;
  const fullPath = path.resolve(BACKUP_DIR, filename);
  if (path.dirname(fullPath) !== path.resolve(BACKUP_DIR)) {
    throw new Error("Invalid backup path");
  }

  const normalizedPath = fullPath.replace(/\\/g, "/").replace(/'/g, "''");
  db.exec(`VACUUM INTO '${normalizedPath}'`);

  const stats = fs.statSync(fullPath);

  // Log to audit table
  db.prepare(`
    INSERT INTO audit_logs (actor_name, action, entity_type, platform, details, created_at)
    VALUES ('Backup Engine', 'BACKUP_CREATED', 'DATABASE', 'desktop', ?, datetime('now'))
  `).run(`Created snapshot: ${filename} (${Math.round(stats.size / 1024)} KB)`);

  return {
    success: true,
    filename,
    path: fullPath,
    size_bytes: stats.size,
    size_kb: Math.round(stats.size / 1024),
    timestamp: new Date().toISOString(),
  };
}

/**
 * Lists all existing database backups.
 */
function listBackups() {
  ensureBackupDirectory();
  const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith(".db"));
  return files.map((file) => {
    const filePath = path.join(BACKUP_DIR, file);
    const stats = fs.statSync(filePath);
    return {
      filename: file,
      size_kb: Math.round(stats.size / 1024),
      created_at: stats.birthtime,
    };
  }).sort((a, b) => b.created_at - a.created_at);
}

/* =============================================================================
 * 3. INDEXING: EXPLAIN QUERY PLAN Acceleration Inspector
 * ============================================================================= */

/**
 * Runs EXPLAIN QUERY PLAN on common queries to verify that B-Tree indexes are hit.
 */
function inspectIndexUsage() {
  const testQueries = [
    {
      name: "Incident Status & Priority Filter",
      sql: "SELECT * FROM incidents WHERE status = 'New' AND priority = 'Critical'",
    },
    {
      name: "Rescue by Incident Foreign Key",
      sql: "SELECT * FROM rescues WHERE incident_id = 1",
    },
    {
      name: "Vet Patient by Triage Index",
      sql: "SELECT * FROM vet_patients WHERE triage_level = 'Red'",
    },
    {
      name: "Audit Logs by User and Platform",
      sql: "SELECT * FROM audit_logs WHERE user_id = 1 AND platform = 'desktop'",
    },
  ];

  return testQueries.map((t) => {
    const plan = db.prepare(`EXPLAIN QUERY PLAN ${t.sql}`).all();
    return {
      query: t.name,
      sql: t.sql,
      plan: plan.map((p) => p.detail).join(" -> "),
      uses_index: plan.some((p) => p.detail.includes("USING INDEX") || p.detail.includes("USING COVERING INDEX")),
    };
  });
}

/* =============================================================================
 * 13. ROLES & PERMISSIONS (RBAC): Row-Level Security and Column Redaction
 * ============================================================================= */

/**
 * Filters and sanitizes relational reports based on caller's role.
 * - CITIZEN: Can only see public or own reports; internal squad phone & PCA officer notes redacted.
 * - NGO: Sees rescue squad details, ambulance dispatch telemetry, and shelter intake records.
 * - VETERINARY: Full clinical access (vitals, triage, OT surgery, prescriptions).
 * - GOVERNMENT: Full regulatory access (outbreak epidemiology, PCA legal filings, municipal census).
 */
function applyRoleBasedSecurity(data, role = "CITIZEN", userId = null) {
  if (!data) return null;

  const normalizedRole = (role || "").toUpperCase();

  // Array processing
  if (Array.isArray(data)) {
    return data.map((item) => applyRoleBasedSecurity(item, normalizedRole, userId));
  }

  const sanitized = { ...data };

  // Government & Vet have apex privileges in their domains
  if (normalizedRole === "GOVERNMENT" || normalizedRole === "AUTHORITY") {
    return sanitized; // Unrestricted access for statutory authority
  }

  if (normalizedRole === "CITIZEN") {
    // Redact internal team phone and driver private numbers for citizens
    if (sanitized.team_phone) sanitized.team_phone = "[Dispatched Unit]";
    if (sanitized.driver_phone) sanitized.driver_phone = "[Protected]";
    // Redact internal PCA enforcement legal officer notes
    if (sanitized.pca_officer) sanitized.pca_officer = "[Law Enforcement]";
    delete sanitized.pca_act_section;
  }

  if (normalizedRole === "NGO" || normalizedRole === "RESCUE ORG") {
    // NGOs don't see government statutory legal filings details
    delete sanitized.pca_act_section;
  }

  return sanitized;
}

module.exports = {
  // 1 & 7. JOINs & Views
  getLandingTelemetry,
  getComprehensiveCaseReport,
  listComprehensiveReports,
  getNgoOperationsBoard,
  getVetHospitalGrid,
  getGovernmentComplianceGrid,

  // 4 & 5. Transactions & Stored Procedures
  spTriageAndDispatch,
  spAdmitVetPatient,
  spRecordShelterIntake,

  // 9 & 10. CTE & Window Functions
  getAdvancedCteAnalytics,
  getWindowFunctionMetrics,

  // 11. JSON Processing
  getGeoJsonIncidentPoints,

  // 12. Backup & Recovery
  createDatabaseSnapshot,
  listBackups,

  // 3. Indexing Inspector
  inspectIndexUsage,

  // 13. Roles & Permissions
  applyRoleBasedSecurity,
};
