/**
 * PashuSahay Frontend Email & OTP Client Service
 * Encapsulates all OTP request, regeneration, and verification operations.
 * Communicates with the Node.js backend (/api/email/otp/*)
 */

const API_BASE = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_API_BASE) || "";

/**
 * Initiates 6-digit Email OTP generation & dispatch
 * @param {string} email
 * @param {string} role
 * @returns {Promise<{success: boolean, message: string, expiresInSeconds: number, expiresAt: string}>}
 */
export async function requestEmailOtp(email, role = "Citizen") {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@") || !cleanEmail.includes(".")) {
    throw new Error("Please enter a valid email address");
  }

  const res = await fetch(`${API_BASE}/api/email/otp/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: cleanEmail, role }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Failed to dispatch verification email");
  }

  return data;
}

/**
 * Regenerates a fresh 5-minute OTP and invalidates any previous unverified OTPs
 * @param {string} email
 * @param {string} role
 * @returns {Promise<any>}
 */
export async function resendEmailOtp(email, role = "Citizen") {
  return requestEmailOtp(email, role);
}

/**
 * Verifies the 6-digit OTP code against the backend 5-minute validity window
 * @param {string} email
 * @param {string} otpCode
 * @param {string} [otpSessionToken] - Cryptographic Anti-MITM challenge token from requestEmailOtp
 * @returns {Promise<{success: boolean, verified: boolean, registrationToken?: string, message: string}>}
 */
export async function verifyEmailOtp(email, otpCode, otpSessionToken = null) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanCode = String(otpCode || "").trim();

  if (!cleanCode || cleanCode.length !== 6) {
    throw new Error("Please enter the complete 6-digit OTP code sent to your email");
  }

  const res = await fetch(`${API_BASE}/api/email/otp/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: cleanEmail, otp_code: cleanCode, otpSessionToken }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.verified) {
    throw new Error(data.error || "Verification failed. Please check the code and try again.");
  }

  return data;
}

/**
 * Verifies OTP and registers account, with seamless auto-login on conflict
 * @param {{fullName: string, email: string, password: string, role: string, otpCode: string, otpSessionToken?: string}} params
 * @returns {Promise<{user: any, token: string}>}
 */
export async function registerUserWithOtp({ fullName, email, password, role, otpCode, otpSessionToken = null }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanCode = String(otpCode || "").trim();

  // 1. Verify OTP first with Anti-MITM session binding
  const verifyData = await verifyEmailOtp(cleanEmail, cleanCode, otpSessionToken);

  // 2. Register account on backend with single-use registrationToken proof
  const regRes = await fetch(`${API_BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: cleanEmail,
      email: cleanEmail,
      password,
      role,
      name: fullName,
      fullName,
      registrationToken: verifyData?.registrationToken || null,
    }),
  });

  const regData = await regRes.json().catch(() => ({}));

  // If already registered (409 Conflict), attempt login with provided credentials
  if (regRes.status === 409) {
    const loginRes = await fetch(`${API_BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: cleanEmail,
        password,
        role,
      }),
    });
    const loginData = await loginRes.json().catch(() => ({}));
    if (!loginRes.ok) {
      throw new Error(regData.error || "An account with this email already exists. Please use Sign In.");
    }
    return {
      user: loginData.user || { username: cleanEmail, role, name: fullName, email: cleanEmail },
      token: loginData.token || null,
    };
  }

  if (!regRes.ok) {
    throw new Error(regData.error || "Registration failed. Please try again.");
  }

  return {
    user: regData.user || { username: cleanEmail, role, name: fullName, email: cleanEmail },
    token: regData.token || null,
  };
}

export default {
  requestEmailOtp,
  resendEmailOtp,
  verifyEmailOtp,
  registerUserWithOtp,
};
