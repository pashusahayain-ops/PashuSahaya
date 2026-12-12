/**
 * ============================================================
 * Anaya Sen AI — PashuSahay WhatsApp Veterinary Assistant
 * Professional English UI — V4
 * ============================================================
 *
 * FEATURES
 * ------------------------------------------------------------
 * 1. Animal photo -> AI species + disease analysis
 * 2. GPS from photo EXIF, when available
 * 3. WhatsApp location sharing
 * 4. Disease -> treatment support + nearby veterinary hospitals
 * 5. Hospital distance + phone + Google Maps navigation
 * 6. Emergency SOS mode
 * 7. AI veterinary chat
 * 8. Optional AI voice-note response
 * 9. Persistent WhatsApp session
 * 10. Persistent user location/state
 * 11. Professional English WhatsApp UI
 *
 * COMMANDS
 * ------------------------------------------------------------
 * .menu
 * .medicine
 * .sos
 * .voice on
 * .voice off
 * .clear
 *
 * RUN
 * ------------------------------------------------------------
 * node bot.js
 *
 * SEND MESSAGE FROM CLI
 * ------------------------------------------------------------
 * node bot.js send 91xxxxxxxxxx "Hello"
 *
 * AI SERVER
 * ------------------------------------------------------------
 * Default: http://127.0.0.1:5000
 *
 * Override:
 * Windows PowerShell:
 * $env:AI_API_URL="http://127.0.0.1:5000"
 * node bot.js
 * ============================================================
 */

"use strict";

const fs = require("fs");
const path = require("path");
const qrcode = require("qrcode-terminal");
const exifParser = require("exif-parser");

const {
  Client,
  LocalAuth,
  MessageMedia
} = require("whatsapp-web.js");

/* ============================================================
   CONFIGURATION
   ============================================================ */

const SESSION_DIR = path.join(__dirname, "wa-session");
const MEDIA_DIR = path.join(__dirname, "media");
const IMG_DIR = path.join(__dirname, "img");
const LOC_DIR = path.join(__dirname, "locations");

const VOICE_STATE_FILE = path.join(__dirname, "voice_state.json");
const STATE_FILE = path.join(__dirname, "bot_state.json");

// Python helper server (image analysis / voice / hospital search).
const AI_BASE =
  process.env.AI_API_URL || "http://127.0.0.1:5000";

// PashuSahay Node backend. WhatsApp chat is routed here so it always uses
// the local Anaya GGUF model and is stored in the "whatsapp" Drive folder.
const BACKEND_BASE =
  process.env.PASHUSAHAY_BACKEND_URL || "http://127.0.0.1:8080";

const WA_FOLDER =
  process.env.WA_DRIVE_FOLDER || "whatsapp";

const WA_TOKEN =
  process.env.WA_INTEGRATION_TOKEN || "";

const PENDING_TTL = 15 * 60 * 1000;

/* ============================================================
   CREATE REQUIRED DIRECTORIES
   ============================================================ */

[
  SESSION_DIR,
  MEDIA_DIR,
  IMG_DIR,
  LOC_DIR
].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, {
      recursive: true
    });
  }
});

/* ============================================================
   STATE MANAGEMENT
   ============================================================ */

function loadAll() {
  try {
    return JSON.parse(
      fs.readFileSync(STATE_FILE, "utf8")
    ) || {};
  } catch (error) {
    return {};
  }
}

function saveAll(state) {
  try {
    fs.writeFileSync(
      STATE_FILE,
      JSON.stringify(state, null, 2)
    );
  } catch (error) {
    console.error("State save error:", error.message);
  }
}

function chatState(chatId) {
  const state = loadAll();

  state[chatId] =
    state[chatId] || {};

  return state[chatId];
}

function setChatState(chatId, patch) {
  const state = loadAll();

  state[chatId] = Object.assign(
    {},
    state[chatId] || {},
    patch
  );

  saveAll(state);
}

/* ============================================================
   VOICE SETTINGS
   ============================================================ */

function voiceEnabledFor(chatId) {
  try {
    const state = JSON.parse(
      fs.readFileSync(
        VOICE_STATE_FILE,
        "utf8"
      )
    );

    return state[chatId] !== false;

  } catch (error) {
    return true;
  }
}

function setVoiceState(chatId, enabled) {
  let state = {};

  try {
    state = JSON.parse(
      fs.readFileSync(
        VOICE_STATE_FILE,
        "utf8"
      )
    );
  } catch (error) {
    state = {};
  }

  state[chatId] = !!enabled;

  fs.writeFileSync(
    VOICE_STATE_FILE,
    JSON.stringify(state, null, 2)
  );
}

/* ============================================================
   WHATSAPP CLIENT
   ============================================================ */

const client = new Client({
  authStrategy: new LocalAuth({
    clientId: "pashuraksha",
    dataPath: SESSION_DIR
  }),

  puppeteer: {
    headless: true,

    ignoreHTTPSErrors: true,

    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-gpu",
      "--ignore-certificate-errors"
    ]
  }
});

let isReady = false;

/* ============================================================
   QR LOGIN
   ============================================================ */

client.on("qr", (qr) => {

  console.log("\n");
  console.log("==========================================");
  console.log("       PASHURAKSHA WHATSAPP BOT");
  console.log("==========================================");
  console.log("");
  console.log("Scan this QR code with WhatsApp.");
  console.log("");
  console.log(
    "WhatsApp -> Settings -> Linked Devices"
  );
  console.log("");
  console.log("==========================================");
  console.log("");

  qrcode.generate(qr, {
    small: true
  });

  console.log("");
  console.log("QR code generated.");
});

/* ============================================================
   AUTHENTICATED
   ============================================================ */

client.on("authenticated", () => {

  console.log(
    "WhatsApp authentication successful."
  );

  console.log(
    "Session will be saved automatically."
  );
});

/* ============================================================
   READY
   ============================================================ */

client.on("ready", () => {

  isReady = true;

  console.log("");
  console.log("==========================================");
  console.log("       ANAYA SEN AI IS ONLINE");
  console.log("==========================================");

  console.log(
    "WhatsApp Number:",
    client.info.wid.user
  );

  console.log(
    "AI Backend:",
    BACKEND_BASE,
    "(persona: Anaya | model: anaya.gguf)"
  );

  console.log(
    "Analysis helper:",
    AI_BASE
  );

  console.log(
    "Status: READY"
  );

  ensureBackendWhatsappFolder()
    .then((info) => {
      console.log(
        `[DRIVE] folder ready: ${WA_FOLDER} (${info.status?.storage?.mode || "local"})`
      );
    })
    .catch((error) => {
      console.warn("[DRIVE] folder setup skipped:", error.message);
    });

  console.log("==========================================");
  console.log("");

  if (process.argv[2] === "send") {
    sendMessageFromCLI();
  }
});

/* ============================================================
   DISCONNECTED
   ============================================================ */

client.on("disconnected", (reason) => {

  isReady = false;

  console.log(
    "WhatsApp disconnected:",
    reason
  );
});

/* ============================================================
   AUTH FAILURE
   ============================================================ */

client.on("auth_failure", (message) => {

  console.error(
    "WhatsApp authentication failure:",
    message
  );
});

/* ============================================================
   MESSAGE RECEIVER
   ============================================================ */

client.on("message", async (msg) => {

  if (msg.fromMe) {
    return;
  }

  try {

    const contact =
      await msg.getContact()
        .catch(() => null);

    const who = contact
      ? (
        contact.pushname ||
        contact.number ||
        msg.from
      )
      : msg.from;

    console.log(
      `[INCOMING] ${msg.from} (${who})`
    );

    console.log(
      `Type: ${msg.type}`
    );

    console.log(
      `Text: ${msg.body || ""}`
    );

    await handleIncoming(msg);

  } catch (error) {

    console.error(
      "Message handling error:",
      error.message
    );
  }
});

