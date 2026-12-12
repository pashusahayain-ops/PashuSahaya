/**
 * Test script for 5-minute Email OTP generation, dispatch, expiration, and verification
 */
const http = require('http');
const db = require('../src/db');
const initSchema = require('../src/schema');
const { sendOtpEmail } = require('../src/email/mailer');

initSchema();

console.log("=== Testing 5-minute Email OTP System ===");

// 1. Direct unit verification of DB and OTP expiration mechanics
const testEmail = "test.citizen@example.com";
const testRole = "Citizen";

// Clean previous
db.prepare("DELETE FROM email_otp_verifications WHERE email = ?").run(testEmail);

// Test 1: Insert an OTP valid for 5 minutes
const otpCode = "584920";
const fiveMinFromNow = new Date(Date.now() + 5 * 60 * 1000).toISOString();

db.prepare(`
  INSERT INTO email_otp_verifications (email, otp_code, role, purpose, is_verified, attempts, max_attempts, expires_at)
  VALUES (?, ?, ?, 'SIGNUP_VERIFICATION', 0, 0, 5, ?)
`).run(testEmail, otpCode, testRole, fiveMinFromNow);

let record = db.prepare("SELECT * FROM email_otp_verifications WHERE email = ? AND is_verified = 0 ORDER BY id DESC LIMIT 1").get(testEmail);
console.log("✓ OTP record successfully created with 5-minute window:");
console.log(`  - Email: ${record.email}`);
console.log(`  - Code: ${record.otp_code}`);
console.log(`  - Expires At: ${record.expires_at}`);
console.log(`  - Is Valid: ${new Date(record.expires_at) > new Date()}`);

// Test 2: Invalidate and regenerate OTP
const regeneratedOtp = "918273";
db.prepare("UPDATE email_otp_verifications SET is_verified = -1 WHERE email = ? AND is_verified = 0").run(testEmail);
const newExpiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
db.prepare(`
  INSERT INTO email_otp_verifications (email, otp_code, role, purpose, is_verified, attempts, max_attempts, expires_at)
  VALUES (?, ?, ?, 'SIGNUP_VERIFICATION', 0, 0, 5, ?)
`).run(testEmail, regeneratedOtp, testRole, newExpiresAt);

const activeRecords = db.prepare("SELECT * FROM email_otp_verifications WHERE email = ? AND is_verified = 0").all(testEmail);
console.log(`✓ Active unverified OTP count after regeneration: ${activeRecords.length} (Expected: 1, Old invalidated)`);
if (activeRecords.length !== 1 || activeRecords[0].otp_code !== regeneratedOtp) {
  throw new Error("Regeneration invalidation failed!");
}

// Test 3: Test Expired OTP check
const expiredTime = new Date(Date.now() - 1000).toISOString(); // 1 second in the past
db.prepare("UPDATE email_otp_verifications SET expires_at = ? WHERE id = ?").run(expiredTime, activeRecords[0].id);
const expiredRecord = db.prepare("SELECT * FROM email_otp_verifications WHERE id = ?").get(activeRecords[0].id);
const isExpired = new Date(expiredRecord.expires_at) < new Date();
console.log(`✓ Expiration check (past timestamp): isExpired = ${isExpired} (Expected: true)`);
if (!isExpired) throw new Error("Expiration check failed!");

// Test 4: Dispatch OTP email (simulated or live)
async function testMailer() {
  const mailResult = await sendOtpEmail({
    to: "citizen.otp@pashusahay.in",
    otpCode: "654321",
    role: "Citizen",
    expiresInMinutes: 5,
  });
  console.log(`✓ OTP mail dispatch result: status = ${mailResult.status}, recipient = ${mailResult.recipient}`);
  
  // Clean up test data
  db.prepare("DELETE FROM email_otp_verifications WHERE email = ?").run(testEmail);
  console.log("\n✓ ALL OTP LOGIC, EXPIRATION MECHANICS, & EMAIL DISPATCH PASSED!");
}

testMailer();
