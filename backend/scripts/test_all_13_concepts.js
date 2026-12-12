/**
 * PashuSahay Enterprise Relational Database Verification Script
 * File: backend/scripts/test_all_13_concepts.js
 * 
 * Verifies all 13 core relational database concepts requested by the user:
 *  1. JOIN
 *  2. Foreign Key
 *  3. Indexing
 *  4. Transactions
 *  5. Stored Procedures
 *  6. Triggers
 *  7. Views
 *  8. Constraints
 *  9. CTE (Common Table Expressions)
 * 10. Window Functions
 * 11. JSON Data Processing
 * 12. Backup & Recovery
 * 13. Roles & Permissions (RBAC)
 */

const db = require("../src/db");
const initSchema = require("../src/schema");
const reportsService = require("../src/services/relationalReports");

console.log("==================================================================");
console.log("  PASHUSAHAY • 13 CORE RELATIONAL CONCEPTS VERIFICATION TEST");
console.log("==================================================================\n");

// Ensure Schema & WAL & Foreign Keys
initSchema();

let passedCount = 0;

function assert(condition, message) {
  if (!condition) {
    console.error(`❌ FAILED: ${message}`);
    throw new Error(message);
  } else {
    console.log(`  ✓ ${message}`);
    passedCount++;
  }
}

// -----------------------------------------------------------------------------
// 1. JOIN (একাধিক Table-এর Data যুক্ত করা)
// -----------------------------------------------------------------------------
console.log("[Concept 1/13] JOIN (Multi-Table Data Joining)");
const comprehensive = reportsService.getComprehensiveCaseReport(1);
assert(comprehensive !== null, "Multi-table case report fetched");
assert(comprehensive.case_number !== undefined, "Incident data joined");
assert(comprehensive.team_name !== undefined, "Assigned team joined");
assert(comprehensive.vehicle_code !== undefined, "Assigned vehicle joined");
assert(comprehensive.vet_name !== undefined, "Destination polyclinic joined");
console.log(`    Case: ${comprehensive.case_number} | Squad: ${comprehensive.team_name} | Ambulance: ${comprehensive.vehicle_code} | Polyclinic: ${comprehensive.vet_name}`);

// -----------------------------------------------------------------------------
// 2. Foreign Key (Table Relationship)
// -----------------------------------------------------------------------------
console.log("\n[Concept 2/13] Foreign Key (Table Relationships)");
const fkPragma = db.prepare("PRAGMA foreign_keys").get();
assert(fkPragma.foreign_keys === 1, "Foreign key constraints active (PRAGMA foreign_keys = 1)");

const rescueFk = db.prepare(`
  SELECT r.id, r.rescue_number, i.case_number 
  FROM rescues r 
  JOIN incidents i ON r.incident_id = i.id 
  LIMIT 1
`).get();
assert(rescueFk !== undefined, `Foreign key integrity valid (Rescue ${rescueFk.rescue_number} -> Incident ${rescueFk.case_number})`);

// -----------------------------------------------------------------------------
// 3. Indexing (Query দ্রুত করা)
// -----------------------------------------------------------------------------
console.log("\n[Concept 3/13] Indexing (Query Optimization & EXPLAIN Query Plan)");
const indexPlans = reportsService.inspectIndexUsage();
assert(indexPlans.length >= 4, "Verified index queries");
indexPlans.forEach((plan) => {
  assert(plan.uses_index, `Query '${plan.query}' uses B-tree index (${plan.plan})`);
});

// -----------------------------------------------------------------------------
// 4. Transactions (একাধিক Query নিরাপদে execute)
// -----------------------------------------------------------------------------
console.log("\n[Concept 4/13] Transactions (ACID Multi-Query Execution)");
const beforeCount = db.prepare("SELECT COUNT(*) AS c FROM rescues").get().c;

// Test rollback on failure
let rollbackWorked = false;
try {
  const badTx = db.transaction(() => {
    db.prepare("INSERT INTO rescues (rescue_number, species, location) VALUES ('FAIL-TEST', 'Dog', 'Kolkata')").run();
    throw new Error("Intentional error to trigger ACID Rollback");
  });
  badTx();
} catch (e) {
  rollbackWorked = true;
}
const afterRollbackCount = db.prepare("SELECT COUNT(*) AS c FROM rescues").get().c;
assert(rollbackWorked && beforeCount === afterRollbackCount, "Transaction rollback succeeded upon error (No partial writes)");

