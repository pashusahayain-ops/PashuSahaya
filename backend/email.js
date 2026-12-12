/**
 * PashuSahay Automated Email Service
 * Powered by Node.js nodemailer & Gmail SMTP
 */
require("dotenv").config();
const nodemailer = require("nodemailer");

const GMAIL_USER = process.env.GMAIL_USER || "Pashusahaya.in@gmail.com";
const GMAIL_APP_PASSWORD = String(process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
if (!GMAIL_APP_PASSWORD) {
  console.warn("[email] GMAIL_APP_PASSWORD is not set — email dispatch is disabled. Set it in backend/.env");
}

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: GMAIL_USER,
    pass: GMAIL_APP_PASSWORD,
  },
  tls: {
    rejectUnauthorized: true,
    minVersion: "TLSv1.2",
  },
});

/**
 * Sends generic plain text or HTML email
 */
async function sendEmail(to, subject, message, html = null) {
  try {
    const result = await transporter.sendMail({
      from: `PashuSahay National Animal Welfare Network <${GMAIL_USER}>`,
      to: to,
      subject: subject,
      text: message,
      html: html || message.replace(/\n/g, "<br>"),
    });

    console.log("[email.js] Email sent successfully:", result.messageId, "to", to);
    return { success: true, messageId: result.messageId, status: "sent", to };
  } catch (error) {
    console.error("[email.js] Dispatch error:", error.message);
    return { success: false, error: error.message, status: "failed" };
  }
}

/**
 * Sends secure 6-digit verification OTP email (Strictly valid for 5 minutes)
 */
async function sendOtp(to, otpCode, role = "Citizen", expiresInMinutes = 5) {
  const subject = `🔐 [${otpCode}] Your PashuSahay Verification Code (Valid for ${expiresInMinutes} mins)`;
  const text = `Dear ${to},\n\nYour PashuSahay (${role}) verification OTP code is: ${otpCode}.\n\nStrictly valid for ${expiresInMinutes} minutes only. Do not share this code with anyone.\n\nHelpline: 1962`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #cfe2d8; border-radius: 12px; overflow: hidden; background: #ffffff;">
      <div style="background: linear-gradient(135deg, #021e1d 0%, #0b352a 100%); padding: 22px 26px; border-bottom: 3px solid #d9a441;">
        <h1 style="color: #ffffff; font-size: 20px; margin: 0;">🛡️ PashuSahay / পশুসহায়</h1>
        <p style="color: #d1e7dd; font-size: 12px; margin: 4px 0 0;">National Animal Welfare & Emergency Grid • Toll-Free: 1962</p>
      </div>
      <div style="padding: 26px 28px;">
        <p style="color: #1e2925; font-size: 14px; margin-top: 0;">Dear <b>${to}</b>,</p>
        <p style="color: #374151; font-size: 13.5px;">Your One-Time Passcode (OTP) for registering as <b>${role}</b>:</p>
        <div style="background: #f0faf5; border: 2px dashed #0f5a45; border-radius: 10px; padding: 20px; text-align: center; margin: 20px 0;">
          <div style="font-size: 11px; color: #047857; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase;">6-Digit OTP Code</div>
          <div style="font-size: 38px; font-weight: 800; letter-spacing: 0.25em; color: #0b352a; font-family: monospace; padding: 6px 0;">${otpCode}</div>
          <div style="display: inline-block; background: #fee2e2; border: 1px solid #f87171; color: #991b1b; padding: 4px 12px; border-radius: 99px; font-size: 12px; font-weight: 700;">⏱ Strictly valid for ${expiresInMinutes} minutes only</div>
        </div>
        <p style="color: #64748b; font-size: 12px; margin-bottom: 0;">🔒 <b>Anti-MITM Security Advisory:</b> Never share this OTP with anyone. PashuSahay will never ask for your code over phone or chat.</p>
      </div>
      <div style="background: #061e18; padding: 16px 20px; text-align: center; color: #94ab9f; font-size: 11px;">
        National Animal Emergency Toll-Free: 1962 | PCA Act 1960 Statutory Grid
      </div>
    </div>
  `;

  return sendEmail(to, subject, text, html);
}

module.exports = {
  transporter,
  sendEmail,
  sendOtp,
};

// If run directly: node email.js
if (require.main === module) {
  console.log("Testing standalone email.js dispatch via Gmail SMTP...");
  sendEmail(
    "deyaniketh320@gmail.com",
    "Automated Message",
    "Hello! This is an automatic email from Node.js."
  ).then(res => {
    console.log("Standalone result:", res);
  });
}
