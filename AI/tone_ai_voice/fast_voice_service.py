"""
Fast Multi-Threaded Voice Service for PashuSahaya (Anaya female & Arjun male
across every supported Indian language), with ONE consistent tone.

The same idea as the standalone `tone` generator:
  * a neural Microsoft Edge voice is chosen per language + gender,
  * the selected tone (tone.json) supplies the exact rate / pitch / volume /
    pitch-format shift, and those same values are applied to every language,
  * so switching from Hindi to Tamil to Bengali keeps the same voice character.

Supports:
1. Direct Python import:
   `synthesize_for_chat(text, locale="hi-IN", gender="female", tone="warm")`
   returning MP3 bytes or a base64 data URI so the chat answer + voice can be
   sent together to the UI.
2. HTTP API on port 5055 (`/api/chat-voice`, `/api/synthesize`, `/api/voices`,
   `/api/health`). The Node backend passes the already-resolved neural `voice`
   plus the tone prosody so there is a single source of truth for the tone.
"""

import asyncio
import base64
import io
import json
import os
import queue
import re
import shutil
import subprocess
import tempfile
import threading
from collections import OrderedDict
from flask import Flask, request, jsonify, Response, stream_with_context
from flask_cors import CORS
import edge_tts
from nlp_engine import get_nlp_prosody

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
TONE_FILE = os.path.join(BASE_DIR, "tone.json")

# Neural voices Microsoft Edge actually exposes for Indian languages. Any
# language without a neural voice (Assamese, Odia, Punjabi, Sindhi, Konkani,
# Bodo, Dogri, Kashmiri, Maithili, Manipuri, Sanskrit, Santali) keeps the
# bundled offline eSpeak NG engine in the Node backend, so it never silently
# borrows the wrong language.
INDIAN_VOICES = {
    "en-IN": {"female": "en-IN-NeerjaNeural",   "male": "en-IN-PrabhatNeural"},
    "bn-IN": {"female": "bn-IN-TanishaaNeural", "male": "bn-IN-BashkarNeural"},
    "gu-IN": {"female": "gu-IN-DhwaniNeural",   "male": "gu-IN-NiranjanNeural"},
    "hi-IN": {"female": "hi-IN-SwaraNeural",    "male": "hi-IN-MadhurNeural"},
    "kn-IN": {"female": "kn-IN-SapnaNeural",    "male": "kn-IN-GaganNeural"},
    "ml-IN": {"female": "ml-IN-SobhanaNeural",  "male": "ml-IN-MidhunNeural"},
    "mr-IN": {"female": "mr-IN-AarohiNeural",   "male": "mr-IN-ManoharNeural"},
    "ne-NP": {"female": "ne-NP-HemkalaNeural",  "male": "ne-NP-SagarNeural"},
    "ta-IN": {"female": "ta-IN-PallaviNeural",  "male": "ta-IN-ValluvarNeural"},
    "te-IN": {"female": "te-IN-ShrutiNeural",   "male": "te-IN-MohanNeural"},
    "ur-IN": {"female": "ur-IN-GulNeural",      "male": "ur-IN-SalmanNeural"},
}

# Short language code -> neural locale. Used when a caller does not already
# send the full voice name.
LOCALE_BY_LANG = {
    "en": "en-IN",
    "bn": "bn-IN",
    "gu": "gu-IN",
    "hi": "hi-IN",
    "kn": "kn-IN",
    "ml": "ml-IN",
    "mr": "mr-IN",
    "ne": "ne-NP",
    "ta": "ta-IN",
    "te": "te-IN",
    "ur": "ur-IN",
}

# Generic presets mirror the standalone tone app. They are the fallback when a
# tone id is not declared in tone.json.
TONE_PRESETS = {
    "neutral":      {"rate": "+0%",  "pitch": "+0Hz",  "volume": "+0%"},
    "calm":         {"rate": "-12%", "pitch": "-15Hz", "volume": "-5%"},
    "warm":         {"rate": "-6%",  "pitch": "-5Hz",  "volume": "+0%"},
    "professional": {"rate": "+2%",  "pitch": "-8Hz",  "volume": "+5%"},
    "energetic":    {"rate": "+14%", "pitch": "+18Hz", "volume": "+10%"},
    "dramatic":     {"rate": "-10%", "pitch": "-22Hz", "volume": "+8%"},
    "cheerful":     {"rate": "+8%",  "pitch": "+12Hz", "volume": "+5%"},
}

# Persistent background asyncio event loop for zero-overhead multi-threaded TTS
_bg_loop = asyncio.new_event_loop()


def _start_bg_loop(loop: asyncio.AbstractEventLoop):
    asyncio.set_event_loop(loop)
    loop.run_forever()