// Test commit on success (spTriageAndDispatch is an atomic db.transaction)
const txResult = reportsService.spTriageAndDispatch({
  incidentId: 2,
  teamId: 2,
  vehicleId: 2,
  vetId: 2,
  actorName: "ACID Verifier",
  platform: "desktop",
});
assert(txResult.success && txResult.rescue_number !== undefined, `Transaction commit succeeded (Dispatched ${txResult.rescue_number})`);

// -----------------------------------------------------------------------------
// 5. Stored Procedures (Database-এর ভিতরে reusable logic)
// -----------------------------------------------------------------------------
console.log("\n[Concept 5/13] Stored Procedures / Reusable Logic");
const vetAdmit = reportsService.spAdmitVetPatient({
  incidentId: 2,
  vetFacilityId: 1,
  species: "Canine",
  triageLevel: "Priority I (Immediate Trauma/Bleed)",
  symptoms: "Bilateral pelvic fracture with internal hemorrhage",
  doctorName: "Dr. Ananya Sen, BVSc & AH",
  otRequired: true,
  surgeryType: "Emergency Orthopedic Pinning",
});
assert(vetAdmit.success, `Stored procedure spAdmitVetPatient executed (Patient UID: ${vetAdmit.patient_uid})`);
assert(vetAdmit.ot_schedule_id !== null, `OT Surgery scheduled via procedure (OT ID: ${vetAdmit.ot_schedule_id})`);

// -----------------------------------------------------------------------------
// 6. Triggers (নির্দিষ্ট Event-এ automatic কাজ)
// -----------------------------------------------------------------------------
console.log("\n[Concept 6/13] Triggers (Automated Event Synchronization)");
const auditCountBefore = db.prepare("SELECT COUNT(*) AS c FROM audit_logs").get().c;

// Trigger 1 test: Updating incident priority fires trigger
const currentInc = db.prepare("SELECT priority FROM incidents WHERE id = 2").get();
const newPriority = currentInc.priority === "Critical" ? "Emergency" : "Critical";
db.prepare("UPDATE incidents SET priority = ? WHERE id = 2").run(newPriority);
const auditCountAfter = db.prepare("SELECT COUNT(*) AS c FROM audit_logs").get().c;
assert(auditCountAfter > auditCountBefore, "Trigger 'trg_incidents_audit_update' automatically logged audit record");

// Trigger 2 test: Completing rescue auto-resolves incident
const newRescue = db.prepare("SELECT id FROM rescues WHERE incident_id = 2 ORDER BY id DESC LIMIT 1").get();
if (newRescue) {
  db.prepare("UPDATE rescues SET status = 'Completed' WHERE id = ?").run(newRescue.id);
  const incAfter = db.prepare("SELECT status FROM incidents WHERE id = 2").get();
  assert(incAfter.status === "Resolved", `Trigger 'trg_rescue_sync_incident_complete' auto-resolved incident to '${incAfter.status}'`);
}

// -----------------------------------------------------------------------------
// 7. Views (Complex Query সহজ করা)
// -----------------------------------------------------------------------------
console.log("\n[Concept 7/13] Views (Pre-compiled Query Simplification)");
const telemetryView = reportsService.getLandingTelemetry();
assert(telemetryView.total_rescues_completed >= 1, `View v_landing_telemetry active (${telemetryView.total_rescues_completed} rescues completed)`);

const ngoView = reportsService.getNgoOperationsBoard();
assert(ngoView.length >= 1, `View v_ngo_operations_board active (${ngoView.length} active teams on grid)`);

const vetView = reportsService.getVetHospitalGrid();
assert(vetView.length >= 1, `View v_vet_hospital_dashboard active (${vetView.length} patients monitored)`);

const govtView = reportsService.getGovernmentComplianceGrid();
assert(govtView.length >= 1, `View v_government_epidemiology_pca active (${govtView.length} district surveillance rows)`);

// -----------------------------------------------------------------------------
// 8. Constraints (Data validation)
// -----------------------------------------------------------------------------
console.log("\n[Concept 8/13] Constraints (Data Integrity Validation)");
let checkConstraintCaught = false;
try {
  // Test invalid platform CHECK constraint: client_platform IN ('mobile', 'desktop')
  db.prepare("INSERT INTO incidents (case_number, species, location, client_platform) VALUES ('INV-01', 'Canine', 'City', 'invalid_platform')").run();
} catch (e) {
  checkConstraintCaught = true;
}
assert(checkConstraintCaught, "CHECK constraint rejected invalid client_platform value");

