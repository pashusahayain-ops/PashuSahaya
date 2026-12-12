const express = require("express");
const router = express.Router();
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const db = require("../db");
const { authRequired, optionalAuth, roleRequired, logAudit, JWT_SECRET } = require("../middleware/auth");
const {
  GMAIL_USER,
  verifyConnection,
  sendMail,
  sendOtpEmail,
  sendTestEmail,
} = require("../email/mailer");

const OTP_PEPPER = process.env.OTP_PEPPER || JWT_SECRET;

/**
 * Generates an HMAC-SHA256 hash of the normalized email + OTP code.
 * Ensures that OTP codes are NEVER stored in plaintext in the database (at-rest protection).
 */
function hashOtp(email, code) {
  return crypto
    .createHmac("sha256", OTP_PEPPER)
    .update(String(email || "").trim().toLowerCase() + ":" + String(code || "").trim())
    .digest("hex");
}

/**
 * Issues a cryptographically signed Anti-MITM session challenge token.
 * Binds the client request to this specific email verification workflow.
 */
function generateOtpSessionToken(email) {
  return jwt.sign(
    {
      purpose: "EMAIL_OTP_CHALLENGE",
      email: String(email || "").trim().toLowerCase(),
      nonce: crypto.randomBytes(16).toString("hex"),
    },
    JWT_SECRET,
    { expiresIn: "5m" }
  );
}

/**
 * Issues a one-time cryptographic proof of successful verification.
 * Must be presented to POST /api/auth/register to prevent bypass and replay attacks.
 */
function generateRegistrationToken(email, role, otpRecordId) {
  return jwt.sign(
    {
      purpose: "ACCOUNT_REGISTRATION",
      email: String(email || "").trim().toLowerCase(),
      role,
      otpRecordId,
      nonce: crypto.randomBytes(16).toString("hex"),
    },
    JWT_SECRET,
    { expiresIn: "10m" }
  );
}

/**
 * GET /api/email/status
 * Returns Gmail SMTP connection status and email statistics
 */
router.get("/status", optionalAuth, async (_req, res) => {
  const conn = await verifyConnection();
  const totalEmails = db.prepare("SELECT COUNT(*) AS c FROM email_logs").get().c;
  const sentEmails = db.prepare("SELECT COUNT(*) AS c FROM email_logs WHERE status = 'sent'").get().c;
  const simulatedEmails = db.prepare("SELECT COUNT(*) AS c FROM email_logs WHERE status = 'simulated'").get().c;
  const failedEmails = db.prepare("SELECT COUNT(*) AS c FROM email_logs WHERE status = 'failed'").get().c;

  res.json({
    account: GMAIL_USER,
    smtp: "smtp.gmail.com",
    port: 465,
    status: conn,
    statistics: {
      total: totalEmails,
      sent_live: sentEmails,
      simulated: simulatedEmails,
      failed: failedEmails,
    },
  });
});

/**
 * POST /api/email/test
 * Sends a test email to verify the connection
 */
router.post("/test", authRequired, roleRequired("GOVERNMENT"), async (req, res) => {
  const { recipient } = req.body || {};
  const target = recipient || GMAIL_USER;
  const result = await sendTestEmail(target);

  logAudit(req, {
    action: "EMAIL_CONNECTION_TEST",
    entity_type: "EMAIL_SERVICE",
    entity_id: target,
    details: result,
  });

  res.json({
    account: GMAIL_USER,
    target,
    result,
  });
});

/**
 * GET /api/email/logs
 * Returns audit history of all automated emails sent
 */
