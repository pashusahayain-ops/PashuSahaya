/**
 * Local voice-tone bridge.
 *
 * Tone sources (all on this machine):
 *   - AI/tone_ai_voice/tone.json          semantic energy/style labels
 *   - AI/tone_ai_voice/voices/            six bundled demo samples (en/bn/hi)
 *   - AI/tone_ai_voice/voice_bank/        per-language reference samples
 *   - AI/tone_ai_voice/espeak/            bundled offline eSpeak NG engine
 *
 * The reference samples were measured offline (fundamental frequency). Their
 * pitch character is reproduced on purely local speech engines:
 *   - browser SpeechSynthesis (pitch / rate / volume)
 *   - Windows SAPI for English via /api/speech/synthesize
 *   - eSpeak NG for Indian languages via /api/speech/synthesize
 *
 * No cloud TTS is called at runtime. No audio leaves this machine.
 *
 * Persona mapping:
 *   Anaya Sen AI -> female tone (gentle / caring)
 *   Arjun AI     -> male tone   (confident / direct)
 */

const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "../../..");
const TONE_DIR = path.join(ROOT_DIR, "AI", "tone_ai_voice");
const TONE_FILE = path.join(TONE_DIR, "tone.json");
const VOICES_DIR = path.join(TONE_DIR, "voices");
const BANK_DIR = path.join(TONE_DIR, "voice_bank");
const BANK_INDEX = path.join(BANK_DIR, "index.json");
const BANK_LANGUAGES = path.join(BANK_DIR, "languages.json");
const ESPEAK_DIR = path.join(TONE_DIR, "espeak");

// Full offline measurement of the six bundled demo samples.
const VOICE_ANALYSIS = [
  { file: "male_bn.mp3", gender: "male", lang: "bn", durationSec: 7.87, f0Hz: 136.8, p25Hz: 107.6, p75Hz: 160.0, voicedRatio: 0.66, rms: 0.0884 },
  { file: "male_en.mp3", gender: "male", lang: "en", durationSec: 7.51, f0Hz: 129.6, p25Hz: 108.5, p75Hz: 171.6, voicedRatio: 0.61, rms: 0.1619 },
  { file: "male_hi.mp3", gender: "male", lang: "hi", durationSec: 8.83, f0Hz: 115.1, p25Hz: 97.4, p75Hz: 158.8, voicedRatio: 0.61, rms: 0.1139 },
  { file: "female_bn.mp3", gender: "female", lang: "bn", durationSec: 8.50, f0Hz: 235.3, p25Hz: 181.3, p75Hz: 277.1, voicedRatio: 0.60, rms: 0.0878 },
  { file: "female_en.mp3", gender: "female", lang: "en", durationSec: 7.13, f0Hz: 210.5, p25Hz: 175.8, p75Hz: 266.7, voicedRatio: 0.50, rms: 0.0960 },
  { file: "female_hi.mp3", gender: "female", lang: "hi", durationSec: 9.36, f0Hz: 197.5, p25Hz: 175.8, p75Hz: 252.0, voicedRatio: 0.49, rms: 0.0910 },
];

function groupAverage(gender) {
  const rows = VOICE_ANALYSIS.filter((r) => r.gender === gender);
  const avg = rows.reduce((sum, r) => sum + r.f0Hz, 0) / rows.length;
  return Math.round(avg * 10) / 10;
}

// Demo-group target used for English and as the final fallback.
const TARGET_F0 = {
  male: groupAverage("male"),     // 127.2 Hz
  female: groupAverage("female"), // 214.4 Hz
};

const BASE_VOICE_F0 = { male: 90, female: 172 };   // SAPI David / Zira
const ESPEAK_BASE_F0 = { male: 101.3, female: 202.5 };
const ESPEAK_SLOPE = { male: 1.135, female: 1.97 }; // Hz per pitch unit (0-99)
const ESPEAK_VARIANT = { male: "m3", female: "f3" };
const SAPI_PITCH_CAP = 50;

