const crypto = require("crypto");
const { authRequired, detectPlatform } = require("../middleware/auth");

/**
 * Same-device admin gate for the local storage console.
 *
 * Visiting /storage-admin sets a short-lived HttpOnly, SameSite=Strict cookie.
 * Write buttons on that page also send x-storage-admin: 1, so a cross-site
 * request cannot reuse the cookie without a CORS preflight. Bearer tokens from
 * real logged-in users continue to work as before.
 */
const COOKIE_NAME = "psl_storage_admin";
const HEADER_NAME = "x-storage-admin";
const TOKEN = process.env.STORAGE_ADMIN_TOKEN || crypto.randomBytes(24).toString("hex");

function setCookie(res) {
  res.cookie(COOKIE_NAME, TOKEN, {
    httpOnly: true,
    sameSite: "strict",
    maxAge: 12 * 60 * 60 * 1000,
    secure: String(process.env.NODE_ENV || "").toLowerCase() === "production",
  });
}

function readCookie(req) {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === COOKIE_NAME) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function hasLocalAdminSession(req) {
  return readCookie(req) === TOKEN && String(req.headers[HEADER_NAME] || "") === "1";
}

function writeGuard(req, res, next) {
  const open = String(process.env.STORAGE_OPEN || "false").toLowerCase() === "true";
  if (open) return next();

  const authorization = String(req.headers.authorization || "");
  if (authorization.startsWith("Bearer ")) return authRequired(req, res, next);

  if (hasLocalAdminSession(req)) {
    req.clientPlatform = detectPlatform(req);
    req.user = { id: null, role: "LOCAL_ADMIN", name: "Local Storage Admin" };
    return next();
  }

  return res.status(401).json({
    error: "Storage admin access required. Open /storage-admin on this device.",
  });
}

module.exports = {
  COOKIE_NAME,
  HEADER_NAME,
  TOKEN,
  setCookie,
  hasLocalAdminSession,
  writeGuard,
};