_loop_thread = threading.Thread(target=_start_bg_loop, args=(_bg_loop,), daemon=True)
_loop_thread.start()


def _run_async(coro):
    return asyncio.run_coroutine_threadsafe(coro, _bg_loop).result()


_AUDIO_CACHE: OrderedDict[tuple, bytes] = OrderedDict()
_AUDIO_CACHE_LOCK = threading.Lock()
_MAX_AUDIO_CACHE = 128

_RATE_RE = re.compile(r"^[+-]?\d{1,3}%$")
_HZ_RE = re.compile(r"^[+-]?\d{1,3}Hz$")


def _valid_pct(value, fallback="+0%"):
    raw = str(value if value is not None else "").strip()
    return raw if _RATE_RE.match(raw) else fallback


def _valid_hz(value, fallback="+0Hz"):
    raw = str(value if value is not None else "").strip()
    return raw if _HZ_RE.match(raw) else fallback


def _valid_factor(value, fallback=1.0):
    try:
        n = float(value)
    except (TypeError, ValueError):
        return fallback
    return max(0.6, min(1.6, n))


# tone.json is re-read when it changes so editing a tone does not need a
# service restart.
_tone_cache = None
_tone_mtime = 0.0


def _tone_config():
    global _tone_cache, _tone_mtime
    try:
        mtime = os.path.getmtime(TONE_FILE)
    except OSError:
        mtime = 0.0
    if _tone_cache is None or (mtime and mtime != _tone_mtime):
        try:
            with open(TONE_FILE, "r", encoding="utf-8") as handle:
                _tone_cache = json.load(handle)
            _tone_mtime = mtime
        except Exception:
            if _tone_cache is None:
                _tone_cache = {}
    return _tone_cache or {}


def _tone_entry(tone_id):
    """Return the edge prosody declared for a tone in tone.json, if any."""
    tone = (_tone_config().get("tones") or {}).get(str(tone_id or ""))
    if not isinstance(tone, dict):
        return None
    voice = tone.get("voice") or {}
    return {
        "rate": voice.get("edge_rate"),
        "pitch": voice.get("edge_pitch"),
        "volume": voice.get("edge_volume"),
        "pitch_factor": voice.get("edge_pitch_factor"),
        "gender": voice.get("gender"),
    }


def _normalize_locale(locale):
    raw = str(locale or "").strip()
    if raw in INDIAN_VOICES:
        return raw
    base = raw.lower().replace("_", "-").split("-")[0]
    return LOCALE_BY_LANG.get(base, "")


def resolve_voice(locale: str = "hi-IN", gender: str = "female", voice: str = None):
    """Pick the neural voice for a locale/gender, or honour an explicit one."""
    explicit = str(voice or "").strip()
    if explicit:
        return explicit
    loc = _normalize_locale(locale)
    if not loc:
        return None
    key = "male" if str(gender or "female").lower() == "male" else "female"
    return INDIAN_VOICES[loc][key]


def _compute_prosody(
    text: str,
    tone: str,
    nlp_prosody: bool = True,
    rate: str = None,
    pitch: str = None,
    volume: str = None,
    pitch_factor: float = None,
):
    """
    Return (rate, pitch, volume, pitch_factor).

    When the backend sends explicit values (or tone.json declares the tone)
    those exact values are used for every language, so the tone is locked.
    NLP intent shifts are only applied to the generic fallback presets.
    """
    locked = rate is not None or pitch is not None or volume is not None
    entry = _tone_entry(tone)
    if entry is not None:
        locked = True

    if entry is not None:
        base_rate = entry.get("rate")
        base_pitch = entry.get("pitch")
        base_volume = entry.get("volume")
        base_factor = entry.get("pitch_factor")
    elif str(tone or "").lower() in TONE_PRESETS:
        preset = TONE_PRESETS[str(tone).lower()]
        base_rate, base_pitch, base_volume = preset["rate"], preset["pitch"], preset["volume"]
        base_factor = 1.0
    else:
        preset = TONE_PRESETS["warm"]
        base_rate, base_pitch, base_volume = preset["rate"], preset["pitch"], preset["volume"]
        base_factor = 1.0

    final_rate = _valid_pct(rate if rate is not None else base_rate, "+0%")
    final_pitch = _valid_hz(pitch if pitch is not None else base_pitch, "+0Hz")
    final_volume = _valid_pct(volume if volume is not None else base_volume, "+0%")
    final_factor = _valid_factor(pitch_factor if pitch_factor is not None else base_factor, 1.0)

    if nlp_prosody and not locked:
        try:
            _, rate_delta, pitch_delta = get_nlp_prosody(text)
        except Exception:
            rate_delta = pitch_delta = 0
        rate_val = int(final_rate.replace("%", "").replace("+", ""))
        pitch_val = int(final_pitch.replace("Hz", "").replace("+", ""))
        rate_val = max(-50, min(50, rate_val + rate_delta))
        pitch_val = max(-50, min(50, pitch_val + pitch_delta))
        final_rate = f"{'+' if rate_val >= 0 else ''}{rate_val}%"
        final_pitch = f"{'+' if pitch_val >= 0 else ''}{pitch_val}Hz"

    return final_rate, final_pitch, final_volume, final_factor


