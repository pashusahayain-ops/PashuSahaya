// Shared secret for backend-to-backend AI calls (currently the WhatsApp bridge).
// Generated once per process so a browser client cannot impersonate an internal
// caller and read/write the `whatsapp:` session namespace.
const crypto = require("crypto");

const INTERNAL_AI_HEADER = "x-pashusahay-internal";
const INTERNAL_AI_TOKEN = process.env.INTERNAL_AI_TOKEN || crypto.randomBytes(24).toString("hex");

function isInternalAiCall(req) {
  try {
    return String(req.get(INTERNAL_AI_HEADER) || "") === INTERNAL_AI_TOKEN;
  } catch (_) {
    return false;
  }
}

module.exports = { INTERNAL_AI_HEADER, INTERNAL_AI_TOKEN, isInternalAiCall };