/* ============================================================
   MESSAGE ID COMPATIBILITY
   ============================================================ */

function fixMessageId(msg) {

  if (!msg || !msg.id) {
    return;
  }

  if (
    msg.id._serialized == null &&
    msg.id.$1 != null
  ) {

    msg.id._serialized =
      msg.id.$1;
  }

  else if (
    msg.id._serialized == null &&
    msg.id.remote &&
    msg.id.id
  ) {

    msg.id._serialized =
      `${msg.id.fromMe ? "true" : "false"}_` +
      `${msg.id.remote}_${msg.id.id}`;
  }
}

/* ============================================================
   UTILITY FUNCTIONS
   ============================================================ */

function pct(value) {

  if (
    typeof value !== "number" ||
    Number.isNaN(value)
  ) {
    return "N/A";
  }

  return (
    value * 100
  ).toFixed(0) + "%";
}

function plain(text) {

  return (
    text || ""
  )
    .replace(
      /[*_#`\u{1F000}-\u{1FAFF}]/gu,
      ""
    )
    .replace(
      /\s+/g,
      " "
    )
    .trim();
}

function delay(ms) {

  return new Promise(
    (resolve) => setTimeout(resolve, ms)
  );
}

/* ============================================================
   EXIF GPS
   ============================================================ */

function dmsToDecimal(
  dmsArray,
  reference
) {

  if (
    !Array.isArray(dmsArray) ||
    dmsArray.length < 3
  ) {
    return null;
  }

  const degrees = dmsArray[0];
  const minutes = dmsArray[1];
  const seconds = dmsArray[2];

  let value =
    degrees +
    minutes / 60 +
    seconds / 3600;

  if (
    reference === "S" ||
    reference === "W"
  ) {
    value = -value;
  }

  return value;
}

function extractMetadata(filepath) {

  const metadata = {
    file: path.basename(filepath)
  };

  try {

    const parser =
      exifParser.create(
        fs.readFileSync(filepath)
      );

    const result =
      parser.parse();

    const tags =
      result.tags || {};

    if (result.imageSize) {

      metadata.width =
        result.imageSize.width;

      metadata.height =
        result.imageSize.height;
    }

    if (tags.DateTimeOriginal) {

      metadata.captureTime =
        tags.DateTimeOriginal;
    }

    const gps =
      result.gps;

    if (
      gps &&
      typeof gps.latitude === "number" &&
      typeof gps.longitude === "number"
    ) {

      metadata.gpsLat =
        gps.latitude;

      metadata.gpsLon =
        gps.longitude;

      if (
        typeof gps.altitude === "number"
      ) {

        metadata.gpsAltitude =
          gps.altitude;
      }
    }

  } catch (error) {

    metadata.exifError =
      error.message;
  }

  return metadata;
}

/* ============================================================
   REVERSE GEOCODING
   ============================================================ */

async function reverseGeocode(
  lat,
  lon
) {

  try {

    const url =
      `https://nominatim.openstreetmap.org/reverse` +
      `?format=json` +
      `&lat=${encodeURIComponent(lat)}` +
      `&lon=${encodeURIComponent(lon)}` +
      `&zoom=16`;

    const response =
      await fetch(url, {
        headers: {
          "User-Agent":
            "PrashuSahayaBot/1.0"
        }
      });

    if (!response.ok) {
      return null;
    }

    const data =
      await response.json();

    const address =
      data.address || {};

    const parts = [
      address.city_district,
      address.city,
      address.town,
      address.village,
      address.state_district,
      address.state,
      address.country
    ].filter(Boolean);

    return (
      parts.slice(0, 3).join(", ") ||
      data.display_name ||
      null
    );

  } catch (error) {

    return null;
  }
}

/* ============================================================
   BACKEND BRIDGE — ANAYA + WHATSAPP DRIVE FOLDER
   ============================================================ */

function waHeaders(uid, extra = {}) {
  const headers = Object.assign(
    {
      "x-wa-uid": String(uid || "unknown")
    },
    extra
  );
  if (WA_TOKEN) headers["x-wa-token"] = WA_TOKEN;
  return headers;
}

async function ensureBackendWhatsappFolder() {
  const response = await fetch(
    `${BACKEND_BASE}/api/whatsapp/folders/ensure`,
    {
      method: "POST",
      headers: waHeaders("system", {
        "Content-Type": "application/json"
      }),
      body: "{}"
    }
  );

  if (!response.ok) {
    throw new Error(`whatsapp/folders/ensure HTTP ${response.status}`);
  }

  return response.json();
}

async function archiveWhatsappMedia(uid, filename, mimeType, buffer) {
  const query = new URLSearchParams({
    name: filename,
    type: mimeType || "application/octet-stream",
    uid: String(uid || "unknown")
  });

  const response = await fetch(
    `${BACKEND_BASE}/api/whatsapp/media?${query.toString()}`,
    {
      method: "POST",
      headers: waHeaders(uid, {
        "Content-Type": mimeType || "application/octet-stream"
      }),
      body: buffer
    }
  );

  if (!response.ok) {
    throw new Error(`whatsapp/media HTTP ${response.status}`);
  }

  return response.json();
}

/* ============================================================
   AI VETERINARY CHAT — Anaya via PashuSahay backend
   ============================================================ */

async function aiVetChat(
  uid,
  message
) {

  try {

    const response =
      await fetch(
        `${BACKEND_BASE}/api/whatsapp/chat`,
        {
          method: "POST",
          headers: waHeaders(uid, {
            "Content-Type": "application/json"
          }),
          body: JSON.stringify({
            uid,
            message,
            persona: "Anaya"
          }),
          signal: AbortSignal.timeout(70000)
        }
      );

    const data =
      await response
        .json()
        .catch(() => ({}));

    if (!response.ok || !data.reply) {
      throw new Error(
        data.error || `whatsapp/chat HTTP ${response.status}`
      );
    }

    return {
      reply: data.reply,
      persona: data.persona || "Anaya",
      model: data.model || "anaya.gguf",
      source: data.source,
      session_id: data.session_id,
      drive_folder: data.drive_folder,
      archived: !!data.archive
    };

  } catch (backendError) {

    console.error(
      "Anaya backend unavailable:",
      backendError.message
    );

    // Last-resort legacy server. This is explicitly marked so the bot never
    // pretends a cloud-model fallback is Anaya.
    const response =
      await fetch(
        `${AI_BASE}/vet/chat`,
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json"
          },
          body: JSON.stringify({
            q: message,
            uid,
            tone: "professional"
          })
        }
      );

    if (!response.ok) {
      throw new Error(`vet/chat HTTP ${response.status}`);
    }

    const data = await response.json();

    return Object.assign(
      {},
      data,
      {
        fallback: true,
        persona: "legacy-server",
        model: "legacy-server"
      }
    );
  }
}

/* ============================================================
   AI IMAGE ANALYSIS
   ============================================================ */

async function aiAnalyze(
  fileBuffer,
  filename,
  extra = {}
) {

  const form =
    new FormData();

  form.append(
    "file",
    new Blob(
      [fileBuffer],
      {
        type: "image/jpeg"
      }
    ),
    filename
  );

  if (extra.state) {

    form.append(
      "state",
      extra.state
    );
  }

  if (extra.lat != null) {

    form.append(
      "lat",
      String(extra.lat)
    );
  }

  if (extra.lng != null) {

    form.append(
      "lng",
      String(extra.lng)
    );
  }

  const response =
    await fetch(
      `${AI_BASE}/api/analyze`,
      {
        method: "POST",
        body: form
      }
    );

  if (!response.ok) {

    throw new Error(
      `api/analyze HTTP ${response.status}`
    );
  }

  return response.json();
}