async def _generate_bytes(text, voice, rate, pitch, volume):
    comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch, volume=volume)
    buf = io.BytesIO()
    async for chunk in comm.stream():
        if chunk["type"] == "audio":
            buf.write(chunk["data"])
    return buf.getvalue()


def _ffmpeg_path():
    try:
        import imageio_ffmpeg  # bundled with the project's Python setup
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return shutil.which("ffmpeg")


def _pitch_shift(raw: bytes, factor: float) -> bytes:
    """Shift pitch *and* formants so child/elder/calm sound like new speakers."""
    if not raw or not factor or abs(factor - 1.0) < 0.01:
        return raw
    ffmpeg = _ffmpeg_path()
    if not ffmpeg:
        return raw
    tmpdir = tempfile.mkdtemp(prefix="psl-voice-")
    src = os.path.join(tmpdir, "in.mp3")
    dst = os.path.join(tmpdir, "out.mp3")
    try:
        with open(src, "wb") as handle:
            handle.write(raw)
        subprocess.run(
            [
                ffmpeg, "-v", "quiet", "-y",
                "-i", src,
                "-filter:a", f"rubberband=pitch={factor:.4f}:formant=shifted",
                "-c:a", "libmp3lame", "-b:a", "48k",
                dst,
            ],
            check=True,
            capture_output=True,
        )
        if os.path.exists(dst) and os.path.getsize(dst) >= 1000:
            with open(dst, "rb") as handle:
                return handle.read()
    except Exception:
        pass
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)
    # Never lose the audio just because the optional shift failed.
    return raw


def synthesize_for_chat(
    text: str,
    locale: str = "hi-IN",
    gender: str = "female",
    tone: str = "warm",
    nlp_prosody: bool = True,
    as_data_uri: bool = False,
    voice: str = None,
    rate: str = None,
    pitch: str = None,
    volume: str = None,
    pitch_factor: float = None,
) -> bytes | str:
    """
    Generate voice MP3 for a chat reply before sending to the UI.
    Returns raw MP3 bytes (or a base64 `data:audio/mpeg;base64,...` if
    as_data_uri=True).
    """
    clean_text = (text or "").strip()
    if not clean_text:
        return "" if as_data_uri else b""

    resolved_voice = resolve_voice(locale, gender, voice)
    if not resolved_voice:
        raise ValueError(f"No neural voice is available for locale '{locale}'.")

    final_rate, final_pitch, final_volume, final_factor = _compute_prosody(
        clean_text, tone, nlp_prosody, rate, pitch, volume, pitch_factor
    )
    cache_key = (clean_text, resolved_voice, final_rate, final_pitch, final_volume, round(final_factor, 4))

    with _AUDIO_CACHE_LOCK:
        cached = _AUDIO_CACHE.get(cache_key)
        if cached is not None:
            _AUDIO_CACHE.move_to_end(cache_key)
            if as_data_uri:
                return "data:audio/mpeg;base64," + base64.b64encode(cached).decode("ascii")
            return cached

    raw = _run_async(_generate_bytes(clean_text, resolved_voice, final_rate, final_pitch, final_volume))
    raw = _pitch_shift(raw, final_factor)

    with _AUDIO_CACHE_LOCK:
        _AUDIO_CACHE[cache_key] = raw
        if len(_AUDIO_CACHE) > _MAX_AUDIO_CACHE:
            _AUDIO_CACHE.popitem(last=False)

    if as_data_uri:
        return "data:audio/mpeg;base64," + base64.b64encode(raw).decode("ascii")
    return raw


def _payload_prosody(data):
    """Read the tone/prosody fields shared by both HTTP endpoints."""
    text = (data.get("text") or "").strip()
    tone = data.get("tone") or "warm"
    return {
        "text": text,
        "locale": data.get("locale") or "hi-IN",
        "gender": data.get("gender") or "female",
        "voice": data.get("voice"),
        "tone": tone,
        "rate": data.get("rate"),
        "pitch": data.get("pitch"),
        "volume": data.get("volume"),
        "pitch_factor": data.get("pitch_factor"),
        "nlp_prosody": bool(data.get("nlp_prosody", True)),
    }


