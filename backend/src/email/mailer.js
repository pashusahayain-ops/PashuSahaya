const path = require("path");
const dotenv = require("dotenv");
const nodemailer = require("nodemailer");
const db = require("../db");

// Ensure environment variables are loaded
dotenv.config({ path: path.join(__dirname, "..", "..", ".env") });

const GMAIL_USER = process.env.GMAIL_USER || "Pashusahaya.in@gmail.com";
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD || "";
const EMAIL_FROM = process.env.EMAIL_FROM || `PashuSahay National Animal Welfare Network <${GMAIL_USER}>`;
const EMAIL_ENABLED = String(process.env.EMAIL_ENABLED || "true").toLowerCase() !== "false";
const EMAIL_ADMIN_NOTIFY = process.env.EMAIL_ADMIN_NOTIFY || GMAIL_USER;
const PUBLIC_APP_URL = (process.env.PUBLIC_APP_URL || "http://localhost:8080").replace(/\/$/, "");

let transporter = null;

function getTransporter() {
  try {
    dotenv.config({ path: path.join(__dirname, "..", "..", ".env"), override: true });
  } catch (err) {}

  const user = (process.env.GMAIL_USER || GMAIL_USER || "Pashusahaya.in@gmail.com").trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");

  if (!pass) {
    transporter = null;
    return null;
  }

  if (!transporter || transporter._currentPass !== pass || transporter._currentUser !== user) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user,
        pass,
      },
      tls: {
        rejectUnauthorized: true,
        minVersion: "TLSv1.2",
      },
    });
    transporter._currentPass = pass;
    transporter._currentUser = user;
  }

  return transporter;
}

/**
 * Checks if live Gmail SMTP is ready or operating in simulated development mode
 */
async function verifyConnection() {
  const t = getTransporter();
  if (!t) {
    return {
      connected: false,
      mode: "simulation",
      account: GMAIL_USER,
      message: "Simulation mode active. To send live emails, set 16-character GMAIL_APP_PASSWORD in backend/.env",
    };
  }

  try {
    await t.verify();
    return {
      connected: true,
      mode: "live",
      account: GMAIL_USER,
      message: `Successfully connected to Gmail SMTP (${GMAIL_USER}). Live email dispatch ready!`,
    };
  } catch (err) {
    return {
      connected: false,
      mode: "auth_error",
      account: GMAIL_USER,
      message: `Gmail SMTP authentication failed: ${err.message}. Ensure App Password is valid for ${GMAIL_USER}.`,
    };
  }
}

/**
 * Logs every email event to SQLite email_logs table
 */