let notNullCaught = false;
try {
  // Test NOT NULL constraint on location
  db.prepare("INSERT INTO incidents (case_number, species) VALUES ('INV-02', 'Canine')").run();
} catch (e) {
  notNullCaught = true;
}
assert(notNullCaught, "NOT NULL constraint rejected missing location");

let uniqueCaught = false;
try {
  // Test UNIQUE constraint on case_number
  db.prepare("INSERT INTO incidents (case_number, species, location) VALUES ('PS-2026-01489', 'Canine', 'City')").run();
} catch (e) {
  uniqueCaught = true;
}
assert(uniqueCaught, "UNIQUE constraint rejected duplicate case_number");

// -----------------------------------------------------------------------------
// 9. CTE - Common Table Expressions (Complex Query management)
// -----------------------------------------------------------------------------
console.log("\n[Concept 9/13] CTE (Common Table Expressions)");
const cteData = reportsService.getAdvancedCteAnalytics();
assert(Array.isArray(cteData.priority_distribution), "CTE PriorityDistribution executed");
assert(Array.isArray(cteData.team_workloads), "CTE TeamWorkload executed");
assert(Array.isArray(cteData.district_outbreaks), "CTE DistrictDiseaseSummary executed");
console.log(`    Priorities tracked: ${cteData.priority_distribution.length} | Teams tracked: ${cteData.team_workloads.length} | Outbreak zones: ${cteData.district_outbreaks.length}`);

// -----------------------------------------------------------------------------
// 10. Window Functions (Advanced data analysis)
// -----------------------------------------------------------------------------
console.log("\n[Concept 10/13] Window Functions (Partitioning & Ranking)");
const windowData = reportsService.getWindowFunctionMetrics();
assert(windowData.latest_per_species.length >= 1, "Window ROW_NUMBER() OVER (PARTITION BY species) executed");
assert(windowData.response_benchmarks.length >= 1, "Window AVG() OVER (PARTITION BY species_type) executed");
console.log(`    Partitioned species cases: ${windowData.latest_per_species.length} | Category benchmarks: ${windowData.response_benchmarks.length}`);

// -----------------------------------------------------------------------------
// 11. JSON Data Processing (JSON Data store ও process)
// -----------------------------------------------------------------------------
console.log("\n[Concept 11/13] JSON Data Processing (json_extract, json_object, GeoJSON)");
const geojson = reportsService.getGeoJsonIncidentPoints();
assert(geojson.type === "FeatureCollection", "Native SQL GeoJSON FeatureCollection generated");
assert(Array.isArray(geojson.features) && geojson.features.length >= 1, `GeoJSON features generated directly in SQL (${geojson.features.length} points)`);

// -----------------------------------------------------------------------------
// 12. Backup & Recovery (Data protection)
// -----------------------------------------------------------------------------
console.log("\n[Concept 12/13] Backup & Recovery (Database Protection)");
const backupResult = reportsService.createDatabaseSnapshot("verification_run");
assert(backupResult.success, `Database snapshot created via VACUUM INTO (${backupResult.filename})`);
assert(backupResult.size_kb > 100, `Backup file verified with size ${backupResult.size_kb} KB`);

const allBackups = reportsService.listBackups();
assert(allBackups.length >= 1, `Existing backups listed (${allBackups.length} snapshots available for point-in-time recovery)`);

// -----------------------------------------------------------------------------
// 13. Roles & Permissions (Database security)
// -----------------------------------------------------------------------------
console.log("\n[Concept 13/13] Roles & Permissions (RBAC Data Access Security)");
const sampleCase = reportsService.getComprehensiveCaseReport(1);

// Test Citizen sanitization
const citizenView = reportsService.applyRoleBasedSecurity(sampleCase, "CITIZEN");
assert(citizenView.team_phone === "[Dispatched Unit]", "Citizen role: Internal team phone redacted");
assert(citizenView.driver_phone === "[Protected]", "Citizen role: Driver phone redacted");

// Test Authority unrestricted access
const govtViewRole = reportsService.applyRoleBasedSecurity(sampleCase, "GOVERNMENT");
assert(govtViewRole.team_phone !== "[Dispatched Unit]", "Government role: Full unredacted statutory access");

console.log("\n==================================================================");
console.log(`  ALL ${passedCount} TEST CHECKS PASSED SUCCESSFULLY! (100% COMPLETE)`);
console.log("==================================================================");
