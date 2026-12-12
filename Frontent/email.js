/**
 * PashuSahay Frontend Email Service Interface
 * Re-exports the modular email and OTP client functions from src/lib/email.js
 */
export {
  requestEmailOtp,
  resendEmailOtp,
  verifyEmailOtp,
  registerUserWithOtp,
} from "./src/lib/email.js";

export { default } from "./src/lib/email.js";
