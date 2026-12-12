const express = require("express");
const router = express.Router();
const { optionalAuth, authRequired, roleRequired, logAudit } = require("../middleware/auth");
const reportsService = require("../services/relationalReports");

/**
 * GET /api/reports/landing
 * Concept 1 (JOIN) & Concept 7 (Views):
 * Returns real-time statewide telemetry matching for Landing Page.
 */
router.get("/landing", optionalAuth, (_req, res) => {
  try {
    const data = reportsService.getLandingTelemetry();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to generate landing telemetry", details: err.message });
  }
});

/**
 * GET /api/reports/case/:id
 * Concept 1 (JOIN), Concept 2 (Foreign Key), Concept 7 (Views), Concept 13 (RBAC):
 * Returns complete 360-degree matching report for a case.
 */
router.get("/case/:id", optionalAuth, (req, res) => {
  try {
    const data = reportsService.getComprehensiveCaseReport(req.params.id);
    if (!data) return res.status(404).json({ error: "Case report not found" });

    // Apply Role-Based Access Control and column redaction
    const role = req.user ? req.user.role : "CITIZEN";
    const sanitized = reportsService.applyRoleBasedSecurity(data, role, req.user?.id);

    res.json(sanitized);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch comprehensive case report", details: err.message });
  }
});

/**
 * GET /api/reports/all
 * Concept 1 (JOIN), Concept 3 (Indexing), Concept 7 (Views), Concept 13 (RBAC):
 * Returns list of comprehensive reports with filters.
 */
router.get("/all", optionalAuth, (req, res) => {
  try {
    const { priority, status, species, platform, limit, offset } = req.query;
    const result = reportsService.listComprehensiveReports({ priority, status, species, platform, limit, offset });

    const role = req.user ? req.user.role : "CITIZEN";
    result.data = reportsService.applyRoleBasedSecurity(result.data, role, req.user?.id);

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: "Failed to list case reports", details: err.message });
  }
});

/**
 * GET /api/reports/ngo-operations
 * Concept 1 (JOIN), Concept 7 (Views):
 * Returns NGO operational board matching teams, fleet GPS, and ongoing rescues.
 */
router.get("/ngo-operations", optionalAuth, (_req, res) => {
  try {
    const data = reportsService.getNgoOperationsBoard();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch NGO operations board", details: err.message });
  }
});

/**
 * GET /api/reports/vet-hospital
 * Concept 1 (JOIN), Concept 7 (Views):
 * Returns Veterinary Hospital Clinical grid matching triage, surgeries, and wards.
 */
router.get("/vet-hospital", optionalAuth, (_req, res) => {
  try {
    const data = reportsService.getVetHospitalGrid();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch Veterinary clinical grid", details: err.message });
  }
});

/**
 * GET /api/reports/government-compliance
 * Concept 1 (JOIN), Concept 7 (Views):
 * Returns Government Epidemiology & PCA enforcement matching grid.
 */
router.get("/government-compliance", optionalAuth, (_req, res) => {
  try {
    const data = reportsService.getGovernmentComplianceGrid();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch Government compliance grid", details: err.message });
  }
});

/**
 * GET /api/reports/analytics/cte
 * Concept 9 (CTE - Common Table Expressions):
 * Multi-stage modular query analytics.
 */
router.get("/analytics/cte", optionalAuth, (_req, res) => {
  try {
    const data = reportsService.getAdvancedCteAnalytics();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to execute CTE analytics", details: err.message });
  }
});

/**
 * GET /api/reports/analytics/window
 * Concept 10 (Window Functions):
 * Analytical ranking, running averages, and partitioned metrics.
 */
router.get("/analytics/window", optionalAuth, (_req, res) => {
  try {
    const data = reportsService.getWindowFunctionMetrics();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to execute Window function metrics", details: err.message });
  }
});

/**
 * GET /api/reports/geojson
 * Concept 11 (JSON Functions):
 * Direct SQL-generated GeoJSON feature collection.
 */
router.get("/geojson", optionalAuth, (_req, res) => {
  try {
    const data = reportsService.getGeoJsonIncidentPoints();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to generate GeoJSON points", details: err.message });
  }
});

/**
 * GET /api/reports/explain-indexes
 * Concept 3 (Indexing):
 * Inspects EXPLAIN QUERY PLAN to verify index hits.
 */
