const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const db = require("../db");
const { authRequired, detectPlatform, logAudit, JWT_SECRET } = require("../middleware/auth");

const ROLE_MAP = {
  Citizen: "CITIZEN",
  "Rescue Org": "NGO",
  "BVSc Vet": "VETERINARY",
  Authority: "GOVERNMENT",
  Gov: "GOVERNMENT",
};

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

router.post("/login", (req, res) => {
  const { username, password, role, platform: bodyPlatform, device_info } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: "username and password required" });
  }

  const user = db.prepare("SELECT * FROM users WHERE username = ? OR (email IS NOT NULL AND email = ?)").get(username, username);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: "Invalid credentials" });
  }
  if (user.status !== "Active") {
    return res.status(403).json({ error: "Account is not active. Please contact the administrator." });
  }
  if (role) {
    const requestedRole = String(ROLE_MAP[role] || role).trim().toUpperCase();
    const actualRole = String(user.role || "").trim().toUpperCase();
    if (requestedRole && actualRole && requestedRole !== actualRole) {
      return res.status(403).json({
        error: `This account is registered as ${actualRole}, not ${requestedRole}. Please sign in through the ${actualRole} portal.`,
        code: "ROLE_MISMATCH",
        actualRole,
        requestedRole,
      });
    }
  }

  const platform = (bodyPlatform && (bodyPlatform === "mobile" || bodyPlatform === "desktop"))
    ? bodyPlatform
    : detectPlatform(req);

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role, name: user.name, platform },
    JWT_SECRET,
    { expiresIn: "24h" }
  );

  const tokenHash = hashToken(token);
  const ip = req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "127.0.0.1";
  const devInfo = device_info || req.headers["user-agent"] || (platform === "mobile" ? "Mobile Client" : "Desktop Workstation");

  // Record active device session (separating mobile and desktop)
  try {
    db.prepare(`
      INSERT INTO device_sessions (user_id, token_hash, platform, device_info, ip_address, is_active, last_active_at)
      VALUES (?, ?, ?, ?, ?, 1, datetime('now'))
    `).run(user.id, tokenHash, platform, devInfo, String(ip));
  } catch (err) {
    console.warn("[device_session login error]", err.message);
  }

  // Audit log
  req.user = user;
  req.clientPlatform = platform;
  logAudit(req, {
    action: "USER_LOGIN",
    entity_type: "USER",
    entity_id: user.id,
    details: { platform, ip, device: devInfo },
  });

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      name: user.name,
      platform,
    },
  });
});

