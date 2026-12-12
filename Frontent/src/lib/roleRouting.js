/**
 * Shared login → portal routing.
 *
 * The backend decides the real role of an authenticated user. Known seeded
 * usernames are used only to pick the correct portal when the backend role is
 * missing; they are never treated as credentials or a login shortcut.
 */

export const PORTALS = {
  CITIZEN: { hash: "#citizen", storageRole: "CITIZEN" },
  NGO: { hash: "#ngo", storageRole: "NGO" },
  VET: { hash: "#veterinary", storageRole: "VETERINARY" },
  GOV: { hash: "#government", storageRole: "GOVERNMENT" },
};

/** Known seeded usernames — used only for portal routing, never for auth. */
export const KNOWN_ACCOUNTS = {
  citizen1: { key: "CITIZEN" },
  ngo1: { key: "NGO" },
  vet1: { key: "VET" },
  admin: { key: "GOV" },
};

const BACKEND_ROLE_TO_KEY = {
  CITIZEN: "CITIZEN",
  FARMER: "CITIZEN",
  USER: "CITIZEN",
  NGO: "NGO",
  RESCUE: "NGO",
  VETERINARY: "VET",
  VETERINARIAN: "VET",
  VET: "VET",
  GOVERNMENT: "GOV",
  GOV: "GOV",
  ADMIN: "GOV",
  AUTHORITY: "GOV",
};

export function normalizeUsername(username) {
  return String(username || "").trim().toLowerCase();
}

export function knownAccountFor(username) {
  return KNOWN_ACCOUNTS[normalizeUsername(username)] || null;
}

/**
 * Resolve the portal key for a login.
 * The backend role wins; a known username is only a fallback when the backend
 * response carries no usable role (for example the postMessage bridge).
 */
export function portalKeyFor({ username, role, fallbackKey } = {}) {
  const fromBackend = BACKEND_ROLE_TO_KEY[String(role || "").trim().toUpperCase()];
  if (fromBackend) return fromBackend;

  const known = knownAccountFor(username);
  if (known) return known.key;

  return PORTALS[fallbackKey] ? fallbackKey : "CITIZEN";
}

export function routeForUser({ username, role, fallbackKey } = {}) {
  const key = portalKeyFor({ username, role, fallbackKey });
  const portal = PORTALS[key] || PORTALS.CITIZEN;
  let hash = portal.hash;
  try {
    const currentQuery = (window.location.hash || "").split("?")[1] || "";
    const view = new URLSearchParams(currentQuery).get("view");
    if (view === "desktop" || view === "mobile") hash = `${portal.hash}?view=${view}`;
  } catch (e) { /* hash routing unavailable */ }
  return { key, hash, storageRole: portal.storageRole };
}
