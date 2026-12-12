// Normalise user-supplied enum values to the exact strings allowed by the
// SQLite CHECK constraints. Unknown values fall back instead of producing a
// 500 from a constraint violation.
function pickEnum(value, allowed, fallback) {
  const raw = String(value == null ? "" : value).trim();
  if (!raw) return fallback;
  const exact = allowed.find((item) => item === raw);
  if (exact) return exact;
  const lower = raw.toLowerCase();
  const insensitive = allowed.find((item) => item.toLowerCase() === lower);
  if (insensitive) return insensitive;
  const synonyms = {
    po: "Oral",
    per_os: "Oral",
    "by mouth": "Oral",
    high: "HIGH",
    medium: "MEDIUM",
    low: "LOW",
    critical: "CRITICAL",
    contained: "CONTAINED",
    available: "Available",
    busy: "Busy",
    ready: "Ready",
    offline: "Offline"
  };
  if (Object.prototype.hasOwnProperty.call(synonyms, lower) && allowed.includes(synonyms[lower])) {
    return synonyms[lower];
  }
  return fallback;
}

module.exports = { pickEnum };
