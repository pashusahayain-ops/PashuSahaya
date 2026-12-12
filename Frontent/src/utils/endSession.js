/**
 * Shared sign-out used by every dashboard.
 *
 * Revoking the server-side device_session matters because the token would
 * otherwise remain valid. The token itself now lives only in memory; no
 * localStorage token/user is written by the login flows.
 */
import { getToken, clearAllAuth } from "../lib/session.js";

export async function endSession(redirectUrl) {
  const token = getToken();

  if (token) {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        keepalive: true,
      });
    } catch (e) {
      /* offline: local sign-out still proceeds */
    }
  }

  clearAllAuth();
  try { sessionStorage.clear(); } catch (e) { /* storage unavailable */ }

  const target =
    redirectUrl ||
    `${window.location.origin}${window.location.pathname.replace(/\/$/, "")}/`;
  window.location.hash = "";
  window.location.href = target;
}

export default endSession;
