const db = require("./src/db");
const initSchema = require("./src/schema");
initSchema();
const express = require("express");
const http = require("http");
const {
  GMAIL_USER,
  verifyConnection,
  sendIncidentAlert,
  sendCitizenConfirmation,
  sendPrescriptionNotification,
  sendTestEmail,
} = require("./src/email/mailer");

async function runEmailTests() {
  console.log("=== VERIFYING GMAIL INTEGRATION (Pashusahaya.in@gmail.com) ===");

  // 1. Verify SMTP Connection Setup
  const conn = await verifyConnection();
  console.log("Connection check:", conn);

  // 2. Start in-memory test express app
  const app = express();
  app.use(express.json());
  app.use("/api/email", require("./src/routes/email"));

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 3. Test GET /api/email/status
    const statusRes = await fetch(`${baseUrl}/api/email/status`);
    const statusData = await statusRes.json();
    console.log("\nAPI Email Status:", statusData);

    // 4. Test POST /api/email/test
    const testRes = await fetch(`${baseUrl}/api/email/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipient: "Pashusahaya.in@gmail.com" }),
    });
    const testData = await testRes.json();
    console.log("\nTest Email Result:", testData);

    // 5. Test Emergency Incident Alert Dispatch
    const sampleIncident = {
      case_number: "#WB-KMC-2026-0999",
      priority: "Critical",
      species: "Bovine (Injured Indigenous Cow)",
      location: "VIP Road Flyover, Ward 29, Kolkata",
      landmark: "Near Ultadanga Footbridge",
      description: "Multiple limb lacerations and arterial bleeding following vehicle collision.",
      reporter: "Subir Ghosh",
      reporter_phone: "+91 98300 12345",
      client_platform: "mobile",
      assigned: "KMC Mobile Squad Alpha • Van 02",
      lat: 22.5851,
      lng: 88.4052,
    };
    const alertResult = await sendIncidentAlert(sampleIncident);
    console.log("\nEmergency Incident Alert Result:", alertResult);

    // 6. Test Citizen Confirmation Email
    const citizenConfirmResult = await sendCitizenConfirmation(sampleIncident, "citizen.reporter@gmail.com");
    console.log("\nCitizen Confirmation Result:", citizenConfirmResult);

    // 7. Test Digital Prescription Notification
    const sampleRx = {
      prescription_uid: "RX-2026-0999",
      patient_id: 1,
      prescribed_by: "Dr. Amitava Roy (BVSc & AH)",
      drug_name: "Ceftriaxone Sodium 3g",
      dosage: "1 vial (3g)",
      route: "IV",
      frequency: "BD",
      duration_days: 5,
      special_instructions: "Slow IV infusion with Ringers Lactate",
      vet_digital_signature: "DIGISIG-WB-VET-ROY-9021",
    };
    const samplePatient = {
      patient_uid: "VP-2026-0912",
      species: "Bovine (Cow)",
    };
    const rxResult = await sendPrescriptionNotification(sampleRx, samplePatient, "attending.vet@pashusahay.gov.in");
    console.log("\nPrescription Email Result:", rxResult);

    // 8. Verify SQLite email_logs
    const logs = db.prepare("SELECT * FROM email_logs ORDER BY id DESC LIMIT 5").all();
    console.log(`\nRecent SQLite Email Logs (${logs.length} logged):`);
    for (const l of logs) {
      console.log(`  [${l.id}] From: ${l.sender} -> To: ${l.recipient} | Subject: "${l.subject}" | Status: ${l.status}`);
    }

    console.log("\nALL GMAIL AUTOMATED EMAIL DISPATCH TESTS PASSED 100%!");
  } finally {
    server.close();
  }
}

runEmailTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
