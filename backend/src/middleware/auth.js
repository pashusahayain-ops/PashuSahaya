const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const db = require("../db");

// Never ship a predictable signing key. If JWT_SECRET is missing (local demo),
// generate an ephemeral key so tokens cannot be forged by anyone who knows the
// source code. Tokens then expire with the process, which is the safe default.
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString("hex");
if (!process.env.JWT_SECRET) {
  console.warn("[auth] JWT_SECRET is not set — using an ephemeral secret. Set JWT_SECRET in backend/.env for persistent sessions.");
}

/**
 * Accurately detects whether the client is a mobile device or desktop browser.
 * Respects explicit header 'x-client-platform', query parameter 'platform',
 * or parses User-Agent headers.
 */
function detectPlatform(req) {
  const custom = req.headers["x-client-platform"];
  if (custom && (custom.toLowerCase() === "mobile" || custom.toLowerCase() === "desktop")) {
    return custom.toLowerCase();
  }
  const queryPlatform = req.query?.platform;
  if (queryPlatform && (queryPlatform.toLowerCase() === "mobile" || queryPlatform.toLowerCase() === "desktop")) {
    return queryPlatform.toLowerCase();
  }
  const ua = (req.headers["user-agent"] || "").toLowerCase();
  if (/android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini|mobile/i.test(ua)) {
    return "mobile";
  }
  return "desktop";
}

function tokenHash(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Verifies the JWT AND that its device session is still active. Without the
 * session check, logout/deactivation has no effect until the 24h token expires.
 */
function authRequired(req, res, next) {
  req.clientPlatform = detectPlatform(req);
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Missing token" });
  try {
    const claims = jwt.verify(token, JWT_SECRET);
    const session = db
      .prepare("SELECT is_active FROM device_sessions WHERE token_hash = ? ORDER BY id DESC LIMIT 1")
      .get(tokenHash(token));
    if (!session || session.is_active !== 1) {
      return res.status(401).json({ error: "Session expired or logged out" });
    }
    const user = db.prepare("SELECT id, role, status FROM users WHERE id = ?").get(claims.id);
    if (!user || user.status !== "Active") {
      return res.status(403).json({ error: "Account is not active" });
    }
    req.user = claims;
    next();
  } catch (e) {
    return res.status(401).json({ error: "Invalid token" });
  }
}

function optionalAuth(req, res, next) {
  req.clientPlatform = detectPlatform(req);
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (token) {
    try {
      req.user = jwt.verify(token, JWT_SECRET);
    } catch (e) {
      // pass through as guest
    }
  }
  next();
}

function roleRequired(...roles) {
  const normalizedRoles = roles.map((r) => r.toUpperCase());
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Unauthenticated" });
    const userRole = (req.user.role || "").toUpperCase();
    const aliases = {
      "BVSC VET": "VETERINARY",
      "RESCUE ORG": "NGO",
      "AUTHORITY": "GOVERNMENT",
      "GOV": "GOVERNMENT",
      "CITIZEN": "CITIZEN",
    };
    const effectiveRole = aliases[userRole] || userRole;
    const match = normalizedRoles.some(
      (r) => r === effectiveRole || r === userRole || aliases[r] === effectiveRole
    );
    if (!match) {
      return res.status(403).json({ error: "Forbidden: insufficient permissions" });
    }
    next();
  };
}

/**
 * Logs security audit actions to the relational audit_logs table,
 * recording user id, actor, action, target entity, platform (mobile/desktop), IP, and details.
 */
function logAudit(req, { action, entity_type, entity_id = null, details = null }) {
  try {
    const userId = req.user?.id || null;
    const actorName = req.user?.name || req.user?.username || "Anonymous";
    const platform = req.clientPlatform || detectPlatform(req);
    const ip = req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "127.0.0.1";
    const detailsStr = typeof details === "object" ? JSON.stringify(details) : details;

    db.prepare(`
      INSERT INTO audit_logs (user_id, actor_name, action, entity_type, entity_id, platform, ip_address, details)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(userId, actorName, action, entity_type, entity_id ? String(entity_id) : null, platform, String(ip), detailsStr);
  } catch (err) {
    console.warn("[audit_log error]", err.message);
  }
}

module.exports = { authRequired, optionalAuth, roleRequired, detectPlatform, logAudit, JWT_SECRET };
