/**
 * PashuSahay Local Vision-Language Model (offline)
 * -------------------------------------------------
 * Runs a local Qwen2.5-VL GGUF model through llama.cpp's multimodal server.
 * The text GGUF server is stopped first so the 4 GB laptop GPU/RAM is not
 * over-committed; the next chat request restarts the text model automatically.
 *
 * No cloud API is used. If the model files are missing, every call returns
 * { available:false } and the caller keeps the honest metadata-only fallback.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const { stopLlamaServer, registerPreemptHook, checkLlamaServerStatus, getLlamaServerUrl, isRemoteLlamaUrl, getGroqConfig, getGeminiConfig } = require("./aiEngine");
const { ROOT_DIR, MODEL_ALIAS, MODEL_PATH: SHARED_MODEL_PATH, MMPROJ_PATH: SHARED_MMPROJ_PATH } = require("./modelPaths");

const BIN_DIR = path.join(ROOT_DIR, "AI", "bin");
const MODEL_PATH = process.env.VLM_MODEL_PATH || SHARED_MODEL_PATH;
const MMPROJ_PATH = process.env.VLM_MMPROJ_PATH || SHARED_MMPROJ_PATH;
const SHARED_URL = (process.env.LLAMA_SERVER_URL || "http://127.0.0.1:8081/v1").replace(/\/+$/, "");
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

const SERVER_EXE = resolveLlamaServerBin();
const VLM_PORT = Number(process.env.VLM_PORT || 8082);
const VLM_URL = `http://127.0.0.1:${VLM_PORT}/v1`;
const MODEL_NAME = "qwen2.5-vl-3b-instruct-q4_k_m";
const MAX_IMAGE_BYTES = Number(process.env.VLM_MAX_IMAGE_BYTES || 12 * 1024 * 1024);

let serverProcess = null;
let serverLog = "";
let queue = Promise.resolve();
let idleTimer = null;

function clearIdleTimer() {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

/**
 * Keep the vision server warm for a short while so several photos in one
 * message do not pay the model-load cost repeatedly. It is stopped before the
 * text model starts (see the preempt hook below).
 */
function scheduleIdleStop() {
  clearIdleTimer();
  idleTimer = setTimeout(() => {
    idleTimer = null;
    stopServer().catch(() => {});
  }, Number(process.env.VLM_IDLE_TIMEOUT_MS || 120000));
  if (idleTimer.unref) idleTimer.unref();
}

function readableFile(file) {
  try {
    return fs.existsSync(file) && fs.statSync(file).size > 0;
  } catch (_) {
    return false;
  }
}

function installed() {
  if (isRemoteLlamaUrl() || getGeminiConfig().enabled || getGroqConfig().enabled) return true;
  return readableFile(SERVER_EXE) && readableFile(MODEL_PATH) && readableFile(MMPROJ_PATH);
}

function status() {
  if (isRemoteLlamaUrl()) {
    return {
      localOnly: false,
      remoteColab: true,
      installed: true,
      model: MODEL_NAME,
      sharedWithTextModel: true,
      sharedServerUrl: getLlamaServerUrl(),
      alias: MODEL_ALIAS,
      runtime: "llama.cpp mtmd (Google Colab GPU)",
      reason: null
    };
  }
  const modelBytes = readableFile(MODEL_PATH) ? fs.statSync(MODEL_PATH).size : 0;
  const mmprojBytes = readableFile(MMPROJ_PATH) ? fs.statSync(MMPROJ_PATH).size : 0;
  return {
    localOnly: true,
    installed: installed(),
    model: MODEL_NAME,
    modelFile: path.relative(ROOT_DIR, MODEL_PATH).replace(/\\/g, "/"),
    mmprojFile: path.relative(ROOT_DIR, MMPROJ_PATH).replace(/\\/g, "/"),
    modelMB: Math.round(modelBytes / (1024 * 1024)),
    mmprojMB: Math.round(mmprojBytes / (1024 * 1024)),
    port: VLM_PORT,
    sharedWithTextModel: true,
    sharedServerUrl: SHARED_URL,
    alias: MODEL_ALIAS,
    runtime: "llama.cpp mtmd (local)",
    reason: installed()
      ? null
      : !readableFile(SERVER_EXE)
        ? "llama-server binary is missing"
        : !readableFile(MODEL_PATH)
          ? "Qwen2.5-VL model file is missing"
          : "Qwen2.5-VL multimodal projector is missing"
  };
}

