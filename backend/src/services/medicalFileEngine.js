/**
 * PashuSahay Medical File Reader & Decision Engine
 * ------------------------------------------------
 * Reads animal-medical attachments locally (no cloud API):
 *   - TXT / MD / CSV / TSV / JSON / XML / HTML / LOG / YAML
 *   - PNG / JPEG / WebP / GIF / BMP / TIFF (OCR + local vision model)
 *   - PDF (embedded text extraction; scanned PDFs fall back to OCR guidance)
 *   - DOCX (raw text), XLSX/XLSM (sheets/rows), PPTX/PPSX (slides/notes)
 *   - DICOM metadata, NIfTI/MHA volumes and generic binaries (string scan)
 *   - Audio/video/archives: format metadata only, with an explicit no-decoder note
 *
 * It produces a compact evidence block that is injected into the local GGUF
 * model prompt, plus a deterministic triage decision so the assistant still
 * behaves professionally if the model is slow or unavailable.
 */

const path = require("path");
const zlib = require("zlib");
const { PDFParse } = require("pdf-parse");
const dicomParser = require("dicom-parser");
const mammoth = require("mammoth");
const imageSizeModule = require("image-size");
const localVision = require("./localVisionEngine");
const localVlm = require("./localVlmEngine");

const imageSize = imageSizeModule.imageSize || imageSizeModule.default || imageSizeModule;

const ROOT_DIR = path.resolve(__dirname, "../../..");
const TESSDATA_PATH = process.env.TESSDATA_PATH || path.join(ROOT_DIR, "AI", "ocr-tessdata");
const MAX_FILES = Number(process.env.AI_MAX_FILES || 6);
const MAX_FILE_BYTES = Number(process.env.AI_MAX_FILE_BYTES || 12 * 1024 * 1024);
const MAX_TEXT_CHARS = 3000;

const TEXT_EXT = new Set([
  "txt", "text", "md", "markdown", "csv", "tsv", "json", "jsonl", "xml",
  "html", "htm", "log", "yaml", "yml", "ini", "sql", "vcf", "ics"
]);
const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "webp", "gif", "bmp", "tif", "tiff"]);
const DOC_EXT = new Set(["docx"]);
const SPREADSHEET_EXT = new Set(["xlsx", "xlsm"]);
const PRESENTATION_EXT = new Set(["pptx", "ppsx"]);
const AUDIO_EXT = new Set(["mp3", "wav", "m4a", "aac", "ogg", "oga", "flac", "wma", "opus", "amr"]);
const VIDEO_EXT = new Set(["mp4", "mov", "avi", "mkv", "webm", "m4v", "3gp", "mpeg", "mpg", "wmv", "flv"]);
const ARCHIVE_EXT = new Set(["zip", "rar", "7z", "tar", "gz", "bz2", "xz"]);
const DICOM_EXT = new Set(["dcm", "dicom"]);
const VOLUME_EXT = new Set(["nii", "mha", "mhd", "nrrd"]);

const MIME_EXT = {
  "text/plain": "txt",
  "text/markdown": "md",
  "text/csv": "csv",
  "application/json": "json",
  "application/xml": "xml",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-excel.sheet.macroenabled.12": "xlsm",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.openxmlformats-officedocument.presentationml.slideshow": "ppsx",
  "application/dicom": "dcm",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/bmp": "bmp",
  "image/tiff": "tiff",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/mp4": "m4a",
  "audio/ogg": "ogg",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/x-msvideo": "avi",
  "video/webm": "webm",
  "application/zip": "zip",
  "application/x-7z-compressed": "7z",
  "application/gzip": "gz"
};

const SPECIES_RULES = [
  ["Canine / Dog", /\b(dog|dogs|canine|puppy|puppies|bitch|shwan|kutta|kukur|cachorro)\b/i],
  ["Feline / Cat", /\b(cat|cats|feline|kitten|kittens|tom cat|billi|billai|gato)\b/i],
  ["Bovine / Cattle", /\b(cow|cows|bovine|calf|calves|bull|ox|cattle|gai|gaay|moo|vaca)\b/i],
  ["Buffalo", /\b(buffalo|buffaloes|bison|bhains|mhora)\b/i],
  ["Caprine / Goat", /\b(goat|goats|caprine|kid|kids|bakra|chhagal|chheli|cabra)\b/i],
  ["Ovine / Sheep", /\b(sheep|ovine|lamb|ram|bhed|bhera|oveja)\b/i],
  ["Swine / Pig", /\b(pig|pigs|swine|piglet|boar|suar|shukar|cerdo)\b/i],
  ["Equine / Horse", /\b(horse|equine|foal|colt|mare|ghora|ghoda|caballo)\b/i],
  ["Avian / Poultry", /\b(bird|birds|avian|poultry|chicken|hen|duck|pigeon|parrot|murgi|pakhi|ave)\b/i],
  ["Rabbit", /\b(rabbit|bunny|lagomorph|khargosh|conejo)\b/i]
];

