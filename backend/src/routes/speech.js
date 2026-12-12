const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const voiceTone = require("../services/voiceTone");
const voiceNlp = require("../services/voiceNlp");

const router = express.Router();

const MAX_TEXT = 3000;
const SYNTH_TIMEOUT_MS = 30000;
// v3 carries demo-tone-driven SSML pitch / Rate / Volume parameters.
const SCRIPT_PATH = path.join(os.tmpdir(), "pashusahay-local-tts-v3.ps1");
const ESPEAK_EXE = process.platform === "win32"
  ? path.join(voiceTone.ESPEAK_DIR, "espeak-ng.exe")
  : (fs.existsSync("/usr/bin/espeak-ng") ? "/usr/bin/espeak-ng" : "espeak-ng");
const ESPEAK_DATA = path.join(voiceTone.ESPEAK_DIR, "espeak-ng-data");
const ESPEAK_HAS_LOCAL_DATA = fs.existsSync(ESPEAK_DATA);
// Natural neural voices (the same ones used by AI/tone_ai_voice/voices/).
// The helper is spawned per request; when it fails or the machine is offline
// the route falls back to the bundled offline engines below.
const EDGE_HELPER = path.join(voiceTone.TONE_DIR, "edge_synth.py");
const EDGE_CACHE_DIR = path.join(os.tmpdir(), "pashusahay-edge-cache");
const EDGE_TIMEOUT_MS = 20000;
const EDGE_COOLDOWN_MS = 60000;
const PYTHON_BIN = process.env.PASHUSAHAY_PYTHON || (process.platform === "win32" ? "python" : "python3");
let edgeCooldownUntil = 0;
const LISTEN_SCRIPT_PATH = path.join(os.tmpdir(), "pashusahay-local-stt.ps1");
const LISTEN_MIN_SECONDS = 4;
const LISTEN_MAX_SECONDS = 12;
const LISTEN_TIMEOUT_PAD_MS = 18000;
let listenBusy = false;

// Windows System.Speech is fully local. The text arrives on stdin so quotes,
// newlines and Indic script never become part of a PowerShell command line.
const POWERSHELL_SCRIPT = String.raw`
param(
  [Parameter(Mandatory=$true)][string]$OutPath,
  [ValidateSet("Male","Female")][string]$Gender = "Female",
  [int]$Pitch = 0,
  [int]$Rate = 0,
  [int]$Volume = 100
)
Add-Type -AssemblyName System.Speech
$text = [Console]::In.ReadToEnd()
if ([string]::IsNullOrWhiteSpace($text)) { exit 2 }
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  try {
    if ($Gender -eq "Male") {
      $synth.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::Male, [System.Speech.Synthesis.VoiceAge]::Adult)
    } else {
      $synth.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::Female, [System.Speech.Synthesis.VoiceAge]::Adult)
    }
  } catch {
    # Keep the default installed voice if no gender-specific voice exists.
  }
  # SAPI only accepts -10..10 for Rate and 0..100 for Volume.
  $safeRate = [Math]::Max(-10, [Math]::Min(10, $Rate))
  $safeVolume = [Math]::Max(0, [Math]::Min(100, $Volume))
  $synth.Rate = $safeRate
  $synth.Volume = $safeVolume
  $synth.SetOutputToWaveFile($OutPath)
  # The bundled demo voices have a higher fundamental frequency than the
  # installed Windows voices. SSML prosody reproduces that pitch locally;
  # SAPI clamps pitch at +50%, which still lands in the same register.
  $safePitch = [Math]::Max(0, [Math]::Min(50, $Pitch))
  if ($safePitch -gt 0) {
    $escaped = [System.Security.SecurityElement]::Escape($text)
    $ssml = '<speak version="1.0" xmlns="http://www.w3.org/2001/10/Synthesis" xml:lang="en-US"><prosody pitch="+p' + 'XX' + '%">' + $escaped + '</prosody></speak>'
    $ssml = $ssml -replace '\+pXX%', ('+' + $safePitch + '%')
    $synth.SpeakSsml($ssml)
  } else {
    $synth.Speak($text)
  }
} catch {
  try { $synth.Dispose() } catch {}
  Write-Error $_
  exit 1
}
$synth.Dispose()
exit 0
`;