router.post("/register", (req, res) => {
  const { username, password, role, name, platform: bodyPlatform, email, phone, registrationToken } = req.body || {};
  const finalUsername = (username || email || `user_${Date.now()}`).trim();
  const cleanEmail = String(email || username || "").trim().toLowerCase();

  if (!password || (!username && !email)) {
    return res.status(400).json({ error: "Email and password required" });
  }

  // Cryptographic Proof of Email OTP Verification (Anti-MITM / Anti-Bypass)
  let verifiedRecordId = null;
  if (registrationToken) {
    try {
      const decoded = jwt.verify(registrationToken, JWT_SECRET);
      if (decoded.purpose !== "ACCOUNT_REGISTRATION") {
        return res.status(403).json({ error: "Invalid registration token purpose" });
      }
      if (decoded.email && decoded.email.toLowerCase() !== cleanEmail) {
        return res.status(403).json({ error: "Registration token does not match the registration email" });
      }
      if (!decoded.otpRecordId) {
        return res.status(403).json({ error: "Verification token is incomplete. Please verify your email again." });
      }
      const otpRow = db.prepare(
        "SELECT id, is_verified, expires_at FROM email_otp_verifications WHERE id = ?"
      ).get(decoded.otpRecordId);
      if (!otpRow || otpRow.is_verified !== 1 || new Date(otpRow.expires_at).getTime() <= Date.now()) {
        return res.status(403).json({ error: "Verification token expired or already consumed. Please verify your email again." });
      }
      verifiedRecordId = otpRow.id;
    } catch (err) {
      return res.status(403).json({ error: "Invalid or expired registration token. Please complete OTP verification." });
    }
  } else {
    // If registrationToken is omitted, check for active unconsumed verified OTP row in DB
    const activeVerifiedOtp = db.prepare(`
      SELECT id, expires_at FROM email_otp_verifications
      WHERE email = ? AND is_verified = 1
      ORDER BY id DESC LIMIT 1
    `).get(cleanEmail);
    const otpStillValid =
      activeVerifiedOtp && new Date(activeVerifiedOtp.expires_at).getTime() > Date.now();

    if (!otpStillValid) {
      return res.status(403).json({
        error: "Email verification required. Please verify your email address via OTP before completing registration.",
        otpRequired: true,
      });
    }
    if (activeVerifiedOtp) {
      verifiedRecordId = activeVerifiedOtp.id;
    }
  }

  const existing = db.prepare("SELECT id FROM users WHERE username = ? OR (email IS NOT NULL AND email = ?)").get(finalUsername, email || "");
  if (existing) return res.status(409).json({ error: "An account with this email/username already exists" });

  // Self-service registration may only create public roles. Government and
  // staff accounts are provisioned by an administrator; otherwise anyone with
  // an email could register as "Authority" and reach the governance routes.
  const requestedRole = ROLE_MAP[role] || role || "CITIZEN";
  const PUBLIC_SELF_REGISTER_ROLES = new Set(["CITIZEN", "NGO", "VETERINARY"]);
  if (!PUBLIC_SELF_REGISTER_ROLES.has(requestedRole)) {
    return res.status(403).json({
      error: "This role cannot be self-registered. Government and official accounts are provisioned by the administrator. Please register as Citizen, Rescue Org or BVSc Vet, or contact your district office.",
      adminProvisioned: true,
    });
  }
  const r = requestedRole;
  const hash = bcrypt.hashSync(password, 10);
  const platform = (bodyPlatform && (bodyPlatform === "mobile" || bodyPlatform === "desktop"))
    ? bodyPlatform
    : detectPlatform(req);

  const info = db.prepare(`
    INSERT INTO users (username, password, role, name, email, phone, status)
    VALUES (?, ?, ?, ?, ?, ?, 'Active')
  `).run(finalUsername, hash, r, name || finalUsername, email || null, phone || null);

  // Consume the verified OTP record immediately (is_verified = 2) to prevent token replay attacks
  if (verifiedRecordId) {
    try {
      db.prepare("UPDATE email_otp_verifications SET is_verified = 2, updated_at = datetime('now') WHERE id = ?").run(verifiedRecordId);
    } catch (err) {
      console.warn("[email_otp_verifications consume error]", err.message);
    }
  }

  const user = db.prepare("SELECT id, username, role, name, email, phone FROM users WHERE id = ?").get(info.lastInsertRowid);

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role, name: user.name, platform },
    JWT_SECRET,
    { expiresIn: "24h" }
  );

  const tokenHash = hashToken(token);
  const ip = req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "127.0.0.1";
  const devInfo = req.headers["user-agent"] || (platform === "mobile" ? "Mobile Client" : "Desktop Workstation");

  try {
    db.prepare(`
      INSERT INTO device_sessions (user_id, token_hash, platform, device_info, ip_address, is_active, last_active_at)
      VALUES (?, ?, ?, ?, ?, 1, datetime('now'))
    `).run(user.id, tokenHash, platform, devInfo, String(ip));
  } catch (err) {
    console.warn("[device_session register error]", err.message);
  }

  req.user = user;
  req.clientPlatform = platform;
  logAudit(req, {
    action: "USER_REGISTER",
    entity_type: "USER",
    entity_id: user.id,
    details: { platform, role: r },
  });

  res.status(201).json({ token, user, platform });
});

router.get("/me", authRequired, (req, res) => {
  const user = db.prepare("SELECT id, username, role, name, email, phone, badge_number, status, created_at FROM users WHERE id = ?").get(req.user.id);
  if (!user) return res.status(404).json({ error: "User not found" });

  const sessions = db.prepare(`
    SELECT id, platform, device_info, ip_address, is_active, last_active_at, created_at
    FROM device_sessions
    WHERE user_id = ? AND is_active = 1
    ORDER BY id DESC
  `).all(req.user.id);

  res.json({
    user,
    current_platform: req.clientPlatform,
    active_sessions: sessions,
  });
});

router.get("/sessions", authRequired, (req, res) => {
  const sessions = db.prepare(`
    SELECT id, platform, device_info, ip_address, is_active, last_active_at, created_at
    FROM device_sessions
    WHERE user_id = ?
    ORDER BY id DESC
  `).all(req.user.id);
  res.json({ sessions, current_platform: req.clientPlatform });
});

router.post("/logout", authRequired, (req, res) => {
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  if (token) {
    const tokenHash = hashToken(token);
    db.prepare("UPDATE device_sessions SET is_active = 0 WHERE token_hash = ?").run(tokenHash);
  }
  logAudit(req, {
    action: "USER_LOGOUT",
    entity_type: "USER",
    entity_id: req.user.id,
    details: { platform: req.clientPlatform },
  });
  res.json({ success: true, message: "Logged out from this device session" });
});

module.exports = router;