router.get("/logs", authRequired, roleRequired("GOVERNMENT"), (req, res) => {
  const { limit = 50, template_type } = req.query;
  let sql = "SELECT * FROM email_logs WHERE 1=1";
  const params = [];

  if (template_type) {
    sql += " AND template_type = ?";
    params.push(template_type);
  }

  sql += " ORDER BY id DESC LIMIT ?";
  params.push(Number(limit));

  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

/**
 * POST /api/email/send
 * General automated email dispatch endpoint
 */
router.post("/send", authRequired, roleRequired("GOVERNMENT"), async (req, res) => {
  const { to, subject, html, text, template_type, reference_id } = req.body || {};
  if (!to || !subject || (!html && !text)) {
    return res.status(400).json({ error: "to, subject, and html/text content are required" });
  }

  const result = await sendMail({
    to,
    subject,
    html,
    text,
    templateType: template_type || "manual_dispatch",
    referenceId: reference_id || null,
  });

  logAudit(req, {
    action: "SEND_AUTOMATED_EMAIL",
    entity_type: "EMAIL",
    entity_id: to,
    details: { subject, status: result.status },
  });

  res.json(result);
});

/**
 * POST /api/email/otp/send
 * Cryptographically secured 6-digit Email OTP generation & dispatch with strict 5-minute validity.
 * Anti-MITM Features:
 *  1. Zero Plaintext DB Storage (HMAC-SHA256 hashed at rest with server pepper)
 *  2. Cryptographically signed otpSessionToken issued to client to bind the verification session
 *  3. Anti-flooding cooldown (minimum 20s between requests) + rate-limit (max 5 in 10 mins)
 *  4. Strict zero-leakage: OTP is never returned in HTTP response or logged
 */
router.post("/otp/send", async (req, res) => {
  const { email, role = "Citizen" } = req.body || {};
  const cleanEmail = String(email || "").trim().toLowerCase();

  if (!cleanEmail || !cleanEmail.includes("@") || !cleanEmail.includes(".")) {
    return res.status(400).json({ error: "A valid email address is required" });
  }

  // Check if an account is ALREADY registered with this email
  const existingUser = db.prepare("SELECT id, username, role FROM users WHERE username = ? OR (email IS NOT NULL AND email = ?)").get(cleanEmail, cleanEmail);
  if (existingUser) {
    return res.status(409).json({
      error: `An account is already registered with ${cleanEmail}. Please click "Back to Sign In" to access your dashboard.`,
      alreadyRegistered: true,
      existingRole: existingUser.role,
    });
  }

  // Anti-Flooding Cooldown: Require at least 20 seconds between consecutive OTP dispatches
  const lastOtp = db.prepare(`
    SELECT created_at FROM email_otp_verifications
    WHERE email = ? ORDER BY id DESC LIMIT 1
  `).get(cleanEmail);

  if (lastOtp && lastOtp.created_at) {
    const rawTime = String(lastOtp.created_at).includes("T") ? lastOtp.created_at : lastOtp.created_at.replace(" ", "T") + "Z";
    const lastTime = new Date(rawTime).getTime();
    const nowTime = Date.now();
    const diffSeconds = Math.floor((nowTime - lastTime) / 1000);
    if (!isNaN(diffSeconds) && diffSeconds >= 0 && diffSeconds < 20) {
      const waitSecs = 20 - diffSeconds;
      return res.status(429).json({
        error: `Please wait ${waitSecs} seconds before requesting a new verification code.`,
        retryAfter: waitSecs,
      });
    }
  }

  // Rate-limiting check: Prevent spam / MITM flooding (max 5 requests per 10 mins)
  const recentOtpCount = db.prepare(`
    SELECT COUNT(*) AS c FROM email_otp_verifications
    WHERE email = ? AND created_at > datetime('now', '-10 minutes')
  `).get(cleanEmail).c;

  if (recentOtpCount >= 5) {
    return res.status(429).json({
      error: "Too many OTP requests for this email. Please wait 10 minutes before requesting a new code.",
    });
  }

  try {
    // Generate secure cryptographically random 6-digit OTP
    const otpCode = crypto.randomInt(100000, 1000000).toString();
    // HMAC-SHA256 hash with server pepper for zero-knowledge storage
    const hashedCode = hashOtp(cleanEmail, otpCode);

    // Invalidate any existing unverified OTPs for this email address
    db.prepare(`
      UPDATE email_otp_verifications 
      SET is_verified = -1, updated_at = datetime('now')
      WHERE email = ? AND is_verified = 0
    `).run(cleanEmail);

    // Set expiration strictly to 5 minutes from now (ISO timestamp)
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    const insertInfo = db.prepare(`
      INSERT INTO email_otp_verifications (email, otp_code, role, purpose, is_verified, attempts, max_attempts, expires_at)
      VALUES (?, ?, ?, 'SIGNUP_VERIFICATION', 0, 0, 5, ?)
    `).run(cleanEmail, hashedCode, role, expiresAt);

    // Send email via nodemailer over strict TLS (Gmail SMTP or simulation)
    const emailResult = await sendOtpEmail({
      to: cleanEmail,
      otpCode,
      role,
      expiresInMinutes: 5,
    });

    logAudit(req, {
      action: "SEND_EMAIL_OTP",
      entity_type: "EMAIL_OTP",
      entity_id: cleanEmail,
      details: { role, expiresInMinutes: 5, status: emailResult.status },
    });

    if (emailResult.status !== "sent") {
      return res.status(500).json({
        error: emailResult.error
          ? `Gmail dispatch failed: ${emailResult.error}`
          : "Gmail SMTP dispatch failed. Please verify that GMAIL_APP_PASSWORD is set correctly in backend/.env.",
        deliveryStatus: emailResult.status || "failed",
      });
    }

    // Cryptographic Session Token: binds client session to this email request (prevents MITM session hijacking)
    const otpSessionToken = generateOtpSessionToken(cleanEmail);

    // Response: Strict ZERO-LEAKAGE Anti-MITM (OTP code is ONLY delivered to the user's Gmail inbox)
    res.json({
      success: true,
      message: `A secure 6-digit verification code has been dispatched to ${cleanEmail}. Strictly valid for 5 minutes.`,
      otpSessionToken,
      expiresInSeconds: 300,
      expiresAt,
      deliveryStatus: "sent",
    });
  } catch (err) {
    console.error("[OTP SEND ERROR]", err);
    res.status(500).json({ error: "Failed to generate or send OTP: " + err.message });
  }
});

/**
 * POST /api/email/otp/verify
 * Validates the 6-digit OTP code against the 5-minute expiration window & max attempts
 * Anti-MITM & Anti-Replay Features:
 *  1. Cryptographic session token verification (jwt.verify)
 *  2. Constant-time timing-safe comparison on HMAC-SHA256 hashes
 *  3. Maximum 5 attempts lockout
 *  4. Issues single-use registrationToken required for POST /api/auth/register
 */
router.post("/otp/verify", async (req, res) => {
  const { email, otp_code, otpSessionToken } = req.body || {};
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanCode = String(otp_code || "").trim();

  if (!cleanEmail || !cleanCode) {
    return res.status(400).json({ error: "Email and 6-digit OTP code are required" });
  }

  // 1. Cryptographic Anti-MITM Session Binding Verification (mandatory)
  if (!otpSessionToken) {
    return res.status(403).json({
      error: "OTP session token is required. Please request a fresh OTP.",
      sessionExpired: true,
    });
  }
  try {
    const decoded = jwt.verify(otpSessionToken, JWT_SECRET);
    if (decoded.purpose !== "EMAIL_OTP_CHALLENGE" || String(decoded.email || "").toLowerCase() !== cleanEmail) {
      return res.status(403).json({
        error: "Invalid or forged OTP session token. Please request a fresh OTP.",
        sessionTampered: true,
      });
    }
  } catch (err) {
    return res.status(403).json({
      error: "OTP session has expired or is invalid. Please request a fresh OTP.",
      sessionExpired: true,
    });
  }

  try {
    const record = db.prepare(`
      SELECT * FROM email_otp_verifications
      WHERE email = ? AND is_verified = 0
      ORDER BY id DESC LIMIT 1
    `).get(cleanEmail);

    if (!record) {
      return res.status(400).json({ 
        error: "No active verification code found for this email. Please request a new OTP." 
      });
    }

    // Check maximum attempts limit (brute-force protection)
    if (record.attempts >= record.max_attempts) {
      db.prepare("UPDATE email_otp_verifications SET is_verified = -2, updated_at = datetime('now') WHERE id = ?").run(record.id);
      return res.status(400).json({ 
        error: "Maximum verification attempts exceeded. Please regenerate a new OTP for security.",
        maxAttemptsExceeded: true 
      });
    }

    // Check strict 5-minute expiration
    const now = new Date();
    const expiryTime = new Date(record.expires_at);
    if (now.getTime() > expiryTime.getTime()) {
      db.prepare("UPDATE email_otp_verifications SET is_verified = -1, updated_at = datetime('now') WHERE id = ?").run(record.id);
      return res.status(400).json({ 
        error: "OTP code has expired (validity was 5 minutes). Please request a fresh OTP.",
        expired: true 
      });
    }

    // Constant-time cryptographic comparison against HMAC-SHA256 hash (Mitigates timing attacks & MITM probing)
    const candidateHash = hashOtp(cleanEmail, cleanCode);
    const bufRecord = Buffer.from(record.otp_code);
    const bufInput = Buffer.from(candidateHash);
    let isValid = false;

    if (bufRecord.length === bufInput.length) {
      isValid = crypto.timingSafeEqual(bufRecord, bufInput);
    } else if (record.otp_code.length === 6) {
      // Graceful fallback for any legacy plaintext row in db
      const bufPlain = Buffer.from(cleanCode);
      isValid = bufRecord.length === bufPlain.length && crypto.timingSafeEqual(bufRecord, bufPlain);
    }

    if (!isValid) {
      const newAttempts = record.attempts + 1;
      const remaining = record.max_attempts - newAttempts;
      db.prepare("UPDATE email_otp_verifications SET attempts = ?, updated_at = datetime('now') WHERE id = ?").run(newAttempts, record.id);
      
      return res.status(400).json({ 
        error: `Invalid OTP code. ${remaining > 0 ? `${remaining} attempts remaining.` : "Please regenerate a new OTP."}`,
        attemptsRemaining: remaining > 0 ? remaining : 0 
      });
    }

    // Validated successfully
    db.prepare("UPDATE email_otp_verifications SET is_verified = 1, updated_at = datetime('now') WHERE id = ?").run(record.id);

    // Generate single-use signed registration token (anti-bypass & anti-replay)
    const registrationToken = generateRegistrationToken(cleanEmail, record.role, record.id);

    logAudit(req, {
      action: "VERIFY_EMAIL_OTP",
      entity_type: "EMAIL_OTP",
      entity_id: cleanEmail,
      details: { record_id: record.id, status: "VERIFIED" },
    });

    res.json({
      success: true,
      verified: true,
      registrationToken,
      message: "Email verified successfully!",
    });
  } catch (err) {
    console.error("[OTP VERIFY ERROR]", err);
    res.status(500).json({ error: "Failed to verify OTP: " + err.message });
  }
});

module.exports = router;