/* ============================================================
   AI RECOMMENDATION
   ============================================================ */

async function aiRecommend(
  disease,
  extra = {}
) {

  const response =
    await fetch(
      `${AI_BASE}/api/recommend`,
      {
        method: "POST",

        headers: {
          "Content-Type":
            "application/json"
        },

        body: JSON.stringify({
          disease,
          lat: extra.lat,
          lng: extra.lng,
          state: extra.state
        })
      }
    );

  if (!response.ok) {

    throw new Error(
      `api/recommend HTTP ${response.status}`
    );
  }

  return response.json();
}

/* ============================================================
   HOSPITAL SEARCH
   ============================================================ */

async function fetchHospitals(
  extra = {},
  limit = 3
) {

  const params = [];

  if (extra.lat != null) {

    params.push(
      `lat=${encodeURIComponent(extra.lat)}`
    );
  }

  if (extra.lng != null) {

    params.push(
      `lng=${encodeURIComponent(extra.lng)}`
    );
  }

  if (extra.state) {

    params.push(
      `state=${encodeURIComponent(extra.state)}`
    );
  }

  params.push(
    `limit=${limit}`
  );

  const response =
    await fetch(
      `${AI_BASE}/api/hospitals?${params.join("&")}`
    );

  if (!response.ok) {

    throw new Error(
      `hospitals HTTP ${response.status}`
    );
  }

  return response.json();
}

/* ============================================================
   AI VOICE
   ============================================================ */

async function aiSpeakMP3(text) {

  const response =
    await fetch(
      `${AI_BASE}/speak` +
      `?q=${encodeURIComponent(text)}` +
      `&tone=professional` +
      `&fmt=ogg`
    );

  if (!response.ok) {
    return null;
  }

  const buffer =
    Buffer.from(
      await response.arrayBuffer()
    );

  const contentType =
    (
      response.headers.get(
        "content-type"
      ) || ""
    ).toLowerCase();

  const isOgg =
    contentType.includes("ogg") ||
    buffer
      .subarray(0, 4)
      .toString("hex") === "4f676753";

  return {
    buf: buffer,

    mime: isOgg
      ? "audio/ogg; codecs=opus"
      : "audio/mp3"
  };
}

async function sendVoiceNote(
  to,
  text
) {

  if (!text) {
    return;
  }

  try {

    const audio =
      await aiSpeakMP3(text);

    if (
      !audio ||
      !audio.buf
    ) {
      return;
    }

    await client.sendMessage(
      to,

      new MessageMedia(
        audio.mime,
        audio.buf.toString("base64")
      ),

      {
        sendAudioAsVoice: true
      }
    );

    console.log(
      `[VOICE] sent to ${to}`
    );

  } catch (error) {

    console.error(
      "Voice error:",
      error.message
    );
  }
}

/* ============================================================
   DISEASE EXTRACTION
   ============================================================ */

function topDiseaseName(analysis) {

  const diagnosis =
    analysis &&
      Array.isArray(
        analysis.custom_diagnosis
      )
      ? analysis.custom_diagnosis
      : [];

  const nonHealthy =
    diagnosis.filter(
      (item) =>
        item.prediction &&
        !/healthy/i.test(
          item.prediction
        )
    );

  if (nonHealthy.length) {

    nonHealthy.sort(
      (a, b) =>
        (b.confidence || 0) -
        (a.confidence || 0)
    );

    return (
      nonHealthy[0].prediction
    );
  }

  if (
    analysis &&
    analysis.problem &&
    analysis.problem.name
  ) {

    return analysis.problem.name;
  }

  return null;
}

/* ============================================================
   PROFESSIONAL ANALYSIS CARD
   ============================================================ */

function formatAnalysis(analysis) {

  const lines = [];

  const detection =
    analysis.detection || {};

  lines.push(
    "🐄 *Anaya Sen AI*"
  );

  lines.push(
    "━━━━━━━━━━━━━━━━━━━━"
  );

  lines.push(
    "*🔬 ANIMAL HEALTH ANALYSIS*"
  );

  lines.push("");

  lines.push(
    `🐾 *Animal:* ${detection.species ||
    "Not identified"
    }`
  );

  lines.push(
    `📂 *Category:* ${detection.category ||
    "Livestock"
    }`
  );

  if (
    detection.score != null
  ) {

    lines.push(
      `🎯 *Detection Confidence:* ${pct(
        detection.score
      )}`
    );
  }

  const diagnosis =
    Array.isArray(
      analysis.custom_diagnosis
    )
      ? analysis.custom_diagnosis
      : [];

  if (diagnosis.length) {

    lines.push("");

    lines.push(
      "🩺 *AI DISEASE ANALYSIS*"
    );

    lines.push(
      "━━━━━━━━━━━━━━━━━━━━"
    );

    diagnosis.forEach(
      (item, index) => {

        const accuracy =
          typeof item.val_accuracy ===
            "number"
            ? ` | Model Accuracy: ${item.val_accuracy.toFixed(1)}%`
            : "";

        lines.push(
          `${index + 1}️⃣ *${item.prediction ||
          "Unknown"
          }*`
        );

        lines.push(
          `   Confidence: ${pct(
            item.confidence
          )}${accuracy}`
        );
      }
    );
  }

  if (
    analysis.problem
  ) {

    lines.push("");

    lines.push(
      "⚠️ *RISK ASSESSMENT*"
    );

    lines.push(
      "━━━━━━━━━━━━━━━━━━━━"
    );

    lines.push(
      `Problem: *${analysis.problem.name ||
      "Unknown"
      }*`
    );

    lines.push(
      `Severity: *${analysis.problem.severity ||
      "Unknown"
      }*`
    );
  }

  const action =
    analysis.upai || {};

  if (action.immediate) {

    lines.push("");

    lines.push(
      "📋 *IMMEDIATE ACTION*"
    );

    lines.push(
      "━━━━━━━━━━━━━━━━━━━━"
    );

    lines.push(
      action.immediate
    );
  }

  lines.push("");

  lines.push(
    "⚕️ *Important:*"
  );

  lines.push(
    "This is AI-assisted information, not a final veterinary diagnosis."
  );

  return lines.join("\n");
}

/* ============================================================
   PROFESSIONAL RECOMMENDATION CARD
   ============================================================ */