function mimeToExt(mime) {
  const value = String(mime || "").toLowerCase();
  if (value.includes("png")) return "png";
  if (value.includes("webp")) return "webp";
  if (value.includes("gif")) return "gif";
  if (value.includes("bmp")) return "bmp";
  if (value.includes("tiff")) return "tiff";
  return "jpg";
}

async function waitForServer(timeoutMs = 90000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (!serverProcess) return false;
    try {
      const res = await fetch(`${VLM_URL}/models`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return true;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function startServer() {
  if (serverProcess) {
    clearIdleTimer();
    if (await waitForServer(2500)) return true;
    await stopServer();
  }
  if (!installed()) return false;

  // The text model is 2.2-2.5 GB and already uses the small GPU. Stop it so
  // the vision model can load without an out-of-memory crash.
  await stopLlamaServer();

  const threads = Math.max(1, Math.min(10, (os.cpus() || []).length));
  const args = [
    "-m", MODEL_PATH,
    "-mm", MMPROJ_PATH,
    "--host", "127.0.0.1",
    "--port", String(VLM_PORT),
    "-c", String(process.env.VLM_CONTEXT_SIZE || 2048),
    "-ngl", String(process.env.VLM_GPU_LAYERS || 99),
    "--no-mmproj-offload",
    "--image-max-tokens", String(process.env.VLM_IMAGE_MAX_TOKENS || 640),
    "-t", String(process.env.VLM_THREADS || threads),
    "--cache-reuse", "256",
    "-a", MODEL_NAME
  ];

  serverLog = "";
  console.log(`[localVlm] Launching local vision model on ${VLM_URL}...`);
  serverProcess = spawn(SERVER_EXE, args, {
    cwd: BIN_DIR,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true
  });

  serverProcess.stdout.on("data", (data) => {
    serverLog = (serverLog + data.toString()).slice(-5000);
  });
  serverProcess.stderr.on("data", (data) => {
    serverLog = (serverLog + data.toString()).slice(-5000);
  });
  serverProcess.on("close", () => {
    serverProcess = null;
  });
  serverProcess.on("error", (err) => {
    serverLog = (serverLog + `\nspawn error: ${err.message}`).slice(-5000);
    serverProcess = null;
  });

  const ready = await waitForServer(Number(process.env.VLM_START_TIMEOUT_MS || 90000));
  if (!ready) {
    console.warn("[localVlm] Vision model did not become ready:", serverLog.slice(-600));
    await stopServer();
    return false;
  }
  console.log("[localVlm] ✓ Local vision model ready");
  return true;
}

async function stopServer() {
  clearIdleTimer();
  const proc = serverProcess;
  serverProcess = null;
  if (!proc) return;
  try { proc.kill(); } catch (_) {}
  await new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    proc.once("close", finish);
    setTimeout(finish, 4000);
  });
}

/**
 * Called by aiEngine before the text model starts so both models never compete
 * for the same GPU memory.
 */
async function stopIfRunning() {
  clearIdleTimer();
  if (!serverProcess) return false;
  await stopServer();
  return true;
}

/**
 * Wait briefly for the shared multimodal llama-server that aiEngine starts for
 * chat. Using it avoids loading a second copy of the 1.8 GB GGUF on every photo.
 */
async function sharedServerReady() {
  const timeout = Number(process.env.VLM_SHARED_WAIT_MS || 20000);
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      const s = await checkLlamaServerStatus();
      if (s.online) return true;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

function cleanVlmText(value) {
  return String(value || "")
    .replace(/<\|[^|]*\|>/g, "")
    .replace(/^\s*(?:assistant|user)\s*:\s*/i, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildPrompt({ question, persona }) {
  const who = persona === "Arjun"
    ? "Arjun AI, an animal first-aid and rescue triage assistant"
    : "Anaya Sen AI, a clinical veterinary assistant";
  return [
    `You are ${who}. Examine the attached animal photo.`,
    "Only describe findings that are visibly supported by the image. Do not invent a diagnosis, temperature, lab value or confidence score.",
    "Report: species/breed if clearly visible; body condition; visible wounds, bleeding, swelling, discharge, lameness, eye/mouth/nose signs, skin/coat changes; image quality and any body part that is unclear.",
    "Then list up to 3 likely problem categories and any emergency red flags. If the photo is not an animal or is too unclear, say that plainly.",
    "Do not recommend human medicines. Keep the answer under 180 words.",
    question ? `User's question: ${String(question).slice(0, 500)}` : "User's question: What is the main visible problem?"
  ].join("\n");
}

async function runAnalysis({ buffer, mime = "image/jpeg", question = "", persona = "Anaya" }) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    return { available: false, reason: "No image data received" };
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    return { available: false, reason: "Image is larger than the local vision limit" };
  }
  if (!installed()) {
    return { available: false, reason: status().reason };
  }

  const started = Date.now();
  const ext = mimeToExt(mime);
  const tempFile = path.join(os.tmpdir(), `psl-vlm-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`);
  const dataUrl = `data:${mime || "image/jpeg"};base64,${buffer.toString("base64")}`;
  const buildPayload = (model) => ({
    model,
    messages: [
      { role: "system", content: "You are a careful veterinary vision assistant. Describe only visible evidence and never fabricate findings." },
      {
        role: "user",
        content: [
          { type: "text", text: buildPrompt({ question, persona }) },
          { type: "image_url", image_url: { url: dataUrl } }
        ]
      }
    ],
    temperature: 0.1,
    top_p: 0.9,
    max_tokens: Number(process.env.VLM_MAX_TOKENS || 240)
  });
  const post = (url, payload) => fetch(`${url}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(Number(process.env.VLM_TIMEOUT_MS || 120000))
  });
  const resultOf = (data, model) => {
    const raw = data?.choices?.[0]?.message?.content;
    const text = cleanVlmText(Array.isArray(raw) ? raw.map((p) => p?.text || "").join(" ") : raw);
    return text
      ? { available: true, model, description: text, durationMs: Date.now() - started, localOnly: true }
      : { available: false, reason: "Vision model returned no description" };
  };

  let startedOwn = false;
  try {
    fs.writeFileSync(tempFile, buffer);

    // Fast path: the shared text server (local or remote Colab GPU) is already
    // warm and launched with the projector, so no second model load is needed.
    if (await sharedServerReady()) {
      try {
        const res = await post(getLlamaServerUrl(), buildPayload(MODEL_ALIAS));
        if (res.ok) return resultOf(await res.json(), MODEL_ALIAS);
      } catch (_) {
        // fall through to the standalone fallback server
      }
    }

    const groq = getGroqConfig();
    const gemini = getGeminiConfig();
    if (isRemoteLlamaUrl()) {
      if (!groq.enabled && !gemini.enabled) {
        return { available: false, reason: `Remote Colab GPU server (${getLlamaServerUrl()}) did not respond` };
      }
    }

    if (gemini.enabled) {
      const gemRes = await fetch(`${gemini.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${gemini.apiKey}`,
        },
        body: JSON.stringify(buildPayload(gemini.visionModel)),
        signal: AbortSignal.timeout(Number(process.env.VLM_TIMEOUT_MS || 60000)),
      });
      if (gemRes.ok) return resultOf(await gemRes.json(), gemini.visionModel);
      const errBody = await gemRes.text().catch(() => "");
      if (!groq.enabled) {
        return { available: false, reason: `Gemini vision failed (${gemRes.status})`, detail: errBody.slice(0, 300) };
      }
    }

    if (groq.enabled) {
      const gres = await fetch(`${groq.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${groq.apiKey}`,
        },
        body: JSON.stringify(buildPayload(groq.visionModel)),
        signal: AbortSignal.timeout(Number(process.env.VLM_TIMEOUT_MS || 60000)),
      });
      if (gres.ok) return resultOf(await gres.json(), groq.visionModel);
      const errBody = await gres.text().catch(() => "");
      return { available: false, reason: `Groq vision failed (${gres.status})`, detail: errBody.slice(0, 300) };
    }

    startedOwn = await startServer();
    if (!startedOwn) return { available: false, reason: "Local vision model could not start", log: serverLog.slice(-400) };
    const res = await post(VLM_URL, buildPayload(MODEL_NAME));
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { available: false, reason: `Vision request failed (${res.status})`, detail: body.slice(0, 300) };
    }
    return resultOf(await res.json(), MODEL_NAME);
  } catch (err) {
    return { available: false, reason: err.message, log: serverLog.slice(-400) };
  } finally {
    try { fs.unlinkSync(tempFile); } catch (_) {}
    if (startedOwn) scheduleIdleStop();
  }
}

function analyzeImage(options) {
  const next = queue.then(() => runAnalysis(options), () => runAnalysis(options));
  queue = next.catch(() => {});
  return next;
}

// The text model stops the vision model before it starts.
registerPreemptHook(stopIfRunning);

module.exports = {
  analyzeImage,
  status,
  installed,
  stopIfRunning,
  MODEL_PATH,
  MMPROJ_PATH,
  VLM_PORT
};