router.get("/explain-indexes", optionalAuth, (_req, res) => {
  try {
    const data = reportsService.inspectIndexUsage();
    res.json({
      status: "verified",
      indexes_active: true,
      query_plans: data,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to inspect index query plan", details: err.message });
  }
});

/**
 * POST /api/reports/sp/dispatch
 * Concept 4 (Transactions), Concept 5 (Stored Procedures), Concept 6 (Triggers):
 * Atomic ACID dispatch of team, vehicle, and rescue mission.
 */
router.post("/sp/dispatch", authRequired, roleRequired("GOVERNMENT"), (req, res) => {
  try {
    const { incidentId, teamId, vehicleId, vetId, shelterId } = req.body;
    if (!incidentId) return res.status(400).json({ error: "incidentId is required" });

    const result = reportsService.spTriageAndDispatch({
      incidentId: Number(incidentId),
      teamId: teamId ? Number(teamId) : null,
      vehicleId: vehicleId ? Number(vehicleId) : null,
      vetId: vetId ? Number(vetId) : null,
      shelterId: shelterId ? Number(shelterId) : null,
      actorName: req.user?.name || "Dispatcher",
      platform: req.clientPlatform || "desktop",
    });

    res.status(200).json(result);
  } catch (err) {
    res.status(400).json({ error: "Dispatch transaction failed", details: err.message });
  }
});

/**
 * POST /api/reports/sp/vet-admit
 * Concept 4 (Transactions), Concept 5 (Stored Procedures):
 * Atomic admission of animal patient to hospital.
 */
router.post("/sp/vet-admit", authRequired, roleRequired("GOVERNMENT", "VETERINARY"), (req, res) => {
  try {
    const { incidentId, vetFacilityId, species, triageLevel, symptoms, doctorName, otRequired, surgeryType } = req.body;
    if (!vetFacilityId) return res.status(400).json({ error: "vetFacilityId is required" });

    const result = reportsService.spAdmitVetPatient({
      incidentId: incidentId ? Number(incidentId) : null,
      vetFacilityId: Number(vetFacilityId),
      species,
      triageLevel,
      symptoms,
      doctorName: doctorName || req.user?.name,
      otRequired: Boolean(otRequired),
      surgeryType,
    });

    res.status(200).json(result);
  } catch (err) {
    res.status(400).json({ error: "Vet admission transaction failed", details: err.message });
  }
});

/**
 * POST /api/reports/sp/shelter-intake
 * Concept 4 (Transactions), Concept 5 (Stored Procedures):
 * Atomic check-in to shelter or gaushala.
 */
router.post("/sp/shelter-intake", authRequired, roleRequired("GOVERNMENT", "NGO"), (req, res) => {
  try {
    const { incidentId, shelterId, rescueId, intakeCondition, stallNumber } = req.body;
    if (!shelterId) return res.status(400).json({ error: "shelterId is required" });

    const result = reportsService.spRecordShelterIntake({
      incidentId: incidentId ? Number(incidentId) : null,
      shelterId: Number(shelterId),
      rescueId: rescueId ? Number(rescueId) : null,
      intakeCondition,
      stallNumber,
      actorName: req.user?.name || "Shelter Warden",
    });

    res.status(200).json(result);
  } catch (err) {
    res.status(400).json({ error: "Shelter intake transaction failed", details: err.message });
  }
});

/**
 * POST /api/reports/backup
 * Concept 12 (Backup & Recovery):
 * Creates atomic snapshot of SQLite database.
 */
router.post("/backup", authRequired, roleRequired("GOVERNMENT"), (req, res) => {
  const label = String(req.body?.label || "manual");
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(label)) {
    return res.status(400).json({ error: "Backup label may only contain letters, numbers, '-' and '_' (max 64 chars)" });
  }
  try {
    const result = reportsService.createDatabaseSnapshot(label);
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: "Database backup snapshot failed", details: err.message });
  }
});

/**
 * GET /api/reports/backups
 * Concept 12 (Backup & Recovery):
 * Lists existing point-in-time database snapshots.
 */
router.get("/backups", authRequired, roleRequired("GOVERNMENT"), (_req, res) => {
  try {
    const list = reportsService.listBackups();
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: "Failed to list backups", details: err.message });
  }
});

module.exports = router;