function formatRecommend(
  result,
  userGps
) {

  const lines = [];

  const disease =
    result.disease || {};

  const diseaseName =
    disease.requested ||
    disease.name ||
    "General Animal Health";

  const category =
    disease.category
      ? ` (${disease.category})`
      : "";

  lines.push(
    "🩺 *PASHURAKSHA CARE*"
  );

  lines.push(
    "━━━━━━━━━━━━━━━━━━━━"
  );

  lines.push(
    `🦠 *Condition:* ${diseaseName}${category}`
  );

  if (disease.report) {

    lines.push("");

    lines.push(
      `⚠️ ${disease.report}`
    );
  }

  const medicines =
    Array.isArray(
      result.medicines
    )
      ? result.medicines
      : [];

  if (medicines.length) {

    lines.push("");

    lines.push(
      "💊 *TREATMENT SUPPORT*"
    );

    lines.push(
      "━━━━━━━━━━━━━━━━━━━━"
    );

    medicines.forEach(
      (medicine, index) => {

        const name =
          typeof medicine === "string"
            ? medicine
            : medicine.name ||
            "Veterinary medicine";

        const purpose =
          typeof medicine === "string"
            ? ""
            : medicine.purpose || "";

        lines.push(
          `${index + 1}️⃣ *${name}*`
        );

        if (purpose) {

          lines.push(
            `   Purpose: ${purpose}`
          );
        }
      }
    );

  } else {

    lines.push("");

    lines.push(
      "💊 *Treatment:*"
    );

    lines.push(
      "Please consult a qualified veterinarian before using medicine."
    );
  }

  if (result.care) {

    lines.push("");

    lines.push(
      "🛌 *ANIMAL CARE*"
    );

    lines.push(
      result.care
    );
  }

  if (disease.vaccine) {

    lines.push("");

    lines.push(
      `💉 *Vaccination:* ${disease.vaccine}`
    );
  }

  const hospitals =
    result.hospitals &&
      Array.isArray(
        result.hospitals.nearby
      )
      ? result.hospitals.nearby
      : [];

  if (hospitals.length) {

    lines.push("");

    lines.push(
      "🏥 *NEARBY VETERINARY CARE*"
    );

    lines.push(
      "━━━━━━━━━━━━━━━━━━━━"
    );

    hospitals.forEach(
      (hospital, index) => {

        const distance =
          hospital.distance_km != null
            ? `${hospital.distance_km} km away`
            : "Distance unavailable";

        lines.push(
          `${index + 1}️⃣ *${hospital.name ||
          "Veterinary Hospital"
          }*`
        );

        lines.push(
          `   📍 ${distance}`
        );

        if (
          hospital.city ||
          hospital.state
        ) {

          lines.push(
            `   ${[
              hospital.city,
              hospital.state
            ]
              .filter(Boolean)
              .join(", ")}`
          );
        }

        if (hospital.phone) {

          lines.push(
            `   ☎️ ${hospital.phone}`
          );
        }

        if (userGps) {

          lines.push(
            `   🗺️ ${mapsDirLink(
              userGps.lat,
              userGps.lng,
              hospital
            )}`
          );
        }

        lines.push("");
      }
    );

  } else {

    lines.push("");

    lines.push(
      "🏥 *Nearby veterinary hospital:*"
    );

    lines.push(
      "No hospital was found. Please contact the animal helpline."
    );
  }

  const helpline =
    result.hospitals &&
      result.hospitals.helpline
      ? result.hospitals.helpline
      : "1962";

  lines.push(
    `📞 *Animal Helpline:* ${helpline}`
  );

  lines.push("");

  lines.push(
    "⚠️ *Medical Notice:*"
  );

  lines.push(
    result.disclaimer ||
    "AI recommendations are for support only. Medicine, dosage and treatment must be confirmed by a qualified veterinarian."
  );

  return lines.join("\n");
}

/* ============================================================
   GOOGLE MAPS
   ============================================================ */

function mapsDirLink(
  userLat,
  userLng,
  hospital
) {

  if (
    hospital &&
    hospital.lat != null &&
    hospital.lng != null
  ) {

    return (
      `https://www.google.com/maps/dir/` +
      `${userLat},${userLng}/` +
      `${hospital.lat},${hospital.lng}`
    );
  }

  const query =
    encodeURIComponent(
      `${hospital.name || "Veterinary Hospital"} ` +
      `${hospital.city || ""}`
    );

  return (
    `https://www.google.com/maps/search/?api=1&query=${query}`
  );
}

/* ============================================================
   SOS CARD
   ============================================================ */

function formatSOS(
  gps,
  place,
  hospitalData
) {

  const lines = [];

  lines.push(
    "🚨 *PASHURAKSHA SOS*"
  );

  lines.push(
    "━━━━━━━━━━━━━━━━━━━━"
  );

  lines.push(
    "*⚠️ EMERGENCY ANIMAL CARE*"
  );

  lines.push("");

  lines.push(
    `📍 *Your Location:* ${place ||
    "Location received"
    }`
  );

  lines.push(
    `📌 *Coordinates:* ${gps.lat.toFixed(
      5
    )}, ${gps.lng.toFixed(5)}`
  );

  const hospitals =
    hospitalData &&
      Array.isArray(
        hospitalData.data
      )
      ? hospitalData.data
      : [];

  if (hospitals.length) {

    lines.push("");

    lines.push(
      "🏥 *NEAREST VETERINARY HELP*"
    );

    lines.push(
      "━━━━━━━━━━━━━━━━━━━━"
    );

    hospitals.forEach(
      (hospital, index) => {

        const distance =
          hospital.distance_km != null
            ? `${hospital.distance_km} km`
            : "Distance unavailable";

        lines.push(
          `${index + 1}️⃣ *${hospital.name ||
          "Veterinary Hospital"
          }*`
        );

        lines.push(
          `   📍 ${distance}`
        );

        if (
          hospital.city ||
          hospital.state
        ) {

          lines.push(
            `   ${[
              hospital.city,
              hospital.state
            ]
              .filter(Boolean)
              .join(", ")
            }`
          );
        }

        if (hospital.phone) {

          lines.push(
            `   ☎️ ${hospital.phone}`
          );
        }

        lines.push(
          `   🗺️ ${mapsDirLink(
            gps.lat,
            gps.lng,
            hospital
          )}`
        );

        lines.push("");
      }
    );

  } else {

    lines.push("");

    lines.push(
      "🏥 *Veterinary hospital:*"
    );

    lines.push(
      "No nearby hospital was found."
    );
  }

  lines.push(
    "🩺 *IMMEDIATE STEPS*"
  );

  lines.push(
    "━━━━━━━━━━━━━━━━━━━━"
  );

  lines.push(
    "• Keep the animal calm."
  );

  lines.push(
    "• Separate the animal if an infectious disease is suspected."
  );

  lines.push(
    "• Do not give random medicines."
  );

  lines.push(
    "• Contact a veterinarian as soon as possible."
  );

  lines.push(
    "• Follow professional veterinary instructions."
  );

  lines.push("");

  lines.push(
    "📞 *Animal Helpline: 1962*"
  );

  lines.push(
    "📞 *General Emergency: 108*"
  );

  lines.push("");

  lines.push(
    "⚠️ AI-assisted emergency information. Contact a qualified veterinarian for professional care."
  );

  return lines.join("\n");
}

/* ============================================================
   AI SERVER OFFLINE
   ============================================================ */

function aiDownNote() {

  return (
    "🤖 *PRASHUSAHAYA BOT — NEURAL KNIGHTS*\n\n" +
    "━━━━━━━━━━━━━━━━━━━━\n\n" +
    "⚠️ The AI server is currently unavailable.\n\n" +
    "Please start your AI server and try again.\n\n" +
    "Example:\n" +
    "`python server.py`\n\n" +
    "Then send your request again."
  );
}

/* ============================================================
   LOCATION MESSAGE
   ============================================================ */

function locationReceivedMessage(
  place
) {

  return (
    "📍 *LOCATION RECEIVED*\n\n" +
    "━━━━━━━━━━━━━━━━━━━━\n\n" +
    `Location: ${place || "GPS coordinates received"}\n\n` +
    "Your location has been saved for this request.\n\n" +
    "The bot can now find nearby veterinary services."
  );
}

/* ============================================================
   WELCOME MESSAGE
   ============================================================ */

