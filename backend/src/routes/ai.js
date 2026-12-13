const express = require("express");
const crypto = require("crypto");
const router = express.Router();
const db = require("../db");
const { authRequired, roleRequired, detectPlatform } = require("../middleware/auth");
const aiStorage = require("../services/aiStorage");
const localAdmin = require("../services/localAdmin");
const {
  MODELS_DIR,
  BIN_DIR,
  MODEL_CONFIGS,
  SYSTEM_PROMPT_ARJUN,
  SYSTEM_PROMPT_ANAYA,
  discoverModels,
  checkLlamaServerStatus,
  startLlamaServer,
  getLlamaServerUrl,
  setLlamaServerUrl,
  isRemoteLlamaUrl,
  getGroqConfig,
  getGeminiConfig,
  cleanModelOutput,
  analyzePhotoSymptoms
} = require("../services/aiEngine");
const { analyzeMedicalFiles, supportedFileExtensions, visionStatus } = require("../services/medicalFileEngine");
const { knowledgeFor } = require("../services/veterinaryKnowledge");
const { retrieveKnowledge, knowledgeStats } = require("../services/knowledgeRag");
const { isInternalAiCall } = require("../services/internalAiAuth");
const localVlm = require("../services/localVlmEngine");
const {
  queueChatSync,
  syncChatSessionToDrive,
  listDriveRecords,
  getDriveStorageStats
} = require("../services/aiDriveSync");

// ---------------------------------------------------------------------------
// Configuration & Limits
// ---------------------------------------------------------------------------
// Dynamic LLM server URL (supports local llama-server or remote Google Colab GPU tunnel)
const getBaseUrl = () => getLlamaServerUrl();

// Invalid env values must not silently disable local model calls. A bad
// AbortSignal.timeout() value throws and used to be swallowed by the chat
// catch block, leaving the domain-engine answer in place of the model.
function envNumber(name, fallback, { min = 0, max = 600000 } = {}) {
  const raw = process.env[name];
  if (raw == null || String(raw).trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    console.warn(`[config] Invalid ${name}=${raw}; using ${fallback}`);
    return fallback;
  }
  return value;
}

const TIMEOUT_MS = envNumber("LLM_TIMEOUT_MS", 25000, { min: 1000, max: 600000 });
const MAX_HISTORY = 12;
const MAX_CHARS = 2500;
// Shorter answers are materially faster on a local GGUF. The deterministic
// file report still carries the full evidence when attachments are present.
const FAST_MAX_TOKENS = envNumber("AI_MAX_TOKENS", 0, { min: 0, max: 8192 });

const RATE_WINDOW_MS = 60_000;
const RATE_MAX = envNumber("LLM_RATE_LIMIT", 30, { min: 1, max: 1000 });
const hits = new Map();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function throttled(ip) {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    hits.set(ip, { start: now, count: 1 });
    return false;
  }
  entry.count += 1;
  if (hits.size > 500) {
    for (const [key, value] of hits) {
      if (now - value.start > RATE_WINDOW_MS) hits.delete(key);
    }
  }
  return entry.count > RATE_MAX;
}

function normalizeUserText(value) {
  return String(value || "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[??]/g, '"')
    .replace(/[??]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_CHARS);
}

function cleanMessages(input) {
  if (!Array.isArray(input)) return [];
  return input
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: normalizeUserText(m.content) }))
    .filter((m) => m.content);
}

// Refuse only when the question is genuinely about a person. A mention of
// "human antibiotics" in an animal question must still receive an animal answer.
function isHumanMedicalQuestion(value) {
  const text = String(value || "");
  if (/\b(myself|my body|my health|my fever|my headache|my cough|my child|my baby|i am sick|i am ill|i have (?:a )?(?:fever|headache|cough|rash)|should i take|can i take)\b/i.test(text)) {
    return true;
  }
  const animalContext = /\b(dog|puppy|cat|kitten|cow|calf|buffalo|goat|sheep|pig|horse|bird|poultry|rabbit|animal|pet|livestock|flock|herd)\b/i.test(text);
  return /\b(human doctor|human hospital|human medicine for me)\b/i.test(text) && !animalContext;
}

// Chat sessions are scoped by a random browser key so the chat list can work
// before login without exposing every visitor's conversation.
function cleanOwner(input) {
  return String(input || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
}

function requestOwner(req) {
  return cleanOwner(req.headers["x-ai-owner"] || req.query?.owner || req.body?.owner);
}

function sessionAllowed(sessionId, owner) {
  if (!owner) return false;
  const value = String(sessionId || "");
  return value.startsWith(`web-${owner}-`) || value.startsWith(`user-${owner}-`);
}

function makeSessionId(owner, persona = "Anaya") {
  return `web-${owner}-${persona === "Anaya" ? "anaya" : "arjun"}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
}

const OFFICIAL_LANGUAGES = {
  as: { code: 'as', name: 'Assamese', native: 'অসমীয়া', script: 'Bengali-Assamese' },
  bn: { code: 'bn', name: 'Bengali', native: 'বাংলা', script: 'Bengali' },
  brx: { code: 'brx', name: 'Bodo', native: 'बड़ो', script: 'Devanagari' },
  doi: { code: 'doi', name: 'Dogri', native: 'डोगरी', script: 'Devanagari' },
  gu: { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી', script: 'Gujarati' },
  hi: { code: 'hi', name: 'Hindi', native: 'हिंदी', script: 'Devanagari' },
  kn: { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', script: 'Kannada' },
  ks: { code: 'ks', name: 'Kashmiri', native: 'کٲشُر', script: 'Perso-Arabic' },
  kok: { code: 'kok', name: 'Konkani', native: 'कोंकणी', script: 'Devanagari' },
  mai: { code: 'mai', name: 'Maithili', native: 'मैथिली', script: 'Devanagari' },
  ml: { code: 'ml', name: 'Malayalam', native: 'മലയാളം', script: 'Malayalam' },
  mni: { code: 'mni', name: 'Manipuri', native: 'ꯃꯩꯇꯩꯂꯣꯟ', script: 'Meetei Mayek / Bengali' },
  mr: { code: 'mr', name: 'Marathi', native: 'मराठी', script: 'Devanagari' },
  ne: { code: 'ne', name: 'Nepali', native: 'नेपाली', script: 'Devanagari' },
  or: { code: 'or', name: 'Odia', native: 'ଓଡ଼ିଆ', script: 'Odia' },
  pa: { code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', script: 'Gurmukhi' },
  sa: { code: 'sa', name: 'Sanskrit', native: 'संस्कृतम्', script: 'Devanagari' },
  sat: { code: 'sat', name: 'Santali', native: 'ᱥᱟᱱᱛᱟᱲᱤ', script: 'Ol Chiki' },
  sd: { code: 'sd', name: 'Sindhi', native: 'سنڌي', script: 'Perso-Arabic' },
  ta: { code: 'ta', name: 'Tamil', native: 'தமிழ்', script: 'Tamil' },
  te: { code: 'te', name: 'Telugu', native: 'తెలుగు', script: 'Telugu' },
  ur: { code: 'ur', name: 'Urdu', native: 'اردو', script: 'Perso-Arabic' },
  en: { code: 'en', name: 'English', native: 'English', script: 'Latin' },
};

function detectIndicLanguage(text) {
  if (!text || typeof text !== 'string') {
    return { ...OFFICIAL_LANGUAGES.en, isRomanized: false };
  }

  // 1. Check Unique Native Scripts
  // 1.1 Santali (Ol Chiki)
  if (/[\u1C50-\u1C7F]/.test(text)) {
    return { ...OFFICIAL_LANGUAGES.sat, isRomanized: false };
  }

  // 1.2 Manipuri (Meetei Mayek)
  if (/[\uABC0-\uABFF\uAAE0-\uAAFF]/.test(text)) {
    return { ...OFFICIAL_LANGUAGES.mni, isRomanized: false };
  }

  // 1.3 Gurmukhi (Punjabi)
  if (/[\u0A00-\u0A7F]/.test(text)) {
    return { ...OFFICIAL_LANGUAGES.pa, isRomanized: false };
  }

  // 1.4 Gujarati
  if (/[\u0A80-\u0AFF]/.test(text)) {
    return { ...OFFICIAL_LANGUAGES.gu, isRomanized: false };
  }

  // 1.5 Odia
  if (/[\u0B00-\u0B7F]/.test(text)) {
    return { ...OFFICIAL_LANGUAGES.or, isRomanized: false };
  }

  // 1.6 Tamil
  if (/[\u0B80-\u0BFF]/.test(text)) {
    return { ...OFFICIAL_LANGUAGES.ta, isRomanized: false };
  }

  // 1.7 Telugu
  if (/[\u0C00-\u0C7F]/.test(text)) {
    return { ...OFFICIAL_LANGUAGES.te, isRomanized: false };
  }

  // 1.8 Kannada
  if (/[\u0C80-\u0CFF]/.test(text)) {
    return { ...OFFICIAL_LANGUAGES.kn, isRomanized: false };
  }

  // 1.9 Malayalam
  if (/[\u0D00-\u0D7F]/.test(text)) {
    return { ...OFFICIAL_LANGUAGES.ml, isRomanized: false };
  }

  // 1.10 Perso-Arabic scripts (Urdu, Kashmiri, Sindhi)
  if (/[\u0600-\u06FF\u0750-\u077F]/.test(text)) {
    if (/کٲشُر|چھُ|چھِ|ہُنٛد|کرُن|دَوا|زَخٕم|کھرس|نؠرَن/.test(text)) {
      return { ...OFFICIAL_LANGUAGES.ks, isRomanized: false };
    }
    // Sindhi specific Arabic letters (ٻ, ڄ, ڃ, ڌ, ڍ, ڏ, ڱ, ڻ, ڪ, ڳ)
    if (/[\u067B\u0680\u0684\u0683\u068D\u068E\u068F\u06B1\u06B3\u06BB\u06AA]|سنڌي|ڇا|ڪجي|ڪتو|ٽنگ|ڌڪ/.test(text)) {
      return { ...OFFICIAL_LANGUAGES.sd, isRomanized: false };
    }
    return { ...OFFICIAL_LANGUAGES.ur, isRomanized: false };
  }

  // 1.11 Bengali-Assamese Script (Assamese, Manipuri-Bengali, Bengali)
  if (/[\u0980-\u09FF]/.test(text)) {
    if (/[\u09F0\u09F1]|কৰিব|কৰিম|কুকুৰ|ভৰিত|হোৱা|তেজ|আঘাত|নমস্কাৰ/.test(text)) {
      return { ...OFFICIAL_LANGUAGES.as, isRomanized: false };
    }
    if (/ꯍꯨꯏ|য়ুয়ি|হৌদবা|চৎপা|লাইয়েংশঙ/.test(text)) {
      return { ...OFFICIAL_LANGUAGES.mni, isRomanized: false };
    }
    return { ...OFFICIAL_LANGUAGES.bn, isRomanized: false };
  }

  // 1.12 Devanagari Script
  if (/[\u0900-\u097F]/.test(text)) {
    // 1. Sanskrit
    if (/अस्ति|नास्ति|किम्|कर्तव्यम्|श्वानस्य|श्वानः|मार्जारः|चिकित्सा|व्रणम्|औषधम्|रक्षतु|पशूनाम्/.test(text)) {
      return { ...OFFICIAL_LANGUAGES.sa, isRomanized: false };
    }
    // 2. Bodo
    if (/सैमानि|आथिंआव|खालामगोन|मा खालाम|गाहाइ जखम|बर'|मावजि|दं|गैया/.test(text)) {
      return { ...OFFICIAL_LANGUAGES.brx, isRomanized: false };
    }
    // 3. Dogri
    if (/कुत्ते गी|सट्ट लगी|न्हिकलदा|केह करदे|नेईं|डोगरी/.test(text)) {
      return { ...OFFICIAL_LANGUAGES.doi, isRomanized: false };
    }
    // 4. Konkani
    if (/सुण्याक|पांयार|घाव जाला|कितें करचें|वखत|आसा/.test(text)) {
      return { ...OFFICIAL_LANGUAGES.kok, isRomanized: false };
    }
    // 5. Nepali
    if (/कुकुरको|खुट्टामा|चोट लागेको|बगिरहेको|के गर्ने|बिरालो|घाउ|औषधि|सहयोग/.test(text)) {
      return { ...OFFICIAL_LANGUAGES.ne, isRomanized: false };
    }
    // 6. Maithili
    if (/कुकुरक\b|गोड़मे|भेल अछि|बहय रहल|की करब|बिलाइ\b|हमर\b/.test(text)) {
      return { ...OFFICIAL_LANGUAGES.mai, isRomanized: false };
    }
    // 7. Marathi
    if (/कुत्र्याच्या|पायाला जखम|झाली आहे|रक्त येत आहे|काय करावे|मांजर|औषध|सांगा|कसे/.test(text)) {
      return { ...OFFICIAL_LANGUAGES.mr, isRomanized: false };
    }
    // 8. Sindhi in Devanagari
    if (/सिन्धी|कुतो|असां|नाहि/.test(text)) {
      return { ...OFFICIAL_LANGUAGES.sd, isRomanized: false };
    }
    // 9. Default Devanagari is Hindi
    return { ...OFFICIAL_LANGUAGES.hi, isRomanized: false };
  }

  // 2. Scored Romanized Transliteration Detection
  const clean = text.toLowerCase();

  const ROMAN_DICTS = {
    as: [/\b(korim|kenekoi|asila|hoise|aaghat|bhorit)\b/g, 4],
    bn: [/\b(koro|korbo|korte|kemon|amar|achhe|ache|hoyeche|hoyese|koreche|geche|kukur|biral|osudh|daktar|bhalo|laglo|hobe|rokt|chot|bolo|pakhir|dana|ki|keno|amar|tomar|apnar|chikitsha|upay|rog|byatha|jhora|ghaye|paye|mathay|pet|kharap|valo)\b/g, 2],
    brx: [/\b(saima|seima|bodo|gaiya|jadong|kalam|gahaiaw)\b/g, 4],
    doi: [/\b(karde|dogri|aaye|keha|tusaan|satt|gi|aye)\b/g, 4],
    gu: [/\b(su|karvu|kutro|biladi|dukhavo|lohi|nathi|tamne|che)\b/g, 3],
    pa: [/\b(kariye|dasso|saada|satt|kiven)\b/g, 5],
    ur: [/\b(zakhmi|zakham|urdu|tashkhees|karein)\b/g, 15],
    hi: [/\b(kya|kaise|kutta|kutte|billi|ilaj|madad|batao|dawa|dard|khoon|pair|nikal|raha)\b/g, 2],
    kn: [/\b(enu|madodu|naayi|bekku|chikitse|gaaya|novvu|sahaya|hege|agide|ide)\b/g, 3],
    ks: [/\b(kyah|karun|hoon|huvur|davaa|zakhmi|koshur|pyaran|chhu)\b/g, 4],
    kok: [/\b(kite|kitem|karche|suno|majar|aasa|konkani|payar|ghav)\b/g, 4],
    mai: [/\b(kee|karab|bilai|hamar|achi|maithili)\b/g, 4],
    ml: [/\b(enthu|cheyyanam|patti|poocha|murivu|vedhana|enganeyanu|chorakal)\b/g, 3],
    mni: [/\b(kari|touba|hui|meitei|eikhoi|kanba)\b/g, 4],
    mr: [/\b(kay|karaycha|kasa|kutra|manjar|aushadh|dukhapat|aahe|jhali)\b/g, 3],
    ne: [/\b(garne|biralo|ghau|ragat|sahayog|nepali|khutta|bhayo)\b/g, 4],
    or: [/\b(kana|karibi|kukuara|bilei|khyata|godare|sahajya|lagichi)\b/g, 3],
    sa: [/\b(kartavyam|shwan|shwana|marjara|vranam|sanskrit|asti|nasti|pade)\b/g, 4],
    sat: [/\b(chet|chikayea|seta|santali|janga|ghaw)\b/g, 4],
    sd: [/\b(chha|kaje|kutto|sindhi|tokhe)\b/g, 4],
    ta: [/\b(enna|seiyya|eppadi|naai|poonai|kaayam|valikuthu|udhavi|kaalil)\b/g, 3],
    te: [/\b(ela|cheyali|kukka|pilli|gaayam|noppi|aindi|kaliki)\b/g, 3],
  };

  let bestLang = null;
  let maxScore = 0;

  for (const [code, [regex, weight]] of Object.entries(ROMAN_DICTS)) {
    const matches = clean.match(regex);
    if (matches) {
      const score = matches.length * weight;
      if (score > maxScore) {
        maxScore = score;
        bestLang = code;
      }
    }
  }

  if (bestLang && maxScore >= 2) {
    return { ...OFFICIAL_LANGUAGES[bestLang], isRomanized: true };
  }

  return { ...OFFICIAL_LANGUAGES.en, isRomanized: false };
}

// The browser sends the language chosen in the site's language selector. It is
// only a hint: text typed in a definite Indian script always wins, but English
// (or Romanised) input follows the selected language so the chat box, the reply
// and the spoken voice all switch together.
function requestedLanguage(value) {
  const code = String(value || "").toLowerCase().split(/[-_]/)[0];
  return OFFICIAL_LANGUAGES[code] ? { ...OFFICIAL_LANGUAGES[code], isRomanized: false } : null;
}

function getLanguageInstruction(detected) {
  if (detected.code === 'en') {
    return "Respond in clear, professional English. Understand mixed Indian-language words if present and answer the real medical question.";
  }
  if (detected.isRomanized) {
    return `CRITICAL MULTILINGUAL INSTRUCTION: The user wrote in Romanized ${detected.name} (Latin letters). First understand the meaning exactly (it may include mixed English medical words). Then respond in authentic ${detected.native} (${detected.name}) native script only. Keep medicine names, mg/kg doses, and helpline 1962 in English. Be professional, compassionate, and actionable. Do not output internal reasoning.`;
  }
  return `CRITICAL MULTILINGUAL INSTRUCTION: The user wrote in ${detected.native} (${detected.name}). Understand the meaning exactly (including any mixed English medical terms). Respond in clear, professional ${detected.name} using ${detected.native} script. Keep medicine names, mg/kg doses, and helpline 1962 in English. Be actionable and easy to follow. Do not output internal reasoning.`;
}

function expectedScriptRegex(code) {
  const map = {
    as:/[\u0980-\u09FF]/, bn:/[\u0980-\u09FF]/, mni:/[\u0980-\u09FF\uABC0-\uABFF]/,
    hi:/[\u0900-\u097F]/, mr:/[\u0900-\u097F]/, ne:/[\u0900-\u097F]/, doi:/[\u0900-\u097F]/, kok:/[\u0900-\u097F]/, mai:/[\u0900-\u097F]/, sa:/[\u0900-\u097F]/, brx:/[\u0900-\u097F]/, sd:/[\u0900-\u097F\u0600-\u06FF]/,
    pa:/[\u0A00-\u0A7F]/, gu:/[\u0A80-\u0AFF]/, or:/[\u0B00-\u0B7F]/, ta:/[\u0B80-\u0BFF]/, te:/[\u0C00-\u0C7F]/, kn:/[\u0C80-\u0CFF]/, ml:/[\u0D00-\u0D7F]/,
    ur:/[\u0600-\u06FF]/, ks:/[\u0600-\u06FF]/, sat:/[\u1C50-\u1C7F]/, en:/[A-Za-z]/
  };
  return map[code] || null;
}

function isWrongLanguageReply(detectedLang, reply) {
  const text = String(reply || '').trim();
  if (!text || !detectedLang || detectedLang.code === 'en') return false;
  const re = expectedScriptRegex(detectedLang.code);
  if (!re) return false;
  // For romanized input we instructed native script output.
  const hasExpected = re.test(text);
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  const totalLetters = (text.match(/[\p{L}]/gu) || []).length;
  if (!hasExpected) {
    // allow short English labels but not full English answer
    if (totalLetters > 0 && latin / Math.max(totalLetters,1) > 0.75) return true;
    // Arabic-script reply for Indic script language etc.
    return totalLetters > 15;
  }
  return false;
}

function isUnhelpfulReply(reply, userQuery) {
  const r = String(reply || '').trim();
  if (!r) return true;
  const q = String(userQuery || '').toLowerCase();
  const hasDetails = /(infection|pus|swelling|fever|wound|bleed|vomit|diarr|injur|pain|smell|itch|lump|eye|ear|skin|dog|cat|cow|goat|buffalo|bird|kukur|kutta|kutte|billi|gaay|bakri|infek|sankram|chep|zakhm|bukhar|suji|soojan|dukh)/i.test(q)
    || /[\u0980-\u09FF\u0900-\u097F\u0A00-\u0A7F\u0A80-\u0AFF\u0B00-\u0B7F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F\u0600-\u06FF\uABC0-\uABFF\u1C50-\u1C7F]/.test(String(userQuery || ''));
  const asksForMoreOnly = /^(?:arjun ai:|anaya sen ai:)?\s*(please provide more details|could you please provide more details|provide more details|tell me more details|more details|please share more details)/i.test(r);
  const genericHello = /^(?:arjun ai:|anaya sen ai:)?\s*(hello|hi|namaste|welcome)\b[^.!\n]{0,90}$/i.test(r);
  const tooShort = r.replace(/\s+/g, ' ').length < 35;
  if (genericHello) return true;
  if (tooShort) return true;
  if (hasDetails && asksForMoreOnly) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Animal-only case profile: highlight which animal this answer is for.
// ---------------------------------------------------------------------------
const ANIMAL_NAME_PATTERN = "([\\p{L}\\p{M}][\\p{L}\\p{M}'-]{0,39})";
const ANIMAL_NAME_STOPWORDS = new Set([
  "name", "nam", "naam", "namata", "animal", "pet", "dog", "cat", "cow", "goat", "buffalo", "bird",
  "kukur", "kukura", "kutta", "kutte", "kukka", "billi", "beral", "pilli", "goru", "gaay", "gay",
  "chagol", "poshu", "pashu", "prani", "janwar", "janvar", "my", "our", "mr", "mrs", "ms", "is", "was",
  "the", "a", "an", "and", "or", "has", "have", "had", "with", "for", "not", "what", "kya", "ki", "korbo",
  "korba", "kora", "korona", "kore", "amake", "bolbe", "highlight", "make", "banao", "provide", "show", "tell",
  "medical", "medicine", "infection", "wound", "fever", "swelling", "pus", "symptoms", "symptom", "treatment",
  "help", "assisting", "maintained", "mentained", "mantened", "maintaining", "maintain", "own", "mora", "mor",
  "amar", "amer", "amarar", "mere", "mera", "meri", "ta", "er", "ki", "ka", "ke", "ko", "karo", "karun",
  "কুকুর", "কুকুৰ", "কুত্তা", "বিড়াল", "গরু", "গায়", "ভেড়া", "ছাগল", "পশু", "জন্তু", "প্রাণী",
  "নাম", "নামে", "नाम", "नाव", "कुत्ता", "कुत्रा", "कुत्ते", "कुकुर", "बिल्ली", "गाय", "भैंस", "बकरी", "पशु", "जानवर"
]);

function cleanAnimalName(value) {
  let name = String(value || "").replace(/\s+/g, " ").trim();
  name = name.replace(/^[\s'"`“”‘’:.-]+|[\s'"`“”‘’:.,;!?।॥-]+$/gu, "").trim();
  name = name.replace(/^(?:my|our|mr|mrs|ms|the|a|an)\s+/i, "").trim();
  if (!name || name.length > 48) return "";
  if (/^\p{M}/u.test(name)) return "";
  const key = name.toLowerCase();
  if (ANIMAL_NAME_STOPWORDS.has(key)) return "";
  if (/^(?:infection|infected|wound|fever|swelling|pus|smell|pain|not|kya|ki|korbo|kore|highlight)\b/i.test(key)) return "";
  return name;
}

function extractAnimalNameFromText(text) {
  const source = String(text || "");
  if (!source.trim()) return "";

  const nameMarker = "(?:\\b(?:named|called|name|nam|naam|namata)\\b|নামে|নাম|नाम|नाव)";
  const species = "(?:dog|puppy|cat|kitten|cow|calf|goat|buffalo|bird|horse|animal|pet|kukur|kukura|kutta|kutte|kukka|pilli|billi|beral|goru|gaay|gay|chagol|poshu|pashu|prani|kukur|কুকুর|কুকুৰ|কুকুরের|কুকুৰৰ|কুত্তা|कुत्ता|कुत्रा|कुत्ते|कुकुर|बिल्ली|गाय|भैंस|बकरी|पशु|जानवर)";
  const patterns = [
    new RegExp(`${nameMarker}\\s*(?:is|ta|:|-|holo|hoiche|hoche|named|called)?\\s*${ANIMAL_NAME_PATTERN}`, "iu"),
    new RegExp(`(?:named|called)\\s+${ANIMAL_NAME_PATTERN}`, "iu"),
    // A species word alone is not an animal name. Require name/named/called or
    // a name marker; otherwise phrases like "my dog has infection" are misread.
    new RegExp(`${species}\\s+(?:named|called)\\s+${ANIMAL_NAME_PATTERN}`, "iu")
  ];

  for (const pattern of patterns) {
    const match = source.match(pattern);
    const cleaned = cleanAnimalName(match?.[1]);
    if (cleaned) return cleaned;
  }
  return "";
}

function findAnimalName(history) {
  const messages = Array.isArray(history) ? history : [];
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i]?.role !== "user") continue;
    const name = extractAnimalNameFromText(messages[i]?.content || "");
    if (name) return name;
  }
  return "";
}