// Windows System.Speech dictation also runs fully on this machine. The
// recognizer uses the default microphone and never sends audio off-device.
const LISTEN_POWERSHELL_SCRIPT = String.raw`
param(
  [int]$Seconds = 6
)
Add-Type -AssemblyName System.Speech
try {
  $culture = [System.Globalization.CultureInfo]::GetCultureInfo("en-US")
  $engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine($culture)
  try {
    $engine.SetInputToDefaultAudioDevice()
    $engine.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
    $engine.InitialSilenceTimeout = [TimeSpan]::FromSeconds(4)
    $engine.EndSilenceTimeout = [TimeSpan]::FromSeconds(1)
    $result = $engine.Recognize([TimeSpan]::FromSeconds($Seconds))
    if ($result -eq $null) {
      Write-Output "__NO_SPEECH__"
    } else {
      Write-Output ("__OK__" + $result.Text)
    }
  } finally {
    try { $engine.Dispose() } catch {}
  }
} catch {
  Write-Output ("__ERROR__" + $_.Exception.Message)
}
exit 0
`;

function ensureScript() {
  // Rewrite when the script changed so an older cached copy never drops the
  // tone parameters after the tone file is edited.
  let current = "";
  try { current = fs.readFileSync(SCRIPT_PATH, "utf8"); } catch (_) { /* missing */ }
  if (current !== POWERSHELL_SCRIPT) {
    fs.writeFileSync(SCRIPT_PATH, POWERSHELL_SCRIPT, "utf8");
  }
  return SCRIPT_PATH;
}

function ensureListenScript() {
  if (!fs.existsSync(LISTEN_SCRIPT_PATH)) {
    fs.writeFileSync(LISTEN_SCRIPT_PATH, LISTEN_POWERSHELL_SCRIPT, "utf8");
  }
  return LISTEN_SCRIPT_PATH;
}

function cleanSpeechText(value) {
  return String(value || "")
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .trim()
    .slice(0, MAX_TEXT);
}

router.get("/status", (_req, res) => {
  const sapiAvailable = process.platform === "win32" && fs.existsSync(ensureScript());
  const espeakAvailable = process.platform === "win32"
    ? (fs.existsSync(ESPEAK_EXE) && ESPEAK_HAS_LOCAL_DATA)
    : fs.existsSync("/usr/bin/espeak-ng");
  const edgeHelper = fs.existsSync(EDGE_HELPER);
  res.json({
    available: sapiAvailable || espeakAvailable || edgeHelper,
    engine: espeakAvailable ? (sapiAvailable ? "windows-sapi + espeak-ng" : "espeak-ng + edge-tts") : (sapiAvailable ? "windows-sapi" : (edgeHelper ? "edge-tts" : "unavailable")),
    local: true,
    maxCharacters: MAX_TEXT,
    listening: process.platform === "win32",
    listenSeconds: 6,
    toneSource: voiceTone.TONE_FILE,
    espeakAvailable,
    edgeAvailable: edgeHelper && Date.now() >= edgeCooldownUntil,
  });
});

// Adjusted tone profiles from AI/tone_ai_voice/tone.json, mapped to local
// on-device speech parameters. No cloud TTS is involved.
router.get("/tone", (req, res) => {
  res.json(voiceTone.getToneConfig({
    lang: req.query?.lang,
    speed: req.query?.speed,
    tone: req.query?.tone,
  }));
});

// Re-read the local tone file after an edit, without restarting the backend.
router.post("/tone/reload", (req, res) => {
  res.json(voiceTone.reloadToneConfig({
    lang: req.body?.lang || req.query?.lang,
    speed: req.body?.speed || req.query?.speed,
    tone: req.body?.tone || req.query?.tone,
  }));
});

function synthesizeWithSapi(profile, text, outPath, res) {
  const gender = (profile.gender || profile.toneId) === "male" ? "Male" : "Female";
  const script = ensureScript();

  const child = spawn("powershell.exe", [
    "-NoProfile",
    "-NonInteractive",
    "-ExecutionPolicy", "Bypass",
    "-File", script,
    "-OutPath", outPath,
    "-Gender", gender,
    "-Pitch", String(profile.sapiPitch),
    "-Rate", String(profile.sapiRate),
    "-Volume", String(profile.sapiVolume),
  ], { windowsHide: true, stdio: ["pipe", "ignore", "pipe"] });

  return streamLocalAudio(child, text, outPath, res, "Windows SAPI");
}