const WELCOME_TEXT =
  "🐄 *PRASHUSAHAYA BOT — FROM NEURAL KNIGHTS*\n" +
  "━━━━━━━━━━━━━━━━━━━━\n\n" +

  "Your AI-powered veterinary assistant for livestock health.\n\n" +

  "*I can help you with:*\n\n" +

  "1️⃣ 📸 *Disease Detection*\n" +
  "Send an animal photo for AI analysis.\n\n" +

  "2️⃣ 💊 *Treatment Support*\n" +
  "Get disease-specific care information.\n\n" +

  "3️⃣ 📍 *Nearby Veterinary Care*\n" +
  "Share your location to find nearby help.\n\n" +

  "4️⃣ 🚨 *Emergency SOS*\n" +
  "Find nearest veterinary support instantly.\n\n" +

  "5️⃣ 💬 *AI Veterinary Assistant*\n" +
  "Ask any animal-health question.\n\n" +

  "6️⃣ 🔊 *Voice Assistance*\n" +
  "Receive AI responses as voice notes.\n\n" +

  "━━━━━━━━━━━━━━━━━━━━\n\n" +

  "📸 Send a *photo* of your animal\n" +
  "📍 Share your *location* for nearby clinics\n" +
  "💬 Ask any *veterinary question*\n\n" +

  "Type *MENU* anytime.";

/* ============================================================
   MAIN MENU
   ============================================================ */

const MENU_TEXT =
  "🐄 *PRASHUSAHAYA BOT — NEURAL KNIGHTS*\n" +
  "━━━━━━━━━━━━━━━━━━━━\n\n" +

  "*MAIN MENU*\n\n" +

  "1️⃣ 📸 *Animal Disease Analysis*\n" +
  "2️⃣ 💊 *Medicine & Treatment*\n" +
  "3️⃣ 🚨 *Emergency SOS*\n" +
  "4️⃣ 💉 *Vaccination Information*\n" +
  "5️⃣ 💬 *Ask AI Veterinarian*\n" +
  "6️⃣ 🔊 *Voice Settings*\n" +
  "7️⃣ 📞 *Help & Helpline*\n\n" +

  "━━━━━━━━━━━━━━━━━━━━\n\n" +

  "📸 *Photo* → AI health analysis\n" +
  "📍 *Location* → Nearby veterinary clinics\n" +
  "💬 *Question* → AI Veterinary Assistant\n\n" +

  "📞 Animal Helpline: *1962*\n\n" +

  "Type a number *1–7*\n" +
  "or type *MENU*.";

/* ============================================================
   HELP DESK MENU
   ============================================================ */

const HELPDESK_MENU =
  "☎️ *PRASHUSAHAYA HELP DESK* — NEURAL KNIGHTS\n" +
  "━━━━━━━━━━━━━━━━━━━━\n\n" +

  "Choose a service:\n\n" +

  "1️⃣ 📸 Animal Disease Detection\n" +
  "2️⃣ 💊 Treatment Support\n" +
  "3️⃣ 🚨 Emergency SOS\n" +
  "4️⃣ 💉 Vaccination Information\n" +
  "5️⃣ 💬 AI Veterinary Assistant\n" +
  "6️⃣ 🔊 Voice Settings\n" +
  "7️⃣ 📞 Helpline & Contact\n\n" +

  "━━━━━━━━━━━━━━━━━━━━\n\n" +

  "For emergency support, share your 📍 location.\n\n" +

  "📞 Animal Helpline: *1962*\n\n" +

  "Type *0* to return to the main menu.";

/* ============================================================
   HELP DESK SUB MENUS
   ============================================================ */

const HELPDESK_SUBS = {

  "1":
    "1️⃣ *ANIMAL DISEASE DETECTION* 📸\n\n" +

    "Send a clear photo of the animal or the affected area.\n\n" +

    "The AI system can analyze:\n" +
    "• Animal species\n" +
    "• Visible health problems\n" +
    "• Disease possibilities\n" +
    "• Confidence score\n\n" +

    "📸 *Send an animal photo now.*",

  "2":
    "2️⃣ *TREATMENT SUPPORT* 💊\n\n" +

    "Send an animal photo or describe the problem.\n\n" +

    "The system can provide:\n" +
    "• Disease information\n" +
    "• Care guidance\n" +
    "• Treatment support\n" +
    "• Nearby veterinary services\n\n" +

    "⚠️ Medicine and dosage must be confirmed by a qualified veterinarian.\n\n" +

    "Type `.medicine` for general support.",

  "3":
    "3️⃣ *EMERGENCY SOS* 🚨\n\n" +

    "Emergency mode can provide:\n" +
    "• Nearby veterinary hospitals\n" +
    "• Distance\n" +
    "• Phone number\n" +
    "• Google Maps navigation\n" +
    "• Animal helpline\n\n" +

    "📍 Share your location now\n" +
    "or type `.sos`.",

  "4":
    "4️⃣ *VACCINATION INFORMATION* 💉\n\n" +

    "You can ask the AI assistant about:\n" +
    "• Vaccination schedules\n" +
    "• Common livestock vaccines\n" +
    "• Preventive care\n" +
    "• Local veterinary support\n\n" +

    "💬 Example:\n" +
    "`When should my cow receive vaccination?`",

  "5":
    "5️⃣ *AI VETERINARY ASSISTANT* 💬\n\n" +

    "Ask your animal-health question in normal language.\n\n" +

    "Example:\n" +
    "`My cow is not eating and has fever.`\n\n" +

    "The AI assistant will respond with guidance.",

  "6":
    "6️⃣ *VOICE SETTINGS* 🔊\n\n" +

    "Turn voice responses ON:\n" +
    "`.voice on`\n\n" +

    "Turn voice responses OFF:\n" +
    "`.voice off`",

  "7":
    "7️⃣ *HELPLINE & CONTACT* 📞\n\n" +

    "🐄 Animal Helpline: *1962*\n" +
    "🚨 General Emergency: *108*\n\n" +

    "For serious animal emergencies, contact a qualified veterinarian immediately.",

  "0":
    MENU_TEXT
};

/* ============================================================
   HELP DESK ACTIONS
   ============================================================ */

const HELPDESK_ACTIONS = {

  "1": "photoHint",

  "2": "medicineAsk",

  "3": "sosAsk",

  "5": "aichatHint",

  "6": "voiceHint"
};

/* ============================================================
   HELP DESK LOOKUP
   ============================================================ */

function helpDeskLookup(
  lower
) {

  const text =
    lower.trim();

  if (
    /^(helpdesk|help desk|support|assistance)$/
      .test(text)
  ) {

    return {
      text: HELPDESK_MENU,
      action: null
    };
  }

  if (
    /^1(\.|\)|-)?\s*$/
      .test(text)
  ) {

    return {
      text: HELPDESK_SUBS["1"],
      action: "photoHint"
    };
  }

  if (
    /^2(\.|\)|-)?\s*$/
      .test(text)
  ) {

    return {
      text: HELPDESK_SUBS["2"],
      action: "medicineAsk"
    };
  }

  if (
    /^3(\.|\)|-)?\s*$/
      .test(text)
  ) {

    return {
      text: HELPDESK_SUBS["3"],
      action: "sosAsk"
    };
  }

  if (
    /^4(\.|\)|-)?\s*$/
      .test(text)
  ) {

    return {
      text: HELPDESK_SUBS["4"],
      action: null
    };
  }

  if (
    /^5(\.|\)|-)?\s*$/
      .test(text)
  ) {

    return {
      text: HELPDESK_SUBS["5"],
      action: "aichatHint"
    };
  }

  if (
    /^6(\.|\)|-)?\s*$/
      .test(text)
  ) {

    return {
      text: HELPDESK_SUBS["6"],
      action: "voiceHint"
    };
  }

  if (
    /^7(\.|\)|-)?\s*$/
      .test(text)
  ) {

    return {
      text: HELPDESK_SUBS["7"],
      action: null
    };
  }

  if (
    /^0(\.|\)|-)?\s*$/
      .test(text)
  ) {

    return {
      text: HELPDESK_SUBS["0"],
      action: null
    };
  }

  return null;
}

