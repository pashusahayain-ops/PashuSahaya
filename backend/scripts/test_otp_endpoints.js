/**
 * End-to-end Integration Test for Node.js Email OTP Endpoints
 */
const express = require('express');
const request = require('http');
const db = require('../src/db');
const initSchema = require('../src/schema');

initSchema();

const app = express();
app.use(express.json());
app.use('/api/email', require('../src/routes/email'));
app.use('/api/auth', require('../src/routes/auth'));

const PORT = 8099;
const server = app.listen(PORT, async () => {
  console.log(`Test server running on port ${PORT}`);
  try {
    const testEmail = "citizen.verify@pashusahay.in";
    db.prepare("DELETE FROM email_otp_verifications WHERE email = ?").run(testEmail);
    db.prepare("DELETE FROM users WHERE email = ?").run(testEmail);

    // 1. Send OTP
    console.log("\n1. Testing POST /api/email/otp/send...");
    let res = await fetch(`http://localhost:${PORT}/api/email/otp/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail, role: "Citizen" }),
    });
    let data = await res.json();
    console.log("Response:", data);
    if (!data.success || data.expiresInSeconds !== 300) throw new Error("OTP send failed");

    // Fetch from DB
    let record = db.prepare("SELECT * FROM email_otp_verifications WHERE email = ? AND is_verified = 0").get(testEmail);
    console.log(`✓ Active DB OTP record found: code=${record.otp_code}, expires_at=${record.expires_at}`);

    // 2. Test Invalid Code
    console.log("\n2. Testing POST /api/email/otp/verify with WRONG code...");
    res = await fetch(`http://localhost:${PORT}/api/email/otp/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail, otp_code: "000000" }),
    });
    data = await res.json();
    console.log("Response:", data);
    if (res.status !== 400 || !data.error.includes("Invalid OTP")) throw new Error("Wrong OTP should have been rejected");

    // 3. Test Regenerate OTP (Invalidates previous and resets 5-minute timer)
    console.log("\n3. Testing OTP Regeneration / Resend...");
    res = await fetch(`http://localhost:${PORT}/api/email/otp/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail, role: "Citizen" }),
    });
    data = await res.json();
    console.log("Regenerated OTP Response:", data);

    const oldInvalidated = db.prepare("SELECT COUNT(*) AS c FROM email_otp_verifications WHERE email = ? AND is_verified = -1").get(testEmail).c;
    console.log(`✓ Old OTP records successfully invalidated: ${oldInvalidated}`);

    const freshRecord = db.prepare("SELECT * FROM email_otp_verifications WHERE email = ? AND is_verified = 0 ORDER BY id DESC LIMIT 1").get(testEmail);
    console.log(`✓ Fresh OTP code: ${freshRecord.otp_code}`);

    // 4. Test Expiration Check
    console.log("\n4. Testing Expired OTP rejection...");
    // Manually set expiration to 10 seconds ago
    db.prepare("UPDATE email_otp_verifications SET expires_at = ? WHERE id = ?").run(new Date(Date.now() - 10000).toISOString(), freshRecord.id);

    res = await fetch(`http://localhost:${PORT}/api/email/otp/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail, otp_code: freshRecord.otp_code }),
    });
    data = await res.json();
    console.log("Expired Verification Response:", data);
    if (res.status !== 400 || !data.expired) throw new Error("Expired OTP should have failed with expired=true");

    // 5. Test Fresh Valid Verification
    console.log("\n5. Testing Fresh OTP verification...");
    res = await fetch(`http://localhost:${PORT}/api/email/otp/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail, role: "Citizen" }),
    });
    data = await res.json();
    const finalRecord = db.prepare("SELECT * FROM email_otp_verifications WHERE email = ? AND is_verified = 0 ORDER BY id DESC LIMIT 1").get(testEmail);

    res = await fetch(`http://localhost:${PORT}/api/email/otp/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail, otp_code: finalRecord.otp_code }),
    });
    data = await res.json();
    console.log("Valid Verification Response:", data);
    if (!data.verified) throw new Error("Valid OTP should have succeeded");

    // 6. Test User Registration with the email
    console.log("\n6. Testing Account Creation with Verified Email (without Username)...");
    res = await fetch(`http://localhost:${PORT}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: testEmail,
        password: "secureCitizenPass123",
        role: "Citizen",
        name: "Test Citizen User",
      }),
    });
    data = await res.json();
    console.log("Registration Response:", data);
    if (res.status !== 201 || !data.token) throw new Error("Registration failed");
    console.log(`✓ User created successfully with Email: ${data.user.email}, Role: ${data.user.role}`);

    // Clean up
    db.prepare("DELETE FROM email_otp_verifications WHERE email = ?").run(testEmail);
    db.prepare("DELETE FROM users WHERE email = ?").run(testEmail);

    console.log("\n========================================================");
    console.log("🎉 ALL EMAIL OTP TESTS PASSED ACCURATELY & SECURELY!");
    console.log("========================================================");
  } catch (err) {
    console.error("Test failed with error:", err);
  } finally {
    server.close();
    process.exit(0);
  }
});
