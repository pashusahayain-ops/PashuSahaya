/**
 * Dashboard session.
 *
 * The token/user are saved locally so a signed-in user does not have to log in
 * again on reload. They are never treated as trusted authorization: App.jsx
 * validates the saved token with GET /api/auth/me before any dashboard opens.
 * A missing/invalid/revoked token is cleared and the login layer opens.
 */

const TOKEN_KEY = "token";
const USER_KEY = "user";
const ROLE_KEY = "role";

let currentSession = null;

function readPersistedSession() {
  try {
    const token = localStorage.getItem(TOKEN_KEY) || "";
    if (!token) return null;
    const rawUser = localStorage.getItem(USER_KEY);
    let user = null;
    if (rawUser) {
      try { user = JSON.parse(rawUser); } catch (e) { user = null; }
    }
    return { token, user };
  } catch (e) {
    return null;
  }
}

export function setSession(next) {
  if (!next || !next.token) {
    clearAllAuth();
    return null;
  }

  const user = next.user || null;
  currentSession = { token: next.token, user };

  try {
    localStorage.setItem(TOKEN_KEY, next.token);
    localStorage.setItem(USER_KEY, typeof user === "string" ? user : JSON.stringify(user));
    const role = user && typeof user === "object" ? user.role : "";
    if (role) localStorage.setItem(ROLE_KEY, String(role));
  } catch (e) {
    /* private mode / storage unavailable: memory session still works */
  }

  return currentSession;
}

/** Refresh an already-saved session from a validated /api/auth/me response. */
export function restoreSession(next) {
  if (!next || !next.token) {
    clearAllAuth();
    return null;
  }
  currentSession = { token: next.token, user: next.user || null };
  return currentSession;
}

export function getSession() {
  if (currentSession?.token) return currentSession;
  currentSession = readPersistedSession();
  return currentSession;
}

export function getToken() {
  return getSession()?.token || "";
}

export function clearSession() {
  currentSession = null;
}

/** Remove saved auth after logout or a failed server validation. */
export function clearAllAuth() {
  currentSession = null;
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(ROLE_KEY);
  } catch (e) {
    /* private mode / storage unavailable */
  }
}

export default {
  setSession,
  restoreSession,
  getSession,
  getToken,
  clearSession,
  clearAllAuth,
};