const ENERGY_SPEECH = {
  confident: { browserRate: 0.98, volume: 1.00, wpm: 172, pitchScale: 1.00 },
  gentle: { browserRate: 0.96, volume: 0.96, wpm: 165, pitchScale: 1.00 },
  neutral: { browserRate: 1.00, volume: 1.00, wpm: 170, pitchScale: 1.00 },
  respectful: { browserRate: 0.88, volume: 1.00, wpm: 150, pitchScale: 0.94 },
  playful: { browserRate: 0.94, volume: 1.00, wpm: 160, pitchScale: 1.16 },
  warm: { browserRate: 0.98, volume: 0.98, wpm: 166, pitchScale: 1.03 },
  calm: { browserRate: 0.88, volume: 0.94, wpm: 148, pitchScale: 0.98 },
  energetic: { browserRate: 1.08, volume: 1.00, wpm: 185, pitchScale: 1.05 },
  clinical: { browserRate: 0.99, volume: 1.00, wpm: 170, pitchScale: 1.00 },
};

const STYLE_SPEECH = {
  direct: { sapiRateDelta: 0 },
  caring: { sapiRateDelta: -1 },
  professional: { sapiRateDelta: 0 },
  friendly: { sapiRateDelta: 0 },
  respectful: { sapiRateDelta: -2 },
  playful: { sapiRateDelta: 0 },
};

const PERSONA_TONE = {
  Anaya: "female",
  "Anaya Sen AI": "female",
  Arjun: "male",
  "Arjun AI": "male",
};

// Any extra tone declared in tone.json can be used for any language. The
// gender controls whether the installed male or female engine is selected;
// energy/style control pitch, rate and volume without needing new models.
//
// The explicit "male" / "female" tones change the voice itself. Every other
// tone only changes the way the voice speaks, so Anaya always stays female and
// Arjun always stays male while still getting the chosen tone.
function toneGender(toneId, tone, persona) {
  if (toneId === "male" || toneId === "female") return toneId;
  const personaKey = String(persona || "");
  const personaGender = PERSONA_TONE[personaKey] || PERSONA_TONE[personaKey.split(/\s+/)[0]];
  if (personaGender) return personaGender;
  const declared = String(tone?.voice?.gender || "").toLowerCase();
  if (declared === "male" || declared === "female") return declared;
  return "female";
}

// eSpeak NG variants that only exist in one gender. If a persona keeps its own
// gender while a tone declares a variant of the other gender, fall back to the
// variant for the gender that is actually speaking.
const ESPEAK_VARIANT_GENDER = {
  m3: "male",
  m7: "male",
  grandpa: "male",
  f1: "female",
  f3: "female",
  f4: "female",
  f5: "female",
  aunty: "female",
};

function normalizeToneId(value, config) {
  const requested = String(value || "").trim();
  if (requested && requested !== "auto" && config?.tones?.[requested]) return requested;
  return null;
}

const SPEED_CHOICES = [0.75, 1, 1.25, 1.5];

// Built-in metadata keeps every Eighth Schedule language usable even before
// the optional reference voice bank has been generated on a new machine.
// `espeak` is the bundled offline voice; `fallback` is the closest available
// pronunciation for languages eSpeak NG does not cover.
const LANGUAGE_META = {
  en: { name: "English (India)", native: "English", locale: "en-IN", espeak: "en", edge: true },
  as: { name: "Assamese", native: "অসমীয়া", locale: "as-IN", espeak: "as" },
  bn: { name: "Bengali", native: "বাংলা", locale: "bn-IN", espeak: "bn", edge: true },
  brx: { name: "Bodo", native: "बड़ो", locale: "brx-IN", fallback: "hi" },
  doi: { name: "Dogri", native: "डोगरी", locale: "doi-IN", fallback: "hi" },
  gu: { name: "Gujarati", native: "ગુજરાતી", locale: "gu-IN", espeak: "gu", edge: true },
  hi: { name: "Hindi", native: "हिन्दी", locale: "hi-IN", espeak: "hi", edge: true },
  kn: { name: "Kannada", native: "ಕನ್ನಡ", locale: "kn-IN", espeak: "kn", edge: true },
  ks: { name: "Kashmiri", native: "کٲشُر / कॉशुर", locale: "ks-IN", fallback: "ur" },
  kok: { name: "Konkani", native: "कोंकणी", locale: "kok-IN", espeak: "kok" },
  mai: { name: "Maithili", native: "मैथिली", locale: "mai-IN", fallback: "hi" },
  ml: { name: "Malayalam", native: "മലയാളം", locale: "ml-IN", espeak: "ml", edge: true },
  mni: { name: "Manipuri (Meitei)", native: "মৈতৈলোন্", locale: "mni-IN", fallback: "bn" },
  mr: { name: "Marathi", native: "मराठी", locale: "mr-IN", espeak: "mr", edge: true },
  ne: { name: "Nepali", native: "नेपाली", locale: "ne-NP", espeak: "ne", edge: true },
  or: { name: "Odia", native: "ଓଡ଼ିଆ", locale: "or-IN", espeak: "or" },
  pa: { name: "Punjabi", native: "ਪੰਜਾਬੀ", locale: "pa-IN", espeak: "pa" },
  sa: { name: "Sanskrit", native: "संस्कृतम्", locale: "sa-IN", fallback: "hi" },
  sat: { name: "Santali", native: "ᱥᱟᱱᱛᱟᱲᱤ", locale: "sat-IN", fallback: "hi" },
  sd: { name: "Sindhi", native: "سنڌي / सिन्धी", locale: "sd-IN", espeak: "sd" },
  ta: { name: "Tamil", native: "தமிழ்", locale: "ta-IN", espeak: "ta", edge: true },
  te: { name: "Telugu", native: "తెలుగు", locale: "te-IN", espeak: "te", edge: true },
  ur: { name: "Urdu", native: "اُردُو", locale: "ur-IN", espeak: "ur", edge: true },
};