/* ============================================================
   HELP DESK HANDLER
   ============================================================ */

async function helpDeskWelcome(
  lower,
  msg
) {

  const result =
    helpDeskLookup(lower);

  if (!result) {
    return false;
  }

  await client.sendMessage(
    msg.from,
    result.text
  );

  try {

    const action =
      result.action;

    if (
      action === "sosAsk"
    ) {

      setChatState(
        msg.from,
        {
          pendingSOS: true,
          pendingAt: Date.now()
        }
      );

      await delay(400);

      await client.sendMessage(
        msg.from,

        "📍 *Share your location now.*\n\n" +
        "I will find nearby veterinary hospitals, distance, phone numbers and Google Maps navigation."
      );
    }

    else if (
      action === "medicineAsk"
    ) {

      const state =
        chatState(msg.from);

      if (
        state.lastLoc &&
        Date.now() -
        (state.lastLocAt || 0) <
        24 * 60 * 60 * 1000
      ) {

        try {

          const result =
            await aiRecommend(
              "general",
              state.lastLoc
            );

          await client.sendMessage(
            msg.from,
            formatRecommend(
              result,
              state.lastLoc
            )
          );

        } catch (error) {

          await client.sendMessage(
            msg.from,
            aiDownNote()
          );
        }

      } else {

        setChatState(
          msg.from,
          {
            pendingDisease: "general",
            pendingAt: Date.now(),
            pendingKind: "medicine"
          }
        );

        await delay(400);

        await client.sendMessage(
          msg.from,

          "📍 *Please share your location.*\n\n" +
          "I need your location to find nearby veterinary care."
        );
      }
    }

    else if (
      action === "photoHint"
    ) {

      await delay(400);

      await client.sendMessage(
        msg.from,

        "📸 *Send a clear animal photo.*\n\n" +
        "For better results, make sure the affected area is clearly visible."
      );
    }

    else if (
      action === "aichatHint"
    ) {

      await delay(400);

      await client.sendMessage(
        msg.from,

        "💬 *Ask your animal-health question.*\n\n" +
        "You can write naturally. Example:\n" +
        "`My cow has fever and is not eating.`"
      );
    }

    else if (
      action === "voiceHint"
    ) {

      await delay(400);

      await client.sendMessage(
        msg.from,

        "🔊 *Voice Settings*\n\n" +
        "Turn ON: `.voice on`\n" +
        "Turn OFF: `.voice off`"
      );
    }

  } catch (error) {

    console.error(
      "Help desk action error:",
      error.message
    );
  }

  return true;
}

/* ============================================================
   MAIN MESSAGE ROUTER
   ============================================================ */