function synthesizeWithEspeak(profile, text, outPath, res) {
  const voice = profile.liveVoice?.voice || profile.language || "en";
  const variant = profile.espeakVariant || ((profile.gender || profile.toneId) === "male" ? "m3" : "f3");
  const child = spawn(ESPEAK_EXE, [
    "-v", `${voice}+${variant}`,
    "-p", String(profile.espeakPitch),
    "-s", String(profile.espeakRate),
    // Word gap and amplitude are part of each tone's identity so calm/elder
    // voices are noticeably slower and softer, while child/energetic voices
    // are brighter and louder. Both are supported by eSpeak NG for every
    // bundled Indian language.
    "-g", String(profile.espeakGap ?? 0),
    "-a", String(profile.espeakAmplitude ?? 100),
    "-w", outPath,
  ], {
    windowsHide: true,
    stdio: ["pipe", "ignore", "pipe"],
    env: ESPEAK_HAS_LOCAL_DATA ? { ...process.env, ESPEAK_DATA_PATH: ESPEAK_DATA } : process.env,
  });

  return streamLocalAudio(child, text, outPath, res, "eSpeak NG");
}

function streamLocalAudio(child, text, outPath, res, engineLabel) {
  let stderr = "";
  let settled = false;

  const finish = (status, error) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    if (error) {
      try { fs.unlinkSync(outPath); } catch {}
      return res.status(status).json({ error });
    }
    res.sendFile(outPath, { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } }, (err) => {
      try { fs.unlinkSync(outPath); } catch {}
      if (err && !res.headersSent) {
        res.status(500).json({ error: "Could not deliver local speech audio." });
      }
    });
  };

  const timer = setTimeout(() => {
    try { child.kill(); } catch {}
    finish(504, "Local speech synthesis timed out.");
  }, SYNTH_TIMEOUT_MS);

  child.stderr.on("data", (chunk) => { stderr += String(chunk || ""); });
  child.on("error", (err) => finish(500, `Local speech engine failed: ${err.message}`));
  child.on("close", (code) => {
    if (code !== 0) {
      finish(500, stderr.trim() || `${engineLabel} could not generate audio.`);
      return;
    }
    if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 1000) {
      finish(422, `${engineLabel} could not read this text. Try a different language or reply.`);
      return;
    }
    finish(200);
  });

  child.stdin.end(text, "utf8");
  return undefined;
}

function sendAudioFile(res, file, contentType) {
  res.sendFile(file, {
    headers: { "Content-Type": contentType, "Cache-Control": "no-store" },
  }, (err) => {
    if (err && !res.headersSent) {
      res.status(500).json({ error: "Could not deliver speech audio." });
    }
  });
}

function pruneEdgeCache() {
  try {
    const names = fs.readdirSync(EDGE_CACHE_DIR).filter((name) => name.endsWith(".mp3"));
    if (names.length <= 400) return;
    const rows = names.map((name) => {
      const file = path.join(EDGE_CACHE_DIR, name);
      let mtime = 0;
      try { mtime = fs.statSync(file).mtimeMs; } catch (_) { mtime = 0; }
      return { file, mtime };
    }).sort((a, b) => a.mtime - b.mtime);
    rows.slice(0, rows.length - 400).forEach((row) => {
      try { fs.unlinkSync(row.file); } catch (_) { /* ignore */ }
    });
  } catch (_) { /* cache pruning is best effort */ }
}

function edgeCachePath(profile, text) {
  const key = crypto.createHash("sha1")
    .update([
      profile.edgeVoice,
      profile.edgeRate,
      profile.edgePitch,
      profile.edgeVolume,
      profile.edgePitchFactor,
      text,
    ].join("\u0001"))
    .digest("hex");
  return path.join(EDGE_CACHE_DIR, `${key}.mp3`);
}

// Render with the natural Microsoft Edge neural voice. On any failure (offline,
// missing Python package, timeout, empty file) it hands control back to the
// offline engine through `fallback`, so speech never stops working.
function synthesizeWithEdge(profile, text, res, fallback) {
  // Fast path: use the persistent multi-threaded fast_voice_service on port
  // 5055. Send the already-resolved neural voice plus the tone's exact
  // prosody, so every Indian language is spoken by the correct voice with the
  // same tone (previously this only sent a locale/tone that the service could
  // not resolve, which made every language fall back to the Hindi voice).
  const fastPayload = JSON.stringify({
    text,
    voice: profile.edgeVoice,
    locale: profile.locale || "en-IN",
    gender: (profile.gender || "female").toLowerCase(),
    tone: profile.toneId || "warm",
    rate: profile.edgeRate || "+0%",
    pitch: profile.edgePitch || "+0Hz",
    volume: profile.edgeVolume || "+0%",
    pitch_factor: profile.edgePitchFactor || 1,
  });
  const req = http.request(
    {
      hostname: "127.0.0.1",
      port: Number(process.env.VOICE_PORT || 5055),
      path: "/api/synthesize",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(fastPayload),
      },
      timeout: 8000,
    },
    (voiceRes) => {
      if (voiceRes.statusCode === 200) {
        res.setHeader("Content-Type", "audio/mpeg");
        res.setHeader("Cache-Control", "no-store");
        voiceRes.pipe(res);
        return;
      }
      voiceRes.resume();
      synthesizeWithEdgeSubprocess(profile, text, res, fallback);
    }
  );
  req.on("error", () => synthesizeWithEdgeSubprocess(profile, text, res, fallback));
  req.on("timeout", () => {
    req.destroy();
    synthesizeWithEdgeSubprocess(profile, text, res, fallback);
  });
  req.write(fastPayload);
  req.end();
}