const SPEECH_LABELS = Object.fromEntries(
  Object.entries(LANGUAGE_META).map(([code, meta]) => [code, meta.name])
);

// Natural Microsoft Edge neural voices. The reference MP3s in
// AI/tone_ai_voice/voices/ were generated with exactly these voices
// (male_bn -> bn-IN-BashkarNeural, female_bn -> bn-IN-TanishaaNeural, ...).
// Languages that Edge does not cover keep the bundled offline eSpeak NG
// engine. The last group borrows the neural voice of the script it uses
// (Devanagari -> Hindi, Perso-Arabic -> Urdu, Bengali script -> Bengali).
const EDGE_VOICES = {
  en: { male: "en-IN-PrabhatNeural", female: "en-IN-NeerjaNeural" },
  bn: { male: "bn-IN-BashkarNeural", female: "bn-IN-TanishaaNeural" },
  gu: { male: "gu-IN-NiranjanNeural", female: "gu-IN-DhwaniNeural" },
  hi: { male: "hi-IN-MadhurNeural", female: "hi-IN-SwaraNeural" },
  kn: { male: "kn-IN-GaganNeural", female: "kn-IN-SapnaNeural" },
  ml: { male: "ml-IN-MidhunNeural", female: "ml-IN-SobhanaNeural" },
  mr: { male: "mr-IN-ManoharNeural", female: "mr-IN-AarohiNeural" },
  ne: { male: "ne-NP-SagarNeural", female: "ne-NP-HemkalaNeural" },
  ta: { male: "ta-IN-ValluvarNeural", female: "ta-IN-PallaviNeural" },
  te: { male: "te-IN-MohanNeural", female: "te-IN-ShrutiNeural" },
  ur: { male: "ur-IN-SalmanNeural", female: "ur-IN-GulNeural" },
  brx: { male: "hi-IN-MadhurNeural", female: "hi-IN-SwaraNeural" },
  doi: { male: "hi-IN-MadhurNeural", female: "hi-IN-SwaraNeural" },
  mai: { male: "hi-IN-MadhurNeural", female: "hi-IN-SwaraNeural" },
  sa: { male: "hi-IN-MadhurNeural", female: "hi-IN-SwaraNeural" },
  ks: { male: "ur-IN-SalmanNeural", female: "ur-IN-GulNeural" },
  mni: { male: "bn-IN-BashkarNeural", female: "bn-IN-TanishaaNeural" },
};

function edgeVoiceFor(lang, gender) {
  const map = EDGE_VOICES[normalizeLang(lang)];
  if (!map) return null;
  return map[gender === "male" ? "male" : "female"] || null;
}

function edgePercent(value, fallback) {
  const raw = String(value || "").trim();
  return /^[+-]?\d{1,3}%$/.test(raw) ? raw : fallback;
}

// The UI speed choice has to reach the neural engine too, otherwise 0.75x /
// 1.5x only changed the browser and eSpeak voices. The tone's own rate offset
// is combined with the speed offset so every language keeps the same tone at
// the same chosen speed.
function edgeRateWithSpeed(value, speedFactor) {
  const base = Number.parseInt(edgePercent(value, "+0%"), 10) || 0;
  const speedPct = Math.round((normalizeSpeed(speedFactor) - 1) * 100);
  const total = Math.min(200, Math.max(-90, base + speedPct));
  return `${total >= 0 ? "+" : ""}${total}%`;
}