async function handleIncoming(
  msg
) {

  const lower =
    (msg.body || "")
      .trim()
      .toLowerCase();

  fixMessageId(msg);

  try {

    /* ========================================================
       VOICE ON
       ======================================================== */

    if (
      lower === ".voice" ||
      lower === ".voice on"
    ) {

      setVoiceState(
        msg.from,
        true
      );

      await client.sendMessage(
        msg.from,

        "🔊 *VOICE ASSISTANCE ON*\n\n" +
        "AI responses will also be sent as voice notes."
      );

      return;
    }

    /* ========================================================
       VOICE OFF
       ======================================================== */

    if (
      lower === ".voice off"
    ) {

      setVoiceState(
        msg.from,
        false
      );

      await client.sendMessage(
        msg.from,

        "🔇 *VOICE ASSISTANCE OFF*\n\n" +
        "You will receive text responses only."
      );

      return;
    }

    /* ========================================================
       CLEAR CHAT
       ======================================================== */

    if (
      lower === ".clear" ||
      lower === "/clear"
    ) {

      await client.sendMessage(
        msg.from,

        "🧹 *CLEARING AI CHAT HISTORY...*"
      );

      try {

        await fetch(
          `${BACKEND_BASE}/api/whatsapp/clear`,
          {
            method: "POST",
            headers: waHeaders(msg.from, {
              "Content-Type": "application/json"
            }),
            body: JSON.stringify({ uid: msg.from })
          }
        );

      } catch (error) { }

      try {

        await fetch(
          `${AI_BASE}/vet/clear?uid=${encodeURIComponent(
            msg.from
          )}`
        );

      } catch (error) { }

      await client.sendMessage(
        msg.from,

        "✅ *CHAT HISTORY CLEARED*\n\n" +
        "You can start a new conversation."
      );

      return;
    }

    /* ========================================================
       MENU
       ======================================================== */

    if (
      lower === ".menu" ||
      lower === "/menu" ||
      lower === "menu" ||
      lower === "0"
    ) {

      await client.sendMessage(
        msg.from,
        MENU_TEXT
      );

      return;
    }

    /* ========================================================
       MEDICINE
       ======================================================== */

    if (
      lower === ".medicine" ||
      lower === "medicine"
    ) {

      const state =
        chatState(msg.from);

      if (
        state.lastLoc &&
        Date.now() -
        (state.lastLocAt || 0) <
        24 * 60 * 60 * 1000
      ) {

        try {

          await client.sendMessage(
            msg.from,

            "🩺 *PREPARING VETERINARY CARE INFORMATION...*"
          );

          const result =
            await aiRecommend(
              "general",
              state.lastLoc
            );

          const card =
            formatRecommend(
              result,
              state.lastLoc
            );

          await client.sendMessage(
            msg.from,
            card
          );

          if (
            voiceEnabledFor(
              msg.from
            )
          ) {

            await sendVoiceNote(
              msg.from,
              plain(card)
            );
          }

        } catch (error) {

          await client.sendMessage(
            msg.from,
            aiDownNote()
          );
        }

      } else {

        setChatState(
          msg.from,
          {
            pendingDisease: "general",
            pendingAt: Date.now(),
            pendingKind: "medicine"
          }
        );

        await client.sendMessage(
          msg.from,

          "💊 *VETERINARY CARE REQUEST*\n\n" +
          "━━━━━━━━━━━━━━━━━━━━\n\n" +
          "To find nearby veterinary services, please share your 📍 *current location*.\n\n" +
          "I will then provide nearby veterinary care and contact information."
        );
      }

      return;
    }

    /* ========================================================
       SOS
       ======================================================== */

    if (
      lower === ".sos" ||
      lower === "sos"
    ) {

      const state =
        chatState(msg.from);

      if (
        state.lastLoc &&
        Date.now() -
        (state.lastLocAt || 0) <
        6 * 60 * 60 * 1000
      ) {

        let hospitals = null;

        try {

          hospitals =
            await fetchHospitals(
              state.lastLoc,
              3
            );

        } catch (error) {

          console.error(
            "SOS hospital search:",
            error.message
          );
        }

        const card =
          formatSOS(
            state.lastLoc,
            null,
            hospitals
          );

        await client.sendMessage(
          msg.from,
          card
        );

        if (
          voiceEnabledFor(
            msg.from
          )
        ) {

          await sendVoiceNote(
            msg.from,

            "Emergency animal support information has been sent. Please contact the nearest veterinary hospital or animal helpline 1962."
          );
        }

      } else {

        setChatState(
          msg.from,
          {
            pendingSOS: true,
            pendingAt: Date.now()
          }
        );

        await client.sendMessage(
          msg.from,

          "🚨 *PASHURAKSHA SOS*\n\n" +
          "━━━━━━━━━━━━━━━━━━━━\n\n" +
          "⚠️ Emergency animal support mode is active.\n\n" +
          "📍 *Please share your current location.*\n\n" +
          "I will search for nearby veterinary hospitals and provide navigation and contact information."
        );
      }

      return;
    }

    /* ========================================================
       LOCATION
       ======================================================== */

    if (
      msg.type === "location" &&
      msg.location
    ) {

      const gps = {
        lat:
          msg.location.latitude,

        lng:
          msg.location.longitude
      };

      const locationData = {

        from: msg.from,

        latitude:
          gps.lat,

        longitude:
          gps.lng,

        description:
          msg.location.description ||
          null,

        receivedAt:
          new Date().toISOString()
      };

      try {

        fs.writeFileSync(
          path.join(
            LOC_DIR,
            `${Date.now()}.json`
          ),
          JSON.stringify(
            locationData,
            null,
            2
          )
        );

      } catch (error) {

        console.error(
          "Location save error:",
          error.message
        );
      }

      console.log(
        "[LOCATION]",
        gps.lat,
        gps.lng
      );

      const place =
        await reverseGeocode(
          gps.lat,
          gps.lng
        );

      const state =
        chatState(msg.from);

      /* ------------------------------------------------------
         Pending disease
         ------------------------------------------------------ */

      if (
        state.pendingDisease &&
        Date.now() -
        (state.pendingAt || 0) <
        PENDING_TTL
      ) {

        const disease =
          state.pendingDisease;

        setChatState(
          msg.from,
          {
            pendingDisease: null,
            pendingAt: null,
            lastLoc: gps,
            lastLocAt: Date.now()
          }
        );

        await client.sendMessage(
          msg.from,

          locationReceivedMessage(
            place
          )
        );

        await client.sendMessage(
          msg.from,

          "🩺 *Finding veterinary care...*"
        );

        let result = null;

        try {

          result =
            await aiRecommend(
              disease,
              gps
            );

        } catch (error) {

          console.error(
            "Recommendation error:",
            error.message
          );
        }

        if (result) {

          const card =
            formatRecommend(
              result,
              gps
            );

          await client.sendMessage(
            msg.from,
            card
          );

          if (
            voiceEnabledFor(
              msg.from
            )
          ) {

            await sendVoiceNote(
              msg.from,
              plain(card)
            );
          }

        } else {

          await client.sendMessage(
            msg.from,
            aiDownNote()
          );
        }

        return;
      }

      /* ------------------------------------------------------
         Pending SOS
         ------------------------------------------------------ */

      if (
        state.pendingSOS
      ) {

        setChatState(
          msg.from,
          {
            pendingSOS: false,
            lastLoc: gps,
            lastLocAt: Date.now()
          }
        );

        await client.sendMessage(
          msg.from,

          locationReceivedMessage(
            place
          )
        );

        await client.sendMessage(
          msg.from,

          "🚨 *Searching for emergency veterinary support...*"
        );

        let hospitals = null;

        try {

          hospitals =
            await fetchHospitals(
              gps,
              3
            );

        } catch (error) {

          console.error(
            "SOS search error:",
            error.message
          );
        }

        const card =
          formatSOS(
            gps,
            place,
            hospitals
          );

        await client.sendMessage(
          msg.from,
          card
        );

        if (
          voiceEnabledFor(
            msg.from
          )
        ) {

          await sendVoiceNote(
            msg.from,

            "Emergency veterinary support information has been sent. Please contact a veterinarian or animal helpline 1962 immediately."
          );
        }

        return;
      }

      /* ------------------------------------------------------
         Normal location
         ------------------------------------------------------ */

      setChatState(
        msg.from,
        {
          lastLoc: gps,
          lastLocAt: Date.now()
        }
      );

      await client.sendMessage(
        msg.from,

        "📍 *LOCATION SAVED*\n\n" +
        "━━━━━━━━━━━━━━━━━━━━\n\n" +
        `${place || "GPS location received"}\n\n` +
        "Now send an animal 📸 *photo* for AI health analysis.\n\n" +
        "Or type `.medicine` for veterinary care support."
      );

      return;
    }

    /* ========================================================
       IMAGE
       ======================================================== */

    if (
      msg.hasMedia ||
      msg.type === "image"
    ) {

      let media = null;

      for (
        let attempt = 0;
        attempt < 3 && !media;
        attempt++
      ) {

        try {

          media =
            await msg.downloadMedia();

        } catch (error) {

          console.error(
            `Image download attempt ${attempt + 1}:`,
            error.message
          );

          await delay(1500);
        }
      }

      if (!media) {

        await client.sendMessage(
          msg.from,

          "❌ *IMAGE DOWNLOAD FAILED*\n\n" +
          "Please send the animal photo again."
        );

        return;
      }

      const extension =
        (
          media.mimetype ||
          "image/jpeg"
        )
          .split("/")[1] ||
        "jpg";

      const filename =
        `wa_${Date.now()}.${extension}`;

      const filepath =
        path.join(
          IMG_DIR,
          filename
        );

      fs.writeFileSync(
        filepath,
        media.data,
        "base64"
      );

      console.log(
        `[IMAGE SAVED] ${filename}`
      );

      // Mirror the photo into the backend "whatsapp/media" tree.
      archiveWhatsappMedia(
        msg.from,
        filename,
        media.mimetype || "image/jpeg",
        Buffer.from(media.data, "base64")
      )
        .then((info) => {
          console.log(
            `[DRIVE] image archived: ${info.drive_folder || `${WA_FOLDER}/media`}`
          );
        })
        .catch((error) => {
          console.warn("[DRIVE] image archive skipped:", error.message);
        });

      /* ------------------------------------------------------
         Extract GPS from EXIF
         ------------------------------------------------------ */

      let gps = null;

      try {

        const metadata =
          extractMetadata(
            filepath
          );

        if (
          metadata.gpsLat != null &&
          metadata.gpsLon != null
        ) {

          gps = {
            lat:
              metadata.gpsLat,

            lng:
              metadata.gpsLon
          };

          setChatState(
            msg.from,
            {
              lastLoc: gps,
              lastLocAt: Date.now()
            }
          );

          console.log(
            "[EXIF GPS]",
            gps
          );
        }

      } catch (error) {

        console.error(
          "EXIF error:",
          error.message
        );
      }

      /* ------------------------------------------------------
         Analysis
         ------------------------------------------------------ */

      await client.sendMessage(
        msg.from,

"🔬 *ANALYZING ANIMAL PHOTO...*\n\n" +
"Please wait while Anaya Sen AI analyzes the image."
      );

      let analysis = null;

      try {

        analysis =
          await aiAnalyze(
            Buffer.from(
              media.data,
              "base64"
            ),
            filename,
            gps || {}
          );

      } catch (error) {

        console.error(
          "AI analysis error:",
          error.message
        );

        await client.sendMessage(
          msg.from,
          aiDownNote()
        );

        return;
      }

      if (
        analysis &&
        analysis.error
      ) {

        await client.sendMessage(
          msg.from,

          "❌ *ANALYSIS FAILED*\n\n" +
          analysis.error
        );

        return;
      }

      /* ------------------------------------------------------
         Send analysis card
         ------------------------------------------------------ */

      const analysisCard =
        formatAnalysis(
          analysis
        );

      await client.sendMessage(
        msg.from,
        analysisCard
      );

      /* ------------------------------------------------------
         Find disease
         ------------------------------------------------------ */

      const disease =
        topDiseaseName(
          analysis
        );

      /* ------------------------------------------------------
         Location available
         ------------------------------------------------------ */

      if (
        disease &&
        gps
      ) {

        await client.sendMessage(
          msg.from,

          "📍 *LOCATION FOUND*\n\n" +
          "The photo contains GPS information.\n\n" +
          "Now finding nearby veterinary care..."
        );

        let result = null;

        try {

          result =
            await aiRecommend(
              disease,
              gps
            );

        } catch (error) {

          console.error(
            "Recommendation error:",
            error.message
          );
        }

        if (result) {

          const card =
            formatRecommend(
              result,
              gps
            );

          await client.sendMessage(
            msg.from,
            card
          );

          if (
            voiceEnabledFor(
              msg.from
            )
          ) {

            await sendVoiceNote(
              msg.from,
              plain(card)
            );
          }

        } else {

          await client.sendMessage(
            msg.from,
            aiDownNote()
          );
        }

      }

      /* ------------------------------------------------------
         Disease available, location missing
         ------------------------------------------------------ */

      else if (
        disease
      ) {

        setChatState(
          msg.from,
          {
            pendingDisease:
              disease,

            pendingAt:
              Date.now(),

            pendingKind:
              "photo"
          }
        );

        await client.sendMessage(
          msg.from,

          "📍 *LOCATION REQUIRED*\n\n" +
          "━━━━━━━━━━━━━━━━━━━━\n\n" +
          `Possible condition: *${disease}*\n\n` +
          "To show nearby veterinary hospitals, medicine support and navigation, please share your 📍 location."
        );
      }

      /* ------------------------------------------------------
         No disease + no GPS
         ------------------------------------------------------ */

      else if (
        !gps
      ) {

        await client.sendMessage(
          msg.from,

          "📍 *LOCATION NOT FOUND*\n\n" +
          "The photo does not contain GPS information.\n\n" +
          "Share your current location if you want nearby veterinary services."
        );
      }

      return;
    }

    /* ========================================================
       OTHER MEDIA
       ======================================================== */

    if (
      [
        "video",
        "audio",
        "document",
        "sticker",
        "ptt"
      ].includes(msg.type)
    ) {

      let media = null;

      try {

        media =
          await msg.downloadMedia();

      } catch (error) { }

      if (media) {

        const extension =
          (
            media.mimetype ||
            "application/octet-stream"
          )
            .split("/")[1] ||
          "bin";

        const mediaFilename =
          `wa_${Date.now()}.${extension}`;

        fs.writeFileSync(
          path.join(
            MEDIA_DIR,
            mediaFilename
          ),
          media.data,
          "base64"
        );

        // Mirror documents/audio/video into the same Drive-local tree.
        archiveWhatsappMedia(
          msg.from,
          mediaFilename,
          media.mimetype || "application/octet-stream",
          Buffer.from(media.data, "base64")
        )
          .then((info) => {
            console.log(
              `[DRIVE] media archived: ${info.drive_folder || `${WA_FOLDER}/media`}`
            );
          })
          .catch((error) => {
            console.warn("[DRIVE] media archive skipped:", error.message);
          });
      }

      await client.sendMessage(
        msg.from,

        "📁 *MEDIA RECEIVED*\n\n" +
        "For AI animal health analysis, please send a clear 📸 animal photo."
      );

      return;
    }

    /* ========================================================
       EMPTY MESSAGE
       ======================================================== */

    if (!lower) {

      await client.sendMessage(
        msg.from,

        "🐄 *Anaya Sen AI*\n\n" +
        "Please send:\n\n" +
        "📸 Animal photo\n" +
        "📍 Location\n" +
        "💬 Health question\n\n" +
        "Type `.menu` for all options."
      );

      return;
    }

    /* ========================================================
       GREETINGS
       ======================================================== */

    const greetings =
      new Set([
        "hi",
        "hello",
        "hey",
        "hlw",
        "namaste",
        "namaskar",
        "salam",
        "hola",
        "howdy",
        "bhai",
        "bro"
      ]);

    const tokens =
      lower
        .replace(
          /[^a-z0-9\s]/gi,
          " "
        )
        .split(/\s+/)
        .filter(Boolean);

    if (
      tokens.length <= 3 &&
      tokens.some(
        (token) =>
          greetings.has(token)
      )
    ) {

      await client.sendMessage(
        msg.from,
        WELCOME_TEXT
      );

      return;
    }

    /* ========================================================
       HELP DESK
       ======================================================== */

    if (
      await helpDeskWelcome(
        lower,
        msg
      )
    ) {

      return;
    }

    /* ========================================================
       LOCATION KEYWORDS
       ======================================================== */

    if (
      /(location|gps|address|where am i)/
        .test(lower)
    ) {

      await client.sendMessage(
        msg.from,

        "📍 *LOCATION REQUEST*\n\n" +
        "Please use WhatsApp's 📎 attachment menu and choose *Location*.\n\n" +
        "Your location will be used to find nearby veterinary services."
      );

      return;
    }

    /* ========================================================
       DEFAULT AI VETERINARY CHAT
       ======================================================== */

    let replyData = null;

    try {

      replyData =
        await aiVetChat(
          msg.from,
          msg.body || ""
        );

    } catch (error) {

      console.error(
        "AI veterinary chat error:",
        error.message
      );
    }

    if (
      replyData &&
      replyData.reply
    ) {

      const reply =
        replyData.reply.trim();

      await client.sendMessage(
        msg.from,
        reply
      );

      if (
        voiceEnabledFor(
          msg.from
        )
      ) {

        await sendVoiceNote(
          msg.from,
          reply
        );
      }

    } else {

      await client.sendMessage(
        msg.from,

        "🤖 *Anaya Sen AI*\n\n" +
        "I could not connect to the veterinary AI service right now.\n\n" +
        "Please try again or type `.menu`."
      );
    }

  } catch (error) {

    console.error(
      "Message router error:",
      error.message
    );

    try {

      await client.sendMessage(
        msg.from,

        "⚠️ Something went wrong while processing your request.\n\n" +
        "Please try again."
      );

    } catch (sendError) { }
  }
}