const RED_FLAGS = [
  { key: "severe_bleeding", label: "Active / severe bleeding", re: /\b(spurt|spurting|pumping|gushing|profuse|arterial|uncontrolled bleed|active bleed|active bleeding|bleeding wound|heavy bleeding|blood loss)\b/i, urgency: "Priority I (Rescue Now)", route: "emergency_rescue", persona: "Arjun" },
  { key: "breathing_distress", label: "Breathing difficulty", re: /\b(dyspnea|difficulty breathing|breathless|gasping|open-mouth breathing|choking|blue gums|cyanosis)\b/i, urgency: "Priority I (Rescue Now)", route: "emergency_rescue", persona: "Arjun" },
  { key: "neurological", label: "Seizure / collapse", re: /\b(seizure|convulsion|collapse|unconscious|comatose|fits|paralysis)\b/i, urgency: "Priority I (Rescue Now)", route: "emergency_rescue", persona: "Arjun" },
  { key: "poisoning", label: "Suspected poisoning", re: /\b(poison|toxic|insecticide|pesticide|rat killer|rodenticide|snake bite|snakebite|ingested)\b/i, urgency: "Priority I (Rescue Now)", route: "emergency_rescue", persona: "Arjun" },
  { key: "bloat", label: "Acute bloat / distension", re: /\b(bloat|tympan|distended abdomen|swollen belly|gastric dilatation|gdv)\b/i, urgency: "Priority I (Rescue Now)", route: "emergency_rescue", persona: "Arjun" },
  { key: "dystocia", label: "Difficulty giving birth", re: /\b(dystocia|difficult birth|stuck in labour|labor|calving|kidding|farrowing)\b/i, urgency: "Priority I (Rescue Now)", route: "emergency_rescue", persona: "Arjun" },
  { key: "trauma", label: "Major trauma / road accident", re: /\b(hit by (a )?vehicle|road accident|road traffic|fall from height|fracture|open fracture|amputat|crush injur)\b/i, urgency: "Priority I (Rescue Now)", route: "emergency_rescue", persona: "Arjun" },
  { key: "rabies_suspect", label: "Suspected rabies exposure", re: /\b(rabies|hydrophobia|bit someone|bit a person|aggressive|foaming at mouth)\b/i, urgency: "Priority I (Rescue Now)", route: "emergency_rescue", persona: "Arjun" }
];

const CLINICAL_SIGNALS = [
  { label: "Wound / laceration", re: /\b(wound|laceration|cut|incision|gash|sutured|suture|debridement)\b/i },
  { label: "Vomiting / diarrhoea", re: /\b(vomit|vomiting|diarrhoea|diarrhea|loose motion|scour)\b/i },
  { label: "Fever / infection", re: /\b(fever|pyrexia|temperature|infection|sepsis|abscess)\b/i },
  { label: "Lameness / orthopaedic", re: /\b(lameness|limping|fracture|joint swelling|osteoarthritis|hip dysplasia)\b/i },
  { label: "Skin / parasitic", re: /\b(skin lesion|rash|mange|tick|flea|itching|pruritus|ringworm)\b/i },
  { label: "Eye / ear discharge", re: /\b(ocular|eye discharge|conjunctivitis|ear discharge|otitis)\b/i },
  { label: "Mastitis / udder", re: /\b(mastitis|udder|milk fever|teat)\b/i },
  { label: "Lab report attached", re: /\b(lab report|blood report|cbc|biochemistry|haemogram|hemogram|pcv|hb\b|wbc|tlc|creatinine|bun|alt\b|ast\b)\b/i },
  { label: "Imaging attached", re: /\b(x-?ray|radiograph|radiology|ultrasound|sonography|ct scan|mri|dicom)\b/i },
  { label: "Medication mentioned", re: /\b(tablet|capsule|injection|dose|mg\/kg|antibiotic|vaccine|dewormer|ivermectin|meloxicam)\b/i }
];