app = Flask(__name__)
CORS(app)


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "service": "pashusahaya-tone-ai-voice",
        "voices": list(INDIAN_VOICES.keys()),
        "tones": list(TONE_PRESETS.keys()),
    })


@app.route("/api/voices", methods=["GET"])
def voices():
    return jsonify({
        "indian_voices": INDIAN_VOICES,
        "tones": list(TONE_PRESETS.keys()),
    })


@app.route("/api/chat-voice", methods=["POST"])
def chat_voice():
    """Return synchronized chat answer + base64 MP3 audio in one JSON payload."""
    args = _payload_prosody(request.get_json(silent=True) or {})
    if not args["text"]:
        return jsonify({"error": "Text is required"}), 400

    try:
        audio_uri = synthesize_for_chat(as_data_uri=True, **args)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": f"Voice synthesis failed: {exc}"}), 502

    voice = resolve_voice(args["locale"], args["gender"], args["voice"])
    final_rate, final_pitch, final_volume, final_factor = _compute_prosody(
        args["text"], args["tone"], args["nlp_prosody"],
        args["rate"], args["pitch"], args["volume"], args["pitch_factor"],
    )
    return jsonify({
        "text": args["text"],
        "locale": _normalize_locale(args["locale"]) or args["locale"],
        "gender": args["gender"],
        "voice": voice,
        "tone": args["tone"],
        "rate": final_rate,
        "pitch": final_pitch,
        "volume": final_volume,
        "pitch_factor": final_factor,
        "audio_data_uri": audio_uri,
    })


@app.route("/api/synthesize", methods=["POST"])
def synthesize_stream():
    """Real-time chunked MP3 streaming endpoint (tone-locked per language)."""
    args = _payload_prosody(request.get_json(silent=True) or {})
    text = args["text"]
    if not text:
        return jsonify({"error": "Text is required"}), 400

    voice = resolve_voice(args["locale"], args["gender"], args["voice"])
    if not voice:
        return jsonify({"error": f"No neural voice is available for locale '{args['locale']}'."}), 400

    final_rate, final_pitch, final_volume, final_factor = _compute_prosody(
        text, args["tone"], args["nlp_prosody"],
        args["rate"], args["pitch"], args["volume"], args["pitch_factor"],
    )
    cache_key = (text, voice, final_rate, final_pitch, final_volume, round(final_factor, 4))

    with _AUDIO_CACHE_LOCK:
        cached = _AUDIO_CACHE.get(cache_key)
        if cached is not None:
            _AUDIO_CACHE.move_to_end(cache_key)
            return Response(cached, mimetype="audio/mpeg", headers={"Cache-Control": "no-store"})

    # A formant shift needs the whole clip, so buffer only for those tones.
    if abs(final_factor - 1.0) >= 0.01:
        raw = _run_async(_generate_bytes(text, voice, final_rate, final_pitch, final_volume))
        raw = _pitch_shift(raw, final_factor)
        with _AUDIO_CACHE_LOCK:
            _AUDIO_CACHE[cache_key] = raw
            if len(_AUDIO_CACHE) > _MAX_AUDIO_CACHE:
                _AUDIO_CACHE.popitem(last=False)
        return Response(raw, mimetype="audio/mpeg", headers={"Cache-Control": "no-store"})

    chunk_queue: queue.Queue = queue.Queue()
    _DONE = object()

    async def _stream():
        collected = io.BytesIO()
        try:
            comm = edge_tts.Communicate(
                text=text, voice=voice,
                rate=final_rate, pitch=final_pitch, volume=final_volume,
            )
            async for chunk in comm.stream():
                if chunk["type"] == "audio":
                    data_bytes = chunk["data"]
                    collected.write(data_bytes)
                    chunk_queue.put(data_bytes)
            raw = collected.getvalue()
            if raw:
                with _AUDIO_CACHE_LOCK:
                    _AUDIO_CACHE[cache_key] = raw
                    if len(_AUDIO_CACHE) > _MAX_AUDIO_CACHE:
                        _AUDIO_CACHE.popitem(last=False)
        except Exception as exc:
            chunk_queue.put(exc)
        finally:
            chunk_queue.put(_DONE)

    asyncio.run_coroutine_threadsafe(_stream(), _bg_loop)

    def _gen_chunks():
        while True:
            item = chunk_queue.get()
            if item is _DONE:
                break
            if isinstance(item, Exception):
                break
            yield item

    return Response(stream_with_context(_gen_chunks()), mimetype="audio/mpeg")


if __name__ == "__main__":
    port = int(os.environ.get("VOICE_PORT", 5055))
    app.run(host="127.0.0.1", port=port, debug=False, threaded=True)