/* ============================================================
   CLI MESSAGE SENDER
   ============================================================ */

async function sendMessageFromCLI() {

  const target =
    process.argv[3];

  const text =
    process.argv
      .slice(4)
      .join(" ");

  if (!target) {

    console.log(
      "Usage: node bot.js send <number> <message>"
    );

    process.exit(1);
  }

  let number =
    target;

  if (
    /^[6-9]\d{9}$/.test(target)
  ) {

    number =
      "91" + target;
  }

  const chatId =
    number.includes("@c.us")
      ? number
      : `${number}@c.us`;

  try {

    const sent =
      await client.sendMessage(
        chatId,
        text || "Test message"
      );

    console.log(
      "MESSAGE SENT:",
      sent.id &&
      (
        sent.id._serialized ||
        sent.id.$1 ||
        ""
      )
    );

    setTimeout(
      () => process.exit(0),
      800
    );

  } catch (error) {

    console.error(
      "Message send failed:",
      error.message
    );

    process.exit(1);
  }
}

/* ============================================================
   START BOT
   ============================================================ */

if (
  process.argv[2] !== "send"
) {

  console.log("");
  console.log(
    "Starting PrashuSahaya Bot (Neural Knights) WhatsApp Bot..."
  );

  console.log(
    "Scan QR code on first login."
  );

  console.log("");
}

client
  .initialize()
  .catch((error) => {

    console.error(
      "Bot initialization error:",
      error.message
    );

    process.exit(1);
  });