function sanitizeText(value) {
  return String(value == null ? "" : value)
    .replace(/\u0000/g, " ")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function clip(value, max = MAX_TEXT_CHARS) {
  const text = sanitizeText(value);
  return text.length <= max ? text : `${text.slice(0, max)}\n…[truncated]`;
}

const OCR_MEDICAL_HINT = /\b(?:mg|ml|kg|mmhg|bpm|fever|wound|laceration|abscess|dog|cat|cow|goat|sheep|buffalo|horse|poultry|bird|animal|vet|veterinary|rx|tablet|capsule|injection|hb|pcv|wbc|rbc|tlc|creatinine|bun|alt|ast|glucose|temperature|pulse|heart|resp|species|patient|owner|date|report|blood|urine|swelling|pain|infection)\b/i;

/**
 * A photo of an animal produces noise from Tesseract. Keep only lines that
 * look like real words/measurements, and require a minimum confidence so a
 * dog photo does not inject garbage into the report or the GGUF prompt.
 */
function cleanOcrText(raw, confidence) {
  const text = sanitizeText(raw || "");
  if (!text) return { text: "", usable: false, reason: "no text detected" };

  const kept = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const words = trimmed.split(/\s+/);
    const validWords = words.filter(
      (w) => /^[A-Za-z][A-Za-z'’\-]{2,}$/.test(w) || /^\d{1,4}(?:[.,]\d+)?(?:%|mg|ml|kg|mmhg|bpm|°[cf])?$/i.test(w)
    );
    const alnum = (trimmed.match(/[A-Za-z0-9]/g) || []).length;
    const symbols = (trimmed.match(/[^A-Za-z0-9\s.,;:()\[\]\-\/%°'’"]/g) || []).length;
    const ratio = alnum / Math.max(1, trimmed.length);
    const looksReal = validWords.length >= 2 && ratio >= 0.5 && symbols <= Math.max(3, alnum * 0.25);
    const medical = OCR_MEDICAL_HINT.test(trimmed) && validWords.length >= 1 && ratio >= 0.4;
    if (looksReal || medical) kept.push(trimmed);
  }

  const cleaned = kept.join("\n").trim();
  const validWordCount = (cleaned.match(/[A-Za-z][A-Za-z'’\-]{2,}/g) || []).length;
  const conf = typeof confidence === "number" ? confidence : null;
  const usable = cleaned.length >= 12 && validWordCount >= 3 && (conf == null || conf >= 45);
  return {
    text: usable ? cleaned : "",
    usable,
    validWordCount,
    reason: usable ? null : conf != null && conf < 45 ? "low OCR confidence" : "no readable text"
  };
}

function safeName(name) {
  return path.basename(String(name || "uploaded_file")).replace(/[^\w.\- ()[\]]+/g, "_").slice(0, 120) || "uploaded_file";
}

function extensionOf(name, mime) {
  const ext = path.extname(String(name || "")).replace(/^\./, "").toLowerCase();
  return ext || MIME_EXT[String(mime || "").toLowerCase()] || "bin";
}

function categoryOf(ext, mime) {
  if (TEXT_EXT.has(ext)) return "text";
  if (IMAGE_EXT.has(ext)) return "image";
  if (ext === "pdf") return "pdf";
  if (DOC_EXT.has(ext)) return "docx";
  if (SPREADSHEET_EXT.has(ext)) return "spreadsheet";
  if (PRESENTATION_EXT.has(ext)) return "presentation";
  if (DICOM_EXT.has(ext)) return "dicom";
  if (VOLUME_EXT.has(ext)) return "medical-volume";
  if (AUDIO_EXT.has(ext)) return "audio";
  if (VIDEO_EXT.has(ext)) return "video";
  if (ARCHIVE_EXT.has(ext)) return "archive";
  if (String(mime || "").startsWith("image/")) return "image";
  if (String(mime || "").startsWith("audio/")) return "audio";
  if (String(mime || "").startsWith("video/")) return "video";
  if (String(mime || "").startsWith("text/")) return "text";
  return "binary";
}

function decodeAttachment(input) {
  if (!input || typeof input !== "object") return null;
  const name = safeName(input.name || input.filename || "uploaded_file");
  const mime = String(input.type || input.mime || "").slice(0, 120);
  const raw = typeof input.dataUrl === "string" ? input.dataUrl : "";
  const match = raw.match(/^data:([^;,]*)?(;[^,]*)?,(.*)$/s);
  if (!match) return null;

  let buffer;
  try {
    buffer = Buffer.from(match[3], "base64");
  } catch (_) {
    return null;
  }
  if (!buffer.length || buffer.length > MAX_FILE_BYTES) return null;

  const ext = extensionOf(name, mime || match[1]);
  return {
    name,
    mime: mime || match[1] || "application/octet-stream",
    size: buffer.length,
    ext,
    category: categoryOf(ext, mime || match[1]),
    buffer
  };
}

function ocrLanguageFor(corpus) {
  if (/[\u0900-\u097F]/.test(corpus)) return "eng+hin";
  if (/[\u0980-\u09FF]/.test(corpus)) return "eng+ben";
  return "eng";
}

// Tesseract worker startup is expensive. Keep one warm worker per language and
// queue recognition calls so concurrent image uploads do not race the worker.
const ocrWorkers = new Map();
const ocrQueues = new Map();

async function getOcrWorker(langs) {
  if (!ocrWorkers.has(langs)) {
    const { createWorker } = require("tesseract.js");
    const created = createWorker(langs, 1, {
      langPath: TESSDATA_PATH,
      logger: () => {}
    });
    ocrWorkers.set(langs, created);
    created.catch(() => ocrWorkers.delete(langs));
  }
  return ocrWorkers.get(langs);
}

function queueOcr(langs, task) {
  const previous = ocrQueues.get(langs) || Promise.resolve();
  const next = previous.then(task, task);
  ocrQueues.set(langs, next.catch(() => {}));
  return next;
}

async function ocrImage(buffer, langs) {
  try {
    const result = await queueOcr(langs, async () => {
      const worker = await getOcrWorker(langs);
      return worker.recognize(buffer);
    });
    return {
      text: sanitizeText(result?.data?.text || ""),
      confidence: result?.data?.confidence == null ? null : Math.round(result.data.confidence)
    };
  } catch (err) {
    ocrWorkers.delete(langs);
    console.warn("[medicalFiles] OCR unavailable:", err.message);
    return { text: "", confidence: null, error: err.message };
  }
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(Math.max(1, limit), items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

async function extractPdf(buffer) {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    const raw = String(result?.text || "");
    return {
      text: sanitizeText(raw),
      pages: result?.pages?.length || result?.total_pages || result?.numpages || null
    };
  } finally {
    try { await parser.destroy(); } catch (_) {}
  }
}

function extractDicom(buffer) {
  const dataSet = dicomParser.parseDicom(buffer);
  const read = (tag) => {
    try {
      const value = dataSet.string(tag);
      return value ? sanitizeText(value) : "";
    } catch (_) {
      return "";
    }
  };
  const fields = {
    modality: read("x00080060"),
    studyDescription: read("x00081030"),
    seriesDescription: read("x0008103e"),
    studyDate: read("x00080020"),
    bodyPart: read("x00180015"),
    patientName: read("x00100010"),
    patientId: read("x00100020"),
    manufacturer: read("x00080070")
  };
  const text = Object.values(fields).filter(Boolean).join("\n");
  return { text, fields };
}

function extractStrings(buffer) {
  const latin = buffer.toString("latin1");
  const strings = latin.match(/[\x20-\x7E]{6,}/g) || [];
  return strings.slice(0, 120).join(" ");
}

function decodeXml(value) {
  return String(value == null ? "" : value)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

const ZIP_MAX_ENTRIES = 240;
const ZIP_MAX_ENTRY_BYTES = 2 * 1024 * 1024;
const ZIP_MAX_TOTAL_BYTES = 8 * 1024 * 1024;

/** Minimal read-only OOXML/ZIP reader. Nothing is written or extracted to disk. */
function readZipEntries(buffer) {
  const entries = new Map();
  const floor = Math.max(0, buffer.length - 66000);
  let eocd = -1;
  for (let i = buffer.length - 22; i >= floor; i -= 1) {
    if (buffer[i] === 0x50 && buffer[i + 1] === 0x4b && buffer[i + 2] === 0x05 && buffer[i + 3] === 0x06) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a valid ZIP container");

  const count = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  let total = 0;
  for (let i = 0; i < count && entries.size < ZIP_MAX_ENTRIES; i += 1) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const next = offset + 46 + nameLength + extraLength + commentLength;
    if (next > buffer.length) break;
    const name = buffer.toString("utf8", offset + 46, offset + 46 + nameLength).replace(/\\/g, "/");
    offset = next;

    if (!name || name.endsWith("/") || uncompressedSize > ZIP_MAX_ENTRY_BYTES || total + uncompressedSize > ZIP_MAX_TOTAL_BYTES) continue;
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) continue;
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buffer.length) continue;

    const packed = buffer.subarray(dataStart, dataEnd);
    let unpacked;
    try {
      if (method === 0) unpacked = packed;
      else if (method === 8) unpacked = zlib.inflateRawSync(packed, { maxOutputLength: ZIP_MAX_ENTRY_BYTES });
      else continue;
    } catch (_) {
      continue;
    }
    total += unpacked.length;
    entries.set(name, unpacked.toString("utf8"));
  }
  return entries;
}

function extractXlsx(buffer) {
  const entries = readZipEntries(buffer);
  const shared = [];
  const sharedXml = entries.get("xl/sharedStrings.xml");
  if (sharedXml) {
    const siRe = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g;
    let si;
    while ((si = siRe.exec(sharedXml)) && shared.length < 5000) {
      const parts = [];
      const tRe = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
      let t;
      while ((t = tRe.exec(si[1]))) parts.push(decodeXml(t[1]));
      shared.push(sanitizeText(parts.join("")));
    }
  }

  const sheetNames = [];
  const workbookXml = entries.get("xl/workbook.xml");
  if (workbookXml) {
    const nameRe = /<sheet(?:\s[^>]*)?\bname="([^"]*)"/g;
    let name;
    while ((name = nameRe.exec(workbookXml)) && sheetNames.length < 200) sheetNames.push(decodeXml(name[1]));
  }

  const sheets = [];
  for (const [entryName, xml] of entries) {
    const match = entryName.match(/^xl\/worksheets\/sheet(\d+)\.xml$/i);
    if (!match) continue;
    const index = Number(match[1]) || sheets.length + 1;
    const rows = [];
    const rowRe = /<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g;
    let row;
    while ((row = rowRe.exec(xml)) && rows.length < 160) {
      const cells = [];
      const cellRe = /<c(?:\s([^>]*)?)?>([\s\S]*?)<\/c>/g;
      let cell;
      while ((cell = cellRe.exec(row[1])) && cells.length < 40) {
        const attrs = cell[1] || "";
        const body = cell[2] || "";
        const type = (attrs.match(/\bt="([^"]+)"/) || [])[1] || "";
        const raw = (body.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/) || [])[1] || "";
        let value = "";
        if (type === "inlineStr") {
          const parts = [];
          const tRe = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
          let t;
          while ((t = tRe.exec(body))) parts.push(decodeXml(t[1]));
          value = parts.join("");
        } else if (type === "s") {
          value = shared[Number(raw)] || "";
        } else if (type === "str" || type === "e") {
          value = decodeXml(raw);
        } else {
          value = decodeXml(raw);
        }
        value = sanitizeText(value).replace(/\t/g, " ").slice(0, 120);
        if (value) cells.push(value);
      }
      if (cells.length) rows.push(cells.join(" | "));
    }
    sheets.push({ index, name: sheetNames[index - 1] || `Sheet ${index}`, rows });
  }
  sheets.sort((a, b) => a.index - b.index);
  const text = sheets
    .map((sheet) => `Sheet: ${sheet.name}\n${sheet.rows.join("\n")}`)
    .join("\n\n");
  return { text: clip(text), sheets: sheets.length, rows: sheets.reduce((sum, sheet) => sum + sheet.rows.length, 0) };
}

function extractPptx(buffer) {
  const entries = readZipEntries(buffer);
  const slides = [];
  const notes = [];
  for (const [entryName, xml] of entries) {
    const slide = entryName.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
    const note = entryName.match(/^ppt\/notesSlides\/notesSlide(\d+)\.xml$/i);
    const paragraphs = xml
      .split(/<\/a:p>/g)
      .map((part) => {
        const runs = [];
        const tRe = /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g;
        let t;
        while ((t = tRe.exec(part))) runs.push(decodeXml(t[1]));
        return sanitizeText(runs.join(""));
      })
      .filter(Boolean)
      .slice(0, 80);
    if (!paragraphs.length) continue;
    if (slide) slides.push({ index: Number(slide[1]), text: paragraphs.join("\n") });
    else if (note) notes.push({ index: Number(note[1]), text: paragraphs.join("\n") });
  }
  slides.sort((a, b) => a.index - b.index);
  notes.sort((a, b) => a.index - b.index);
  const text = [
    ...slides.map((slide) => `Slide ${slide.index}: ${slide.text}`),
    ...notes.map((note) => `Notes ${note.index}: ${note.text}`)
  ].join("\n\n");
  return { text: clip(text), slides: slides.length, notes: notes.length };
}

async function extractOne(file, { ocrLang, question = "", persona = "Anaya" } = {}) {
  const base = {
    name: file.name,
    ext: file.ext,
    mime: file.mime,
    category: file.category,
    size: file.size,
    text: "",
    meta: {}
  };

  try {
    if (file.category === "text") {
      base.text = clip(file.buffer.toString("utf8"));
      base.meta.encoding = "utf-8";
    } else if (file.category === "pdf") {
      const pdf = await extractPdf(file.buffer);
      base.text = clip(pdf.text);
      base.meta.pages = pdf.pages;
      base.meta.scannedHint = !pdf.text.trim();
    } else if (file.category === "docx") {
      const doc = await mammoth.extractRawText({ buffer: file.buffer });
      base.text = clip(doc.value || "");
    } else if (file.category === "spreadsheet") {
      const sheet = extractXlsx(file.buffer);
      base.text = clip(sheet.text);
      base.meta.sheets = sheet.sheets;
      base.meta.rows = sheet.rows;
    } else if (file.category === "presentation") {
      const deck = extractPptx(file.buffer);
      base.text = clip(deck.text);
      base.meta.slides = deck.slides;
      base.meta.notes = deck.notes;
    } else if (file.category === "dicom") {
      const dicom = extractDicom(file.buffer);
      base.text = clip(dicom.text);
      base.meta.dicom = dicom.fields;
    } else if (file.category === "image") {
      try {
        const dimensions = imageSize(file.buffer);
        base.meta.dimensions = `${dimensions.width}x${dimensions.height}`;
        base.meta.imageType = dimensions.type;
      } catch (_) {}
      const [ocrBuffer, vision] = await Promise.all([
        localVision.preprocessForOcr(file.buffer),
        localVision.analyzeImageLocal(file.buffer)
      ]);
      // A clear animal photo (wound/injury photo) has no useful text. Skip the
      // expensive OCR pass when the local vision model is confident about the
      // species; document photos still go through full OCR.
      const strongAnimal = vision.available && vision.speciesHint && (vision.top5?.[0]?.confidence ?? 0) >= 0.45;
      const ocr = strongAnimal
        ? { text: "", confidence: null, skipped: true }
        : await ocrImage(ocrBuffer, ocrLang);
      const ocrClean = cleanOcrText(ocr.text, ocr.confidence);
      base.text = ocrClean.usable ? clip(ocrClean.text) : "";
      base.meta.ocrConfidence = ocr.confidence;
      base.meta.ocrUsable = ocrClean.usable;
      base.meta.ocrSkipped = !!ocr.skipped;
      base.meta.ocrPreprocessed = ocrBuffer !== file.buffer;
      if (ocr.error) base.meta.ocrError = "OCR unavailable";
      else if (!ocrClean.usable && !ocr.skipped) base.meta.ocrNote = ocrClean.reason;

      base.meta.vision = vision.available
        ? {
            available: true,
            model: vision.model,
            top: vision.top5.slice(0, 3),
            speciesHint: vision.speciesHint
          }
        : { available: false, model: vision.model, reason: vision.reason };

      // When OCR does not look like a document page, this is almost certainly
      // a photo rather than a scan. Run the local vision-language model so the
      // photo is actually interpreted (offline, no cloud call). A real document
      // scan (high-confidence, long OCR text) skips vision to stay fast.
      const looksLikeDocument = ocrClean.usable
        && Number(ocr.confidence || 0) >= 65
        && ocrClean.text.length >= 80;
      if (!looksLikeDocument && localVlm.installed()) {
        const vlm = await localVlm.analyzeImage({
          buffer: file.buffer,
          mime: file.mime || "image/jpeg",
          question,
          persona
        });
        base.meta.vlm = vlm.available
          ? {
              available: true,
              model: vlm.model,
              description: vlm.description,
              durationMs: vlm.durationMs
            }
          : { available: false, model: vlm.model || "qwen2.5-vl-3b-instruct-q4_k_m", reason: vlm.reason };
      } else if (!localVlm.installed()) {
        base.meta.vlm = { available: false, model: "qwen2.5-vl-3b-instruct-q4_k_m", reason: localVlm.status().reason };
      } else {
        base.meta.vlm = { available: false, model: "qwen2.5-vl-3b-instruct-q4_k_m", reason: "Readable document text found; vision model not needed" };
      }
    } else if (file.category === "audio" || file.category === "video") {
      base.meta.formatLimit = `No local ${file.category} decoder is enabled; only file type and size were read. Replay it and describe what is heard or shown.`;
    } else if (file.category === "archive") {
      base.meta.formatLimit = "Only archive metadata was read; compressed contents were not opened.";
    } else {
      base.text = clip(extractStrings(file.buffer));
      base.meta.binaryStringScan = true;
      base.meta.formatLimit = "Only printable strings were scanned; file content was not interpreted.";
    }
  } catch (err) {
    base.meta.extractionError = err.message;
  }

  base.text = sanitizeText(base.text);
  return base;
}

function detectSpecies(corpus) {
  for (const [label, re] of SPECIES_RULES) {
    if (re.test(corpus)) return label;
  }
  return "Not specified";
}

function detectFindings(corpus) {
  const redFlags = RED_FLAGS.filter((rule) => rule.re.test(corpus)).map(({ key, label, urgency, route, persona }) => ({ key, label, urgency, route, persona }));
  const signals = CLINICAL_SIGNALS.filter((rule) => rule.re.test(corpus)).map((rule) => rule.label);

  const vitals = [];
  const vitalRules = [
    ["Temperature", /temp(?:erature)?\s*[:=]?\s*(\d{2,3}(?:\.\d+)?\s*(?:°?\s*[cf]|degree))/gi],
    ["Pulse / HR", /(?:pulse|heart rate|hr)\s*[:=]?\s*(\d{2,3}\s*(?:\/min|bpm)?)/gi],
    ["Respiration", /(?:resp(?:iration)?|rr)\s*[:=]?\s*(\d{1,3}\s*(?:\/min)?)/gi],
    ["CRT", /\bcrt\s*[:=]?\s*(\d(?:\.\d)?\s*(?:sec|s)?)/gi]
  ];
  for (const [label, re] of vitalRules) {
    let m;
    while ((m = re.exec(corpus)) && vitals.length < 8) {
      vitals.push(`${label}: ${m[1]}`);
    }
  }

  const labs = [];
  const labRe = /\b(hb|haemoglobin|hemoglobin|pcv|wbc|tlc|rbc|glucose|creatinine|bun|alt|ast|total protein|albumin|calcium|potassium)\b\s*[:=]?\s*([0-9]+(?:\.[0-9]+)?)\s*([a-z%\/µ]+)?/gi;
  let labMatch;
  while ((labMatch = labRe.exec(corpus)) && labs.length < 12) {
    labs.push(`${labMatch[1].toUpperCase()} ${labMatch[2]}${labMatch[3] ? " " + labMatch[3] : ""}`);
  }

  const decision = redFlags.length
    ? {
        urgency: redFlags[0].urgency,
        route: "emergency_rescue",
        suggestedPersona: "Arjun",
        reason: redFlags.map((r) => r.label).join(", ")
      }
    : signals.length || labs.length
      ? {
          urgency: "Priority II (Veterinary Review)",
          route: "clinical_consult",
          suggestedPersona: "Anaya",
          reason: signals.length ? signals.join(", ") : "Laboratory values detected"
        }
      : {
          urgency: "Priority III (Record Review)",
          route: "record_review",
          suggestedPersona: "Anaya",
          reason: "No emergency red flags detected in readable evidence"
        };

  return { redFlags, signals, vitals, labs, decision };
}

function isPhotoOnlyWithoutVision(extracts) {
  return extracts.length > 0
    && extracts.every((f) => f.category === "image")
    && !extracts.some((f) => f.text)
    && !extracts.some((f) => f.meta.vision && f.meta.vision.available)
    && !extracts.some((f) => f.meta.vlm && f.meta.vlm.available);
}

function buildReport({ extracts, species, findings, question, persona = "Anaya", skipped = [] }) {
  const files = extracts
    .map((f) => `- ${f.name} (${f.ext.toUpperCase()}, ${(f.size / 1024).toFixed(1)} KB)${f.meta.dimensions ? ` — ${f.meta.dimensions}` : ""}`)
    .join("\n");
  const degradedPhoto = isPhotoOnlyWithoutVision(extracts);
  const vlmNotes = extracts
    .filter((f) => f.meta.vlm && f.meta.vlm.available)
    .map((f) => `- ${f.name} (${f.meta.vlm.model}):\n${clip(f.meta.vlm.description, 1400)}`)
    .join("\n\n");
  const visual = extracts
    .filter((f) => f.meta.vision && f.meta.vision.available)
    .map((f) => `- ${f.name}: ${f.meta.vision.top.map((x) => `${x.label} ${Math.round(x.confidence * 100)}%`).join(", ")}${f.meta.vision.speciesHint ? ` — species hint: ${f.meta.vision.speciesHint}` : ""}`)
    .join("\n") || "• No local ONNX image classifier result for this file set";
  const readable = extracts.filter((f) => f.text).map((f) => `**${f.name}**\n${clip(f.text, 900)}`).join("\n\n") || "No machine-readable text found in the uploaded files.";
  const formatLimits = extracts
    .filter((f) => f.meta.formatLimit)
    .map((f) => `- ${f.name}: ${f.meta.formatLimit}`)
    .join("\n");
  const flags = findings.redFlags.length ? findings.redFlags.map((f) => `• ${f.label}`).join("\n") : "• No immediate red flag detected in readable evidence";
  const signals = findings.signals.length ? findings.signals.map((s) => `• ${s}`).join("\n") : "• No specific clinical signal detected";
  const vitals = findings.vitals.length ? findings.vitals.map((v) => `• ${v}`).join("\n") : "• Not provided";
  const labs = findings.labs.length ? findings.labs.map((v) => `• ${v}`).join("\n") : "• Not provided";

  const action = findings.decision.route === "emergency_rescue"
    ? "Call 1962 immediately, keep the animal calm, control bleeding with direct sterile pressure, do not give human medicines, and transport to the nearest veterinary facility."
    : findings.decision.route === "clinical_consult"
      ? "Arrange a veterinary examination. Carry this report, the original files, and any laboratory/imaging records. Do not start prescription medicines without veterinary direction."
      : "Record the case details and monitor appetite, water intake, stool, temperature and behaviour. Escalate immediately if red flags appear.";

  return [
    `**PashuSahay Local File Analysis**`,
    `Question: ${question ? clip(question, 240) : "Please review the attached animal medical file(s)."}`,
    `Species: ${species}`,
    `Urgency: ${findings.decision.urgency}`,
    `Suggested route: ${findings.decision.route}${findings.decision.route === "emergency_rescue" ? " (call 1962)" : " (veterinary verification recommended)"}`,
    "",
    `**Files read locally**\n${files}`,
    "",
    ...(degradedPhoto
      ? [
          "**Analysis limit**",
          "No local vision model is installed on this device, so I cannot interpret the animal, wound or surroundings shown in the photo. OCR found no readable text. Tell me the species, age and what the photo shows. For severe bleeding, breathing difficulty, collapse, road trauma or suspected poisoning, call 1962 now.",
          "",
        ]
      : []),
    ...(formatLimits
      ? [
          "**Format limits**",
          formatLimits,
          "",
        ]
      : []),
    ...(skipped.length
      ? [
          "**Skipped files (not analysed)**",
          skipped.map((s) => `- ${s}`).join("\n"),
          "",
        ]
      : []),
    ...(vlmNotes
      ? [
          "**Photo analysis (local vision model)**",
          vlmNotes,
          "",
        ]
      : []),
    `**Visual classifier (local ONNX)**\n${visual}`,
    "",
    `**Red flags**\n${flags}`,
    "",
    `**Clinical signals**\n${signals}`,
    "",
    `**Vitals detected**\n${vitals}`,
    "",
    `**Lab values detected**\n${labs}`,
    "",
    `**Readable evidence**\n${readable}`,
    "",
    `**Recommended action**\n${action}`,
    "",
    `**Safety guard**\nAnimal health only. Human medicines are never recommended for animals. This is preliminary AI assistance and must be verified by a licensed BVSc veterinarian.`
  ].join("\n");
}

function buildPromptContext({ extracts, species, findings, skipped = [] }) {
  const evidence = extracts.filter((f) => f.text).map((f) => `${f.name}: ${f.text}`).join(" | ") || "No machine-readable text was found; rely on user-described symptoms and filename signals.";
  const visual = extracts
    .filter((f) => f.meta.vision && f.meta.vision.available)
    .map((f) => `${f.name}: ${f.meta.vision.top.map((x) => `${x.label} ${Math.round(x.confidence * 100)}%`).join(", ")}${f.meta.vision.speciesHint ? ` [${f.meta.vision.speciesHint}]` : ""}`)
    .join(" | ") || "none";
  const vlm = extracts
    .filter((f) => f.meta.vlm && f.meta.vlm.available)
    .map((f) => `${f.name}: ${clip(f.meta.vlm.description, 1200)}`)
    .join(" | ") || "none";
  const hasVlm = vlm !== "none";
  const degradedPhoto = isPhotoOnlyWithoutVision(extracts);
  const formatLimits = extracts
    .filter((f) => f.meta.formatLimit)
    .map((f) => `${f.name}: ${f.meta.formatLimit}`)
    .join(" | ");
  return [
    `LOCAL PATIENT FILE EVIDENCE (read by PashuSahay file engine):`,
    `Files: ${extracts.map((f) => `${f.name} [${f.category}]`).join(", ")}`,
    `Visual classifier: ${visual}.`,
    `FORMAT LIMITS (never infer content from an undecoded file): ${clip(formatLimits || "none", 900)}`,
    `SKIPPED FILES (acknowledge these in the answer; do not claim they were read): ${clip(skipped.join(" | ") || "none", 900)}`,
    ...(hasVlm
      ? [
          `PHOTO CONTENT ANALYSED LOCALLY BY THE VISION MODEL (this is real evidence, not a guess):`,
          vlm,
          `Answer the user's question using these visible findings. If a finding is not visible in the description, say it is not visible instead of inventing it.`
        ]
      : []),
    ...(degradedPhoto
      ? [`IMAGE LIMIT: Only file metadata was read. Do not claim to see or diagnose the animal/photo. Ask the user for species, age and visible signs.`]
      : []),
    `Species: ${species}. Urgency: ${findings.decision.urgency}. Route: ${findings.decision.route}.`,
    `Red flags: ${findings.redFlags.map((f) => f.label).join(", ") || "none detected"}.`,
    `Signals: ${findings.signals.join(", ") || "none detected"}.`,
    `Vitals/labs: ${[...findings.vitals, ...findings.labs].join("; ") || "not provided"}.`,
    `Evidence: ${clip(evidence, 2200)}`,
    `Use this evidence in your animal-medical answer. Never advise human medicines. Recommend veterinary verification.`
  ].join("\n").slice(0, 4200);
}

async function analyzeMedicalFiles({ files = [], question = "", species = "", persona = "Anaya", sessionId = null, platform = "desktop" } = {}) {
  // Track every file we cannot read so the assistant can explicitly acknowledge
  // it instead of answering as if the whole attachment set was analysed.
  const supplied = Array.isArray(files) ? files : [];
  const skipped = [];
  const decoded = [];
  supplied.forEach((input, index) => {
    const name = safeName(input && (input.name || input.filename) || `attachment_${index + 1}`);
    if (index >= MAX_FILES) {
      skipped.push(`${name}: beyond the first ${MAX_FILES} files - skipped`);
      return;
    }
    const item = decodeAttachment(input);
    if (!item) {
      skipped.push(`${name}: empty, malformed or above the ${Math.round(MAX_FILE_BYTES / (1024 * 1024))} MB limit - skipped`);
      return;
    }
    decoded.push(item);
  });

  if (!decoded.length) {
    return {
      success: false,
      error: "No readable attachment was provided. Supported: TXT, CSV, JSON, XML, images, PDF, DOCX, XLSX, PPTX, DICOM and medical volumes. Audio/video/archives are accepted for metadata only.",
      skipped_files: skipped,
    };
  }

  const ocrLang = ocrLanguageFor([question, species, ...decoded.map((f) => f.name)].join(" "));
  // Extract independent files in parallel. OCR itself is queued per language,
  // while vision inference, PDF/DOCX parsing and text reads run concurrently.
  const concurrency = Math.max(1, Math.min(8, Number(process.env.AI_FILE_CONCURRENCY || 5)));
  const extracts = await mapLimit(decoded, concurrency, (file) => extractOne(file, { ocrLang, question, persona }));
  const degradedPhoto = isPhotoOnlyWithoutVision(extracts);
  const vlmUsed = extracts.some((f) => f.meta.vlm && f.meta.vlm.available);
  const vlmInstalled = localVlm.installed();
  const vlmFailure = extracts
    .map((f) => f.meta.vlm)
    .find((v) => v && !v.available && v.reason);
  const contentRead = extracts.some(
    (f) => f.text || (f.meta.vlm && f.meta.vlm.available) || (f.meta.vision && f.meta.vision.available)
  );
  const unreadableOnly = extracts.length > 0 && !contentRead;

  const corpus = [
    question,
    species,
    ...extracts.map((f) => `${f.name} ${f.text} ${f.meta.vlm?.description || ""}`)
  ].join("\n");
  const detectedSpecies = detectSpecies(corpus);
  const findings = detectFindings(corpus);
  const finalSpecies = species ? sanitizeText(species).slice(0, 80) : detectedSpecies;
  const analysisUid = `MED-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const report = buildReport({ extracts, species: finalSpecies, findings, question, persona, skipped });
  const promptContext = buildPromptContext({ extracts, species: finalSpecies, findings, skipped });

  return {
    success: true,
    analysis_uid: analysisUid,
    session_id: sessionId,
    persona,
    platform,
    species: finalSpecies,
    files: extracts.map(({ buffer, ...meta }) => meta),
    skipped_files: skipped,
    red_flags: findings.redFlags,
    signals: findings.signals,
    vitals: findings.vitals,
    lab_values: findings.labs,
    decision: findings.decision,
    report,
    degradedPhoto,
    vlmUsed,
    visionInstalled: vlmInstalled,
    degradedReason: degradedPhoto
      ? vlmInstalled
        ? `Local vision model is installed but could not analyse the photo${vlmFailure?.reason ? ` (${vlmFailure.reason})` : ""}; OCR found no readable text.`
        : "Local vision model is not installed and OCR found no readable text; only image metadata was read."
      : unreadableOnly
        ? "Only file format and size were read; no local decoder interpreted these file contents."
        : null,
    needsDescription: degradedPhoto || unreadableOnly,
    summary: `${degradedPhoto
      ? `${extracts.length} photo(s) received • image pixels not interpreted locally • description needed`
      : vlmUsed
        ? `${extracts.length} photo(s) analysed locally by the vision model • ${findings.decision.urgency} • ${findings.decision.route} • ${finalSpecies}`
        : unreadableOnly
          ? `${extracts.length} file(s) received • content not interpreted locally • description needed`
          : `${extracts.length} file(s) read locally • ${findings.decision.urgency} • ${findings.decision.route} • ${finalSpecies}`}${skipped.length ? ` • ${skipped.length} file(s) skipped (see notice)` : ""}`,
    promptContext,
    disclaimer: "AI-assisted preliminary file triage. Must be verified on-site by a licensed BVSc veterinarian."
  };
}

module.exports = {
  analyzeMedicalFiles,
  visionStatus: localVision.visionStatus,
  supportedFileExtensions: {
    text: [...TEXT_EXT],
    image: [...IMAGE_EXT],
    pdf: ["pdf"],
    document: [...DOC_EXT],
    spreadsheet: [...SPREADSHEET_EXT],
    presentation: [...PRESENTATION_EXT],
    audio: [...AUDIO_EXT],
    video: [...VIDEO_EXT],
    archive: [...ARCHIVE_EXT],
    dicom: [...DICOM_EXT],
    medicalVolume: [...VOLUME_EXT]
  }
};