function synthesizeWithEdgeSubprocess(profile, text, res, fallback) {
  if (!fs.existsSync(EDGE_HELPER) || edgeCooldownUntil > Date.now()) {
    return fallback();
  }
  try {
    fs.mkdirSync(EDGE_CACHE_DIR, { recursive: true });
  } catch (_) {
    return fallback();
  }

  const finalPath = edgeCachePath(profile, text);
  if (fs.existsSync(finalPath)) {
    try {
      if (fs.statSync(finalPath).size >= 1000) return sendAudioFile(res, finalPath, "audio/mpeg");
    } catch (_) { /* re-render below */ }
  }

  const partPath = `${finalPath}.${crypto.randomUUID()}.part`;
  const payload = JSON.stringify({
    text,
    voice: profile.edgeVoice,
    rate: profile.edgeRate || "+0%",
    pitch: profile.edgePitch || "+0Hz",
    volume: profile.edgeVolume || "+0%",
    pitch_factor: profile.edgePitchFactor || 1,
    out: partPath,
  });

  let child;
  try {
    child = spawn(PYTHON_BIN, [EDGE_HELPER], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    });
  } catch (_) {
    edgeCooldownUntil = Date.now() + EDGE_COOLDOWN_MS;
    return fallback();
  }

  let timer = null;
  let settled = false;
  let stderr = "";

  const fail = () => {
    if (settled) return;
    settled = true;
    if (timer) clearTimeout(timer);
    try { fs.unlinkSync(partPath); } catch (_) { /* ignore */ }
    // Skip the network attempt for a minute so repeated replies stay fast
    // while the machine is offline.
    edgeCooldownUntil = Date.now() + EDGE_COOLDOWN_MS;
    if (!res.headersSent) fallback();
  };

  timer = setTimeout(() => {
    try { child.kill(); } catch (_) { /* ignore */ }
    fail();
  }, EDGE_TIMEOUT_MS);

  child.stderr.on("data", (chunk) => { stderr += String(chunk || ""); });
  child.stdout.on("data", () => { /* the MP3 file is the real result */ });
  child.on("error", fail);
  child.on("close", (code) => {
    if (settled) return;
    if (code !== 0) return fail();
    let size = 0;
    try { size = fs.statSync(partPath).size; } catch (_) { size = 0; }
    if (size < 1000) return fail();
    try {
      fs.renameSync(partPath, finalPath);
    } catch (_) {
      try {
        fs.copyFileSync(partPath, finalPath);
        fs.unlinkSync(partPath);
      } catch (__) {
        return fail();
      }
    }
    settled = true;
    if (timer) clearTimeout(timer);
    pruneEdgeCache();
    return sendAudioFile(res, finalPath, "audio/mpeg");
  });

  child.stdin.on("error", () => { /* surfaced by the close handler */ });
  child.stdin.end(payload, "utf8");
  return undefined;
}

