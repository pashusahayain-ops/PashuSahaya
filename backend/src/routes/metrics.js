const express = require("express");
const router = express.Router();
const db = require("../db");
const { optionalAuth } = require("../middleware/auth");

router.get("/", optionalAuth, (req, res) => {
  const { platform } = req.query;

  let incFilter = "";
  const params = [];
  if (platform) {
    incFilter = " WHERE client_platform = ?";
    params.push(platform.toLowerCase());
  }

  const incidents = db.prepare(`SELECT COUNT(*) AS c FROM incidents${incFilter}`).get(...params).c;
  const critical = db.prepare(`SELECT COUNT(*) AS c FROM incidents WHERE priority IN ('Critical','Emergency')${platform ? " AND client_platform = ?" : ""}`).get(...(platform ? [platform.toLowerCase()] : [])).c;
  const rescuesActive = db.prepare("SELECT COUNT(*) AS c FROM rescues WHERE status IN ('In Progress','Dispatched','In Transit','En Route')").get().c;
  const teamsReady = db.prepare("SELECT COUNT(*) AS c FROM teams WHERE status = 'Available'").get().c;
  const completedToday = db.prepare("SELECT COUNT(*) AS c FROM rescues WHERE status = 'Completed'").get().c;
  const fleetOps = db.prepare("SELECT COUNT(*) AS c FROM fleet").get().c;
  const shelterAvg = db.prepare("SELECT AVG(pct) AS a FROM shelters").get().a;

  // Relational aggregates
  const activeVetPatients = db.prepare("SELECT COUNT(*) AS c FROM vet_patients WHERE discharged_at IS NULL").get().c;
  const quarantinedAnimals = db.prepare("SELECT COUNT(*) AS c FROM quarantine_records WHERE quarantine_status = 'Active'").get().c;
  const activeSurveillanceOutbreaks = db.prepare("SELECT COUNT(*) AS c FROM disease_surveillance WHERE quarantine_zone_active = 1").get().c;
  const activePcaCases = db.prepare("SELECT COUNT(*) AS c FROM pca_enforcement WHERE prosecution_status = 'Investigation Active'").get().c;

  // Platform breakdown
  const mobileCount = db.prepare("SELECT COUNT(*) AS c FROM incidents WHERE client_platform = 'mobile'").get().c;
  const desktopCount = db.prepare("SELECT COUNT(*) AS c FROM incidents WHERE client_platform = 'desktop'").get().c;

  res.json({
    incomingCases: incidents,
    criticalTriage: critical,
    activeRescues: rescuesActive,
    fieldTeamsReady: teamsReady,
    completedToday,
    rescueVehicles: fleetOps,
    shelterOccupancyAvg: Math.round(shelterAvg || 0),
    activeVetPatients,
    quarantinedAnimals,
    activeSurveillanceOutbreaks,
    activePcaCases,
    platformBreakdown: {
      mobile: mobileCount,
      desktop: desktopCount,
    },
  });
});

module.exports = router;