function markdownSafeAnimalName(name) {
  return String(name || "").replace(/[\\`*_\[\]]/g, "\\$&");
}

function withAnimalOnlyHeader(reply, animalName = "") {
  const body = String(reply || "").trim();
  if (!body) return body;
  if (/Animal name:.*Animal-only medical AI/is.test(body.slice(0, 500))) return body;

  const shownName = animalName ? markdownSafeAnimalName(animalName) : "Not provided";
  const header = `**Animal name:** **${shownName}**  \n**Scope:** Animal-only medical AI — human medical questions are not answered.\n\n---\n\n`;
  const personaPrefix = body.match(/^((?:Arjun AI|Anaya Sen AI):\s*)/i);
  if (personaPrefix) return `${personaPrefix[1]}${header}${body.slice(personaPrefix[1].length)}`;
  return `${header}${body}`;
}

// ---------------------------------------------------------------------------
// High-Fidelity Domain Response Generator (Fallback when llama-server is loading/offline)
// ---------------------------------------------------------------------------
function generateDomainReplyBase(userQuery, persona = "Arjun") {
  const q = String(userQuery || "").toLowerCase();
  const lang = detectIndicLanguage(userQuery);
  const isBn = lang.code === "bn";
  const isHi = lang.code === "hi" || lang.code === "mr";
  const isAnaya = persona === "Anaya";

  if (isHumanMedicalQuestion(userQuery)) {
    return "I am an animal medical AI for PashuSahay. For human health concerns, please consult a qualified doctor. I can help with animal health, first aid, rescue, shelter guidance, and government support.";
  }

  // 1. Fever
  if (/fever|temperature|hot body|bukhar|jor|jvar|tap|taap|feaver|fiver|feaver/.test(q)) {
    if (isAnaya) return "**Anaya Sen AI (BVSc & AH, MVSc) ? Veterinary Fever Protocol:**\n\n1. **Triage:** Check rectal temperature, gum colour, hydration, and appetite. Dog/cat fever is usually >102.5F.\n2. **Stabilise:** Keep the animal in a cool, quiet place and offer small amounts of water.\n3. **Never give human medicines:** No Paracetamol, Ibuprofen, or Diclofenac.\n4. **Veterinary exam:** Vet may check for infection, tick fever, inflammation, dehydration, and run CBC/blood tests.\n5. **Urgent:** If temperature is very high, animal is dull, seizuring, or not eating, contact a vet now or call 1962.";
    return "**Arjun AI (PashuSahay First Aid) ? Fever:**\n\n1. **Check:** Fever in dogs/cats is usually above 102.5F. Look for warm ears/body, dullness, low appetite.\n2. **Cool and hydrate:** Move to a cool shaded place, offer clean water.\n3. **Do not give human medicines:** No Paracetamol, Ibuprofen, or Diclofenac.\n4. **Monitor:** Note temperature, appetite, vomiting, breathing, and gum colour.\n5. **Vet/help:** If fever persists, animal is weak, or not eating, contact a vet. For rescue/help call 1962.";
  }

  // 2. Tick / flea
  if (/tick|flea|lice|mites|parasite|chichar|okun|makhi|ticks/.test(q)) {
    if (isAnaya) return "**Anaya Sen AI (BVSc & AH, MVSc) ? Tick/Flea Control:**\n\n1. **Remove safely:** Use tweezers/forceps close to skin; pull steadily. Do not burn or apply kerosene.\n2. **Clean:** Clean bite area with antiseptic. Watch for redness, swelling, or fever.\n3. **Control parasites:** Vet may prescribe species-safe anti-tick/anti-flea treatment (dose by body weight/species).\n4. **Screen:** Heavy ticks can cause tick fever/anemia; vet may advise blood test.\n5. **Home care:** Wash bedding, clean cracks/crevices, and repeat treatment as advised by vet.";
    return "**Arjun AI (PashuSahay First Aid) ? Ticks/Fleas:**\n\n1. **Remove carefully:** Use tweezers close to the skin and pull gently. Do not burn.\n2. **Clean area:** Use antiseptic on the bite area.\n3. **Do not use random chemicals:** Avoid kerosene, petrol, phenyl, or human medicines.\n4. **Watch danger signs:** fever, pale gums, weakness, not eating, or many ticks.\n5. **Vet/help:** Visit a vet for safe anti-tick treatment and deworming plan. Call 1962 if needed.";
  }

  // 3. Infection / wound (multilingual)
  const infectionWords = /infection|infected|abscess|pus|sepsis|fever|swelling|swollen|redness|discharge|smell|wound|infek|sankram|khujli|chul(c)?kani|sooj|sojan|jalan|dukh|zakhm|bukhar|chep|pooj|puz|peep|pip|ghav|gha|fola|lal|sujan|dugandh|badbu/i;
  const animalWords = /dog|puppy|cat|kitten|cow|calf|goat|buffalo|animal|pet|bird|kukur|kutta|kutte|billi|beral|goru|chagol|poshu|prani|naai|kukka|pilli|kukura|shwan|bakri|gaay|paaltu|janwar|pashu/i;
  const hasIndic = /[\u0980-\u09FF\u0900-\u097F\u0A00-\u0A7F\u0A80-\u0AFF\u0B00-\u0B7F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F\u0600-\u06FF\uABC0-\uABFF\u1C50-\u1C7F]/.test(userQuery || '');
  const hasAnimalCue = animalWords.test(q) || hasIndic || /\b(my|amar|mere|mera|hamar|hamara|apnar|tomar|amarar|mor|mora|manar|yengal|nanna|maa|naa|yenda|enna)\b/i.test(q);
  const indicInfection = /[\u0980-\u09FF]*\u09B8\u0982\u0995\u09CD\u09B0\u09AE|\u0987\u09A8\u09AB\u09C7\u0995|\u09AA\u09C1\u0981\u099C|\u0998\u09BE|\u09AB\u09CB\u09B2\u09BE|\u099C\u09CD\u09AC\u09B0|\u0938\u0902\u0915\u094D\u0930\u092E|\u0907\u0928\u094D\u092B\u0947\u0915|\u0918\u093E\u0935|\u0938\u0942\u091C\u0928|\u092A\u0942|\u092A\u0938|\u092C\u0941\u0916\u093E\u0930|\u0916\u0941\u091C\u0932\u0940|\u0B87\u0BA9\u0BCD\u0B83\u0BAA\u0BC6\u0B95\u0BCD|\u0BA4\u0BCA\u0BB1\u0BCD\u0BB1\u0BC1|\u0B9A\u0BC0\u0BB4\u0BCD|\u0B95\u0BBE\u0BAF\u0BCD\u0B9A\u0BCD\u0B9A\u0BB2\u0BCD|\u0BB5\u0BC0\u0B95\u0BCD\u0B95\u0BAE\u0BCD|\u0C07\u0C28\u0C4D\u0C2B\u0C46\u0C15\u0C4D\u0C37\u0C28\u0C4D|\u0C38\u0C02\u0C15\u0C4D\u0C30\u0C2E|\u0C1A\u0C40\u0C2E\u0C41|\u0C35\u0C3E\u0C2A\u0C41|\u0C1C\u0C4D\u0C35\u0C30\u0C02|\u0CB8\u0CCB\u0C82\u0C95\u0CC1|\u0C87\u0CA8\u0CCD\u0CAB\u0CC6\u0C95\u0CCD\u0CB7\u0CA8\u0CCD|\u0C95\u0CC0\u0CB5\u0CC1|\u0C8A\u0CA4|\u0C9C\u0CCD\u0CB5\u0CB0|\u0D05\u0D23\u0D41\u0D2C\u0D3E\u0D27|\u0D07\u0D7B\u0D2B\u0D46\u0D15\u0D4D\u0D37\u0D7B|\u0D2A\u0D41\u0D34\u0D41|\u0D35\u0D40\u0D15\u0D4D\u0D15\u0D02|\u0D2A\u0D28\u0D3F|\u0A9A\u0AC7\u0AAA|\u0A87\u0AA8\u0ACD\u0AAB\u0AC7\u0A95\u0ACD\u0AB6\u0AA8|\u0AB8\u0ACB\u0A9C\u0ACB|\u0AAA\u0AB0\u0AC1|\u0AA4\u0ABE\u0AB5|\u0B38\u0B02\u0B15\u0B4D\u0B30\u0B2E\u0B23|\u0B07\u0B28\u0B2B\u0B47\u0B15\u0B4D\u0B38\u0B28|\u0B2A\u0B41\u0B1C|\u0B2B\u0B41\u0B32\u0B3E|\u0B1C\u0B4D\u0B71\u0B30|\u0A07\u0A28\u0A2B\u0A48\u0A15\u0A38\u0A3C\u0A28|\u0A38\u0A4B\u0A1C|\u0A2A\u0A40\u0A2A|\u0A2C\u0A41\u0A16\u0A3E\u0A30|\u0627\u0646\u0641\u06CC\u06A9\u0634\u0646|\u067E\u06CC\u067E|\u0633\u0648\u062C\u0646|\u0628\u062E\u0627\u0631|\u062E\u0627\u0631\u0634|\u0632\u062E\u0645|\u0918\u093E\u0909|\u0938\u0941\u0928\u094D\u0928\u093F\u090F\u0915\u094B|\u092A\u093F\u092A|\u091C\u094D\u0935\u0930\u094B/i.test(userQuery || '');
  const extraIndicInfection = [
    // Bengali / Assamese
    "সংক্রমণ", "সংক্ৰমণ", "ইনফেক", "ইন্ফেক", "পুঁজ", "পুঁজ্", "ঘা", "ঘাঁ", "ফোলা", "ফুলি", "জ্বর", "জ্বৰ", "দুর্গন্ধ", "দুৰ্গন্ধ", "খুজলি", "খজুউৱা",
    // Hindi / Marathi / Nepali
    "संक्रमण", "संसर्ग", "इन्फेक", "पस", "पू", "पिप", "पुज", "घाव", "घाउ", "सूजन", "सुन्निएको", "ज्वर", "ज्वरो", "ज्वरो", "बुखार", "ताप", "खुजली", "चिलाउने", "खाज", "खुजलाना", "गन्ध", "दुर्गंधी", "दुर्गन्ध", "बदबू",
    // Gujarati
    "ચેપ", "સંક્રમણ", "ઇન્ફેક્શન", "પરુ", "પરું", "ઘા", "સોજો", "સોજા", "તાવ", "દુર્ગંધ", "ખંજવાળ", "ખંજાળ",
    // Kannada
    "ಸೋಂಕು", "ಸಂಕ್ರಮಣ", "ಇನ್ಫೆಕ್ಷನ್", "ಇನ್ಫೆಕ್ಷನ", "ಕೀವು", "ಗಾಯ", "ಊತ", "ಜ್ವರ", "ದುರ್ಗಂಧ", "ತುರಿಕೆ", "ತುರಿಚುವಿಕೆ",
    // Tamil
    "தொற்று", "இன்பெக்", "இன்ஃபெக்", "சீழ்", "காயம்", "வீக்கம்", "காய்ச்சல்", "துர்நாற்றம்", "அரிப்பு", "சொறிச்சல்",
    // Telugu
    "ఇన్ఫెక్షన్", "సంక్రమణ", "చీము", "చీముపస", "పుండు", "గాయం", "వాపు", "జ్వరం", "దుర్వాసన", "దురద",
    // Malayalam
    "അണുബാധ", "ഇൻഫെക്ഷൻ", "ഇന്ഫെക്ഷൻ", "പുഴു", "മുറിവ്", "വീക്കം", "പനി", "ദുർഗന്ധം", "ചൊറിച്ചിൽ", "കിച്ചിൽ",
    // Punjabi
    "ਇਨਫੈਕਸ਼ਨ", "ਸੰਕ੍ਰਮਣ", "ਪੀਪ", "ਜ਼ਖ਼ਮ", "ਸੋਜ", "ਸੋਜਾ", "ਬੁਖਾਰ", "ਬਦਬੂ", "ਖੁਜਲੀ",
    // Odia
    "ସଂକ୍ରମଣ", "ସଂକ୍ରମଣୀ", "ଇନ୍ଫେକ୍ସନ", "ପୁଜ", "ପୁଜ୍", "କ୍ଷତ", "ଘାଁ", "ଫୁଲା", "ଜ୍ୱର", "ଦୁର୍ଗନ୍ଧ", "ଚୁଲକାଣି",
    // Urdu
    "انفیکشن", "سوجن", "پیپ", "زخم", "بخار", "خارش", "بدبو", "چھوجل"
  ];
  const userText = String(userQuery || "");
  const hasInfectionCue = infectionWords.test(q)
    || indicInfection
    || extraIndicInfection.some(word => userText.includes(word));
  // Require a real infection/wound cue; an animal name or any long Indic query is not enough.
  if (hasAnimalCue && hasInfectionCue) {
    const L = (lang && lang.code) || 'en';
    const isAn = isAnaya;
    const msg = {
      bn: isAn
        ? "**আনায়া সেন AI (BVSc & AH, MVSc) — সংক্রমণ/ঘা: করণীয়**\n\n1. **লক্ষণ দেখুন:** লালচে ভাব, ফোলা, ব্যথা, পুঁজ/দুর্গন্ধ, চুলকানি, জ্বর, খাওয়া বন্ধ বা অলসতা।\n2. **নিরাপদ প্রাথমিক যত্ন:** আক্রান্ত জায়গা sterile saline বা ফুটিয়ে ঠান্ডা করা পানি দিয়ে আলতো করে ধুয়ে শুকনো রাখুন; Elizabethan collar ব্যবহার করুন।\n3. **এগুলো করবেন না:** মানুষের antibiotic, steroid cream, Paracetamol/Ibuprofen/Diclofenac দেবেন না; পুঁজ চেপে বের করবেন না।\n4. **ভেটেরিনারি পরীক্ষা:** পশুচিকিৎসক ক্ষত পরীক্ষা, cytology/culture ও প্রয়োজনমতো prescribed treatment দেবেন।\n5. **জরুরি:** জ্বর, দ্রুত ছড়ানো ফোলা/লালভাব, বেশি পুঁজ/রক্ত, শ্বাসকষ্ট, দুর্বলতা বা খাওয়া বন্ধ হলে এখনই পশুচিকিৎসক/1962-এ যোগাযোগ করুন।"
        : "**অর্জুন AI (পশুসহায় প্রাথমিক চিকিৎসা) — সংক্রমণ/ঘা: এখন কী করবেন**\n\n1. **পরিষ্কার করুন:** আক্রান্ত জায়গা sterile saline বা ফুটিয়ে ঠান্ডা করা পানি দিয়ে আলতো করে ধুয়ে শুকনো করুন।\n2. **চাটা/চুলকানো বন্ধ করুন:** Elizabethan collar দিন; পুঁজ চেপে বের করবেন না।\n3. **বিপদ সংকেত:** জ্বর, দ্রুত ছড়ানো লালভাব/ফোলা, পুঁজ/দুর্গন্ধ, রক্ত, খাওয়া বন্ধ, দুর্বলতা, শ্বাসকষ্ট।\n4. **মানুষের ওষুধ নয়:** Paracetamol, Ibuprofen, Diclofenac বা নিজের থেকে antibiotic দেবেন না।\n5. **সাহায্য নিন:** এখনই পশুচিকিৎসক দেখান; অবস্থা খারাপ হলে 1962-এ কল করুন।",
      hi: isAn
        ? "**अनाया सेन AI (BVSc & AH, MVSc) — संक्रमण/घाव: क्या करें**\n\n1. **लक्षण देखें:** लालिमा, सूजन, दर्द/गर्मी, पस/बदबू, खुजली, बुखार, सुस्ती या खाना न खाना।\n2. **सुरक्षित प्राथमिक देखभाल:** प्रभावित जगह को sterile saline या उबले-ठंडे पानी से धीरे धोकर सुखाएँ; चाटने/खुजलाने से रोकने के लिए Elizabethan collar लगाएँ।\n3. **यह न करें:** मानव antibiotic, steroid cream, Paracetamol/Ibuprofen/Diclofenac न दें; पस न दबाएँ।\n4. **पशु चिकित्सक जांच:** vet घाव की जांच, cytology/culture और जरूरी prescription treatment देंगे।\n5. **आपात स्थिति:** बुखार, तेजी से फैलती सूजन/लालिमा, अधिक पस/खून, सांस की तकलीफ, कमजोरी हो तो तुरंत vet से मिलें या 1962 पर कॉल करें।"
        : "**अर्जुन AI (पशुसहाय प्राथमिक उपचार) — संक्रमण/घाव: अभी क्या करें**\n\n1. **साफ करें:** प्रभावित जगह को sterile saline या साफ उबले-ठंडे पानी से धीरे धोकर सुखाएँ।\n2. **चाटना/खुजलाना रोकें:** Elizabethan collar लगाएँ; पस न दबाएँ।\n3. **खतरे के संकेत:** बुखार, तेजी से फैलती लालिमा/सूजन, पस/बदबू, खून, कमजोरी, सांस की परेशानी, खाना न खाना।\n4. **मानव दवा न दें:** Paracetamol, Ibuprofen, Diclofenac या खुद से antibiotic न दें।\n5. **मदद लें:** तुरंत पशु चिकित्सक को दिखाएँ; स्थिति बिगड़े तो 1962 पर कॉल करें।",
      as: isAn
        ? "**অনায়া চেন AI (BVSc & AH, MVSc) — সংক্ৰমণ/ঘা: কি কৰিব**\n\n1. **লক্ষণ চাওক:** ৰঙা, ফুলি উঠা, বিষ, পুঁজ/দুৰ্গন্ধ, খজুউৱা, জ্বৰ, অলসতা বা নোখোৱা।\n2. **নিৰাপদ প্ৰাথমিক যত্ন:** আঘাতৰ ঠাই sterile saline বা উতলাই ঠাণ্ডা কৰা পানীৰে লাহেকৈ ধুই শুকান; Elizabethan collar ব্যৱহাৰ কৰক।\n3. **নকৰিব:** মানুহৰ antibiotic, steroid cream, Paracetamol/Ibuprofen/Diclofenac নিদিব; পুঁজ নিঙিব নচাব।\n4. **পশুচিকিৎসক পৰীক্ষা:** vet-এ ঘাঁ পৰীক্ষা, cytology/culture আৰু প্ৰয়োজনীয় চিকিৎসা কৰিব।\n5. **জৰুৰী:** জ্বৰ, দ্ৰুতভাৱে বিয়পি যোৱা ফুলি/ৰঙা, বেছি পুঁজ/ৰক্ত, উশাহ কষ্ট হ'লে তৎক্ষণাত vet বা 1962-ত যোগাযোগ কৰক।"
        : "**অৰ্জুন AI (পশুসহায় প্ৰাথমিক চিকিৎসা) — সংক্ৰমণ/ঘা: এতিয়া কি কৰিব**\n\n1. **পৰিষ্কাৰ কৰক:** আঘাতৰ ঠাই sterile saline বা উতলাই ঠাণ্ডা কৰা পানীৰে লাহেকৈ ধুই শুকান।\n2. **চাটিবলৈ/খজুৱাবলৈ নিদিব:** Elizabethan collar দিয়ক; পুঁজ নিঙিব নচাব।\n3. **বিপদ সংকেত:** জ্বৰ, দ্ৰুতভাৱে বিয়পি যোৱা ৰঙা/ফুলি, পুঁজ/দুৰ্গন্ধ, ৰক্ত, নোখোৱা, দুৰ্বলতা, উশাহ কষ্ট।\n4. **মানুহৰ ঔষধ নিদিব:** Paracetamol, Ibuprofen, Diclofenac বা নিজে antibiotic নিদিব।\n5. **সহায় লওক:** তৎক্ষণাত পশুচিকিৎসক দেখুৱাওক; অৱস্থা বেয়া হ'লে 1962-ত কল কৰক।",
      ta: isAn
        ? "**அனயா சென் AI (BVSc & AH, MVSc) — தொற்று/காயம்: என்ன செய்ய வேண்டும்**\n\n1. **அறிகுறிகள்:** சிவத்தல், வீக்கம், வலி/வெப்பம், சீழ்/துர்நாற்றம், அரிப்பு, காய்ச்சல், சோர்வு அல்லது உணவு மறுப்பு.\n2. **பாதுகாப்பான முதல் உதவி:** பாதிக்கப்பட்ட இடத்தை sterile saline அல்லது கொதிக்க வைத்து ஆறிய நீரில் மெதுவாக கழுவி உலர வைக்கவும்; நக்க/சொரிய விடாமல் Elizabethan collar பயன்படுத்தவும்.\n3. **செய்ய வேண்டாம்:** மனித antibiotic, steroid cream, Paracetamol/Ibuprofen/Diclofenac கொடுக்க வேண்டாம்; சீழை அழுத்த வேண்டாம்.\n4. **கால்நடை மருத்துவர் பரிசோதனை:** vet காயத்தை பரிசோதித்து cytology/culture மற்றும் தேவையான சிகிச்சை தருவார்.\n5. **அவசரம்:** காய்ச்சல், வேகமாக பரவும் வீக்கம்/சிவப்பு, அதிக சீழ்/ரத்தம், மூச்சு சிரமம் இருந்தால் உடனே vet அல்லது 1962-ஐ தொடர்பு கொள்ளவும்."
        : "**அர்ஜுன் AI (பசுசஹாய் முதல் உதவி) — தொற்று/காயம்: இப்போது என்ன செய்ய வேண்டும்**\n\n1. **சுத்தமாக கழுவவும்:** பாதிக்கப்பட்ட இடத்தை sterile saline அல்லது கொதிக்க வைத்து ஆறிய நீரில் மெதுவாக கழுவி உலர வைக்கவும்.\n2. **நக்க/சொரிய விடாதீர்கள்:** Elizabethan collar பயன்படுத்தவும்; சீழை அழுத்த வேண்டாம்.\n3. **ஆபத்து அறிகுறிகள்:** காய்ச்சல், வேகமாக பரவும் சிவப்பு/வீக்கம், சீழ்/துர்நாற்றம், ரத்தம், பலவீனம், மூச்சு சிரமம், உணவு மறுப்பு.\n4. **மனித மருந்துகள் வேண்டாம்:** Paracetamol, Ibuprofen, Diclofenac அல்லது சொந்தமாக antibiotic கொடுக்க வேண்டாம்.\n5. **உதவி பெறவும்:** உடனே கால்நடை மருத்துவரை பார்க்கவும்; நிலை மோசமாக இருந்தால் 1962-ஐ அழைக்கவும்.",
      te: isAn
        ? "**అనయా సేన్ AI (BVSc & AH, MVSc) — ఇన్ఫెక్షన్/గాయం: ఏమి చేయాలి**\n\n1. **లక్షణాలు చూడండి:** ఎర్రబడటం, వాపు, నొప్పి/వేడి, చీము/దుర్వాసన, దురద, జ్వరం, అలసట లేదా ఆహారం తినకపోవడం.\n2. **సురక్షిత మొదటి సహాయం:** ప్రభావిత భాగాన్ని sterile saline లేదా ఉడకబెట్టి చల్లార్చిన నీటితో మెత్తగా కడిగి ఆరబెట్టండి; నాకకుండా Elizabethan collar ఉపయోగించండి.\n3. **చేయవద్దు:** మనుషుల antibiotic, steroid cream, Paracetamol/Ibuprofen/Diclofenac ఇవ్వవద్దు; చీమును పిండవద్దు.\n4. **పశువైద్య పరీక్ష:** vet గాయాన్ని పరీక్షించి cytology/culture మరియు అవసరమైన చికిత్స ఇస్తారు.\n5. **అత్యవసరం:** జ్వరం, వేగంగా వ్యాపించే వాపు/ఎర్రదనం, ఎక్కువ చీము/రక్తం, శ్వాస ఇబ్బంది ఉంటే వెంటనే vet లేదా 1962ను సంప్రదించండి."
        : "**అర్జున్ AI (పశుసహాయ్ మొదటి సహాయం) — ఇన్ఫెక్షన్/గాయం: ఇప్పుడు ఏమి చేయాలి**\n\n1. **శుభ్రం చేయండి:** ప్రభావిత భాగాన్ని sterile saline లేదా ఉడకబెట్టి చల్లార్చిన నీటితో మెత్తగా కడిగి ఆరబెట్టండి.\n2. **నాకడం/గోకడం ఆపండి:** Elizabethan collar వేయండి; చీమును పిండవద్దు.\n3. **ప్రమాద సూచనలు:** జ్వరం, వేగంగా వ్యాపించే ఎర్రదనం/వాపు, చీము/దుర్వాసన, రక్తం, బలహీనత, శ్వాస ఇబ్బంది, ఆహారం తినకపోవడం.\n4. **మనుషుల మందులు ఇవ్వవద్దు:** Paracetamol, Ibuprofen, Diclofenac లేదా స్వయంగా antibiotic ఇవ్వవద్దు.\n5. **సహాయం పొందండి:** వెంటనే పశువైద్యుడిని చూపించండి; పరిస్థితి తీవ్రమైతే 1962కు కాల్ చేయండి.",
      mr: isAn
        ? "**अनाया सेन AI (BVSc & AH, MVSc) — संसर्ग/जखम: काय करावे**\n\n1. **लक्षणे तपासा:** लालसरपणा, सूज, वेदना/उष्णता, पू/दुर्गंधी, खाज, ताप, अशक्तपणा किंवा खाणे बंद.\n2. **सुरक्षित प्रथमोपचार:** प्रभावित भाग sterile saline किंवा उकळून थंड केलेल्या पाण्याने हळू धुवून कोरडा करा; चाटणे/खाजवणे थांबवण्यासाठी Elizabethan collar वापरा.\n3. **हे करू नका:** मानवी antibiotic, steroid cream, Paracetamol/Ibuprofen/Diclofenac देऊ नका; पू दाबू नका.\n4. **पशुवैद्यकीय तपासणी:** vet जखमेची तपासणी, cytology/culture आणि आवश्यक उपचार करतील.\n5. **तातडीचे:** ताप, वेगाने पसरत जाणारी सूज/लालसरपणा, जास्त पू/रक्त, श्वास घेण्यास त्रास असल्यास लगेच vet किंवा 1962 शी संपर्क करा."
        : "**अर्जुन AI (पशुसहाय प्रथमोपचार) — संसर्ग/जखम: आत्ता काय करावे**\n\n1. **स्वच्छ करा:** प्रभावित भाग sterile saline किंवा उकळून थंड केलेल्या पाण्याने हळू धुवून कोरडा करा.\n2. **चाटणे/खाजवणे थांबवा:** Elizabethan collar लावा; पू दाबू नका.\n3. **धोक्याची लक्षणे:** ताप, वेगाने पसरत जाणारी लालसरपणा/सूज, पू/दुर्गंधी, रक्त, अशक्तपणा, श्वासाचा त्रास, खाणे बंद.\n4. **मानवी औषधे देऊ नका:** Paracetamol, Ibuprofen, Diclofenac किंवा स्वतःहून antibiotic देऊ नका.\n5. **मदत घ्या:** लगेच पशुवैद्यकाकडे जा; स्थिती गंभीर असल्यास 1962 वर कॉल करा.",
      gu: isAn
        ? "**અનાયા સેન AI (BVSc & AH, MVSc) — ચેપ/ઘા: શું કરવું**\n\n1. **લક્ષણો જુઓ:** લાલાશ, સોજો, દુખાવો/ગરમી, પરુ/દુર્ગંધ, ખંજવાળ, તાવ, સુસ્તી કે ખાવાનું બંધ.\n2. **સુરક્ષિત પ્રાથમિક સારવાર:** અસરગ્રસ્ત ભાગને sterile saline અથવા ઉકાળીને ઠંડા કરેલા પાણીથી હળવેથી ધોઈ સુકવો; ચાટવું/ખંજવાળ અટકાવવા Elizabethan collar વાપરો.\n3. **આ ન કરો:** માનવ antibiotic, steroid cream, Paracetamol/Ibuprofen/Diclofenac આપશો નહીં; પરુ દબાવશો નહીં.\n4. **પશુચિકિત્સક તપાસ:** vet ઘાની તપાસ, cytology/culture અને જરૂરી સારવાર કરશે.\n5. **તાત્કાલિક:** તાવ, ઝડપથી ફેલાતો સોજો/લાલાશ, વધુ પરુ/લોહી, શ્વાસમાં તકલીફ હોય તો તરત vet અથવા 1962 નો સંપર્ક કરો."
        : "**અર્જુન AI (પશુસહાય પ્રાથમિક સારવાર) — ચેપ/ઘા: હવે શું કરવું**\n\n1. **સાફ કરો:** અસરગ્રસ્ત ભાગને sterile saline અથવા ઉકાળીને ઠંડા કરેલા પાણીથી હળવેથી ધોઈ સુકવો.\n2. **ચાટવું/ખંજવાળ રોકો:** Elizabethan collar લગાવો; પરુ દબાવશો નહીં.\n3. **ખતરાના સંકેતો:** તાવ, ઝડપથી ફેલાતી લાલાશ/સોજો, પરુ/દુર્ગંધ, લોહી, નબળાઈ, શ્વાસની તકલીફ, ખાવાનું બંધ.\n4. **માનવ દવા નહીં:** Paracetamol, Ibuprofen, Diclofenac અથવા પોતે antibiotic આપશો નહીં.\n5. **મદદ લો:** તરત પશુચિકિત્સકને બતાવો; સ્થિતિ ગંભીર હોય તો 1962 પર કોલ કરો.",
      kn: isAn
        ? "**ಅನಯಾ ಸೇನ್ AI (BVSc & AH, MVSc) — ಸೋಂಕು/ಗಾಯ: ಏನು ಮಾಡಬೇಕು**\n\n1. **ಲಕ್ಷಣಗಳು ನೋಡಿ:** ಕೆಂಪು, ಊತ, ನೋವು/ಬಿಸಿ, ಕೀವು/ದುರ್ಗಂಧ, ತುರಿಕೆ, ಜ್ವರ, ಸುಸ್ತು ಅಥವಾ ಆಹಾರ ತಿನ್ನದಿರುವುದು.\n2. **ಸುರಕ್ಷಿತ ಪ್ರಥಮ ಚಿಕಿತ್ಸೆ:** பாதಿತ ಸ್ಥಳವನ್ನು sterile saline ಅಥವಾ ಕುದಿಸಿ ತಂಪಾದ ನೀರಿನಿಂದ ಮೃದುವಾಗಿ ತೊಳೆದು ಒಣಗಿಸಿ; ನಕ್ಕುವಿಕೆ ತಡೆಯಲು Elizabethan collar ಬಳಸಿ.\n3. **ಮಾಡಬೇಡಿ:** ಮಾನವ antibiotic, steroid cream, Paracetamol/Ibuprofen/Diclofenac ಕೊಡಬೇಡಿ; ಕೀವು ಹಿಂಡಬೇಡಿ.\n4. **ಪಶುವೈದ್ಯ ಪರೀಕ್ಷೆ:** vet ಗಾಯ ಪರೀಕ್ಷಿಸಿ cytology/culture ಮತ್ತು ಅಗತ್ಯ ಚಿಕಿತ್ಸೆಯನ್ನು ನೀಡುತ್ತಾರೆ.\n5. **ತುರ್ತು:** ಜ್ವರ, ವೇಗವಾಗಿ ಹರಡುವ ಊತ/ಕೆಂಪು, ಹೆಚ್ಚು ಕೀವು/ರಕ್ತ, ಉಸಿರಾಟ ತೊಂದರೆ ಇದ್ದರೆ ತಕ್ಷಣ vet ಅಥವಾ 1962 ಸಂಪರ್ಕಿಸಿ."
        : "**ಅರ್ಜುನ್ AI (ಪಶುಸಹಾಯ್ ಪ್ರಥಮ ಚಿಕಿತ್ಸೆ) — ಸೋಂಕು/ಗಾಯ: ಈಗ ಏನು ಮಾಡಬೇಕು**\n\n1. **ಸ್ವಚ್ಛಗೊಳಿಸಿ:** பாதಿತ ಸ್ಥಳವನ್ನು sterile saline ಅಥವಾ ಕುದಿಸಿ ತಂಪಾದ ನೀರಿನಿಂದ ಮೃದುವಾಗಿ ತೊಳೆದು ಒಣಗಿಸಿ.\n2. **ನಕ್ಕುವುದು/ಕೆರೆದುಕೊಳ್ಳುವುದು ನಿಲ್ಲಿಸಿ:** Elizabethan collar ಹಾಕಿ; ಕೀವು ಹಿಂಡಬೇಡಿ.\n3. **ಅಪಾಯದ ಸಂಕೇತಗಳು:** ಜ್ವರ, ವೇಗವಾಗಿ ಹರಡುವ ಕೆಂಪು/ಊತ, ಕೀವು/ದುರ್ಗಂಧ, ರಕ್ತ, ದೌರ್ಬಲ್ಯ, ಉಸಿರಾಟ ತೊಂದರೆ, ಆಹಾರ ತಿನ್ನದಿರುವುದು.\n4. **ಮಾನವ ಔಷಧಿ ಬೇಡ:** Paracetamol, Ibuprofen, Diclofenac ಅಥವಾ ಸ್ವಂತವಾಗಿ antibiotic ಕೊಡಬೇಡಿ.\n5. **ಸಹಾಯ ಪಡೆಯಿರಿ:** ತಕ್ಷಣ ಪಶುವೈದ್ಯರನ್ನು ನೋಡಿ; ಸ್ಥಿತಿ ಗಂಭೀರವಾದರೆ 1962 ಗೆ ಕರೆ ಮಾಡಿ.",
      ml: isAn
        ? "**അനായ സെൻ AI (BVSc & AH, MVSc) — അണുബാധ/മുറിവ്: എന്ത് ചെയ്യണം**\n\n1. **ലക്ഷണങ്ങൾ ശ്രദ്ധിക്കുക:** ചുവപ്പ്, വീക്കം, വേദന/ചൂട്, പുഴു/ദുർഗന്ധം, ചൊറിച്ചിൽ, പനി, ക്ഷീണം അല്ലെങ്കിൽ ഭക്ഷണം കഴിക്കാതിരിക്കൽ.\n2. **സുരക്ഷിത പ്രഥമശുശ്രൂഷ:** ബാധിച്ച ഭാഗം sterile saline അല്ലെങ്കിൽ തിളപ്പിച്ച് തണുപ്പിച്ച വെള്ളത്തിൽ മൃദുവായി കഴുകി ഉണക്കുക; നക്കൽ തടയാൻ Elizabethan collar ഉപയോഗിക്കുക.\n3. **ചെയ്യരുത്:** മനുഷ്യ antibiotic, steroid cream, Paracetamol/Ibuprofen/Diclofenac കൊടുക്കരുത്; പുഴു ഞെരുക്കരുത്.\n4. **പശുവൈദ്യ പരിശോധന:** vet മുറിവ് പരിശോധിച്ച് cytology/culture ഉം ആവശ്യമായ ചികിത്സയും നൽകും.\n5. **അടിയന്തിരം:** പനി, വേഗത്തിൽ പടരുന്ന വീക്കം/ചുവപ്പ്, കൂടുതൽ പുഴു/രക്തം, ശ്വാസതടസ്സം ഉണ്ടെങ്കിൽ ഉടൻ vet-യെ കാണുക അല്ലെങ്കിൽ 1962 വിളിക്കുക."
        : "**അർജുൻ AI (പശുസഹായ് പ്രഥമശുശ്രൂഷ) — അണുബാധ/മുറിവ്: ഇപ്പോൾ എന്ത് ചെയ്യണം**\n\n1. **വൃത്തിയായി കഴുകുക:** ബാധിച്ച ഭാഗം sterile saline അല്ലെങ്കിൽ തിളപ്പിച്ച് തണുപ്പിച്ച വെള്ളത്തിൽ മൃദുവായി കഴുകി ഉണക്കുക.\n2. **നക്കൽ/ചൊറിയൽ തടയുക:** Elizabethan collar ഇടുക; പുഴു ഞെരുക്കരുത്.\n3. **അപകട സൂചനകൾ:** പനി, വേഗത്തിൽ പടരുന്ന ചുവപ്പ്/വീക്കം, പുഴു/ദുർഗന്ധം, രക്തം, ബലഹീനത, ശ്വാസതടസ്സം, ഭക്ഷണം കഴിക്കാതിരിക്കൽ.\n4. **മനുഷ്യ മരുന്നുകൾ വേണ്ട:** Paracetamol, Ibuprofen, Diclofenac അല്ലെങ്കിൽ സ്വയം antibiotic കൊടുക്കരുത്.\n5. **സഹായം തേടുക:** ഉടൻ പശുവൈദ്യനെ കാണിക്കുക; അവസ്ഥ ഗുരുതരമാണെങ്കിൽ 1962 വിളിക്കുക.",
      pa: isAn
        ? "**ਅਨਾਇਆ ਸੇਨ AI (BVSc & AH, MVSc) — ਇਨਫੈਕਸ਼ਨ/ਜ਼ਖ਼ਮ: ਕੀ ਕਰਨਾ ਹੈ**\n\n1. **ਲੱਛਣ ਵੇਖੋ:** ਲਾਲੀ, ਸੋਜ, ਦਰਦ/ਗਰਮੀ, ਪੀਪ/ਬਦਬੂ, ਖੁਜਲੀ, ਬੁਖਾਰ, ਸੁਸਤੀ ਜਾਂ ਖਾਣਾ ਨਾ ਖਾਣਾ.\n2. **ਸੁਰੱਖਿਅਤ ਪ੍ਰਾਥਮਿਕ ਦੇਖਭਾਲ:** ਪ੍ਰਭਾਵਿਤ ਥਾਂ ਨੂੰ sterile saline ਜਾਂ ਉਬਾਲ ਕੇ ਠੰਡੇ ਪਾਣੀ ਨਾਲ ਹੌਲੀ ਧੋ ਕੇ ਸੁਕਾਓ; ਚੱਟਣ/ਖੁਰਕਣ ਤੋਂ ਰੋਕਣ ਲਈ Elizabethan collar ਲਗਾਓ.\n3. **ਇਹ ਨਾ ਕਰੋ:** ਮਨੁੱਖੀ antibiotic, steroid cream, Paracetamol/Ibuprofen/Diclofenac ਨਾ ਦਿਓ; ਪੀਪ ਨਾ ਨਿਚੋੜੋ.\n4. **ਪਸ਼ੂ ਡਾਕਟਰ ਜਾਂਚ:** vet ਜ਼ਖ਼ਮ ਦੀ ਜਾਂਚ, cytology/culture ਅਤੇ ਲੋੜੀਂਦਾ ਇਲਾਜ ਕਰੇਗਾ.\n5. **ਐਮਰਜੈਂਸੀ:** ਬੁਖਾਰ, ਤੇਜ਼ੀ ਨਾਲ ਫੈਲਦੀ ਸੋਜ/ਲਾਲੀ, ਜ਼ਿਆਦਾ ਪੀਪ/ਖੂਨ, ਸਾਹ ਦੀ ਤਕਲੀਫ ਹੋਵੇ ਤਾਂ ਤੁਰੰਤ vet ਜਾਂ 1962 ਨਾਲ ਸੰਪਰਕ ਕਰੋ."
        : "**ਅਰਜੁਨ AI (ਪਸ਼ੂਸਹਾਏ ਪ੍ਰਾਥਮਿਕ ਸਹਾਇਤਾ) — ਇਨਫੈਕਸ਼ਨ/ਜ਼ਖ਼ਮ: ਹੁਣ ਕੀ ਕਰੋ**\n\n1. **ਸਾਫ਼ ਕਰੋ:** ਪ੍ਰਭਾਵਿਤ ਥਾਂ ਨੂੰ sterile saline ਜਾਂ ਉਬਾਲ ਕੇ ਠੰਡੇ ਪਾਣੀ ਨਾਲ ਹੌਲੀ ਧੋ ਕੇ ਸੁਕਾਓ.\n2. **ਚੱਟਣ/ਖੁਰਕਣ ਤੋਂ ਰੋਕੋ:** Elizabethan collar ਪਾਓ; ਪੀਪ ਨਾ ਨਿਚੋੜੋ.\n3. **ਖਤਰੇ ਦੇ ਸੰਕੇਤ:** ਬੁਖਾਰ, ਤੇਜ਼ੀ ਨਾਲ ਫੈਲਦੀ ਲਾਲੀ/ਸੋਜ, ਪੀਪ/ਬਦਬੂ, ਖੂਨ, ਕਮਜ਼ੋਰੀ, ਸਾਹ ਦੀ ਤਕਲੀਫ, ਖਾਣਾ ਨਾ ਖਾਣਾ.\n4. **ਮਨੁੱਖੀ ਦਵਾਈ ਨਾ ਦਿਓ:** Paracetamol, Ibuprofen, Diclofenac ਜਾਂ ਆਪਣੇ ਆਪ antibiotic ਨਾ ਦਿਓ.\n5. **ਮਦਦ ਲਵੋ:** ਤੁਰੰਤ ਪਸ਼ੂ ਡਾਕਟਰ ਨੂੰ ਦਿਖਾਓ; ਹਾਲਤ ਖਰਾਬ ਹੋਵੇ ਤਾਂ 1962 'ਤੇ ਕਾਲ ਕਰੋ.",
      or: isAn
        ? "**ଅନାୟା ସେନ AI (BVSc & AH, MVSc) — ସଂକ୍ରମଣ/କ୍ଷତ: କଣ କରିବେ**\n\n1. **ଲକ୍ଷଣ ଦେଖନ୍ତୁ:** ଲାଲି, ଫୁଲା, ଯନ୍ତ୍ରଣା/ଗରମ, ପୁଜ/ଦୁର୍ଗନ୍ଧ, ଚୁଲକାଣି, ଜ୍ୱର, ଦୁର୍ବଳତା କିମ୍ବା ଖାଇବା ବନ୍ଦ।\n2. **ସୁରକ୍ଷିତ ପ୍ରାଥମିକ ଯତ୍ନ:** ପ୍ରଭାବିତ ସ୍ଥାନକୁ sterile saline କିମ୍ବା ଫୁଟାଇ ଥଣ୍ଡା କରା ପାଣିରେ ଧୀରେ ଧୋଇ ଶୁଖାନ୍ତୁ; ଚାଟିବା ରୋକିବାକୁ Elizabethan collar ବ୍ୟବହାର କରନ୍ତୁ।\n3. **ଏହା କରନ୍ତୁ ନାହିଁ:** ମଣିଷ antibiotic, steroid cream, Paracetamol/Ibuprofen/Diclofenac ଦିଅନ୍ତୁ ନାହିଁ; ପୁଜ ଚିପନ୍ତୁ ନାହିଁ।\n4. **ପଶୁଚିକିତ୍ସକ ଯାଞ୍ଚ:** vet କ୍ଷତ ଯାଞ୍ଚ, cytology/culture ଓ ଆବଶ୍ୟକ ଚିକିତ୍ସା କରିବେ।\n5. **ଜରୁରୀ:** ଜ୍ୱର, ଶୀଘ୍ର ବ୍ୟାପୁଥିବା ଫୁଲା/ଲାଲି, ଅଧିକ ପୁଜ/ରକ୍ତ, ଶ୍ୱାସ କଷ୍ଟ ଥିଲେ ତୁରନ୍ତ vet କିମ୍ବା 1962 ସହିତ ଯୋଗାଯୋଗ କରନ୍ତୁ।"
        : "**ଅର୍ଜୁନ AI (ପଶୁସହାୟ ପ୍ରାଥମିକ ସହାୟତା) — ସଂକ୍ରମଣ/କ୍ଷତ: ଏବେ କଣ କରିବେ**\n\n1. **ସଫା କରନ୍ତୁ:** ପ୍ରଭାବିତ ସ୍ଥାନକୁ sterile saline କିମ୍ବା ଫୁଟାଇ ଥଣ୍ଡା କରା ପାଣିରେ ଧୀରେ ଧୋଇ ଶୁଖାନ୍ତୁ।\n2. **ଚାଟିବା/ଚୁଲକାଇବା ରୋକନ୍ତୁ:** Elizabethan collar ଲଗାନ୍ତୁ; ପୁଜ ଚିପନ୍ତୁ ନାହିଁ।\n3. **ବିପଦ ସଙ୍କେତ:** ଜ୍ୱର, ଶୀଘ୍ର ବ୍ୟାପୁଥିବା ଲାଲି/ଫୁଲା, ପୁଜ/ଦୁର୍ଗନ୍ଧ, ରକ୍ତ, ଦୁର୍ବଳତା, ଶ୍ୱାସ କଷ୍ଟ, ଖାଇବା ବନ୍ଦ।\n4. **ମଣିଷ ଔଷଧ ଦିଅନ୍ତୁ ନାହିଁ:** Paracetamol, Ibuprofen, Diclofenac କିମ୍ବା ନିଜେ antibiotic ଦିଅନ୍ତୁ ନାହିଁ।\n5. **ସହାୟତା ନିଅନ୍ତୁ:** ତୁରନ୍ତ ପଶୁଚିକିତ୍ସକଙ୍କୁ ଦେଖାନ୍ତୁ; ଅବସ୍ଥା ଖରାପ ହେଲେ 1962 କୁ କଲ କରନ୍ତୁ।",
      ur: isAn
        ? "**انایا سین AI (BVSc & AH, MVSc) — انفیکشن/زخم: کیا کریں**\n\n1. **علامات دیکھیں:** لالی، سوجن، درد/گرمی، پیپ/بدبو، خارش، بخار، سستی یا کھانا نہ کھانا۔\n2. **محفوظ ابتدائی دیکھ بھال:** متاثرہ جگہ کو sterile saline یا ابال کر ٹھنڈے پانی سے آہستہ دھو کر خشک کریں؛ چاٹنے سے روکنے کے لیے Elizabethan collar استعمال کریں۔\n3. **یہ نہ کریں:** انسانی antibiotic، steroid cream، Paracetamol/Ibuprofen/Diclofenac نہ دیں؛ پیپ نہ نچوڑیں۔\n4. **ویٹرنری معائنہ:** جانوروں کا ڈاکٹر زخم کا معائنہ، cytology/culture اور مناسب علاج کرے گا۔\n5. **ہنگامی حالت:** بخار، تیزی سے پھیلتی سوجن/لالی، زیادہ پیپ/خون، سانس میں دشواری ہو تو فوراً vet یا 1962 سے رابطہ کریں۔"
        : "**ارجن AI (پشو سہائے ابتدائی طبی مدد) — انفیکشن/زخم: ابھی کیا کریں**\n\n1. **صاف کریں:** متاثرہ جگہ کو sterile saline یا ابال کر ٹھنڈے پانی سے آہستہ دھو کر خشک کریں۔\n2. **چاٹنے/کھجانے سے روکیں:** Elizabethan collar لگائیں؛ پیپ نہ نچوڑیں۔\n3. **خطرے کی علامات:** بخار، تیزی سے پھیلتی لالی/سوجن، پیپ/بدبو، خون، کمزوری، سانس کی تکلیف، کھانا نہ کھانا۔\n4. **انسانی دوا نہ دیں:** Paracetamol, Ibuprofen, Diclofenac یا خود سے antibiotic نہ دیں۔\n5. **مدد لیں:** فوراً جانوروں کے ڈاکٹر کو دکھائیں؛ حالت بگڑے تو 1962 پر کال کریں۔",
      ne: isAn
        ? "**अनाया सेन AI (BVSc & AH, MVSc) — संक्रमण/घाउ: के गर्ने**\n\n1. **लक्षण हेर्नुहोस्:** रातोपन, सुन्निने, दुखाइ/तातो, पिप/गन्ध, चिलाउने, ज्वरो, सुस्तता वा नखाने।\n2. **सुरक्षित प्राथमिक उपचार:** प्रभावित भाग sterile saline वा उमालेर चिसो पारेको पानीले बिस्तारै धुनेर सुकाउनुहोस्; चाट्न नदिन Elizabethan collar लगाउनुहोस्।\n3. **नगर्नुहोस्:** मानव antibiotic, steroid cream, Paracetamol/Ibuprofen/Diclofenac नदिनुहोस्; पिप ननिचोर्नुहोस्।\n4. **पशु चिकित्सक जाँच:** vet ले घाउ जाँच, cytology/culture र आवश्यक उपचार गर्नेछ।\n5. **आपतकालीन:** ज्वरो, छिट्टै फैलिने सुन्निने/रातोपन, धेरै पिप/रगत, सास फेर्न गाह्रो भए तुरुन्त vet वा 1962 मा सम्पर्क गर्नुहोस्।"
        : "**अर्जुन AI (पशुसहाय प्राथमिक उपचार) — संक्रमण/घाउ: अहिले के गर्ने**\n\n1. **सफा गर्नुहोस्:** प्रभावित भाग sterile saline वा उमालेर चिसो पारेको पानीले बिस्तारै धुनेर सुकाउनुहोस्।\n2. **चाट्न/कोतर्न नदिनुहोस्:** Elizabethan collar लगाउनुहोस्; पिप ननिचोर्नुहोस्।\n3. **खतराका संकेत:** ज्वरो, छिट्टै फैलिने रातोपन/सुन्निने, पिप/गन्ध, रगत, कमजोरी, सासको समस्या, नखाने।\n4. **मानव औषधि नदिनुहोस्:** Paracetamol, Ibuprofen, Diclofenac वा आफैं antibiotic नदिनुहोस्।\n5. **सहयोग लिनुहोस्:** तुरुन्त पशु चिकित्सकलाई देखाउनुहोस्; अवस्था बिग्रिए 1962 मा कल गर्नुहोस्।"
    };

    const fallbackEn = isAn
      ? "**Anaya Sen AI (BVSc & AH, MVSc) ? Infection/Wound: What to do**\n\n1. **Check signs:** redness, swelling, heat, pain, pus/foul smell, itching, fever, low appetite, or lethargy.\n2. **Safe first aid:** gently clean with sterile saline or boiled-cooled water, pat dry, and use an Elizabethan collar to prevent licking/scratching.\n3. **Do not do this:** do not give human antibiotics, steroid creams, Paracetamol/Ibuprofen/Diclofenac, and do not squeeze pus.\n4. **Veterinary care:** a vet should examine the wound and decide cytology/culture and prescription treatment.\n5. **Urgent:** if fever, rapidly spreading swelling/redness, heavy pus/bleeding, breathing trouble, weakness, or not eating ? see a vet now or call 1962."
      : "**Arjun AI (PashuSahay First Aid) ? Infection/Wound: What to do now**\n\n1. **Clean gently:** wash the area with sterile saline or boiled-cooled water and pat dry.\n2. **Stop licking/scratching:** use an Elizabethan collar; do not squeeze pus.\n3. **Danger signs:** fever, rapidly spreading redness/swelling, pus/bad smell, bleeding, weakness, breathing trouble, or not eating.\n4. **No human medicines:** do not give Paracetamol, Ibuprofen, Diclofenac, or self-prescribed antibiotics.\n5. **Get help:** contact a veterinarian now; if severe or worsening, call 1962.";

    if (L === 'as' && msg.as) return msg.as;
    if (msg[L]) return msg[L];
    // Hindi-script languages (mr/ne/bhojpuri/mai etc.) can use hi template when appropriate
    if ((L === 'mr' || L === 'ne' || L === 'sa' || L === 'kok' || L === 'mai' || L === 'doi' || L === 'brx') && msg.hi) return msg.hi;
    // If user wrote in an unsupported script language but we detected infection+animal, safe English is better than nonsense.
    return fallbackEn;
  }

  // 4. Vomiting / diarrhoea / dehydration
  // 4. Vomiting / diarrhoea / dehydration
  if (/vomit|diarrh|loose motion|scour|dehydrat|gastro|stomach|not eating|appetite/i.test(q)) {
    if (isAnaya) {
      return `**Anaya Sen AI (BVSc & AH, MVSc) — Gastrointestinal & Hydration Assessment:**\n\n1. **Assess hydration:** check gum moisture, skin turgor, sunken eyes and urine output. Repeated vomiting or watery diarrhoea can cause rapid dehydration, especially in puppies and kittens.\n2. **Red flags:** blood in vomit/stool, persistent vomiting, abdominal pain, fever, collapse or suspected parvovirus — urgent veterinary care.\n3. **Supportive care:** offer small frequent amounts of clean water or oral rehydration solution. Do not force food during active vomiting.\n4. **Do not give human antiemetics, antibiotics or painkillers.** Veterinary antiemetics and fluid therapy may be required.\n5. **Call 1962** if the animal is weak, dehydrated, or the symptoms persist beyond 24 hours.`;
    }
    return `**Arjun AI (PashuSahay First Aid):** Safe steps for vomiting or diarrhoea:\n\n1. **Watch hydration:** dry gums, skin that stays tented, sunken eyes or no urine mean dehydration — get veterinary help.\n2. **Red flags:** blood in vomit/stool, repeated vomiting, severe weakness, puppy/kitten with diarrhoea — call 1962 or go to a vet urgently.\n3. **Home care:** offer small sips of clean water or ORS. Do not force food while the animal is actively vomiting.\n4. **Never give human medicines** such as Paracetamol, Ibuprofen, loperamide or human antibiotics.\n5. **Vet review** is needed if symptoms last more than 24 hours or the animal is young, pregnant or weak.`;
  }

  // Default Guidance
  if (isAnaya) {
    if (isBn) {
      return `**অনয়া সেন AI (BVSc & AH, MVSc) — সিনিয়র ভেটেরিনারি কনসালট্যান্ট:**\n\nপশুসহায় ক্লিনিকাল ডায়াগনস্টিক গ্রিডে স্বাগতম। আমি প্রাণীদের রোগ নির্ণয়, ওষুধ মাত্রা নির্ধারণ, অস্ত্রোপচার প্রোটোকল ও মহামারি প্রতিরোধে সাহায্য করি। আপনার রোগীর প্রজাতি, লক্ষণ ও ভাইটাল রিপোর্ট জানান।`;
    }
    if (isHi) {
      return `**अनया सेन AI (BVSc & AH, MVSc) — पशु चिकित्सा परामर्श:**\n\nपशुसहाय क्लिनिकल डायग्नोस्टिक ग्रिड में आपका स्वागत है। मैं पशु रोग निदान, औषधि खुराक (mg/kg), सर्जरी एवं बायो-सिक्योरिटी पर परामर्श प्रदान करती हूँ। कृपया मरीज की प्रजाति, लक्षण और आयु बताएं।`;
    }
    return `**Anaya Sen AI (BVSc & AH, MVSc) — Specialized Animal Medical Consultation:**\n\nWelcome to the PashuSahay Clinical Diagnostic Grid. I provide evidence-based veterinary assessments, pharmacological dosing regimens, surgical triage, and epidemiological surveillance.\n\nPlease provide: (1) Patient species and age, (2) Clinical signs and onset duration, (3) Current vitals (Rectal temperature, Heart Rate), and (4) Suspected diagnosis. How can I assist with your clinical case?`;
  }

  if (isBn) {
    return `**অর্জুন AI (পশুসহায় প্রাথমিক চিকিৎসা ও উদ্ধার):** নমস্কার! আমি অর্জুন। আমি নাগরিক সহায়তা, প্রাণীদের ফার্স্ট এইড, অ্যাম্বুলেন্স প্রেরণ ও প্রাথমিক চিকিৎসা পরামর্শে সাহায্য করি।\n\nআপনার যেকোনো প্রাণীর আঘাত বা উপসর্গের কথা আমাকে জানাতে পারেন, অথবা ক্ষতের একটি ছবি পাঠাতে পারেন। জরুরি প্রয়োজনে কল করুন টোল-ফ্রি **১৯৬২** হেল্পলাইনে।`;
  }
  if (isHi) {
    return `**अर्जुन AI (पशुसहाय प्राथमिक चिकित्सा एवं उद्धार):** नमस्ते! मैं अर्जुन हूँ। मैं पशुओं के बचाव, प्राथमिक उपचार (First Aid), एम्बुलेंस सहायता और लक्षण विश्लेषण में मदद करता हूँ।\n\nआप किसी भी घायल या बीमार पशु के लक्षण बता सकते हैं या फोटो साझा कर सकते हैं। आपातकालीन स्थिति में 24x7 टोल-फ्री **1962** पर संपर्क करें।`;
  }
  return `**Arjun AI (PashuSahay Animal First Aid):** Hello! I am Arjun. I assist with animal rescue triage, immediate first aid guidance, helpline dispatch (1962), and photo symptom analysis.\n\nTell me about the animal you are assisting (species, main symptoms, or any injuries), or share a photo for visual symptom analysis. How can I help you right now?`;
}

/** Deterministic fallback that still answers the actual veterinary topic. */
function generateDomainReply(userQuery, persona = "Arjun") {
  const base = generateDomainReplyBase(userQuery, persona);
  const reference = knowledgeFor(userQuery, { persona });
  if (!reference) return base;
  const generic = /Clinical Diagnostic Grid|Tell me about the animal you are assisting/i.test(base);
  const label = persona === "Anaya" ? "Anaya Sen AI" : "Arjun AI";
  const qLang = detectIndicLanguage(userQuery);
  const isNonEnglish = qLang.code !== 'en' || qLang.isRomanized || /[\u0980-\u09FF\u0900-\u097F\u0A00-\u0A7F\u0A80-\u0AFF\u0B00-\u0B7F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F\u0600-\u06FF\uABC0-\uABFF\u1C50-\u1C7F]/.test(String(userQuery || ''));
  // Avoid mixing English reference text into a localized professional answer.
  if (isNonEnglish && !generic) return base;
  const referenceLabel = persona === "Arjun" ? "**First-aid reference:**" : "**Clinical reference:**";
  return generic
    ? `${label}: ${reference}\n\nShare species, age and the exact signs if you want a case-specific plan.`
    : `${base}\n\n${referenceLabel} ${reference}`;
}

/** Detect a model that is stuck repeating an earlier answer in the same chat. */
function isRepeatedAnswer(reply, history) {
  const words = (value) => String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\u0980-\u09ff\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  const current = words(reply);
  if (current.length < 10) return false;
  const shingles = new Set();
  for (let i = 0; i <= current.length - 10; i += 1) shingles.add(current.slice(i, i + 10).join(" "));
  return (Array.isArray(history) ? history : []).some((message) => {
    if (message?.role !== "assistant") return false;
    const prior = words(message.content);
    for (let i = 0; i <= prior.length - 10; i += 1) {
      if (shingles.has(prior.slice(i, i + 10).join(" "))) return true;
    }
    return false;
  });
}

// High-signal topic markers. A local model often drags one of these into an
// unrelated answer (e.g. "Lixen does not treat avian influenza"). Treat a
// strong topic that is absent from the current question as a failed answer and
// use the grounded response instead.
const STRONG_TOPICS = [
  /\bavian\s+influenza\b|\bbird\s+flu\b|\bh5n1\b|\bh9n2\b/i,
  /\blixen\b|\bcephalexin\b|\bcefalexin\b/i,
  /\brabies\b|hydrophobia/i,
  /\bfoot\s+and\s+mouth\b|\bfmd\b/i,
  /\bbrucellosis\b|\bbrucella\b/i,
  /\bleptospirosis\b/i,
  /\bparvo\b|\bcanine\s+distemper\b/i,
  /\bmastitis\b/i,
  /\bnewcastle\b|\branikhet\b/i,
  /\bppr\b|peste\s+des\s+petits/i,
  /\bblack\s+quarter\b|\bblackleg\b/i,
  /african\s+swine\s+fever|classical\s+swine\s+fever/i,
  /\bpyometra\b/i,
  /\bheartworm\b|\bdirofilaria\b/i
];

function topicsIn(text) {
  const value = String(text || "");
  return STRONG_TOPICS.filter((pattern) => pattern.test(value));
}

function isCrossTopicLeak(userQuery, reply, history) {
  const current = topicsIn(userQuery);
  if (!current.length) return false;
  const replyTopics = topicsIn(reply);
  const extras = replyTopics.filter((pattern) => !current.includes(pattern));
  if (!extras.length) return false;
  const recentText = (Array.isArray(history) ? history : [])
    .slice(-2)
    .map((message) => String(message?.content || ""))
    .join(" ");
  const recentTopics = topicsIn(recentText);
  return extras.some((pattern) => recentTopics.length === 0 || recentTopics.includes(pattern));
}

// Some brand/name questions get a vague brand-only answer from the small
// model. Demand the core clinical fact from the local reference before we show
// a live-model reply for these high-signal questions.
function isMissingKeyEvidence(userQuery, reply) {
  const q = String(userQuery || "").toLowerCase();
  const r = String(reply || "").toLowerCase();
  if (/\blixen\b/.test(q) && !/cephalexin|cefalexin/.test(r)) return true;
  if (/\bbrucellosis\b|\bbrucella\b/.test(q) && !/brucella/.test(r)) return true;
  if (/\bavian\s+influenza\b|\bbird\s+flu\b/.test(q) && !/influenza|bird flu/.test(r)) return true;
  // "brid vexin"/"bird vaccing" is usually a misspelled bird-vaccine question.
  // Never let the small model invent a Brucella product for birds or answer it
  // with the generic multi-species vaccine paragraph.
  if (/\bvexin\b|\bbrid\s+vaccin/i.test(q)
      && (/brucella|swine|pigs?/i.test(r)
        || !/newcastle|infectious bronchitis|gumboro|marek|fowl pox/i.test(r))) {
    return true;
  }
  return false;
}

// Arjun's rescue reference makes 1962 dispatch mandatory in an emergency. A
// truncated local generation that omits it is treated as a failed generation
// and replaced by the deterministic first-aid answer, which always has it.
function isMissingEmergencyDispatch(persona, userQuery, reply) {
  if (persona !== "Arjun") return false;
  const q = String(userQuery || "").toLowerCase();
  if (!/\b(emergency|bleeding|blood|accident|hit by|road traffic|collapse|collapsed|choking|breath|poison(?:ing|ed)?|snake\s*bite|injured|injury|wound|trauma|dispatch|triage|rescue|helpline|1962)\b/.test(q)) {
    return false;
  }
  const r = String(reply || "");
  return !/\b1962\b/.test(r) && !/১৯৬২|१९६२/.test(r);
}

// The app supports Indian languages plus English, not CJK/Korean. A stray
// Han/Hangul/Kana fragment is a failed local generation, not a valid answer.
function isUnsupportedScriptLeak(reply) {
  return /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/i.test(String(reply || ""));
}

// A product-identification question must stay on that product. The small model
// sometimes adds an unrelated viral disease merely as an example; that reads as
// topic leakage, so send it to the grounded product answer instead.
function isProductOffTopic(userQuery, reply) {
  const q = String(userQuery || "");
  const r = String(reply || "");
  const productOnly = /\b(lixen|cephalexin|cefalexin)\b/i.test(q);
  const askedAnotherDisease = /\b(avian|bird\s+flu|influenza|parvo|distemper|panleukopenia|fmd|newcastle|gumboro|marek|brucell\w*)\b/i.test(q);
  const leakedDisease = /\b(avian\s+influenza|bird\s+flu|h5n1|h9n2|parvo(?:virus)?|distemper|panleukopenia|foot[- ]and[- ]mouth|\bfmd\b|newcastle|gumboro|marek(?:'s|s)?|brucell\w*)\b/i.test(r);
  return productOnly && !askedAnotherDisease && leakedDisease;
}

// A general human vaccine question must not be answered as if it were about
// pregnant or vaccinated animals. The small model sometimes drifts into that
// framing because this is an animal-health assistant.
function isWrongSpeciesForHumanQuery(userQuery, reply) {
  const q = String(userQuery || "");
  const r = String(reply || "");
  const humanGeneral = /\b(human|people|person|pregnan\w*|child\w*|infant|baby|adult\w*|travel\w*|occupational|bcg|mmr|hpv|tdap|hepatitis)\b/i.test(q);
  const asksAnimal = /\b(dog|puppy|puppies|cat|kitten|cow|calf|cattle|buffalo|goat|sheep|pig|horse|bird|poultry|rabbit|animal|livestock|pet)\b/i.test(q);
  const animalFraming = /\b(pregnant\s+animal|pregnant\s+(?:dog|cat|cow|goat|sheep)|veterinarian|\bvet\b|puppies|kittens|livestock|cattle|dogs|cats)\b/i.test(r);
  return humanGeneral && !asksAnimal && animalFraming;
}

// ---------------------------------------------------------------------------
// Route Handlers
// ---------------------------------------------------------------------------

/**
 * POST /api/ai/warmup
 * Pre-loads the requested persona model so the first chat message is fast.
 * Called when the user opens the assistant or switches between Arjun/Anaya.
 */
router.post("/warmup", async (req, res) => {
  const persona = req.body?.persona === "Anaya" ? "Anaya" : "Arjun";
  const modelKey = persona === "Anaya" ? "anaya" : "arjun";
  try {
    const ready = await startLlamaServer(modelKey);
    res.json({ success: !!ready, persona, model: modelKey });
  } catch (err) {
    res.status(500).json({ success: false, persona, error: err.message });
  }
});

/**
 * GET /api/ai/knowledge/search?q=...&topK=...&persona=Arjun|Anaya
 * Inspect the offline RAG passages that ground the personas. Local only.
 * With no persona the whole local library is shown for diagnostics.
 */
router.get("/knowledge/search", (req, res) => {
  const query = String(req.query?.q || "").slice(0, 500);
  const topK = Math.min(8, Math.max(1, Number(req.query?.topK) || 3));
  const personaParam = String(req.query?.persona || "").toLowerCase();
  const persona = ["anaya", "arjun"].includes(personaParam) ? personaParam : null;
  res.json({
    query,
    persona,
    stats: knowledgeStats(),
    results: retrieveKnowledge(query, { topK, persona })
  });
});

/**
 * GET /api/ai/status
 * Complete health check of the local AI engine & model discovery
 */
router.get("/status", async (_req, res) => {
  const serverStatus = await checkLlamaServerStatus();
  const discovery = discoverModels();

  res.json({
    engine: "llama.cpp",
    activeModelsDirectory: MODELS_DIR,
    binDirectory: BIN_DIR,
    serverConnection: serverStatus,
    models: discovery.models,
    supportedPersonas: {
      Arjun: {
        modelFile: MODEL_CONFIGS.arjun.filename,
        role: "Animal First Aid & Rescue AI",
        description: "Animal emergency triage, photo wound analysis, immediate first aid, 1962 dispatch."
      },
      Anaya: {
        modelFile: MODEL_CONFIGS.anaya.filename,
        role: "Specialized Animal Medical & Clinical Veterinary AI",
        description: "Animal disease diagnosis, species-specific dosing, surgical protocols, zoonoses surveillance."
      }
    },
    fileEngine: {
      localOnly: true,
      supportedExtensions: supportedFileExtensions,
      maxFilesPerRequest: Number(process.env.AI_MAX_FILES || 6)
    },
    visionEngine: visionStatus(),
    visionLanguageModel: localVlm.status()
  });
});

/**
 * GET /api/ai/models
 * Discovers and inspects all GGUF models in the AI/models folder
 */
router.get("/models", (_req, res) => {
  const discovery = discoverModels();
  res.json(discovery);
});

/**
 * POST /api/ai/models/switch
 * Hot-swaps the active model in llama-server between 'arjun' and 'anaya'
 */
router.post("/models/switch", authRequired, roleRequired("GOVERNMENT"), async (req, res) => {
  const { model } = req.body || {};
  const targetModel = String(model || "").toLowerCase();
  if (targetModel !== "arjun" && targetModel !== "anaya") {
    return res.status(400).json({ error: "model must be either 'arjun' or 'anaya'" });
  }

  const ok = await startLlamaServer(targetModel);
  res.json({
    success: ok,
    activeModel: `${targetModel}.gguf`,
    status: ok ? "ready" : "failed",
    message: ok ? `Successfully switched active llama.cpp engine to ${targetModel}.gguf` : "Failed to switch model"
  });
});

/**
 * POST /api/ai/analyze-photo
 * Arjun's Specialized Photo Symptom Analysis Endpoint
 */
router.post("/analyze-photo", async (req, res) => {
  const { photoUrl, photoName, species, symptoms, platform, session_id } = req.body || {};
  const clientPlatform = platform || detectPlatform(req);

  try {
    const analysis = await analyzePhotoSymptoms({
      photoUrl,
      photoName: photoName || "uploaded_patient_photo.jpg",
      species: species || "Canine",
      symptoms: symptoms || "",
      platform: clientPlatform,
      sessionId: session_id || `sess-${Date.now()}`
    });

    // Queue automated Google Drive archival for photo analysis session
    try {
      queueChatSync(session_id || analysis.session_id, "Arjun", clientPlatform);
    } catch (_) {}

    res.json({
      success: analysis.success !== false,
      degraded: analysis.degraded === true,
      analysis,
      disclaimer: analysis.disclaimer || "AI-assisted preliminary visual triage. Must be verified on-site by a licensed BVSc Veterinarian or Para-Vet officer."
    });
  } catch (err) {
    console.error("[ai/analyze-photo error]", err);
    res.status(500).json({ error: "Failed to analyze photo symptoms: " + err.message });
  }
});

/**
 * Persist a local medical-file analysis for audit / history.
 */
function persistFileAnalysis(analysis, persona, platform) {
  if (!analysis || !analysis.success) return;
  try {
    db.prepare(`
      INSERT OR IGNORE INTO ai_file_analyses (
        analysis_uid, session_id, persona, species, urgency_level,
        decision_route, file_count, file_names, report_markdown, client_platform
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      analysis.analysis_uid,
      analysis.session_id || null,
      persona,
      analysis.species || "Not specified",
      analysis.decision?.urgency || null,
      analysis.decision?.route || null,
      (analysis.files || []).length,
      (analysis.files || []).map((f) => f.name).join(", "),
      analysis.report || "",
      platform
    );
  } catch (dbErr) {
    console.warn("[ai/file-analysis db error]", dbErr.message);
  }
}

/**
 * POST /api/ai/analyze-file
 * Local medical file reader: TXT / images / PDF / DOCX / DICOM / medical volumes.
 * Returns deterministic extraction + triage decision without any cloud service.
 */
router.post("/analyze-file", async (req, res) => {
  const body = req.body || {};
  const platform = body.platform || detectPlatform(req);
  const persona = body.persona === "Anaya" ? "Anaya" : "Arjun";

  try {
    const analysis = await analyzeMedicalFiles({
      files: body.files || body.attachments || [],
      question: body.question || body.message || "",
      species: body.species || "",
      persona,
      sessionId: body.session_id || `sess-${Date.now()}`,
      platform
    });

    if (!analysis.success) {
      return res.status(400).json({ ...analysis, supportedFileExtensions });
    }

    persistFileAnalysis(analysis, persona, platform);
    res.json({ success: true, analysis, supportedFileExtensions });
  } catch (err) {
    console.error("[ai/analyze-file error]", err);
    res.status(500).json({ error: "Failed to read medical files: " + err.message });
  }
});

/**
 * GET /api/ai/symptom-analyses
 * Retrieves recent symptom analyses history
 */
router.get("/symptom-analyses", (req, res) => {
  const { limit = 20 } = req.query;
  const parsedLimit = Number(limit);
  const safeLimit = Number.isInteger(parsedLimit) && parsedLimit >= 1 && parsedLimit <= 500
    ? parsedLimit
    : 20;
  try {
    const rows = db.prepare(`
      SELECT * FROM ai_symptom_analyses
      ORDER BY id DESC LIMIT ?
    `).all(safeLimit);
    res.json(rows);
  } catch (e) {
    console.warn("[ai/symptom-analyses]", e.message);
    res.status(500).json({ error: "Could not load symptom analyses" });
  }
});

/**
 * GET /api/ai/symptom-analyses/:uid
 * Retrieves single analysis by UID
 */
router.get("/symptom-analyses/:uid", (req, res) => {
  try {
    const row = db.prepare("SELECT * FROM ai_symptom_analyses WHERE analysis_uid = ?").get(req.params.uid);
    if (!row) return res.status(404).json({ error: "Analysis not found" });
    res.json(row);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * POST /api/ai/chat
 * Main conversational endpoint connecting both Arjun & Anaya to their respective models
 */
router.post("/chat", async (req, res) => {
  const body = req.body || {};
  const history = cleanMessages(body.messages);
  let fileAnalysis = null;

  if (!history.length && typeof body.message === "string") {
    const normalized = normalizeUserText(body.message);
    if (normalized) history.push({ role: "user", content: normalized });
  }
  if (!history.length) {
    return res.status(400).json({ error: "messages[] or message is required" });
  }

  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  if (throttled(ip)) {
    return res.status(429).json({ error: "Too many requests. Please wait a minute." });
  }

  const persona = body.persona === "Anaya" ? "Anaya" : "Arjun";
  const modelTarget = MODEL_CONFIGS[persona === "Anaya" ? "anaya" : "arjun"].filename;
  const systemPrompt = persona === "Anaya" ? SYSTEM_PROMPT_ANAYA : SYSTEM_PROMPT_ARJUN;

  const outbound = history.slice();
  const lastMsg = outbound[outbound.length - 1];
  let detectedLang = { code: 'en', name: 'English', native: 'English', isRomanized: false };
  let langInstruction = getLanguageInstruction(detectedLang);

  if (lastMsg && lastMsg.role === "user") {
    detectedLang = detectIndicLanguage(lastMsg.content);
    // Clearly typed Indian script wins; otherwise the language picked in the
    // site selector drives the answer (and therefore the spoken voice).
    const siteLang = requestedLanguage(body.language);
    if (siteLang && (detectedLang.code === "en" || detectedLang.isRomanized)) {
      detectedLang = siteLang;
    }
    langInstruction = getLanguageInstruction(detectedLang);
    const compactQuestion = normalizeUserText(lastMsg.content);
    outbound[outbound.length - 1] = {
      role: "user",
      content: `User question (animal medical): ${compactQuestion}\n\nResponse requirements: answer this exact question, be clinically safe, use simple professional language, and follow this language rule: ${langInstruction}`,
    };
  }

  const platform = (body.platform === "mobile" || body.platform === "desktop") ? body.platform : detectPlatform(req);
  const owner = requestOwner(req);
  const requestedSession = String(body.session_id || req.headers["x-session-id"] || "").slice(0, 120);
  // The `whatsapp:` namespace is reserved for the local WhatsApp bridge. A
  // browser client must never be able to inject into or extend another
  // sender's WhatsApp transcript.
  if (requestedSession.startsWith("whatsapp:") && !isInternalAiCall(req)) {
    return res.status(403).json({ error: "This session namespace is internal only" });
  }
  const sessionId = requestedSession.startsWith("whatsapp:")
    ? requestedSession
    : owner && sessionAllowed(requestedSession, owner)
      ? requestedSession
      : owner
        ? makeSessionId(owner, persona)
        : requestedSession || `sess-${Date.now()}`;

  // Track session in DB
  try {
    db.prepare(`
      INSERT OR IGNORE INTO ai_chat_sessions (session_id, persona, client_platform)
      VALUES (?, ?, ?)
    `).run(sessionId, persona, platform);

    if (lastMsg && lastMsg.role === "user") {
      db.prepare(`
        INSERT INTO ai_chat_messages (session_id, sender, message)
        VALUES (?, 'user', ?)
      `).run(sessionId, lastMsg.content);
    }
  } catch (dbErr) {
    console.warn("[ai session db error]", dbErr.message);
  }

  // Keep the assistant strictly animal-medical. Human-health questions get a
  // deterministic refusal instead of being sent to the local model.
  let reply = null;
  let source = "llama.cpp";
  let modelFetchFailed = false;
  if (isHumanMedicalQuestion(lastMsg?.content || "")) {
    reply = "I am an animal medical AI for PashuSahay. For human health issues, please contact a doctor or call 112/108. If a person was bitten by an animal, wash the wound with soap and running water for 15 minutes and seek medical care immediately. For animals, tell me the species, age and symptoms.";
    source = "scope-guard";
  }

  // One warm multimodal server serves both chat and photo analysis. Starting
  // it concurrently with file reads hides model-load latency entirely.
  const targetModelKey = persona === "Anaya" ? "anaya" : "arjun";
  const attachments = Array.isArray(body.attachments) ? body.attachments : [];
  let serverWarmup = null;

  const knowledgeContext = knowledgeFor(lastMsg?.content || "", { persona });
  const finalSystemPrompt = systemPrompt
    + (knowledgeContext
        ? `\n\nLOCAL VETERINARY REFERENCE FOR THIS QUESTION (answer from it; never carry an earlier topic into this answer):\n${knowledgeContext}`
        : "")
    + langInstruction;

  if (!reply) {
  try {
    const payload = {
      model: modelTarget,
      messages: [
        { role: "system", content: finalSystemPrompt },
        ...outbound,
      ],
      temperature: body.temperature ?? (persona === "Anaya" ? 0.2 : 0.4),
      top_p: 0.9,
      repeat_penalty: 1.15,
      presence_penalty: 0.1,
      frequency_penalty: 0.1,
      max_tokens: FAST_MAX_TOKENS || (persona === "Anaya" ? 512 : 384),
    };

  // ---------- local GGUF model (PashuSahay own model) ----------
  // For non-English/Indic/Romanized animal-medical queries, prefer deterministic
  // professional guidance over small local-model gibberish.
  const userQueryText = String(lastMsg?.content || "");
  const hasIndicScript = /[\u0980-\u09FF\u0900-\u097F\u0A00-\u0A7F\u0A80-\u0AFF\u0B00-\u0B7F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F\u0600-\u06FF\uABC0-\uABFF\u1C50-\u1C7F]/.test(userQueryText);
  const nonEnglishQuery = detectedLang.code !== 'en' || detectedLang.isRomanized || hasIndicScript;
  const deterministicCandidate = generateDomainReply(userQueryText, persona);
  const deterministicIsSpecific = !!deterministicCandidate && !/Clinical Diagnostic Grid|How can I assist with your clinical case|I assist with animal rescue triage|Tell me about the animal you are assisting/i.test(deterministicCandidate);
  const hasCloudOrRemoteLlm = getGeminiConfig().enabled || getGroqConfig().enabled || isRemoteLlamaUrl();
  const preferDeterministic = !hasCloudOrRemoteLlm && nonEnglishQuery && deterministicIsSpecific;

  if (preferDeterministic) {
    reply = deterministicCandidate;
    source = "domain-expert-engine";
  } else {
    const groq = getGroqConfig();
    const gemini = getGeminiConfig();
    let triedLocal = false;
    if (isRemoteLlamaUrl() || (!groq.enabled && !gemini.enabled)) {
      triedLocal = true;
      try {
        const r = await fetch(`${getBaseUrl()}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });

        if (r.ok) {
          const data = await r.json();
          const rawReply = data?.choices?.[0]?.message?.content?.trim();
          reply = cleanModelOutput(rawReply);
        } else {
          modelFetchFailed = true;
          console.warn(`[ai/chat] local/colab model HTTP ${r.status}`);
        }
      } catch (llamaErr) {
        modelFetchFailed = true;
        console.warn('[ai/chat] local/colab model unavailable:', llamaErr.message);
      }
    }

    if ((!reply && gemini.enabled) && (!triedLocal || modelFetchFailed)) {
      try {
        const systemParts = [];
        const contents = [];
        for (const m of payload.messages || []) {
          const txt = typeof m.content === "string" ? m.content : JSON.stringify(m.content);
          if (m.role === "system") {
            systemParts.push({ text: txt });
          } else {
            contents.push({
              role: m.role === "assistant" ? "model" : "user",
              parts: [{ text: txt }],
            });
          }
        }
        const nativeBody = {
          ...(systemParts.length ? { systemInstruction: { parts: systemParts } } : {}),
          contents,
          generationConfig: {
            temperature: payload.temperature ?? 0.4,
            topP: payload.top_p ?? 0.9,
            maxOutputTokens: Math.max(512, Number(payload.max_tokens) || 512),
          },
        };
        const nativeUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(gemini.model)}:generateContent?key=${encodeURIComponent(gemini.apiKey)}`;
        const gemRes = await fetch(nativeUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(nativeBody),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (gemRes.ok) {
          const gemData = await gemRes.json();
          const rawReply = gemData?.candidates?.[0]?.content?.parts?.map((p) => p?.text || "").join("")?.trim();
          reply = cleanModelOutput(rawReply);
          if (reply) {
            source = "gemini-cloud-ai";
            modelFetchFailed = false;
          } else {
            modelFetchFailed = true;
            serverWarmup = "Gemini returned empty candidates";
          }
        } else {
          const errTxt = await gemRes.text().catch(() => "");
          serverWarmup = `Gemini HTTP ${gemRes.status}: ${errTxt.slice(0, 180)}`;
          console.warn(`[ai/chat] ${serverWarmup}`);
          modelFetchFailed = true;
        }
      } catch (gemErr) {
        modelFetchFailed = true;
        serverWarmup = `Gemini error: ${gemErr.message}`;
        console.warn("[ai/chat]", serverWarmup);
      }
    }

    if ((!reply && groq.enabled) && (!triedLocal || modelFetchFailed)) {
      try {
        const groqPayload = {
          model: groq.model,
          messages: payload.messages,
          temperature: payload.temperature,
          top_p: payload.top_p,
          presence_penalty: payload.presence_penalty,
          frequency_penalty: payload.frequency_penalty,
          max_tokens: payload.max_tokens,
        };
        const gr = await fetch(`${groq.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${groq.apiKey}`,
          },
          body: JSON.stringify(groqPayload),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (gr.ok) {
          const gdata = await gr.json();
          const rawReply = gdata?.choices?.[0]?.message?.content?.trim();
          reply = cleanModelOutput(rawReply);
          if (reply) {
            source = "groq-cloud-ai";
            modelFetchFailed = false;
          }
        } else {
          const errTxt = await gr.text().catch(() => "");
          console.warn(`[ai/chat] Groq HTTP ${gr.status}: ${errTxt.slice(0, 200)}`);
          modelFetchFailed = true;
        }
      } catch (groqErr) {
        modelFetchFailed = true;
        console.warn("[ai/chat] Groq request failed:", groqErr.message);
      }
    }
  }
  } catch (outerErr) {
    modelFetchFailed = true;
    console.warn('[ai/chat] local model path failed:', outerErr.message);
  }
  }

  // A small local model can replay an earlier answer, answer in the wrong
  // language/script, or give a vague non-answer. Treat these as failed outputs.
  if (reply && source === "llama.cpp") {
    const currentQuery = String(lastMsg?.content || "");
    const wrongLang = isWrongLanguageReply(detectedLang, reply);
    const unhelpful = isUnhelpfulReply(reply, currentQuery);
    if (isRepeatedAnswer(reply, history)
      || isCrossTopicLeak(currentQuery, reply, history)
      || isMissingKeyEvidence(currentQuery, reply)
      || isMissingEmergencyDispatch(persona, currentQuery, reply)
      || isUnsupportedScriptLeak(reply)
      || isProductOffTopic(currentQuery, reply)
      || isWrongSpeciesForHumanQuery(currentQuery, reply)
      || wrongLang
      || unhelpful) {
      // For Indian-language users, a wrong-language/vague LLM answer is worse than
      // a safe deterministic professional answer. Fall back immediately.
      if (wrongLang || unhelpful) {
        reply = fileAnalysis?.success ? fileAnalysis.report : generateDomainReply(currentQuery, persona);
        source = fileAnalysis?.success ? "file-engine" : "domain-expert-engine";
      } else {
        reply = null;
        source = "quality-reset";
      }
    }
  }

  // For non-English/Indic-script medical queries, prefer a correct safe deterministic
  // answer when the local small model is not confidently reliable.
  if (reply && source === "llama.cpp" && (detectedLang?.code !== 'en' || detectedLang?.isRomanized)) {
    const currentQuery = String(lastMsg?.content || "");
    const safe = generateDomainReply(currentQuery, persona);
    const looksLikeGeneric = /Clinical Diagnostic Grid|How can I assist with your clinical case|I assist with animal rescue triage/i.test(reply);
    if (safe && (!looksLikeGeneric) && isWrongLanguageReply(detectedLang, reply)) {
      reply = safe;
      source = "domain-expert-engine";
    }
  }

  // If the local model leaked structured reasoning, never show it to the user.
  // The deterministic file report is already professional and evidence-based.
  const REASONING_LEAK = /\b(?:My\s+Role|Task:|Evidence\s+Analysis|Response\s+Plan|Constraint\s+Checklist|Final\s+Response\s+Structure|Refinement|Reasoning|Analysis|Thoughts?|Identify\s+the\s+core\s+request|Access\s+evidence|Core\s+request|Let\s+me\s+think|I\s+need\s+to\s+(?:analy[sz]e|consider|check))\b/i;
  const IMAGE_INPUT_CLAIM = /(?:cannot|can't|can not|unable to|does not support|do not support)[^.\n]{0,60}(?:read|process|anal[ys]e|view|see)[^.\n]{0,30}(?:image|photo|picture)|does not support image input/i;
  const ANIMAL_CONTEXT = /\b(dog|puppy|cat|kitten|cow|calf|buffalo|goat|sheep|pig|horse|bird|poultry|rabbit|animal|pet)\b/i;
  const WRONG_HUMAN_REFUSAL = /(?:human\s+(?:health|doctor|medical)|consult\s+(?:a\s+)?(?:qualified\s+)?human|cannot\s+(?:provide|give)\s+(?:advice|medical\s+advice)\s+(?:on|for)\s+human)/i;
  const GENERIC_INTRO = /welcome to the pashu(?:sahay)? clinical diagnostic grid|please provide:\s*\(1\)\s*patient species|i provide evidence-based veterinary assessments/i;
  const userQuery = lastMsg?.content || "";
  const HUMAN_SCOPE_QUERY = isHumanMedicalQuestion(userQuery);
  if (reply && (REASONING_LEAK.test(reply) || IMAGE_INPUT_CLAIM.test(reply) || GENERIC_INTRO.test(reply))) {
    reply = fileAnalysis?.success ? fileAnalysis.report : generateDomainReply(userQuery, persona);
    source = fileAnalysis?.success ? "file-engine" : "domain-expert-engine";
  } else if (reply && ANIMAL_CONTEXT.test(userQuery) && !HUMAN_SCOPE_QUERY && WRONG_HUMAN_REFUSAL.test(reply)) {
    // The local model sometimes misclassifies an ungrammatical animal query as
    // a human-health question. Give the deterministic animal answer instead.
    reply = fileAnalysis?.success ? fileAnalysis.report : generateDomainReply(userQuery, persona);
    source = fileAnalysis?.success ? "file-engine" : "domain-expert-engine";
  }

  // A deterministic report fallback must still look like the selected AI.
  if ((source === "file-engine" || source === "domain-expert-engine") && reply) {
    const fallbackLabel = persona === "Anaya" ? "Anaya Sen AI" : "Arjun AI";
    if (!reply.toLowerCase().includes(fallbackLabel.toLowerCase())) {
      reply = `${fallbackLabel}: ${reply}`;
    }
  }

  // A failed local-model fetch must be visible to the caller so the UI can
  // show the explicit failure and retry. Only a real local vision analysis may
  // still answer without the text model; never substitute a canned answer.
  if (!reply && modelFetchFailed && !(fileAnalysis?.success && fileAnalysis.vlmUsed)) {
    return res.status(503).json({
      error: "Local AI is unavailable or timed out. No answer was generated - please retry.",
      detail: typeof serverWarmup === "string" ? serverWarmup : undefined,
      retryable: true,
      source: "local-ai-unavailable",
      persona,
      session_id: sessionId
    });
  }

  // If the live model produced an unusable answer, use the specialized domain
  // engine. When the photo was actually analysed by the local vision model,
  // the evidence-based report is better than a generic greeting.
  if (!reply) {
    if (fileAnalysis?.success && fileAnalysis.vlmUsed) {
      source = "local-vlm+file-engine";
      reply = `${persona === "Anaya" ? "Anaya Sen AI" : "Arjun AI"}: I analysed the attached photo locally with the vision model.\n\n${fileAnalysis.report}`;
    } else {
      source = fileAnalysis?.success ? "domain-expert-engine+file-engine" : "domain-expert-engine";
      reply = generateDomainReply(lastMsg?.content || "", persona);
      if (fileAnalysis?.success && fileAnalysis.summary) {
        reply = `${fileAnalysis.summary}\n\n${reply}`;
      }
    }
  }

  // Local GGUF replies sometimes omit the persona label even though the UI
  // header already shows it. Keep the label in the answer text as well.
  const personaLabel = persona === "Anaya" ? "Anaya Sen AI" : "Arjun AI";
  const otherPersonaLabel = persona === "Anaya" ? "Arjun AI" : "Anaya Sen AI";
  if (source === "llama.cpp" && reply) {
    // A local model can copy the wrong name from the prompt. Never surface the
    // other persona's label in an answer.
    reply = reply.split(otherPersonaLabel).join(personaLabel);
    if (!reply.toLowerCase().includes(personaLabel.toLowerCase())) {
      reply = `${personaLabel}: ${reply}`;
    }
  }

  // Put the animal name + animal-only scope first for every medical reply.
  if (reply) {
    reply = withAnimalOnlyHeader(reply, findAnimalName(history));
  }

  // Persist assistant message in DB
  try {
    db.prepare(`
      INSERT INTO ai_chat_messages (session_id, sender, message)
      VALUES (?, 'assistant', ?)
    `).run(sessionId, reply);
  } catch (dbErr) {
    console.warn("[ai message db error]", dbErr.message);
  }

  // Save the conversation under the registered ai/ folder tree. This is the
  // source used by the saved-chat list; it stays local unless Drive is opted in.
  try {
    const savedMessages = db
      .prepare("SELECT sender, message, created_at FROM ai_chat_messages WHERE session_id = ? ORDER BY id ASC")
      .all(sessionId);
    await aiStorage.archiveSession({ sessionId, persona, platform, owner, messages: savedMessages });
  } catch (aiStorageErr) {
    console.warn("[ai folder archive error]", aiStorageErr.message);
  }

  // Automated Google Drive Date/Time-based Storage Archival (non-blocking)
  try {
    queueChatSync(sessionId, persona, platform);
  } catch (syncErr) {
    console.warn("[ai drive sync queue error]", syncErr.message);
  }

  res.json({
    reply,
    persona,
    model: modelTarget,
    source,
    session_id: sessionId,
    owner: owner || null,
    ai_folder: aiStorage.CHAT_FOLDER,
    platform,
    detected_language: detectedLang.code,
    language_name: detectedLang.name,
    native_script: detectedLang.native,
    is_romanized: detectedLang.isRomanized,
    file_analysis: fileAnalysis?.success
      ? {
          analysis_uid: fileAnalysis.analysis_uid,
          summary: fileAnalysis.summary,
          decision: fileAnalysis.decision,
          files: fileAnalysis.files,
          report: fileAnalysis.report,
          degradedPhoto: !!fileAnalysis.degradedPhoto,
          vlmUsed: !!fileAnalysis.vlmUsed,
          degradedReason: fileAnalysis.degradedReason || null,
          needsDescription: !!fileAnalysis.needsDescription,
          skipped_files: fileAnalysis.skipped_files || []
        }
      : null
  });
});

/**
 * GET /api/ai/folders/status
 * Reports the registered ai/ folder tree without making any cloud calls.
 */
router.get("/folders/status", wrap(async (_req, res) => {
  res.json(await aiStorage.status());
}));

/**
 * POST /api/ai/folders/ensure
 * Idempotently creates ai/{chats,sessions,media} in the local mirror.
 */
router.post("/folders/ensure", localAdmin.writeGuard, wrap(async (_req, res) => {
  const folders = await aiStorage.ensureFolders();
  res.json({ ok: true, folders, status: await aiStorage.status() });
}));

/**
 * GET /api/ai/sessions
 * Chat list for the floating assistant. Sessions are scoped by the random
 * browser owner key sent as x-ai-owner (or ?owner=), so visitors never see
 * each other's conversations.
 */
router.get("/sessions", (req, res) => {
  const owner = requestOwner(req);
  if (!owner) return res.status(400).json({ error: "A valid owner key is required" });

  const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 100);
  // Filter by owner in SQL *before* LIMIT. Filtering after a global LIMIT can
  // hide a newly created chat once other owners have produced 500 sessions.
  const likeOwner = owner.replace(/[\\%_]/g, "\\$&");
  const rows = db.prepare(`
    SELECT
      s.session_id,
      s.persona,
      s.client_platform,
      s.created_at,
      COUNT(m.id) AS message_count,
      (SELECT m2.message FROM ai_chat_messages m2
        WHERE m2.session_id = s.session_id ORDER BY m2.id DESC LIMIT 1) AS last_message,
      (SELECT m2.created_at FROM ai_chat_messages m2
        WHERE m2.session_id = s.session_id ORDER BY m2.id DESC LIMIT 1) AS updated_at
    FROM ai_chat_sessions s
    LEFT JOIN ai_chat_messages m ON m.session_id = s.session_id
    WHERE s.session_id LIKE ? ESCAPE '\\' OR s.session_id LIKE ? ESCAPE '\\'
    GROUP BY s.id
    ORDER BY COALESCE(MAX(m.created_at), s.created_at) DESC, s.id DESC
    LIMIT ?
  `).all(`web-${likeOwner}-%`, `user-${likeOwner}-%`, limit);

  res.json({ owner, total: rows.length, sessions: rows });
});

/**
 * DELETE /api/ai/sessions/:sessionId
 * Removes one saved chat from the database (and its local archive metadata).
 */
router.delete("/sessions/:sessionId", wrap(async (req, res) => {
  const owner = requestOwner(req);
  const sessionId = String(req.params.sessionId || "").slice(0, 200);
  if (!owner) return res.status(400).json({ error: "A valid owner key is required" });
  if (!sessionAllowed(sessionId, owner)) return res.status(403).json({ error: "Session is not owned by this browser" });

  const session = db.prepare("SELECT session_id FROM ai_chat_sessions WHERE session_id = ?").get(sessionId);
  if (!session) return res.status(404).json({ error: "Session not found" });

  try {
    db.transaction(() => {
      db.prepare("DELETE FROM ai_chat_messages WHERE session_id = ?").run(sessionId);
      db.prepare("DELETE FROM ai_chat_sessions WHERE session_id = ?").run(sessionId);
    })();
    const removedArchiveFiles = await aiStorage.removeSessionArchive(sessionId);
    res.json({ deleted: true, session_id: sessionId, removedArchiveFiles });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}));

/**
 * POST /api/ai/sessions/:sessionId/archive
 * Explicitly writes the current transcript into the ai/ folder tree.
 */
router.post("/sessions/:sessionId/archive", wrap(async (req, res) => {
  const owner = requestOwner(req);
  const sessionId = String(req.params.sessionId || "").slice(0, 200);
  if (!owner) return res.status(400).json({ error: "A valid owner key is required" });
  if (!sessionAllowed(sessionId, owner)) return res.status(403).json({ error: "Session is not owned by this browser" });

  const session = db.prepare("SELECT * FROM ai_chat_sessions WHERE session_id = ?").get(sessionId);
  if (!session) return res.status(404).json({ error: "Session not found" });

  const messages = db
    .prepare("SELECT sender, message, created_at FROM ai_chat_messages WHERE session_id = ? ORDER BY id ASC")
    .all(sessionId);
  const archived = await aiStorage.archiveSession({
    sessionId,
    persona: session.persona,
    platform: session.client_platform,
    owner,
    messages,
  });
  res.json({ success: true, session_id: sessionId, folderRoot: aiStorage.ROOT_FOLDER, archived });
}));

/**
 * GET /api/ai/drive/status
 * Returns Google Drive AI chat storage connection, root folder, and stats
 */
router.get("/drive/status", authRequired, async (_req, res) => {
  try {
    const stats = await getDriveStorageStats();
    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: "Failed to get Drive storage stats: " + err.message });
  }
});

/**
 * GET /api/ai/drive/records
 * Returns list of date/time based chat transcripts saved to Google Drive
 */
router.get("/drive/records", authRequired, (req, res) => {
  const { limit = 50, date } = req.query;
  const records = listDriveRecords(limit, date);
  res.json({
    total: records.length,
    records,
  });
});

/**
 * POST /api/ai/drive/sync-now
 * Manually forces immediate sync of a session or recent sessions to Google Drive
 */
router.post("/drive/sync-now", authRequired, async (req, res) => {
  const { session_id, persona = "Arjun", platform = "desktop" } = req.body || {};
  // Persona is used to build a filesystem path — never trust the raw value.
  const safePersonaName = (p) => (p === "Anaya" || p === "Arjun" ? p : "Arjun");
  const safePersona = safePersonaName(persona);
  if (session_id) {
    const result = await syncChatSessionToDrive(session_id, safePersona, platform);
    return res.json({ success: !!result, record: result });
  }

  const recentSessions = db.prepare(`
    SELECT DISTINCT session_id, persona, client_platform
    FROM ai_chat_sessions
    WHERE created_at > datetime('now', '-24 hours')
    ORDER BY id DESC LIMIT 20
  `).all();

  const results = [];
  for (const s of recentSessions) {
    const r = await syncChatSessionToDrive(s.session_id, safePersonaName(s.persona), s.client_platform);
    if (r) results.push(r);
  }

  res.json({ success: true, syncedCount: results.length, records: results });
});

/**
 * GET /api/ai/history/:sessionId
 * Retrieves chat history for a session owned by this browser.
 */
router.get("/history/:sessionId", (req, res) => {
  const owner = requestOwner(req);
  const sessionId = String(req.params.sessionId || "").slice(0, 200);
  if (!owner) return res.status(400).json({ error: "A valid owner key is required" });

  const session = db.prepare("SELECT * FROM ai_chat_sessions WHERE session_id = ?").get(sessionId);
  if (!session) return res.status(404).json({ error: "Session not found" });
  if (!sessionAllowed(sessionId, owner)) return res.status(403).json({ error: "Session is not owned by this browser" });

  const messages = db
    .prepare("SELECT sender, message, created_at FROM ai_chat_messages WHERE session_id = ? ORDER BY id ASC")
    .all(sessionId);
  res.json({ owner, session, messages });
});

/**
 * GET /api/ai/remote-url
 * Returns the active LLM server URL (local or Google Colab GPU tunnel) and status.
 */
router.get("/remote-url", async (_req, res) => {
  const status = await checkLlamaServerStatus();
  const groq = getGroqConfig();
  const gemini = getGeminiConfig();
  res.json({
    url: getLlamaServerUrl(),
    remote: isRemoteLlamaUrl(),
    online: status.online || gemini.enabled || groq.enabled,
    status: status.online ? status.status : (gemini.enabled ? "gemini-cloud" : (groq.enabled ? "groq-cloud" : status.status)),
    activeModel: status.online ? status.activeModel : (gemini.enabled ? gemini.model : (groq.enabled ? groq.model : status.activeModel)),
    gemini: { enabled: gemini.enabled, model: gemini.model, visionModel: gemini.visionModel },
    groq: { enabled: groq.enabled, model: groq.model, visionModel: groq.visionModel },
  });
});

/**
 * POST /api/ai/remote-url
 * Live-updates LLAMA_SERVER_URL (e.g., from Google Colab Cloudflare Tunnel)
 * without restarting the container or backend.
 * Authorized by local loopback OR x-colab-secret header (when LLAMA_REMOTE_SECRET is set).
 */
router.post("/remote-url", async (req, res) => {
  const secret = process.env.LLAMA_REMOTE_SECRET;
  const provided = req.headers["x-colab-secret"] || req.body?.secret;
  const isLocal = localAdmin.isLoopbackRequest ? localAdmin.isLoopbackRequest(req) : false;
  if (secret) {
    if (provided !== secret && !isLocal) {
      return res.status(401).json({ error: "Invalid x-colab-secret" });
    }
  } else if (!isLocal) {
    return res.status(403).json({ error: "Set LLAMA_REMOTE_SECRET env var to update remote-url from outside localhost." });
  }

  const rawUrl = String(req.body?.url || "").trim();
  if (!rawUrl) {
    return res.status(400).json({ error: "url is required (e.g. https://xxxx.trycloudflare.com/v1)" });
  }

  const updated = setLlamaServerUrl(rawUrl);
  const status = await checkLlamaServerStatus();
  res.json({
    success: true,
    url: updated,
    remote: isRemoteLlamaUrl(updated),
    online: status.online,
    status: status.status,
  });
});

module.exports = router;