router.post("/synthesize", (req, res) => {
  const isWin = process.platform === "win32";
  const hasLinuxEspeak = !isWin && fs.existsSync("/usr/bin/espeak-ng");

  const text = cleanSpeechText(req.body?.text);
  if (!text) return res.status(400).json({ error: "Text is required for speech synthesis." });

  const persona = String(req.body?.persona || "Anaya");
  const lang = voiceTone.normalizeLang(req.body?.lang);
  const speed = voiceTone.normalizeSpeed(req.body?.speed);

  // Read the user's message (not the reply). A distressed or emergency message
  // switches to the calm voice; other intents only nudge rate/pitch/volume so
  // the selected tone stays recognisable. Without user text the tone is used
  // exactly as chosen.
  const nlp = voiceNlp.analyze(req.body?.user_text);
  const toneForReply = nlp.tone || req.body?.tone;
  let profile = voiceTone.getToneProfile(persona, { lang, speed, tone: toneForReply });
  profile = voiceTone.withNlpProsody(profile, nlp);
  res.setHeader("X-Voice-Intent", nlp.intent);
  res.setHeader("X-Voice-Tone", profile.toneId);

  // Offline fallback. English normally keeps the natural Windows SAPI voice;
  // tones that declare their own eSpeak variant use the bundled engine so they
  // still have a distinct speaker. Every Indian language uses eSpeak NG
  // because Windows does not ship those voices by default.
  const fallback = () => {
    const outPath = path.join(os.tmpdir(), `pashusahay-tts-${crypto.randomUUID()}.wav`);
    if (profile.engine === "espeak-ng" || !isWin) {
      const hasEspeak = isWin ? (fs.existsSync(ESPEAK_EXE) && ESPEAK_HAS_LOCAL_DATA) : hasLinuxEspeak;
      if (!hasEspeak) {
        if (isWin && lang === "en") return synthesizeWithSapi(profile, text, outPath, res);
        return res.status(503).json({ error: "The bundled offline Indian-language voice is missing on this device." });
      }
      return synthesizeWithEspeak(profile, text, outPath, res);
    }
    return synthesizeWithSapi(profile, text, outPath, res);
  };

  // Prefer the natural neural voice when this language has one. It is the
  // same voice family as the demo MP3s in AI/tone_ai_voice/voices/.
  if (profile.edgeVoice) {
    return synthesizeWithEdge(profile, text, res, fallback);
  }

  return fallback();
});

router.post("/listen", (req, res) => {
  if (process.platform !== "win32") {
    return res.status(501).json({ error: "Local microphone recognition is only available on Windows." });
  }
  if (listenBusy) {
    return res.status(429).json({ error: "The microphone is already capturing another message. Please wait." });
  }

  const requested = Number.parseInt(req.body?.seconds, 10);
  const seconds = Math.min(
    LISTEN_MAX_SECONDS,
    Math.max(LISTEN_MIN_SECONDS, Number.isFinite(requested) ? requested : 6)
  );
  const script = ensureListenScript();

  let child;
  try {
    child = spawn("powershell.exe", [
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy", "Bypass",
      "-File", script,
      "-Seconds", String(seconds),
    ], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  } catch (err) {
    return res.status(500).json({ error: `Could not start local microphone recognition: ${err.message}` });
  }

  listenBusy = true;
  let settled = false;
  let timer = null;
  let stdout = "";
  let stderr = "";

  const finish = (status, payload) => {
    if (settled) return;
    settled = true;
    if (timer) clearTimeout(timer);
    listenBusy = false;
    if (!res.headersSent) res.status(status).json(payload);
  };

  timer = setTimeout(() => {
    try { child.kill(); } catch {}
    finish(504, { error: "Local microphone recognition timed out. Please try again." });
  }, seconds * 1000 + LISTEN_TIMEOUT_PAD_MS);

  child.stdout.on("data", (chunk) => { stdout += String(chunk || ""); });
  child.stderr.on("data", (chunk) => { stderr += String(chunk || ""); });
  child.on("error", (err) => finish(500, { error: `Local microphone engine failed: ${err.message}` }));
  child.on("close", () => {
    const lines = stdout.replace(/\r/g, "").split("\n").map((line) => line.trim()).filter(Boolean);
    const okLine = lines.find((line) => line.startsWith("__OK__"));
    if (okLine) {
      const heard = okLine.slice("__OK__".length).replace(/\s+/g, " ").trim().slice(0, 2000);
      if (!heard) {
        finish(422, { error: "No speech detected. Tap the mic and try again." });
        return;
      }
      finish(200, { text: heard, engine: "windows-sapi", local: true });
      return;
    }
    if (lines.some((line) => line === "__NO_SPEECH__")) {
      finish(422, { error: "No speech detected. Tap the mic and try again." });
      return;
    }
    const errorLine = lines.find((line) => line.startsWith("__ERROR__"));
    const detail = errorLine ? errorLine.slice("__ERROR__".length).trim() : "";
    finish(503, {
      error: detail
        ? `Local microphone recognition is unavailable: ${detail}`
        : (stderr.trim() || "Local microphone recognition is unavailable on this device."),
    });
  });

  return undefined;
});

module.exports = router;
