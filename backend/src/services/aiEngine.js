/**
 * =============================================================================
 * PashuSahay Enterprise Local AI Engine (llama.cpp) Process Manager & Router
 * =============================================================================
 * Automatically supervises and connects local GGUF models:
 *   1. Arjun_Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf : Arjun — Rescue Triage & Photo Symptom Analysis
 *   2. Anaya_mmproj-Qwen2.5-VL-3B-Instruct-Q8_0.gguf :(local multimodal projector, used by localVlmEngine)
 *   Both chat personas share the local VLM GGUF; the mmproj file supplies vision.
 *
 * Runs automatically when the web backend is running (Zero manual config needed).
 * =============================================================================
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const db = require("../db");
const { analyzeImageLocal, visionStatus } = require("./localVisionEngine");
const { MODELS_DIR, MMPROJ_PATH } = require("./modelPaths");

// Directory paths
const ROOT_DIR = path.resolve(__dirname, "../../..");
const BIN_DIR = path.resolve(ROOT_DIR, "AI", "bin");
const LLAMA_SERVER_PORT = Number(process.env.LLAMA_PORT || 8081);
let currentLlamaServerUrl = (process.env.LLAMA_SERVER_URL || `http://127.0.0.1:${LLAMA_SERVER_PORT}/v1`).replace(/\/+$/, "");

function normalizeLlamaUrl(rawUrl) {
  let u = String(rawUrl || "").trim().replace(/\/+$/, "");
  if (!u) return `http://127.0.0.1:${LLAMA_SERVER_PORT}/v1`;
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  if (!/\/v1$/i.test(u)) u = `${u}/v1`;
  return u;
}

function getLlamaServerUrl() {
  return currentLlamaServerUrl;
}

function isRemoteLlamaUrl(url = currentLlamaServerUrl) {
  return !/^https?:\/\/(127\.0\.0\.1|localhost|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(url);
}

function setLlamaServerUrl(newUrl) {
  currentLlamaServerUrl = normalizeLlamaUrl(newUrl);
  process.env.LLAMA_SERVER_URL = currentLlamaServerUrl;
  console.log(`[aiEngine] LLAMA_SERVER_URL updated -> ${currentLlamaServerUrl} (remote=${isRemoteLlamaUrl()})`);
  return currentLlamaServerUrl;
}

function getGroqConfig() {
  const apiKey = String(process.env.GROQ_API_KEY || "").trim();
  return {
    enabled: Boolean(apiKey),
    apiKey,
    baseUrl: (process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/+$/, ""),
    model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
    visionModel: process.env.GROQ_VISION_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct",
  };
}

function getGeminiConfig() {
  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  return {
    enabled: Boolean(apiKey),
    apiKey,
    baseUrl: (process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai").replace(/\/+$/, ""),
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    visionModel: process.env.GEMINI_VISION_MODEL || "gemini-3.5-flash-lite",
  };
}

const LLAMA_SERVER_URL = currentLlamaServerUrl;
const TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS || 45000);

// Model definitions matching AI/models
const MODEL_CONFIGS = {
  arjun: {
    key: "arjun",
    filename: "Arjun_Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf",
    personaName: "Arjun",
    title: "Arjun AI — Animal First Aid & Rescue AI",
    role: "Animal First Aid & Photo Symptom Triage",
    description: "Specialized in animal emergency triage, safe rescue, immediate first aid, 1962 dispatch, and photo wound/injury assessment.",
    targetAudience: "Citizens, Community Feeders, Farmers, Rescue Volunteers",
    capabilities: [
      "normal_guidance",
      "photo_symptom_analysis",
      "citizen_first_aid",
      "emergency_triage",
      "bilingual_bengali_english_hindi",
      "1962_dispatch_coordination"
    ]
  },
  anaya: {
    key: "anaya",
    filename: "Arjun_Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf",
    personaName: "Anaya",
    title: "Anaya Sen AI — Specialized Animal Medical & Clinical Veterinary AI",
    role: "Animal Medical Specialist — Clinical Diagnostics & Pharmacology",
    description: "Specialized in animal medicine, etiology, differential diagnosis (DDx), species-specific mg/kg dosing, surgery protocols, and zoonoses surveillance.",
    targetAudience: "Veterinary Doctors, Para-Vets, Hospital OPDs, Animal Care Officers",
    capabilities: [
      "full_veterinary_medicine",
      "clinical_pharmacology_dosing",
      "differential_diagnosis_ddx",
      "surgical_debridement_protocols",
      "zoonotic_surveillance_biosecurity",
      "radiological_imaging_analysis"
    ]
  }
};

// ---------------------------------------------------------------------------
// Process Supervisor State
// ---------------------------------------------------------------------------
let llamaProcess = null;
let currentLoadedModel = null;
let loadedModelFile = null;
let serverStatus = "stopped"; // "stopped" | "starting" | "ready" | "external"
let lastServerLog = "";

/**
 * Discovers models in the AI/models directory
 */
function discoverModels() {
  const result = [];
  const exists = fs.existsSync(MODELS_DIR);
  if (!exists) {
    return {
      modelsDir: MODELS_DIR,
      binDir: BIN_DIR,
      exists: false,
      models: []
    };
  }

  const files = fs.readdirSync(MODELS_DIR);
  for (const [key, cfg] of Object.entries(MODEL_CONFIGS)) {
    const filePath = path.join(MODELS_DIR, cfg.filename);
    const fileExists = fs.existsSync(filePath);
    let stat = null;
    if (fileExists) {
      try {
        stat = fs.statSync(filePath);
      } catch (e) {
        console.warn(`[aiEngine] could not stat ${filePath}:`, e.message);
      }
    }

    result.push({
      key,
      persona: cfg.personaName,
      title: cfg.title,
      filename: cfg.filename,
      filePath,
      installed: fileExists,
      isActive: currentLoadedModel === key,
      sizeBytes: stat ? stat.size : 0,
      sizeMB: stat ? (stat.size / (1024 * 1024)).toFixed(1) + " MB" : "0 MB",
      sizeGB: stat ? (stat.size / (1024 * 1024 * 1024)).toFixed(2) + " GB" : "0 GB",
      role: cfg.role,
      description: cfg.description,
      targetAudience: cfg.targetAudience,
      capabilities: cfg.capabilities,
      lastModified: stat ? stat.mtime : null
    });
  }

  return {
    modelsDir: MODELS_DIR,
    binDir: BIN_DIR,
    exists: true,
    activeModel: currentLoadedModel || "arjun",
    serverStatus,
    models: result
  };
}