function edgeHz(value, fallback) {
  const raw = String(value || "").trim();
  return /^[+-]?\d{1,3}Hz$/.test(raw) ? raw : fallback;
}

function edgeFactor(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1.6, Math.max(0.6, n));
}

let toneCache = null;
let toneCacheMtime = 0;
let bankCache = null;
let bankLanguagesCache = null;

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (_) {
    return null;
  }
}

function readToneFile() {
  // Re-read whenever tone.json changes so newly added tones work without a
  // backend restart (an old cached list used to silently ignore new tones and
  // fall back to the persona's default voice).
  let mtime = 0;
  try { mtime = fs.statSync(TONE_FILE).mtimeMs; } catch (_) { /* keep old cache */ }
  if (!toneCache || (mtime && mtime !== toneCacheMtime)) {
    const parsed = readJson(TONE_FILE);
    if (parsed) {
      toneCache = parsed;
      toneCacheMtime = mtime;
    }
  }
  return toneCache;
}

function readBank() {
  if (bankCache) return bankCache;
  bankCache = readJson(BANK_INDEX) || { voices: {} };
  return bankCache;
}

function readLanguages() {
  if (bankLanguagesCache) return bankLanguagesCache;
  const catalog = readJson(BANK_LANGUAGES);
  bankLanguagesCache = Array.isArray(catalog?.languages) ? catalog.languages : [];
  return bankLanguagesCache;
}

