const jwt = require("jsonwebtoken");
const { getConfig } = require("./config");

let cache = { token: null, expiresAt: 0, mode: null, email: null };

async function getServiceAccountToken(cfg) {
  const email = cfg.serviceAccount.client_email;
  const now = Math.floor(Date.now() / 1000);
  if (cache.token && cache.mode === "service_account" && cache.email === email && cache.expiresAt > now + 60) {
    return cache.token;
  }

  const assertion = jwt.sign(
    {
      iss: email,
      scope: cfg.scope,
      aud: cfg.tokenUrl,
      iat: now,
      exp: now + 3600,
    },
    cfg.serviceAccount.private_key,
    { algorithm: "RS256" }
  );

  const res = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  const text = await res.text();
  let payload;
  try { payload = JSON.parse(text); } catch { payload = { raw: text }; }

  if (!res.ok || !payload.access_token) {
    const err = new Error(`Google token exchange failed (${res.status}): ${payload.error_description || payload.error || text}`);
    err.status = res.status;
    throw err;
  }

  cache = {
    token: payload.access_token,
    expiresAt: now + Number(payload.expires_in || 3600),
    mode: "service_account",
    email,
  };
  return cache.token;
}

async function getOAuthToken(cfg) {
  const oauth = cfg.oauth;
  const now = Math.floor(Date.now() / 1000);
  if (cache.token && cache.mode === "oauth" && cache.expiresAt > now + 60) {
    return cache.token;
  }

  const res = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: oauth.clientId,
      client_secret: oauth.clientSecret,
      refresh_token: oauth.refreshToken,
      grant_type: "refresh_token",
    }),
  });

  const text = await res.text();
  let payload;
  try { payload = JSON.parse(text); } catch { payload = { raw: text }; }

  if (!res.ok || !payload.access_token) {
    const err = new Error(`Google OAuth refresh failed (${res.status}): ${payload.error_description || payload.error || text}`);
    err.status = res.status;
    throw err;
  }

  cache = {
    token: payload.access_token,
    expiresAt: now + Number(payload.expires_in || 3600),
    mode: "oauth",
    email: null,
  };
  return cache.token;
}

async function getAccessToken() {
  const cfg = getConfig();
  if (cfg.mode === "oauth") return getOAuthToken(cfg);
  if (cfg.mode === "service_account") return getServiceAccountToken(cfg);
  const err = new Error("Google Drive is not configured");
  err.status = 503;
  throw err;
}

function clearTokenCache() {
  cache = { token: null, expiresAt: 0, mode: null, email: null };
}

module.exports = { getAccessToken, clearTokenCache };