function logEmailToDb({ recipient, subject, template_type, status, error_message = null, reference_id = null }) {
  try {
    db.prepare(`
      INSERT INTO email_logs (sender, recipient, subject, template_type, status, error_message, reference_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(GMAIL_USER, recipient, subject, template_type, status, error_message, reference_id);
  } catch (err) {
    console.warn("[email_log error]", err.message);
  }
}

/* =========================================================================
 * INSTITUTIONAL EMAIL TEMPLATES (Responsive HTML)
 * ========================================================================= */

const BRAND_HEADER = `
  <div style="background: linear-gradient(135deg, #021e1d 0%, #0b352a 50%, #0f4a3c 100%); padding: 24px 28px; text-align: left; border-bottom: 4px solid #d9a441;">
    <table style="width: 100%; border-collapse: collapse;">
      <tr>
        <td>
          <div style="font-size: 11px; color: #a9d9c6; letter-spacing: 0.12em; text-transform: uppercase; font-weight: 700; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
            भारत सरकार • Government of India • National Welfare Grid
          </div>
          <h1 style="margin: 6px 0 0; color: #ffffff; font-size: 24px; font-weight: 800; letter-spacing: -0.02em; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
            🛡️ PashuSahay / पशुसहाय
          </h1>
          <p style="margin: 4px 0 0; color: #d1e7dd; font-size: 13px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
            Digital Animal Welfare & 24x7 Emergency Response Network
          </p>
        </td>
        <td style="text-align: right; vertical-align: top;">
          <span style="background: rgba(217,164,65,0.2); color: #ffd98a; border: 1px solid #d9a441; padding: 5px 12px; border-radius: 99px; font-size: 12px; font-weight: 600; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
            HELPLINE: 1962
          </span>
        </td>
      </tr>
    </table>
  </div>
`;

const BRAND_FOOTER = `
  <div style="background: #061e18; padding: 22px 28px; text-align: center; color: #94ab9f; font-size: 12px; border-top: 1px solid #17382d; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
    <p style="margin: 0 0 6px; font-weight: 600; color: #d1e7dd;">
      📞 National Animal Emergency Toll-Free: 1962 | 1800-425-0012
    </p>
    <p style="margin: 0; line-height: 1.5;">
      Prevention of Cruelty to Animals (PCA Act 1960) Statutory Compliance Interface.<br>
      Automated dispatch notification from official channel: <a href="mailto:${GMAIL_USER}" style="color: #6ee7b7; text-decoration: none;">${GMAIL_USER}</a>
    </p>
  </div>
`;

function buildEmailHtml({ title, badge, badgeColor = "#b91c1c", contentHtml }) {
  return `
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
    <body style="margin: 0; padding: 0; background-color: #f1f5f3; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e2925;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f1f5f3; padding: 20px 10px;">
        <tr>
          <td align="center">
            <table role="presentation" width="100%" style="max-width: 640px; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 30px rgba(2,30,29,0.12); border: 1px solid #cfe2d8;" cellspacing="0" cellpadding="0">
              <tr><td>${BRAND_HEADER}</td></tr>
              <tr>
                <td style="padding: 28px 30px;">
                  ${badge ? `<div style="display: inline-block; background-color: ${badgeColor}; color: #ffffff; padding: 4px 12px; border-radius: 6px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 12px;">${badge}</div>` : ""}
                  <h2 style="margin: 0 0 16px; color: #0b352a; font-size: 20px; font-weight: 700; line-height: 1.3;">${title}</h2>
                  ${contentHtml}
                </td>
              </tr>
              <tr><td>${BRAND_FOOTER}</td></tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
}

/**
 * 1. Emergency Incident Alert (Sent to Admin / Squad / Vets)
 */
function createIncidentAlertHtml(incident) {
  const mapsUrl = incident.lat && incident.lng
    ? `https://www.google.com/maps?q=${incident.lat},${incident.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(incident.location)}`;

  const isCritical = incident.priority === "Critical" || incident.priority === "Emergency";
  const badgeColor = isCritical ? "#b91c1c" : "#0d9488";

  const contentHtml = `
    <p style="font-size: 14px; line-height: 1.6; color: #33443d; margin-top: 0;">
      A new animal distress incident has been registered via the <b>PashuSahay Telemetry Grid</b> (${incident.client_platform === "mobile" ? "📱 Mobile Phone" : "💻 Desktop Portal"}). Immediate response squad dispatch required.
    </p>

    <div style="background-color: #f7faf8; border: 1px solid #dbe7df; border-left: 5px solid ${badgeColor}; border-radius: 8px; padding: 16px; margin: 18px 0;">
      <table style="width: 100%; border-collapse: collapse; font-size: 13.5px;">
        <tr>
          <td style="padding: 6px 0; color: #55665e; width: 140px; font-weight: 600;">Case Number:</td>
          <td style="padding: 6px 0; color: #0b352a; font-weight: 700; font-family: monospace; font-size: 14px;">${incident.case_number}</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; color: #55665e; font-weight: 600;">Priority Triage:</td>
          <td style="padding: 6px 0; color: ${badgeColor}; font-weight: 700;">${incident.priority}</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; color: #55665e; font-weight: 600;">Species / Animal:</td>
          <td style="padding: 6px 0; color: #1e2925; font-weight: 600;">${incident.species}</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; color: #55665e; font-weight: 600;">Incident Location:</td>
          <td style="padding: 6px 0; color: #1e2925;">${incident.location} ${incident.landmark ? `(${incident.landmark})` : ""}</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; color: #55665e; font-weight: 600;">Description:</td>
          <td style="padding: 6px 0; color: #374151;">${incident.description || "Urgent veterinary attention required."}</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; color: #55665e; font-weight: 600;">Reporter:</td>
          <td style="padding: 6px 0; color: #1e2925;">${incident.reporter || "Citizen"} ${incident.reporter_phone ? `(${incident.reporter_phone})` : ""}</td>
        </tr>
        ${incident.assigned ? `
        <tr>
          <td style="padding: 6px 0; color: #55665e; font-weight: 600;">Assigned Unit:</td>
          <td style="padding: 6px 0; color: #047857; font-weight: 700;">${incident.assigned}</td>
        </tr>` : ""}
      </table>
    </div>

    <div style="text-align: center; margin: 24px 0 10px;">
      <a href="${mapsUrl}" target="_blank" style="display: inline-block; background-color: #0b352a; color: #ffffff; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 700; font-size: 13.5px; margin-right: 10px;">
        🗺️ View Location in Google Maps
      </a>
      <a href="${PUBLIC_APP_URL}/#ledger" target="_blank" style="display: inline-block; background-color: #d9a441; color: #2a1f05; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 700; font-size: 13.5px;">
        📋 Open Telemetry Console
      </a>
    </div>
  `;

  return buildEmailHtml({
    title: `🚨 Emergency Animal Incident: ${incident.species}`,
    badge: `${incident.priority} PRIORITY DISPATCH`,
    badgeColor,
    contentHtml,
  });
}

/**
 * 2. Citizen Case Confirmation Email
 */
function createCitizenConfirmationHtml(incident) {
  const contentHtml = `
    <p style="font-size: 14.5px; line-height: 1.6; color: #33443d; margin-top: 0;">
      Dear <b>${incident.reporter || "Citizen"}</b>,<br>
      Thank you for reporting an animal in distress. Your emergency report has been successfully registered on the <b>PashuSahay National Welfare Grid</b>.
    </p>

    <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 18px; margin: 18px 0;">
      <div style="font-size: 12px; color: #166534; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase;">Your Tracking Reference</div>
      <div style="font-size: 22px; font-weight: 800; color: #14532d; font-family: monospace; margin: 6px 0 12px;">${incident.case_number}</div>
      <p style="font-size: 13.5px; color: #374151; margin: 0 0 6px;"><b>Animal:</b> ${incident.species}</p>
      <p style="font-size: 13.5px; color: #374151; margin: 0 0 6px;"><b>Location:</b> ${incident.location}</p>
      <p style="font-size: 13.5px; color: #374151; margin: 0;"><b>Current Status:</b> <span style="color: #047857; font-weight: 700;">${incident.status || "Under Review / Dispatch Pending"}</span></p>
    </div>

    <div style="background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 14px 16px; margin: 16px 0; font-size: 13px; color: #92400e;">
      <b>ℹ️ Emergency Protocol:</b> Our automated dispatch system is routing the nearest mobile ambulance and para-vet squad. If the animal's condition rapidly deteriorates or there is heavy arterial bleeding, call the toll-free animal helpline: <b>1962</b>.
    </div>

    <div style="text-align: center; margin: 24px 0 8px;">
      <a href="${PUBLIC_APP_URL}/#ledger" target="_blank" style="display: inline-block; background-color: #0f5a45; color: #ffffff; padding: 12px 28px; border-radius: 6px; text-decoration: none; font-weight: 700; font-size: 14px;">
        🔍 Track Your Case Live Online
      </a>
    </div>
  `;

  return buildEmailHtml({
    title: "Report Received & Logged",
    badge: "CITIZEN DISPATCH CONFIRMATION",
    badgeColor: "#059669",
    contentHtml,
  });
}

/**
 * 3. Digital Veterinary Treatment & Prescription Email
 */
function createPrescriptionHtml(prescription, patient) {
  const contentHtml = `
    <p style="font-size: 14px; line-height: 1.6; color: #33443d; margin-top: 0;">
      Official <b>Digital Treatment Sheet & Prescription Record</b> issued under the authority of a licensed Veterinary Officer (BVSc & AH).
    </p>

    <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 16px 0; font-size: 13.5px;">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Prescription UID:</td>
          <td style="padding: 4px 0; color: #0f172a; font-weight: 700; font-family: monospace;">${prescription.prescription_uid}</td>
        </tr>
        <tr>
          <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Patient UID:</td>
          <td style="padding: 4px 0; color: #0f172a; font-weight: 700;">${patient?.patient_uid || prescription.patient_id} (${patient?.species || "Animal"})</td>
        </tr>
        <tr>
          <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Prescribing Doctor:</td>
          <td style="padding: 4px 0; color: #0f172a; font-weight: 700;">${prescription.prescribed_by}</td>
        </tr>
        <tr>
          <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Digital Signature:</td>
          <td style="padding: 4px 0; color: #047857; font-family: monospace; font-size: 12px;">${prescription.vet_digital_signature}</td>
        </tr>
      </table>
    </div>

    <div style="background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 18px; margin: 16px 0;">
      <h3 style="margin: 0 0 10px; color: #065f46; font-size: 15px;">Medication & Regimen Details:</h3>
      <table style="width: 100%; border-collapse: collapse; font-size: 13.5px;">
        <tr>
          <td style="padding: 4px 0; color: #047857; font-weight: 600;">Drug Name:</td>
          <td style="padding: 4px 0; color: #064e3b; font-weight: 700;">${prescription.drug_name}</td>
        </tr>
        <tr>
          <td style="padding: 4px 0; color: #047857; font-weight: 600;">Dosage & Route:</td>
          <td style="padding: 4px 0; color: #064e3b;">${prescription.dosage} via ${prescription.route} (${prescription.frequency})</td>
        </tr>
        <tr>
          <td style="padding: 4px 0; color: #047857; font-weight: 600;">Duration:</td>
          <td style="padding: 4px 0; color: #064e3b;">${prescription.duration_days} days</td>
        </tr>
        ${prescription.special_instructions ? `
        <tr>
          <td style="padding: 4px 0; color: #047857; font-weight: 600;">Special Instructions:</td>
          <td style="padding: 4px 0; color: #064e3b;">${prescription.special_instructions}</td>
        </tr>` : ""}
      </table>
    </div>
  `;

  return buildEmailHtml({
    title: `Digital Rx: ${prescription.drug_name}`,
    badge: "BVSC & AH CLINICAL PRESCRIPTION",
    badgeColor: "#0284c7",
    contentHtml,
  });
}

/**
 * 4. General Test Connection Email
 */
function createTestEmailHtml() {
  const contentHtml = `
    <p style="font-size: 14.5px; line-height: 1.6; color: #33443d; margin-top: 0;">
      This email confirms that <b>Node.js Gmail Integration</b> for PashuSahay is <b>100% active, authenticated, and ready to dispatch automatic notifications</b>.
    </p>

    <div style="background-color: #ecfdf5; border: 1px solid #6ee7b7; border-radius: 8px; padding: 18px; margin: 18px 0;">
      <h3 style="margin: 0 0 10px; color: #065f46; font-size: 15px;">Integration Status:</h3>
      <ul style="margin: 0; padding-left: 20px; font-size: 13.5px; color: #064e3b; line-height: 1.6;">
        <li><b>Connected Account:</b> ${GMAIL_USER}</li>
        <li><b>Transport Protocol:</b> Gmail SMTP (Port 465, TLS/SSL Encrypted)</li>
        <li><b>Audit Trail:</b> All emails logged to SQLite <code>email_logs</code> table</li>
        <li><b>Trigger Channels:</b> Incident dispatch, citizen tracking, BVSc prescriptions & disease advisories</li>
      </ul>
    </div>
  `;

  return buildEmailHtml({
    title: "Gmail Automation System Online",
    badge: "SYSTEM CONNECTIVITY VERIFIED",
    badgeColor: "#059669",
    contentHtml,
  });
}

/* =========================================================================
 * PRIMARY DISPATCH METHODS
 * ========================================================================= */

/**
 * Sends an email using Gmail SMTP or falls back gracefully to simulation mode
 */
async function sendMail({ to, subject, html, text, templateType = "custom", referenceId = null }) {
  if (!EMAIL_ENABLED) {
    console.log(`[email] Dispatch disabled by EMAIL_ENABLED=false. Skipping email to ${to}`);
    return { success: false, reason: "disabled" };
  }

  const recipient = to || EMAIL_ADMIN_NOTIFY;
  const t = getTransporter();

  // If live Gmail credentials exist, send via SMTP
  if (t) {
    try {
      const info = await t.sendMail({
        from: EMAIL_FROM,
        to: recipient,
        subject,
        html,
        text: text || "Please open this email in an HTML-compatible client.",
      });

      console.log(`[email:sent] Message sent to ${recipient} (MessageID: ${info.messageId}) via ${GMAIL_USER}`);
      logEmailToDb({
        recipient,
        subject,
        template_type: templateType,
        status: "sent",
        reference_id: referenceId,
      });

      return { success: true, messageId: info.messageId, status: "sent", recipient };
    } catch (err) {
      console.error(`[email:error] Failed to send email to ${recipient}:`, err.message);
      logEmailToDb({
        recipient,
        subject,
        template_type: templateType,
        status: "failed",
        error_message: err.message,
        reference_id: referenceId,
      });
      return { success: false, error: err.message, status: "failed" };
    }
  }

  // Simulation mode (logs to DB and console cleanly)
  console.log(`[email:simulated] To: ${recipient} | Subject: "${subject}" | Template: ${templateType}`);
  logEmailToDb({
    recipient,
    subject,
    template_type: templateType,
    status: "simulated",
    reference_id: referenceId,
  });

  return {
    success: true,
    status: "simulated",
    recipient,
    note: "Email simulated and saved in email_logs. Set GMAIL_APP_PASSWORD in .env for live transmission.",
  };
}

/**
 * Automated Incident Alert: triggers whenever a new incident is created
 */
async function sendIncidentAlert(incident) {
  const subject = `🚨 [EMERGENCY ALERT] ${incident.priority.toUpperCase()} - Case ${incident.case_number} (${incident.species})`;
  const html = createIncidentAlertHtml(incident);
  return sendMail({
    to: EMAIL_ADMIN_NOTIFY,
    subject,
    html,
    templateType: "incident_alert",
    referenceId: incident.case_number,
  });
}

/**
 * Automated Citizen Confirmation: triggers when reporter email is available
 */
async function sendCitizenConfirmation(incident, citizenEmail) {
  if (!citizenEmail) return null;
  const subject = `🐾 Incident Report Confirmed: Case ${incident.case_number} - PashuSahay`;
  const html = createCitizenConfirmationHtml(incident);
  return sendMail({
    to: citizenEmail,
    subject,
    html,
    templateType: "citizen_confirmation",
    referenceId: incident.case_number,
  });
}

/**
 * Automated Prescription Notification
 */
async function sendPrescriptionNotification(prescription, patient, recipientEmail) {
  const to = recipientEmail || EMAIL_ADMIN_NOTIFY;
  const subject = `📋 Digital Treatment Sheet: Patient ${patient?.patient_uid || prescription.patient_id} - PashuSahay`;
  const html = createPrescriptionHtml(prescription, patient);
  return sendMail({
    to,
    subject,
    html,
    templateType: "prescription_sheet",
    referenceId: prescription.prescription_uid,
  });
}

/**
 * 5. Professional Account OTP Verification Email
 */
function createOtpEmailHtml({ email, otpCode, role = "Citizen", expiresInMinutes = 5 }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>PashuSahay Verification Code</title>
</head>
<body style="margin: 0; padding: 32px 12px; background-color: #f1f4f3; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1f2923; -webkit-font-smoothing: antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 490px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(11, 53, 42, 0.07); border: 1px solid #dce4e0;">
    <!-- Top Emerald Brand Accent Bar -->
    <tr>
      <td style="height: 5px; background: linear-gradient(90deg, #0b352a 0%, #0f5a45 45%, #10b981 100%);"></td>
    </tr>

    <!-- Main Card Body -->
    <tr>
      <td style="padding: 32px 30px 24px;">
        
        <!-- Header: Logo & Badge -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 22px;">
          <tr>
            <td style="vertical-align: middle;">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="width: 38px; height: 38px; background: #0f5a45; border-radius: 10px; text-align: center; vertical-align: middle; color: #ffffff; font-size: 19px; line-height: 38px;">
                    🐾
                  </td>
                  <td style="padding-left: 12px; vertical-align: middle;">
                    <div style="font-size: 20px; font-weight: 800; color: #0b352a; letter-spacing: -0.02em; line-height: 1.1;">PashuSahay</div>
                    <div style="font-size: 11.5px; color: #61736a; margin-top: 3px; font-weight: 500;">Animal Welfare &amp; Emergency Network</div>
                  </td>
                </tr>
              </table>
            </td>
            <td style="text-align: right; vertical-align: middle;">
              <span style="display: inline-block; background-color: #edf6f2; color: #0f5a45; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 99px; border: 1px solid #c8e3d6; letter-spacing: 0.03em;">
                HELPLINE 1962
              </span>
            </td>
          </tr>
        </table>

        <div style="height: 1px; background-color: #edf2ef; margin: 0 0 22px;"></div>

        <!-- Greeting & Subtitle -->
        <h2 style="margin: 0 0 8px; font-size: 18px; font-weight: 700; color: #14241e; letter-spacing: -0.01em;">
          Verify your email address
        </h2>
        <p style="margin: 0 0 22px; font-size: 14.5px; line-height: 1.55; color: #475850;">
          Use the following 6-digit verification code to complete your PashuSahay account registration:
        </p>

        <!-- Professional OTP Display Box -->
        <div style="background: linear-gradient(180deg, #f8fbf9 0%, #f0f6f3 100%); border: 1.5px solid #cce3d7; border-radius: 12px; padding: 22px 16px; text-align: center; margin: 0 0 22px;">
          <div style="font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 38px; font-weight: 800; letter-spacing: 8px; color: #0b352a; padding: 4px 0 10px; user-select: all; -webkit-user-select: all; cursor: pointer;">
            ${otpCode}
          </div>
          <div style="margin: 0 auto;">
            <span style="display: inline-block; background: #e6f3ec; color: #0f5a45; font-size: 12px; font-weight: 600; padding: 5px 14px; border-radius: 99px;">
              ⏱ Valid for ${expiresInMinutes} minutes
            </span>
          </div>
        </div>

        <!-- Subtle Security Tip Box -->
        <div style="background-color: #fafbfb; border: 1px solid #e7ecea; border-left: 3px solid #0f5a45; border-radius: 6px; padding: 12px 14px; margin: 0 0 22px;">
          <p style="margin: 0; font-size: 12.5px; line-height: 1.5; color: #52635b;">
            <strong style="color: #1a2a23;">🔒 Security Notice:</strong> Never share this code with anyone. PashuSahay personnel will never ask for your verification code. If you did not request this, you can safely ignore this email.
          </p>
        </div>

        <!-- Sleek Footer -->
        <div style="border-top: 1px solid #edf2ef; padding-top: 18px; text-align: center;">
          <p style="margin: 0 0 3px; font-size: 12px; font-weight: 600; color: #64756c;">
            PashuSahay Animal Welfare &amp; Emergency Network
          </p>
          <p style="margin: 0; font-size: 11px; color: #94a39b;">
            © 2026 PashuSahay • Toll-Free Emergency Helpline: 1962
          </p>
        </div>

      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Automated OTP Email Dispatch
 */
async function sendOtpEmail({ to, otpCode, role = "Citizen", expiresInMinutes = 5 }) {
  const subject = "PashuSahay Verification Code";
  const html = createOtpEmailHtml({ email: to, otpCode, role, expiresInMinutes });
  const text = `Your PashuSahay verification code is: ${otpCode}. Valid for ${expiresInMinutes} minutes only. Please do not share this code with anyone.`;
  return sendMail({
    to,
    subject,
    html,
    text,
    templateType: "account_otp_verification",
    referenceId: `OTP-${otpCode}`,
  });
}

/**
 * Automated Test Email to verify connection
 */
async function sendTestEmail(recipientEmail) {
  const to = recipientEmail || GMAIL_USER;
  const subject = "✅ PashuSahay Gmail Service Connected - Pashusahaya.in@gmail.com";
  const html = createTestEmailHtml();
  return sendMail({
    to,
    subject,
    html,
    templateType: "connection_test",
    referenceId: "TEST-INIT",
  });
}

module.exports = {
  GMAIL_USER,
  EMAIL_FROM,
  verifyConnection,
  sendMail,
  sendIncidentAlert,
  sendCitizenConfirmation,
  sendPrescriptionNotification,
  sendOtpEmail,
  sendTestEmail,
};