function clamp(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function normalizeLang(value) {
  const raw = String(value || "en").trim().toLowerCase();
  if (!raw) return "en";
  const base = raw.split(/[-_]/)[0];
  if (base === "ory") return "or";
  if (base === "eng") return "en";
  if (SPEECH_LABELS[base]) return base;
  return "en";
}

function normalizeSpeed(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return clamp(n, 0.5, 2, 1);
}

function languageEntry(lang) {
  const code = normalizeLang(lang);
  const meta = LANGUAGE_META[code] || LANGUAGE_META.en;
  const row = readLanguages().find((item) => item.code === code);

  const fallbackMeta = meta.fallback ? LANGUAGE_META[meta.fallback] : null;
  const espeakVoice = meta.espeak || fallbackMeta?.espeak || "hi";
  const bankFolder = row?.bank?.folder || row?.bank?.source || meta.fallback || code;
  const bankEngine = row?.bank?.engine
    || (meta.edge ? "edge" : (meta.espeak ? "espeak" : "fallback"));

  return {
    code,
    name: meta.name,
    native: meta.native,
    locale: meta.locale,
    sample: row?.sample || null,
    supports: row?.supports || { edge: Boolean(meta.edge), espeak: Boolean(meta.espeak) },
    bank: { engine: bankEngine, source: bankFolder, folder: bankFolder },
    live: code === "en"
      ? { engine: "sapi" }
      : { engine: "espeak", voice: espeakVoice, fallback: !meta.espeak },
    voices: row?.voices || {},
  };
}

function targetFor(lang, gender) {
  const code = normalizeLang(lang);
  if (code === "en") return TARGET_F0[gender];

  const entry = languageEntry(code);
  const measured = entry?.voices?.[gender]?.normal?.f0Hz;
  if (Number.isFinite(Number(measured)) && Number(measured) > 60) {
    return Number(measured);
  }
  return TARGET_F0[gender];
}

function sapiPitchFor(targetF0, gender) {
  // Measured on this machine: David ~90 Hz, Zira ~172 Hz; SAPI clamps +50%.
  if (gender === "male") return SAPI_PITCH_CAP;
  const ratio = targetF0 / BASE_VOICE_F0.female;
  return Math.round(clamp((ratio - 1) * 100, 0, SAPI_PITCH_CAP, 35));
}

function espeakPitchFor(targetF0, gender) {
  const base = ESPEAK_BASE_F0[gender] || ESPEAK_BASE_F0.female;
  const slope = ESPEAK_SLOPE[gender] || ESPEAK_SLOPE.female;
  return Math.round(clamp(50 + (targetF0 - base) / slope, 0, 99, 50));
}

function bankSample(lang, gender, speed) {
  const code = normalizeLang(lang);
  const entry = languageEntry(code);
  const folder = entry?.bank?.folder || entry?.bank?.source || code;
  const wanted = speed < 0.95 ? "slow" : (speed > 1.1 ? "fast" : "normal");
  const rel = `${folder}/${gender}_${wanted}.mp3`;
  return fs.existsSync(path.join(BANK_DIR, rel)) ? rel : null;
}

function paramsForTone(tone, toneId, lang, speed, persona) {
  const energy = String(tone?.voice?.energy || "").toLowerCase();
  const style = String(tone?.voice?.style || "").toLowerCase();
  const genderKey = toneGender(toneId, tone, persona);
  const base = ENERGY_SPEECH[energy] || ENERGY_SPEECH.neutral;
  const styleAdjust = STYLE_SPEECH[style] || { sapiRateDelta: 0 };
  const declaredScale = clamp(tone?.voice?.pitchScale, 0.6, 1.6, base.pitchScale || 1);
  const pitchScale = clamp(declaredScale, 0.6, 1.6, 1);
  // Each tone can also declare a distinct eSpeak NG voice variant. This is
  // what makes the tones sound like different speakers rather than the same
  // speaker at a slightly different pitch.
  const declaredVariant = String(tone?.voice?.espeak_variant || "").trim();
  const declaredVariantGender = ESPEAK_VARIANT_GENDER[declaredVariant.toLowerCase()];
  const espeakVariant = /^[a-z0-9_-]{2,24}$/i.test(declaredVariant)
    && (!declaredVariantGender || declaredVariantGender === genderKey)
    ? declaredVariant
    : ESPEAK_VARIANT[genderKey];
  // Word gap (eSpeak -g) and amplitude (-a) add a second layer of character on
  // top of the voice variant: elder/calm speak with space between words, the
  // energetic/child voices are louder, and so on. These are per-tone and apply
  // to every Indian language the bundled engine supports.
  const espeakGap = Math.round(clamp(tone?.voice?.word_gap, 0, 25, 0));
  const espeakAmplitude = Math.round(clamp(tone?.voice?.amplitude, 0, 200, 100));
  // Pitch scale lets a tone (elder, child, energetic) sit in a different
  // register while still using the same installed language voice.
  const targetF0 = targetFor(lang, genderKey) * pitchScale;
  const speedFactor = normalizeSpeed(speed);

  const browserPitch = Number((targetF0 / BASE_VOICE_F0[genderKey]).toFixed(2));
  const sapiPitch = sapiPitchFor(targetF0, genderKey);
  const espeakPitch = espeakPitchFor(targetF0, genderKey);
  const wpm = Math.round(clamp(base.wpm * speedFactor, 80, 300, 170));

  return {
    pitch: clamp(browserPitch, 0.5, 2, 1),
    rate: clamp(base.browserRate * speedFactor, 0.5, 2, 1),
    volume: clamp(base.volume, 0, 1, 1),
    sapiPitch,
    sapiRate: Math.round(clamp(-1 + styleAdjust.sapiRateDelta + Math.round((speedFactor - 1) * 6), -10, 10, -1)),
    sapiVolume: Math.round(clamp(base.volume, 0, 1, 1) * 100),
    espeakPitch,
    espeakRate: wpm,
    espeakVariant,
    espeakGap,
    espeakAmplitude,
    // Natural neural voice styling (used when the online Edge engine is
    // reachable). These give each tone a different register and pace while
    // keeping the human quality of the reference demo voices.
    edgeRate: edgeRateWithSpeed(tone?.voice?.edge_rate, speedFactor),
    edgePitch: edgeHz(tone?.voice?.edge_pitch, "+0Hz"),
    edgeVolume: edgePercent(tone?.voice?.edge_volume, "+0%"),
    // Whole-voice pitch/formant shift (applied with ffmpeg rubberband). This
    // is what turns one neural voice into a child, elder, calm, etc. speaker.
    edgePitchFactor: edgeFactor(tone?.voice?.edge_pitch_factor, 1),
    speed: speedFactor,
  };
}

function buildProfile(persona, toneId, tone, lang, speed) {
  const speech = paramsForTone(tone, toneId, lang, speed, persona);
  const genderKey = toneGender(toneId, tone, persona);
  const entry = languageEntry(lang);
  const langCode = normalizeLang(lang);
  const energyDefaults = ENERGY_SPEECH[String(tone?.voice?.energy || "").toLowerCase()] || ENERGY_SPEECH.neutral;
  const targetF0 = targetFor(lang, genderKey) * clamp(tone?.voice?.pitchScale, 0.6, 1.6, energyDefaults.pitchScale || 1);
  const sample = bankSample(lang, genderKey, speech.speed);
  const legacyDemo = genderKey === "male" ? "male_en.mp3" : "female_en.mp3";
  // English normally uses the natural Windows voice. Style tones request the
  // bundled eSpeak NG engine so they get their own distinct speaker identity
  // even on machines that only have the two default Windows voices.
  const wantsEspeak = String(tone?.voice?.engine || "").toLowerCase() === "espeak";
  const engine = langCode === "en" && !wantsEspeak ? "windows-sapi" : "espeak-ng";
  // Edge neural voice for this language/gender. Empty when Edge has no voice
  // for the language, in which case the route uses the offline engine below.
  const edgeVoice = edgeVoiceFor(langCode, genderKey);

  return {
    persona,
    toneId,
    // Explicit aliases used by the fast voice service (port 5055). The same
    // tone parameters below are sent for every language, so switching from
    // Hindi to Tamil to Bengali keeps one identical tone.
    tone: toneId,
    lang: langCode,
    gender: genderKey,
    label: tone?.label || (genderKey === "male" ? "পুরুষ / Male" : "মেয়ে / Female"),
    botName: tone?.bot_name || null,
    energy: tone?.voice?.energy || "neutral",
    style: tone?.voice?.style || "neutral",
    voiceLang: tone?.voice?.lang || "bn",
    ...speech,
    language: langCode,
    languageName: entry?.name || SPEECH_LABELS[langCode] || "English",
    locale: entry?.locale || "en-IN",
    engine,
    edgeVoice,
    liveVoice: entry?.live || { engine: "espeak", voice: "en" },
    bankSample: sample,
    demoSample: legacyDemo,
    targetF0Hz: targetF0,
    source: sample
      ? `AI/tone_ai_voice/voice_bank/${sample}`
      : `AI/tone_ai_voice/voices/${legacyDemo}`,
  };
}

// Blend the NLP reading of the user's message into an existing tone profile.
// The tone keeps its identity; only the delivery moves (a little slower and
// lower for worry, a little higher for a question, quicker for excitement).
function withNlpProsody(profile, nlp) {
  const rateDelta = Number(nlp?.rate) || 0;
  const pitchDelta = Number(nlp?.pitch) || 0;
  const volumeDelta = Number(nlp?.volume) || 0;
  const signed = (value, unit) => `${value >= 0 ? "+" : ""}${value}${unit}`;
  const pct = (value) => Number.parseInt(edgePercent(value, "+0%"), 10) || 0;
  const hz = (value) => Number.parseInt(edgeHz(value, "+0Hz"), 10) || 0;

  if (!rateDelta && !pitchDelta && !volumeDelta) {
    return { ...profile, nlpIntent: nlp?.intent || "neutral" };
  }

  const edgeRate = Math.round(clamp(pct(profile.edgeRate) + rateDelta, -60, 60, 0));
  const edgePitch = Math.round(clamp(hz(profile.edgePitch) + pitchDelta, -40, 40, 0));
  const edgeVolume = Math.round(clamp(pct(profile.edgeVolume) + volumeDelta, -25, 25, 0));
  const espeakRate = Math.round(clamp((profile.espeakRate || 170) * (1 + rateDelta / 100), 80, 320, 170));
  const espeakPitch = Math.round(clamp((profile.espeakPitch || 50) + pitchDelta / 2, 0, 99, 50));
  const espeakAmplitude = Math.round(clamp((profile.espeakAmplitude || 100) + volumeDelta * 2, 20, 200, 100));
  const sapiRate = Math.round(clamp((profile.sapiRate || 0) + rateDelta / 10, -10, 10, 0));
  const sapiPitch = Math.round(clamp((profile.sapiPitch || 0) + pitchDelta / 4, 0, SAPI_PITCH_CAP, 0));

  return {
    ...profile,
    edgeRate: signed(edgeRate, "%"),
    edgePitch: signed(edgePitch, "Hz"),
    edgeVolume: signed(edgeVolume, "%"),
    espeakRate,
    espeakPitch,
    espeakAmplitude,
    sapiRate,
    sapiPitch,
    rate: clamp(Number(profile.rate || 1) * (1 + rateDelta / 100), 0.5, 2, 1),
    pitch: clamp(Number(profile.pitch || 1) * (1 + pitchDelta / 100), 0.5, 2, 1),
    volume: clamp(Number(profile.volume || 1) * (1 + volumeDelta / 100), 0, 1, 1),
    nlpIntent: nlp?.intent || "neutral",
  };
}

/** Returns the tone profile used for a persona. Always local, never null. */
function getToneProfile(persona, options = {}) {
  const key = String(persona || "Anaya");
  const config = readToneFile();
  // An explicit tone overrides the persona's default voice. This is how the
  // same Anaya/Arjun persona can speak as elder, child-friendly, calm, etc.
  const toneId = normalizeToneId(options.tone, config) || PERSONA_TONE[key] || "female";
  const tone = config?.tones?.[toneId] || null;
  const lang = normalizeLang(options.lang);
  const speed = normalizeSpeed(options.speed);
  return buildProfile(key, toneId, tone, lang, speed);
}

/** All selectable tones declared in tone.json. */
function listTones() {
  const config = readToneFile();
  const tones = config?.tones || {};
  return Object.entries(tones).map(([id, tone]) => ({
    id,
    label: tone?.label || id,
    gender: toneGender(id, tone),
    energy: tone?.voice?.energy || "neutral",
    style: tone?.voice?.style || "neutral",
    botName: tone?.bot_name || null,
  }));
}

/** Full config for GET /api/speech/tone. */
function getToneConfig(options = {}) {
  const config = readToneFile();
  const lang = normalizeLang(options.lang);
  const speed = normalizeSpeed(options.speed);
  const activeTone = normalizeToneId(options.tone, config);
  const languages = Object.keys(LANGUAGE_META).map((code) => {
    const row = languageEntry(code);
    return {
      code: row.code,
      name: row.name,
      native: row.native,
      locale: row.locale,
      sample: row.sample,
      supports: row.supports,
      bank: row.bank,
      live: row.live,
      targetF0Hz: {
        male: targetFor(row.code, "male"),
        female: targetFor(row.code, "female"),
      },
    };
  });

  return {
    local: true,
    source: "AI/tone_ai_voice/tone.json + voice_bank/",
    voicesDir: VOICES_DIR,
    bankDir: BANK_DIR,
    espeakDir: fs.existsSync(ESPEAK_DIR) ? ESPEAK_DIR : null,
    default_tone: config?.default_tone || "male",
    tone: activeTone || "auto",
    tones: listTones(),
    targets: TARGET_F0,
    profiles: {
      Anaya: getToneProfile("Anaya", { lang, speed, tone: activeTone }),
      Arjun: getToneProfile("Arjun", { lang, speed, tone: activeTone }),
    },
    language: lang,
    speed,
    speeds: SPEED_CHOICES,
    languages,
    samples: VOICE_ANALYSIS,
  };
}

/** Force a re-read (useful if tone/bank files are edited while the server runs). */
function reloadToneConfig(options = {}) {
  toneCache = null;
  bankCache = null;
  bankLanguagesCache = null;
  return getToneConfig(options);
}

/** Resolve a bundled reference sample file (used by the voice-bank preview API). */
function getBankSample(lang, gender, speed) {
  const genderKey = gender === "male" ? "male" : "female";
  const rel = bankSample(lang, genderKey, normalizeSpeed(speed));
  return rel ? path.join(BANK_DIR, rel) : null;
}

module.exports = {
  getToneProfile,
  withNlpProsody,
  getToneConfig,
  reloadToneConfig,
  listTones,
  getBankSample,
  normalizeLang,
  normalizeSpeed,
  TONE_DIR,
  TONE_FILE,
  VOICES_DIR,
  BANK_DIR,
  ESPEAK_DIR,
  EDGE_VOICES,
  DEMO_SAMPLES: {
    male: { file: "male_en.mp3", targetF0: TARGET_F0.male, sapiPitchPct: 50, sapiRate: -1 },
    female: { file: "female_en.mp3", targetF0: TARGET_F0.female, sapiPitchPct: 35, sapiRate: -1 },
  },
  VOICE_ANALYSIS,
  TARGET_F0,
};