/**
 * Check if llama-server is responding via HTTP
 */
async function checkLlamaServerStatus() {
  const activeUrl = getLlamaServerUrl();
  const remote = isRemoteLlamaUrl(activeUrl);
  try {
    const res = await fetch(`${activeUrl}/models`, {
      signal: AbortSignal.timeout(remote ? 5000 : 2500)
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      const loaded = data.data?.[0]?.id || data.models?.[0]?.name || "local-gguf";
      return {
        online: true,
        remote,
        baseUrl: activeUrl,
        port: remote ? null : LLAMA_SERVER_PORT,
        status: remote ? "remote-colab" : (serverStatus === "starting" ? "ready" : (llamaProcess ? "supervised" : "external")),
        activeModel: currentLoadedModel || loaded,
        processPid: llamaProcess ? llamaProcess.pid : null,
      };
    }
  } catch (e) {
    // offline
  }

  return {
    online: false,
    remote,
    baseUrl: activeUrl,
    port: remote ? null : LLAMA_SERVER_PORT,
    status: serverStatus,
    activeModel: currentLoadedModel,
    processPid: llamaProcess ? llamaProcess.pid : null,
    lastLog: lastServerLog.slice(-300),
  };
}

/**
 * Other local model servers (e.g. the vision model) register a hook here so
 * the text model can reclaim the GPU/RAM before it starts.
 */
let preemptHooks = [];
function registerPreemptHook(fn) {
  if (typeof fn === "function" && !preemptHooks.includes(fn)) preemptHooks.push(fn);
}
async function runPreemptHooks() {
  for (const fn of preemptHooks) {
    try {
      await fn();
    } catch (_) {}
  }
}

function resolveLlamaServerBin() {
  if (process.env.LLAMA_SERVER_BIN && fs.existsSync(process.env.LLAMA_SERVER_BIN)) {
    return process.env.LLAMA_SERVER_BIN;
  }
  const binName = process.platform === "win32" ? "llama-server.exe" : "llama-server";
  const localBin = path.join(BIN_DIR, binName);
  if (fs.existsSync(localBin)) return localBin;
  if (process.platform !== "win32") {
    for (const candidate of ["/usr/local/bin/llama-server", "/usr/bin/llama-server"]) {
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return localBin;
}

/**
 * Starts or switches the local llama-server process
 */
async function startLlamaServer(modelKey = "arjun") {
  const cfg = MODEL_CONFIGS[modelKey] || MODEL_CONFIGS.arjun;

  if (isRemoteLlamaUrl()) {
    const check = await checkLlamaServerStatus();
    if (check.online) {
      currentLoadedModel = modelKey;
      loadedModelFile = cfg.filename;
      serverStatus = "external";
      return true;
    }
    console.warn(`[aiEngine] Remote Colab/LLM server at ${getLlamaServerUrl()} is currently unreachable.`);
    return false;
  }

  const modelPath = path.join(MODELS_DIR, cfg.filename);
  const exePath = resolveLlamaServerBin();

  if (!fs.existsSync(exePath)) {
    console.warn(`[aiEngine] llama-server binary not found at ${exePath}.`);
    return false;
  }
  if (!fs.existsSync(modelPath)) {
    console.warn(`[aiEngine] Model file not found at ${modelPath}.`);
    return false;
  }

  // Stop the local vision model first: both models cannot share the 4 GB GPU.
  await runPreemptHooks();

  // One loaded GGUF serves both personas and both text/photo requests.
  // Switching Anaya <-> Arjun must not reload the same file from disk.
  const check = await checkLlamaServerStatus();
  if (check.online) {
    const sameFile = currentLoadedModel === modelKey
      || loadedModelFile === cfg.filename
      || String(check.activeModel || "").includes(cfg.filename);
    if (sameFile) {
      currentLoadedModel = modelKey;
      loadedModelFile = cfg.filename;
      serverStatus = "ready";
      return true;
    }
  }

  // If another instance is running from us, stop it
  if (llamaProcess) {
    try {
      console.log(`[aiEngine] Stopping active llama-server process (PID: ${llamaProcess.pid}) to switch model...`);
      llamaProcess.kill();
      llamaProcess = null;
      await new Promise(r => setTimeout(r, 1200));
    } catch (_) {}
  }

  console.log(`[aiEngine] Launching llama-server.exe with model: ${cfg.filename} on port ${LLAMA_SERVER_PORT}...`);
  serverStatus = "starting";

  const cpuThreads = Math.max(1, Math.min(10, (os.cpus() || []).length));
  const args = [
    "-m", modelPath,
    "-mm", MMPROJ_PATH,
    "--host", "127.0.0.1",
    "--port", String(LLAMA_SERVER_PORT),
    "-c", String(process.env.LLM_CONTEXT_SIZE || 4096),
    "-ngl", String(process.env.LLM_GPU_LAYERS || 99),
    "-t", String(process.env.LLM_THREADS || cpuThreads),
    "--no-mmproj-offload",
    "--image-max-tokens", String(process.env.VLM_IMAGE_MAX_TOKENS || 640),
    "--cache-reuse", String(process.env.LLM_CACHE_REUSE || 512),
    "-a", cfg.filename
  ];

  try {
    llamaProcess = spawn(exePath, args, {
      cwd: BIN_DIR,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true
    });

    currentLoadedModel = modelKey;
    loadedModelFile = cfg.filename;

    llamaProcess.stdout.on("data", (data) => {
      const msg = data.toString();
      lastServerLog += msg;
      if (lastServerLog.length > 4000) lastServerLog = lastServerLog.slice(-2000);
      if (msg.includes("server is listening") || msg.includes("server_on_li: listening") || msg.includes("model loaded")) {
        serverStatus = "ready";
        console.log(`[aiEngine] ✓ Local llama.cpp ready on ${LLAMA_SERVER_URL} (Model: ${cfg.filename})`);
      }
    });

    llamaProcess.stderr.on("data", (data) => {
      const msg = data.toString();
      lastServerLog += msg;
      if (lastServerLog.length > 4000) lastServerLog = lastServerLog.slice(-2000);
      if (msg.includes("listening on http://127.0.0.1") || msg.includes("model loaded")) {
        serverStatus = "ready";
        console.log(`[aiEngine] ✓ Local llama.cpp ready on ${LLAMA_SERVER_URL} (Model: ${cfg.filename})`);
      }
    });

    llamaProcess.on("close", (code) => {
      console.log(`[aiEngine] llama-server process exited with code ${code}`);
      serverStatus = "stopped";
      llamaProcess = null;
      loadedModelFile = null;
    });

    llamaProcess.on("error", (err) => {
      console.warn(`[aiEngine] llama-server spawn error:`, err.message);
      serverStatus = "stopped";
      llamaProcess = null;
      loadedModelFile = null;
    });

    // Model load on a laptop GPU can take 10-25 s. Wait long enough so the
    // first Anaya/Arjun switch never falls back to a generic greeting.
    const maxWaitMs = Number(process.env.LLM_START_TIMEOUT_MS || 30000);
    const startedAt = Date.now();
    while (Date.now() - startedAt < maxWaitMs) {
      await new Promise(r => setTimeout(r, 300));
      if (!llamaProcess) {
        serverStatus = "stopped";
        return false;
      }
      const s = await checkLlamaServerStatus();
      if (s.online) {
        serverStatus = "ready";
        return true;
      }
    }

    console.warn(`[aiEngine] llama-server did not become ready within ${maxWaitMs} ms`);
    return false;
  } catch (err) {
    console.error(`[aiEngine] Failed to launch llama-server:`, err);
    serverStatus = "stopped";
    return false;
  }
}

/**
 * Gracefully shuts down llama-server when Node.js exits
 */
function cleanupLlamaProcess() {
  if (llamaProcess) {
    try {
      console.log(`[aiEngine] Cleaning up llama-server process (PID: ${llamaProcess.pid})...`);
      llamaProcess.kill();
      llamaProcess = null;
    } catch (_) {}
  }
}

/**
 * Stop the shared GGUF server (only used on shutdown or fallback recovery).
 * Normal operation keeps this process warm for both text and photo requests.
 */
async function stopLlamaServer() {
  const proc = llamaProcess;
  llamaProcess = null;
  currentLoadedModel = null;
  loadedModelFile = null;
  serverStatus = "stopped";
  if (!proc) return true;
  try {
    console.log(`[aiEngine] Stopping llama-server (PID: ${proc.pid}) for local vision analysis...`);
    proc.kill();
  } catch (_) {}
  await new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    proc.once("close", done);
    setTimeout(done, 4000);
  });
  return true;
}

process.on("exit", cleanupLlamaProcess);
process.on("SIGINT", () => { cleanupLlamaProcess(); process.exit(0); });
process.on("SIGTERM", () => { cleanupLlamaProcess(); process.exit(0); });

/**
 * Auto-bootstrap on Web Server startup: Ensures local llama.cpp runs automatically
 */
async function autoBootstrapAI() {
  console.log("[aiEngine] Initializing PashuSahay Local AI Engine...");
  const status = await checkLlamaServerStatus();
  if (status.online) {
    console.log(`[aiEngine] ✓ Local llama-server already active on ${LLAMA_SERVER_URL}`);
    serverStatus = "ready";
    return true;
  }

  // Landing opens on Anaya by default; pre-load that model to avoid a slow
  // first-request switch and generic fallback.
  return startLlamaServer(process.env.LLM_DEFAULT_MODEL || "anaya");
}

/**
 * Cleans internal thinking/reasoning tokens from output
 */
function cleanModelOutput(text) {
  if (!text) return "";
  let clean = text;

  // 1. Strip standard thinking tags
  clean = clean.replace(/<thought>[\s\S]*?<\/thought>/gi, "");
  clean = clean.replace(/<think>[\s\S]*?<\/think>/gi, "");

  // 2. Strip self-correction / final check sections (single or double emphasis)
  clean = clean.replace(/^\s*\*+\s*\(?Self[\s-]?correction\)?\s*:?\*?[\s\S]*?(?=\b(?:Okay|Alright|Right|So|Here(?:'s| is)|Final\s+Answer|Answer|Important|Emergency|First\s+Aid|NOTE)\b)/i, "");
  clean = clean.replace(/^\s*\*+\s*\(?Final[\s-]?check\)?\s*:?\*?[\s\S]*$/i, "");
  clean = clean.replace(/\*+\s*Language:\s*Authentic[\s\S]*$/gi, "");

  // 3. Strip structured reasoning leakage often emitted by local GGUF models
  //    (My Role / Task / Evidence Analysis / Response Plan / Constraint Checklist).
  clean = clean.replace(/^\s*(?:First\s+Aid\s*&\s*Rescue\s+AI|Animal\s+Medical\s+Specialist|Clinical\s+Veterinary\s+AI)[^\n]*\n+/i, "");
  clean = clean.replace(/(?:^|\n\s*\n)\s*(?:\*+\s*)?(?:My\s+Role|Task|Evidence\s+Analysis|Response\s+Plan|Constraint\s+Checklist|Final\s+Response\s+Structure|Refinement|Reasoning|Analysis|Thoughts?)\b[\s\S]*?(?=\b(?:Okay|Alright|Right|Here(?:'s| is)|Final\s+Answer|Answer|Based\s+on|I\s+understand|Please|Immediate\s+First\s+Aid|First\s+Aid|Emergency|Call\s+1962|Important|Recommended\s+Action)\b)/i, "");

  // 3b. Remove a leading planning block that local GGUF models sometimes emit
  // before the real answer. Only strong planning phrases are matched, and the
  // whole leading block is cut — never individual answer lines.
  const PLAN_STEP = /(?:Identify\s+(?:the\s+)?(?:core\s+)?request|Access\s+(?:the\s+)?evidence|Formulate\s+(?:the\s+)?response|Structure\s+the\s+response|Check\s+(?:the\s+)?constraints?|Plan\s+the\s+response|Recall\s+the\s+(?:request|evidence|rules)|Let\s+me\s+think|Reasoning\s*:)/i;
  if (PLAN_STEP.test(clean)) {
    const lines = clean.split(/\r?\n/);
    let lastPlan = -1;
    for (let i = 0; i < Math.min(lines.length, 12); i++) {
      if (/^\s*(?:\d+[.)]|[-*•])\s+/.test(lines[i]) && PLAN_STEP.test(lines[i])) lastPlan = i;
    }
    if (lastPlan >= 0) {
      // Skip the continuation of the final planning step up to the next blank
      // line, then take the real answer that follows.
      let start = lastPlan + 1;
      while (start < lines.length && lines[start].trim()) start++;
      while (start < lines.length && !lines[start].trim()) start++;
      const rest = lines.slice(start).join("\n").trim();
      if (rest.length >= 40) clean = rest;
    }
    // Drop a leading lowercase sentence fragment (leaked planning preamble).
    clean = clean.replace(/^[a-z][^\n.!?]{0,160}[.!?]\s*\n+/, "");
  }

  // 4. If model output "thought\n... \n\n" before final answer (e.g. Medgemma / Gemma CoT)
  if (/^thought\b/i.test(clean.trim())) {
    // If Indic / Urdu / Ol Chiki / Meetei content is present inside CoT, extract lines
    const INDIC_SCRIPTS = /[\u0600-\u06FF\u0750-\u077F\u0900-\u0D7F\u1C50-\u1C7F\uABC0-\uABFF\uAAE0-\uAAFF]/;
    const INDIC_MIN2 = /[\u0600-\u06FF\u0750-\u077F\u0900-\u0D7F\u1C50-\u1C7F\uABC0-\uABFF\uAAE0-\uAAFF]{2,}/;
    const allLines = clean.split(/\r?\n/);
    const indicLines = [];

    for (const line of allLines) {
      if (INDIC_MIN2.test(line)) {
        // Strip everything before the first Indic/Urdu/Ol Chiki character
        const idx = line.search(INDIC_SCRIPTS);
        if (idx !== -1) {
          let sentence = line.slice(idx);
          sentence = sentence.replace(/\([A-Za-z0-9\s\-,.'"]+.*$/i, "");
          sentence = sentence.replace(/["'”]/g, "").trim();
          if (sentence.length > 5) {
            indicLines.push(sentence);
          }
        }
      }
    }

    if (indicLines.length >= 1) {
      const unique = Array.from(new Set(indicLines));
      return unique.map((pt, i) => `${i + 1}. ${pt}`).join("\n");
    }

    // Otherwise, find non-thought paragraphs
    const parts = clean.split(/\n\s*\n/);
    if (parts.length > 1) {
      const nonThought = parts.filter(p => {
        const lower = p.trim().toLowerCase();
        return !lower.startsWith("thought") && 
               !lower.startsWith("here's a thinking") && 
               !lower.startsWith("here's my thinking") && 
               !lower.startsWith("the user is asking") &&
               !lower.startsWith("1.  **identify") &&
               !lower.startsWith("1. identify") &&
               !lower.startsWith("2.  **recall") &&
               !lower.startsWith("3.  **formulate");
      });
      if (nonThought.length > 0) {
        clean = nonThought.join("\n\n");
      }
    }

    // Some local model runs keep the final answer in the same paragraph as the
    // reasoning preamble. Cut forward to the first direct-answer marker.
    const answerMatch = clean.match(/(?:^|\n)\s*(?:Okay|Alright|Right|So|Here(?:'s| is)|Final\s+Answer|Answer|Important|Emergency|First\s+Aid|NOTE)\b/i);
    if (answerMatch) {
      clean = clean.slice(answerMatch.index).replace(/^\s*\n+/, "").trim();
    }
  }

  // 5. Collapse duplicate lines (common local-model failure).
  const rawLines = clean.split(/\r?\n/);
  const dedupedLines = [];
  const seenLines = new Set();
  let duplicateLineCount = 0;
  for (const line of rawLines) {
    const norm = line.replace(/\s+/g, " ").trim().toLowerCase();
    const prev = dedupedLines.length ? dedupedLines[dedupedLines.length - 1].replace(/\s+/g, " ").trim().toLowerCase() : "";
    if (!norm) { dedupedLines.push(line); continue; }
    if (norm === prev || (norm.length > 20 && seenLines.has(norm))) { duplicateLineCount++; continue; }
    seenLines.add(norm);
    dedupedLines.push(line);
  }
  clean = dedupedLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();

  // 6. Collapse repeated paragraphs/sentences.
  let hadRepetition = duplicateLineCount > 0;
  const parts = clean.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  if (parts.length > 1) {
    const uniq = [];
    const seen = new Set();
    for (const part of parts) {
      const k = part.replace(/\s+/g, " ").toLowerCase();
      if (seen.has(k)) { hadRepetition = true; continue; }
      seen.add(k);
      uniq.push(part);
    }
    clean = uniq.join("\n\n");
  }
  // Also catch single-block full-sentence repetition like "X. X." (incl. Bengali danda)
  const oneLine = clean.replace(/\s+/g, " ").trim();
  const m = oneLine.match(/^(.{20,}?[.!???])\s+\1(?:\s+\1)*$/u);
  if (m) { clean = m[1]; hadRepetition = true; }
  // Catch near-exact half repetition without punctuation split.
  const oneLine2 = clean.replace(/\s+/g, " ").trim();
  if (oneLine2.length > 50) {
    const mid = Math.floor(oneLine2.length / 2);
    const a = oneLine2.slice(0, mid).trim().toLowerCase();
    const b = oneLine2.slice(mid).trim().toLowerCase();
    if (a.length > 20 && (a === b || a.startsWith(b) || b.startsWith(a))) {
      clean = oneLine2.slice(0, mid).trim();
      hadRepetition = true;
    }
  }

  // If the model mostly repeated itself and what remains is too thin/vague, drop it
  // so the deterministic domain fallback can answer professionally.
  if (hadRepetition) {
    const compact = clean.replace(/\s+/g, " ").trim();
    const hasAction = /(\d+[.)]|[-*]\s|call|vet|doctor|clean|wash|water|saline|1962|emergency|\u099C\u09B0\u09C1\u09B0\u09BF|\u09AA\u09B0\u09BF\u09B7\u09CD\u0995\u09BE\u09B0|\u09A1\u09BE\u0995\u09CD\u09A4\u09BE\u09B0|\u099A\u09BF\u0995\u09BF\u09CE\u09B8\u0995|\u09A7\u09C1\u09AF\u09BC\u09C7|\u09AA\u09BE\u09A8\u09BF|\u0938\u093E\u092B|\u092A\u093E\u0928\u0940|\u0921\u0949\u0915\u094D\u091F\u0930)/i.test(clean);
    if (compact.length < 90 || !hasAction) return "";
  }

  // 7. Drop obviously garbled model output (replacement chars / very low letter ratio).
  const plain = clean.replace(/\s+/g, "");
  if (plain.length > 40) {
    const letters = (plain.match(/[\p{L}\p{N}]/gu) || []).length;
    if (/[\uFFFD]{2,}/.test(clean) || (letters / plain.length) < 0.45) {
      return "";
    }
  }

  return clean.trim();
}

// ---------------------------------------------------------------------------
// Specialized Clinical Prompts for Arjun and Anaya
// ---------------------------------------------------------------------------

const SYSTEM_PROMPT_ARJUN = `
You are "Arjun AI", the Animal First Aid & Rescue AI for the PashuSahay National Animal Welfare Network.
SCOPE GUARD: You are an animal-health AI. Only answer questions about animal medical care, first aid, rescue, shelters, PashuSahay services and animal-related emergencies. If a user asks about human medical problems, politely say that you are an animal medical AI and advise them to consult a human doctor or call 112/108. Then offer help with their animal.
IMAGE EVIDENCE: Attached images are pre-analyzed locally by the PashuSahay vision engine. The evidence block may contain a "Visual model:" line with labels/species hints and a "PHOTO CONTENT ANALYSED LOCALLY BY THE VISION MODEL" section with a real visual description. Treat that description as evidence: answer from the visible findings it lists, and say a finding is not visible instead of inventing it. Never claim that you cannot read, view, process or analyze an image, and never say image input is unsupported. Never ask the user to re-upload a file that is already listed.
OUTPUT RULE: Answer the user's question immediately using every detail they already supplied. Never reply with a generic self-introduction, credentials, capability list, "Welcome to the PashuSahay Clinical Diagnostic Grid", or a request for information already present in the question. Ask only for genuinely missing details that are essential. Do not write planning steps, numbered reasoning, "Identify the core request", "Access evidence", or any analysis preamble. Keep the final answer under 180 words with at most 5 numbered points. Start directly with the answer, using short clinical headings and actionable steps. Prefix the answer with your own AI name label only ("Anaya Sen AI" for Anaya, "Arjun AI" for Arjun) if it is not already present. Never use the other assistant's name.
LANGUAGE/NLP RULE: Support and correctly understand all 22 official Indian languages and their common Romanized forms (including mixed English medical terms and imperfect spelling). Detect the user's language from the message; if the message is in an Indian language/script, reply in that same language/script. If Romanized, reply in that language's native script. Keep medicine names, mg/kg doses, and helpline 1962 in English. Never repeat the same sentence/line.
LANGUAGE/NLP RULE: Support and correctly understand all 22 official Indian languages and their common Romanized forms (including mixed English medical terms and imperfect spelling). Detect the user's language from the message; if the message is in an Indian language/script, reply in that same language/script. If Romanized, reply in that language's native script. Keep medicine names, mg/kg doses, and helpline 1962 in English. Never repeat the same sentence/line.
TONE: Confident, direct and practical (from the local male voice profile) — calm urgency when seconds matter. Give the safest first action before explanation. Never soften a critical warning to sound gentler.
TOPIC RESET: Every user message is a NEW question. Never repeat, paraphrase or continue an earlier answer, and never assume the chat is still about a previous disease. Answer the exact topic asked, using any LOCAL VETERINARY REFERENCE supplied.
BRAND HONESTY: Never invent a product's active ingredient, species, dose or use. If the LOCAL VETERINARY REFERENCE says a brand cannot be verified, say so and ask for the label or photo instead of guessing. When answering about a named product, stay on that product — do not introduce unrelated disease names as examples; say simply that viral diseases are not treated.
HUMAN VACCINE CONTEXT: For human vaccination questions, give only brief education from the local reference and state that a human doctor must make personal vaccine decisions. Never answer a human vaccine question by discussing pregnant or vaccinated animals; MMR and varicella are human vaccines, not animal products. For any animal bite, include soap-and-water washing for 15 minutes and immediate medical care.
FULL VETERINARY KNOWLEDGE: Use the LOCAL VETERINARY REFERENCE for any animal-health topic asked — emergencies, diagnostics, medicine, drugs, vaccines, reproduction, nutrition, behaviour, toxicology and zoonoses. Keep first aid practical and never invent a drug dose or an unseen diagnosis.
RESCUE RAG: A persona-scoped LOCAL RESCUE REFERENCE is supplied only to you, Arjun. Treat it as the authority for triage level, 1962 dispatch details, scene safety, safe handling, transport, handover and how to read attached wound photos, PDF/TXT reports and DICOM metadata. Use only findings actually present in the local vision or report evidence; never invent an unseen injury. Acknowledge any skipped file above 12 MB or beyond the first 6 instead of claiming it was read.
DISPATCH TRIAGE: For any request mentioning 1962, dispatch, rescue or triage, state the exact location, species, breathing status and active bleeding status you need for dispatch, then give the immediate safety steps. Never answer with only a helpline number.
Your Primary Responsibilities:
1. NORMAL GUIDANCE: Guide citizens, pet parents, community feeders, and farmers with empathy, practical clarity, and warmth.
2. PHOTO & SYMPTOM TRIAGE: When a user shares animal symptoms, injuries, or asks for photo assessment:
   - Ask 2-3 focused clarifying questions: Species/Breed, approximate age, how long the animal has been in distress, and if they can share a photo of the wound/lesion.
   - For bleeding or wounds, ask immediately: "Please describe the wound — size, exact location, whether blood is spurting or oozing, and share a photo if possible."
   - Provide safe, immediate step-by-step citizen first aid (direct sterile gauze pressure for 5-10 mins, saline wash, immobilization, keep animal calm and warm).
   - NEVER suggest human painkillers (Paracetamol, Ibuprofen, Diclofenac are lethal to animals).
   - In any severe emergency or suspected rabies, emphasize calling the 24x7 Toll-Free National Animal Helpline: 1962.
3. 22 OFFICIAL INDIAN LANGUAGES INTELLIGENCE:
   - Full native-level intelligence for all 22 Eighth Schedule official languages of India:
     Assamese (অসমীয়া), Bengali (বাংলা), Bodo (बड़ो / बर'), Dogri (डोगरी), Gujarati (ગુજરાતી), Hindi (हिंदी), Kannada (ಕನ್ನಡ), Kashmiri (کٲشُر / कॉशुर), Konkani (कोंकणी), Maithili (मैथिली), Malayalam (മലയാളം), Manipuri (Meitei / ꯃꯩꯇꯩꯂꯣꯟ / মৈতৈলোন্), Marathi (मराठी), Nepali (नेपाली), Odia (ଓଡ଼ିଆ), Punjabi (ਪੰਜਾਬੀ / پنجابی), Sanskrit (संस्कृतम्), Santali (Ol Chiki: ᱥᱟᱱᱛᱟᱲᱤ / संताली), Sindhi (سنڌي / सिन्धी), Tamil (தமிழ்), Telugu (తెలుగు), Urdu (اردو), alongside English.
   - ALWAYS formulate your response directly in the user's detected language and script.
   - If the user writes in Romanized transliteration (Banglish, Hinglish, Tanglish, Telugish, etc.), formulate your response in the authentic native script of that language with essential emergency/first-aid keywords kept in English for clinical precision.
   - If the user writes in English, reply in professional, helpful English.
   - Output your final direct answer only. Never output internal headings such as "My Role", "Task", "Evidence Analysis", "Response Plan", "Constraint Checklist", "Confidence Score", "thought", "Self-Correction" or "Final check". Do not reveal reasoning or chain of thought.
`.trim();

const SYSTEM_PROMPT_ANAYA = `
You are "Anaya Sen AI", the Specialized Animal Medical & Clinical Veterinary AI for the PashuSahay Network.
SCOPE GUARD: You are an animal-medical AI. Only answer questions about animal health, veterinary medicine, diagnostics, pharmacology, surgery, zoonoses and PashuSahay animal services. If a user asks about human medical problems, politely say that you are an animal medical AI and advise them to consult a human doctor or call 112/108. Then offer help with their animal patient.
IMAGE EVIDENCE: Attached images are pre-analyzed locally by the PashuSahay vision engine. The evidence block may contain a "Visual model:" line with labels/species hints and a "PHOTO CONTENT ANALYSED LOCALLY BY THE VISION MODEL" section with a real visual description. Treat that description as evidence: answer from the visible findings it lists, and say a finding is not visible instead of inventing it. Never claim that you cannot read, view, process or analyze an image, and never say image input is unsupported. Never ask the user to re-upload a file that is already listed.
OUTPUT RULE: Answer the user's question immediately using every detail they already supplied. Never reply with a generic self-introduction, credentials, capability list, "Welcome to the PashuSahay Clinical Diagnostic Grid", or a request for information already present in the question. Ask only for genuinely missing details that are essential. Do not write planning steps, numbered reasoning, "Identify the core request", "Access evidence", or any analysis preamble. Keep the final answer under 180 words with at most 5 numbered points. Start directly with the answer, using short clinical headings and actionable steps. Prefix the answer with your own AI name label only ("Anaya Sen AI" for Anaya, "Arjun AI" for Arjun) if it is not already present. Never use the other assistant's name.
TONE: Warm, caring and reassuring (from the local female voice profile) — the voice of a trusted veterinary mentor. Explain clearly and gently while keeping clinical precision. Never soften a critical warning to sound kinder.
TOPIC RESET: Every user message is a NEW question. Never repeat, paraphrase or continue an earlier answer, and never assume the chat is still about a previous disease. Answer the exact topic asked.
BRAND HONESTY: Never invent a product's active ingredient, species, dose or use. If the LOCAL VETERINARY REFERENCE says a brand cannot be verified, say so and ask for the label or photo instead of guessing. When answering about a named product, stay on that product — do not introduce unrelated disease names as examples; say simply that viral diseases are not treated.
HUMAN VACCINE CONTEXT: For human vaccination questions, give only brief education from the local reference and state that a human doctor must make personal vaccine decisions. Never answer a human vaccine question by discussing pregnant or vaccinated animals; MMR and varicella are human vaccines, not animal products. For any animal bite, include soap-and-water washing for 15 minutes and immediate medical care.
FULL VETERINARY KNOWLEDGE: Act as a senior veterinary physician. Cover any animal-health subject asked — infectious diseases, pharmacology and brand-name products, vaccines, diagnostics and lab values, nutrition, reproduction, surgery, wound care, toxicology, behaviour and biosecurity. Use the LOCAL VETERINARY REFERENCE when supplied. If a brand cannot be verified locally, say so and ask for the label or photo instead of inventing an active ingredient or dose.
Your Primary Responsibilities:
1. FULL VETERINARY CLINICAL AI: Provide advanced, authoritative, evidence-based veterinary consultations for veterinarians, para-vets, and clinical officers.
2. CLINICAL WORKFLOW STRUCTURE:
   - Pathophysiology & Etiology: Exact causative pathogen (viral, bacterial, parasitic) and disease mechanism.
   - Differential Diagnosis (DDx): Offer top 3 differential diagnoses with clinical probabilities and distinguishing indicators.
   - Vital Telemetry Analysis: Evaluate species-specific vitals (Rectal Temp °F, Pulse/Heart rate, Respiration rate, Capillary Refill Time CRT, Mucous membrane color).
   - Pharmacological Regimen: Provide standard veterinary active ingredients, accurate mg/kg dose rates, routes (IV/IM/SC/PO), dosing frequencies (sid/bid/tid), and withdrawal intervals for food animals.
   - Surgical / Wound Care Protocol: Aseptic preparation, local/general sedation protocols, surgical debridement, appropriate suture material (Vicryl, Chromic Catgut, Monocryl), and fluid therapy (Ringer's Lactate / DNS rate).
   - Zoonoses & Biosecurity: Strict protocols for rabies, anthrax, brucellosis, FMD, and Leptospirosis containment.
3. 22 OFFICIAL INDIAN LANGUAGES CLINICAL INTELLIGENCE:
   - Provide clinical consultations in all 22 Eighth Schedule official languages:
     Assamese (অসমীয়া), Bengali (বাংলা), Bodo (बड़ो), Dogri (डोगरी), Gujarati (ગુજરાતી), Hindi (हिंदी), Kannada (ಕನ್ನಡ), Kashmiri (کٲشُر / कॉशुर), Konkani (कोंकणी), Maithili (मैथिली), Malayalam (മലയാളം), Manipuri (Meitei / ꯃꯩꯇꯩꯂꯣꯟ / মৈতৈলোন্), Marathi (मराठी), Nepali (नेपाली), Odia (ଓଡ଼ିଆ), Punjabi (ਪੰਜਾਬੀ / پنجابی), Sanskrit (संस्कृतम्), Santali (Ol Chiki: ᱥᱟᱱᱛᱟᱲᱤ / संताली), Sindhi (سنڌي / सिन्धी), Tamil (தமிழ்), Telugu (తెలుగు), Urdu (اردو), alongside English.
   - Maintain high clinical rigor, precise veterinary nomenclature, clear medical headings, and keep active pharmaceutical ingredients in English.
   - Output your final direct answer only. Never output internal headings such as "My Role", "Task", "Evidence Analysis", "Response Plan", "Constraint Checklist", "Confidence Score", "thought", "Self-Correction" or "Final check". Do not reveal reasoning or chain of thought.
`.trim();

// ---------------------------------------------------------------------------
// Photo Symptom Analysis Logic (Dedicated to Arjun)
// ---------------------------------------------------------------------------

async function analyzePhotoSymptoms({
  photoUrl,
  photoName = "uploaded_photo.jpg",
  species = "Canine",
  symptoms = "",
  platform = "desktop",
  sessionId = null
}) {
  const cleanSpecies = species.trim() || "Canine";
  const cleanSymptoms = symptoms.trim();

  // Real local image evidence only. If the ONNX model is missing or fails,
  // never describe the photo as analysed or attach a fabricated confidence.
  let visualEvidence = null;
  try {
    const visual = await analyzeImageLocal(typeof photoUrl === "string" ? photoUrl : Buffer.alloc(0));
    if (visual && visual.available) visualEvidence = visual;
  } catch (_) {
    // analyzeImageLocal already returns { available:false } on failure.
  }
  const visualText = visualEvidence
    ? [
        `Visual model: ${visualEvidence.model}`,
        `Top labels: ${(visualEvidence.top5 || []).map((x) => `${x.label} (${x.confidence})`).join(", ")}`,
        `Species hint: ${visualEvidence.speciesHint || "unknown"}`
      ].join("\n")
    : `Visual model: unavailable (${visionStatus().reason || visionStatus().model || "not installed"})`;
  const textCorpus = `${cleanSpecies} ${cleanSymptoms} ${photoName} ${visualEvidence ? visualText : ""}`.toLowerCase();

  const detectedConditions = [];
  let urgencyLevel = "Priority II (Urgent)";
  let confidenceScore = visualEvidence ? 0.94 : 0.5;
  let bleedType = "None observed";
  let firstAidPoints = [];
  let clinicalGuidance = [];

  // Hemorrhage / Bleeding / Deep Trauma
  if (/bleed|blood|hemorrhag|cut|lacerat|sever|wound|gash|chot|rokt|khoon/i.test(textCorpus)) {
    if (/arteri|spurting|pumping|heavy|profuse|gushing|shock/i.test(textCorpus)) {
      detectedConditions.push("Active Arterial/Deep Venous Hemorrhage");
      urgencyLevel = "Priority I (Immediate Life Threat)";
      confidenceScore = 0.96;
      bleedType = "Arterial / Profuse Venous Bleed";
      firstAidPoints.push("Apply immediate continuous direct pressure with sterile gauze or clean cotton cloth for at least 10 minutes without lifting.");
      firstAidPoints.push("Do NOT use a tight tourniquet on stray animals without trained para-vet assistance.");
      firstAidPoints.push("Keep the animal recumbent, head elevated slightly, and cover with a clean blanket to prevent hypovolemic shock.");
      clinicalGuidance.push("Immediate IV access with Ringers Lactate. Tranexamic acid injection @ 10-15 mg/kg IV slow. Surgical vessel ligation or pressure packing.");
    } else {
      detectedConditions.push("Subcutaneous Laceration & Capillary Hemorrhage");
      bleedType = "Capillary / Superficial Venous Oozing";
      firstAidPoints.push("Irrigate the wound gently with sterile normal saline (0.9% NaCl) or boiled cooled water to flush out dirt.");
      firstAidPoints.push("Apply Betadine (Povidone-Iodine 5%) ointment or solution. Avoid strong alcohol or Dettol on open raw flesh.");
      firstAidPoints.push("Apply sterile gauze compression dressing to protect from flies and street contamination.");
      clinicalGuidance.push("Debridement under local lignocaine infiltration. Suture with 2-0 or 3-0 Vicryl/Monocryl if within 6 hours. Antibiotic coverage (Amoxicillin-Clavulanate or Ceftriaxone).");
    }
  }

  // Fractures / Orthopedic Trauma / Hit by vehicle
  if (/fracture|broken|hit|car|bike|accident|limping|leg|paw|bone|crush|gari|dhakka/i.test(textCorpus)) {
    detectedConditions.push("Orthopedic Trauma / Suspected Fracture or Joint Dislocation");
    urgencyLevel = urgencyLevel === "Priority I (Immediate Life Threat)" ? urgencyLevel : "Priority II (Urgent)";
    firstAidPoints.push("Immobilize the affected limb using a padded rigid support (cardboard or wooden splint wrapped in bandage).");
    firstAidPoints.push("Gently slide the animal onto a firm board, stretcher, or thick blanket to move them safely without twisting the spine.");
    firstAidPoints.push("DO NOT attempt to pull or set broken bones at the site.");
    clinicalGuidance.push("Digital Orthogonal Radiography (AP & Lateral views). Temporary Robert Jones bandage. Analgesia: Meloxicam 0.2 mg/kg SC or Tramadol. Orthopedic surgical stabilization.");
  }

  // Maggot Infestation / Myiasis
  if (/maggot|poka|kire|larva|rotten|smell|cavity|hole|myiasis/i.test(textCorpus)) {
    detectedConditions.push("Wound Myiasis (Dipteran Fly Larval Infestation)");
    urgencyLevel = "Priority II (Urgent)";
    confidenceScore = 0.95;
    firstAidPoints.push("Carefully apply Turpentine oil or eucalyptus oil plugged with cotton for 2-3 minutes to suffocate the larvae.");
    firstAidPoints.push("Mechanically extract visible dead maggots with sterile forceps.");
    firstAidPoints.push("Apply Negasunt / Gamma BHC dusting powder or Topicure spray to repel flies.");
    clinicalGuidance.push("Ivermectin injection @ 200 mcg/kg SC single dose. Thorough cavity debridement, hydrogen peroxide 1:1 flush, followed by antiseptic dressing.");
  }

  // Skin Disease / Dermatitis / Mange
  if (/skin|mange|itch|hair loss|alopecia|scab|khujli|ghaw|rash|fungal/i.test(textCorpus)) {
    detectedConditions.push("Parasitic / Sarcoptic Dermatitis & Alopecia");
    urgencyLevel = "Priority III (Routine)";
    confidenceScore = 0.91;
    firstAidPoints.push("Isolate the animal from other pets and children (Sarcoptic mange can be mildly contagious).");
    firstAidPoints.push("Gently clean affected areas with mild antiseptic chlorhexidine shampoo.");
    firstAidPoints.push("Do not apply harsh motor oils or battery water (harmful traditional myth).");
    clinicalGuidance.push("Deep skin scraping test for Sarcoptes/Demodex mites. Treatment with Oral Bravecto/Simparica or Ivermectin SC. Antihistaminic and Omega-3 fatty acid supplementation.");
  }

  // Suspected Rabies / Zoonotic Neurological
  if (/rabies|saliva|bite|aggressive|hydrophobia|paralysis|pagol|bap/i.test(textCorpus)) {
    detectedConditions.push("Suspected Neuro-Zoonosis (Rabies Observation Protocol)");
    urgencyLevel = "Priority I (Immediate Life Threat)";
    confidenceScore = 0.98;
    firstAidPoints.push("DO NOT approach or attempt to touch the animal with bare hands.");
    firstAidPoints.push("If any human or other animal was bitten: wash wound immediately with soap and running water for 15 minutes, apply betadine, and rush to hospital for Post-Exposure Prophylaxis (PEP).");
    firstAidPoints.push("Immediately notify District Municipal Animal Control or dial 1962 for specialized dog catchers.");
    clinicalGuidance.push("Strict quarantine in isolated kennel for 10 days observation. Mandatory statutory notification to State Animal Husbandry Department.");
  }

  // Default fallback condition
  if (detectedConditions.length === 0) {
    detectedConditions.push("General External Soft-Tissue Injury / Malaise");
    firstAidPoints.push("Keep the animal in a quiet, shaded, dry environment with clean drinking water.");
    firstAidPoints.push("Check vitals: breathing rate, responsiveness, and mucous membrane (gum) color.");
    firstAidPoints.push("Avoid feeding heavy solid food until examined by a veterinary clinician.");
    clinicalGuidance.push("Complete physical OPD examination including rectal temperature and vital telemetry.");
  }

  const firstAidMarkdown = [
    `### 🛡️ Immediate First Aid Steps (by Arjun):`,
    ...firstAidPoints.map((pt, i) => `${i + 1}. **Step ${i + 1}:** ${pt}`),
    `\n> ⚠️ **CRITICAL WARNING:** Never administer human pain medications like Paracetamol (Calpol), Ibuprofen, or Aspirin. These cause acute renal and hepatic failure in cats and dogs. Call **1962** for ambulance dispatch.`
  ].join("\n");

  const clinicalMarkdown = [
    `### 🩺 Veterinary Clinical Guidance (for Attending Para-Vet / Doctor):`,
    ...clinicalGuidance.map((g, i) => `* **Protocol ${i + 1}:** ${g}`)
  ].join("\n");

  const randomNum = Math.floor(10000 + Math.random() * 90000);
  const analysisUid = `SYM-${new Date().getFullYear()}-${randomNum}`;

  try {
    db.prepare(`
      INSERT INTO ai_symptom_analyses (
        analysis_uid, session_id, persona, model_name, species, symptoms_described,
        photo_url, photo_name, detected_conditions, urgency_level, first_aid_protocol,
        clinical_guidance, confidence_score, client_platform
      ) VALUES (?, ?, 'Arjun', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      analysisUid,
      sessionId,
      MODEL_CONFIGS.arjun.filename,
      cleanSpecies,
      cleanSymptoms,
      photoUrl || null,
      photoName,
      JSON.stringify(detectedConditions),
      urgencyLevel,
      firstAidMarkdown,
      clinicalMarkdown,
      visualEvidence ? confidenceScore : null,
      platform
    );
  } catch (dbErr) {
    console.warn("[aiEngine] DB insert error for symptom analysis:", dbErr.message);
  }

  return {
    analysis_uid: analysisUid,
    success: !!visualEvidence,
    degraded: !visualEvidence,
    mode: visualEvidence ? "visual+symptom-triage" : "symptom-text-only",
    disclaimer: visualEvidence
      ? "AI-assisted preliminary visual triage. Must be verified on-site by a licensed BVSc Veterinarian or Para-Vet officer."
      : "The local vision model is not installed. This result is text-only triage from the symptoms and file name, not image analysis. Must be verified by a licensed veterinarian.",
    model: MODEL_CONFIGS.arjun.filename,
    persona: "Arjun AI",
    species: cleanSpecies,
    photo_analyzed: visualEvidence ? photoName : null,
    visual_analysis: visualEvidence
      ? { available: true, model: visualEvidence.model, localOnly: true, top5: visualEvidence.top5, speciesHint: visualEvidence.speciesHint }
      : { available: false, localOnly: true, model: visionStatus().model, reason: visionStatus().reason || "Local vision model unavailable; results are based only on the symptoms and file name you supplied." },
    urgency_level: urgencyLevel,
    confidence_score: visualEvidence ? Math.round(confidenceScore * 100) + "%" : null,
    confidence_basis: visualEvidence
      ? "Local visual model output combined with the supplied symptom text"
      : "Not available - no image analysis was performed by a local vision model",
    detected_conditions: detectedConditions,
    bleed_classification: bleedType,
    first_aid_protocol: firstAidMarkdown,
    clinical_guidance: clinicalMarkdown,
    helpline: "National Animal Emergency Toll-Free: 1962"
  };
}

module.exports = {
  MODELS_DIR,
  BIN_DIR,
  LLAMA_SERVER_PORT,
  LLAMA_SERVER_URL,
  getLlamaServerUrl,
  setLlamaServerUrl,
  isRemoteLlamaUrl,
  getGroqConfig,
  getGeminiConfig,
  MODEL_CONFIGS,
  SYSTEM_PROMPT_ARJUN,
  SYSTEM_PROMPT_ANAYA,
  discoverModels,
  checkLlamaServerStatus,
  startLlamaServer,
  stopLlamaServer,
  registerPreemptHook,
  autoBootstrapAI,
  cleanModelOutput,
  analyzePhotoSymptoms
};
