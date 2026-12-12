"""One-shot Edge neural TTS renderer used by the local backend.

The backend passes a JSON object on stdin:

    {"text": "...", "voice": "bn-IN-TanishaaNeural",
     "rate": "+0%", "pitch": "+0Hz", "volume": "+0%",
     "pitch_factor": 1.0, "out": "C:\\...\\file.mp3"}

and this script writes the MP3 with `edge-tts`.  It exists so the Node backend
can offer the same natural voices that the reference files in `voices/` were
made with.  When the machine is offline (or the package is missing) the caller
falls back to the bundled offline eSpeak NG engine.

`pitch_factor` optionally shifts the whole voice (pitch *and* formants) with
ffmpeg's rubberband filter.  This is what makes the child, elder, calm and
energetic tones sound like different speakers instead of the same adult voice
at a slightly different speed.
"""

import asyncio
import json
import os
import shutil
import subprocess
import sys


def _ffmpeg_path():
    try:
        import imageio_ffmpeg  # bundled with the project's Python setup
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return shutil.which("ffmpeg")


def apply_pitch_shift(src, dst, factor):
    """Shift pitch and formants together while keeping the same duration."""
    if not factor or abs(factor - 1.0) < 0.01:
        os.replace(src, dst)
        return
    ffmpeg = _ffmpeg_path()
    if not ffmpeg:
        os.replace(src, dst)
        return
    try:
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
            try:
                os.remove(src)
            except OSError:
                pass
            return
    except Exception:
        pass
    # Never lose the audio just because the optional shift failed.
    if not os.path.exists(dst) or os.path.getsize(dst) < 1000:
        os.replace(src, dst)


def render(payload):
    import edge_tts

    text = str(payload.get("text") or "").strip()
    voice = str(payload.get("voice") or "").strip()
    out = str(payload.get("out") or "").strip()
    if not text or not voice or not out:
        raise ValueError("text, voice and out are required")

    rate = str(payload.get("rate") or "+0%")
    pitch = str(payload.get("pitch") or "+0Hz")
    volume = str(payload.get("volume") or "+0%")
    try:
        factor = float(payload.get("pitch_factor") or 1.0)
    except (TypeError, ValueError):
        factor = 1.0
    factor = min(1.6, max(0.6, factor))

    raw = out + ".raw.mp3"

    async def _run():
        communicator = edge_tts.Communicate(
            text,
            voice=voice,
            rate=rate,
            pitch=pitch,
            volume=volume,
        )
        await communicator.save(raw)

    last_error = None
    for attempt in range(1, 3):
        try:
            for stale in (raw, out):
                if os.path.exists(stale):
                    os.remove(stale)
            asyncio.run(_run())
            if os.path.exists(raw) and os.path.getsize(raw) >= 1000:
                apply_pitch_shift(raw, out, factor)
                if os.path.exists(out) and os.path.getsize(out) >= 1000:
                    return
            last_error = RuntimeError("edge-tts produced no audio")
        except Exception as exc:  # transient network closes are common
            last_error = exc
    raise RuntimeError(str(last_error) if last_error else "edge-tts failed")


def main():
    try:
        payload = json.loads(sys.stdin.read() or "{}")
        render(payload)
        print(json.dumps({"ok": True, "path": payload.get("out")}))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
