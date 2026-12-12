"""
Build the local reference voice bank for PashuSahay.

What this does
--------------
1. Downloads short neural reference samples (edge-tts, one-time build step) for
   the Indian locales Microsoft Edge exposes: en-IN, bn-IN, gu-IN, hi-IN,
   kn-IN, ml-IN, mr-IN, ne-NP, ta-IN, te-IN, ur-IN.
2. Renders the same reference text with the bundled offline eSpeak NG engine for
   the languages that have a native eSpeak voice but no Edge neural voice:
   Assamese, Konkani, Odia, Punjabi, Sindhi.
3. Measures the median fundamental frequency (f0) of every normal-speed sample
   so the runtime tone mapper can reproduce the same register with the voices
   installed on the user's machine.

Runtime never calls edge-tts; the MP3/WAV files and index.json are the only
artifacts used at runtime. All playback stays local.

Usage:  python build_voice_bank.py
"""

import asyncio
import json
import os
import shutil
import subprocess
import time
import wave
from datetime import datetime, timezone

import imageio_ffmpeg
import numpy as np

ROOT = os.path.dirname(os.path.abspath(__file__))
BANK_DIR = os.path.join(ROOT, "voice_bank")
ESPEAK_DIR = os.path.join(ROOT, "espeak")
ESPEAK_EXE = os.path.join(ESPEAK_DIR, "espeak-ng.exe")
ESPEAK_DATA = os.path.join(ESPEAK_DIR, "espeak-ng-data")
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
SR = 16000
SPEEDS = ("slow", "normal", "fast")
EDGE_RATE = {"slow": "-15%", "normal": "+0%", "fast": "+20%"}
ESPEAK_WPM = {"slow": 145, "normal": 170, "fast": 205}
VARIANTS = {"male": "m3", "female": "f3"}

# One reference sentence per language: greeting + real animal-welfare vocabulary.
SAMPLES = {
    "en": "Hello, I am Anaya, your animal care assistant. Tell me the symptoms of the sick animal, and I will guide you with careful first aid and advice.",
    "as": "নমস্কাৰ, মই অনায়া, আপোনাৰ পশু সেৱা সহায়িকা। অসুস্থ পশুৰ লক্ষণ কওক, মই সাৱধানে প্ৰাথমিক চিকিৎসা আৰু পৰামৰ্শ দিম।",
    "bn": "নমস্কার, আমি অনায়া, আপনার পশু সেবা সহায়ক। অসুস্থ পশুর লক্ষণ বলুন, আমি সাবধানে প্রাথমিক চিকিৎসা ও পরামর্শ দেব।",
    "gu": "નમસ્તે, હું અનાયા છું, તમારી પશુ સેવા સહાયક. બીમાર પશુના લક્ષણ જણાવો, હું કાળજીપૂર્વક પ્રાથમિક સારવાર અને સલાહ આપીશ.",
    "hi": "नमस्ते, मैं अनाया हूँ, आपकी पशु सेवा सहायक। बीमार पशु के लक्षण बताइए, मैं सावधानी से प्राथमिक उपचार और सलाह दूँगी।",
    "kn": "ನಮಸ್ಕಾರ, ನಾನು ಅನಾಯಾ, ನಿಮ್ಮ ಪಶು ಸೇವಾ ಸಹಾಯಕಿ. ಅಸ್ವಸ್ಥ ಪ್ರಾಣಿಯ ಲಕ್ಷಣಗಳನ್ನು ಹೇಳಿ, ನಾನು ಎಚ್ಚರಿಕೆಯಿಂದ ಪ್ರಥಮ ಚಿಕಿತ್ಸೆ ಮತ್ತು ಸಲಹೆ ನೀಡುತ್ತೇನೆ.",
    "kok": "नमस्कार, हांव अनाया, तुमची पशु सेवा सहाय्यक. दुयेंत जनावराचीं लक्षणां सांगात, हांव काळजीपूर्वक प्रथमोपचार आनी सल्लो दितलों.",
    "ml": "നമസ്കാരം, ഞാൻ അനായ, നിങ്ങളുടെ മൃഗസേവന സഹായി. രോഗിയായ മൃഗത്തിന്റെ ലക്ഷണങ്ങൾ പറയൂ, ഞാൻ ശ്രദ്ധയോടെ പ്രഥമശുശ്രൂഷയും ഉപദേശവും നൽകാം.",
    "mr": "नमस्कार, मी अनाया, तुमची पशु सेवा सहाय्यक. आजारी प्राण्याची लक्षणे सांगा, मी काळजीपूर्वक प्रथमोपचार आणि सल्ला देईन.",
    "ne": "नमस्ते, म अनाया हुँ, तपाईंको पशु सेवा सहायक। बिरामी पशुको लक्षण बताउनुहोस्, म सावधानीपूर्वक प्राथमिक उपचार र सल्ला दिन्छु।",
    "or": "ନମସ୍କାର, ମୁଁ ଅନାୟା, ଆପଣଙ୍କ ପଶୁ ସେବା ସହାୟିକା। ଅସୁସ୍ଥ ପଶୁର ଲକ୍ଷଣ କୁହନ୍ତୁ, ମୁଁ ଯତ୍ନର ସହ ପ୍ରାଥମିକ ଚିକିତ୍ସା ଏବଂ ପରାମର୍ଶ ଦେବି।",
    "pa": "ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਮੈਂ ਅਨਾਇਆ ਹਾਂ, ਤੁਹਾਡੀ ਪਸ਼ੂ ਸੇਵਾ ਸਹਾਇਕ। ਬਿਮਾਰ ਪਸ਼ੂ ਦੇ ਲੱਛਣ ਦੱਸੋ, ਮੈਂ ਧਿਆਨ ਨਾਲ ਮੁੱਢਲੀ ਸਹਾਇਤਾ ਅਤੇ ਸਲਾਹ ਦਿਆਂਗੀ।",
    "sd": "سلام، مان انايا آهيان، توهان جي پشو خدمت مددگار. بيمار جانور جون نشانيون ٻڌايو، مان احتياط سان ابتدائي مدد ۽ صلاح ڏيندس.",
    "ta": "வணக்கம், நான் அனாயா, உங்கள் கால்நடை சேவை உதவியாளர். நோய்வாய்ப்பட்ட விலங்கின் அறிகுறிகளைச் சொல்லுங்கள், நான் கவனமாக முதலுதவி மற்றும் ஆலோசனை வழங்குவேன்.",
    "te": "నమస్కారం, నేను అనాయా, మీ పశు సేవా సహాయకురాలు. అనారోగ్యంతో ఉన్న జంతువు లక్షణాలు చెప్పండి, నేను జాగ్రత్తగా ప్రథమ చికిత్స మరియు సలహా ఇస్తాను.",
    "ur": "السلام علیکم، میں انایا ہوں، آپ کی پشو خدمت معاون۔ بیمار جانور کی علامات بتائیں، میں احتیاط سے ابتدائی طبی امداد اور مشورہ دوں گی۔",
}

# code -> {locale, edge male/female or None, espeak voice or None, fallback bank/live voice}
LANGUAGES = [
    {"code": "en", "name": "English (India)", "native": "English", "locale": "en-IN", "edge": ("en-IN-PrabhatNeural", "en-IN-NeerjaNeural"), "espeak": "en"},
    {"code": "as", "name": "Assamese", "native": "অসমীয়া", "locale": "as-IN", "edge": None, "espeak": "as"},
    {"code": "bn", "name": "Bengali", "native": "বাংলা", "locale": "bn-IN", "edge": ("bn-IN-BashkarNeural", "bn-IN-TanishaaNeural"), "espeak": "bn"},
    {"code": "brx", "name": "Bodo", "native": "बड़ो", "locale": "brx-IN", "edge": None, "espeak": None, "fallback": "hi"},
    {"code": "doi", "name": "Dogri", "native": "डोगरी", "locale": "doi-IN", "edge": None, "espeak": None, "fallback": "hi"},
    {"code": "gu", "name": "Gujarati", "native": "ગુજરાતી", "locale": "gu-IN", "edge": ("gu-IN-NiranjanNeural", "gu-IN-DhwaniNeural"), "espeak": "gu"},
    {"code": "hi", "name": "Hindi", "native": "हिन्दी", "locale": "hi-IN", "edge": ("hi-IN-MadhurNeural", "hi-IN-SwaraNeural"), "espeak": "hi"},
    {"code": "kn", "name": "Kannada", "native": "ಕನ್ನಡ", "locale": "kn-IN", "edge": ("kn-IN-GaganNeural", "kn-IN-SapnaNeural"), "espeak": "kn"},
    {"code": "ks", "name": "Kashmiri", "native": "کٲشُر / कॉशुर", "locale": "ks-IN", "edge": None, "espeak": None, "fallback": "ur"},
    {"code": "kok", "name": "Konkani", "native": "कोंकणी", "locale": "kok-IN", "edge": None, "espeak": "kok"},
    {"code": "mai", "name": "Maithili", "native": "मैथिली", "locale": "mai-IN", "edge": None, "espeak": None, "fallback": "hi"},
    {"code": "ml", "name": "Malayalam", "native": "മലയാളം", "locale": "ml-IN", "edge": ("ml-IN-MidhunNeural", "ml-IN-SobhanaNeural"), "espeak": "ml"},
    {"code": "mni", "name": "Manipuri (Meitei)", "native": "মৈতৈলোন্", "locale": "mni-IN", "edge": None, "espeak": None, "fallback": "bn"},
    {"code": "mr", "name": "Marathi", "native": "मराठी", "locale": "mr-IN", "edge": ("mr-IN-ManoharNeural", "mr-IN-AarohiNeural"), "espeak": "mr"},
    {"code": "ne", "name": "Nepali", "native": "नेपाली", "locale": "ne-NP", "edge": ("ne-NP-SagarNeural", "ne-NP-HemkalaNeural"), "espeak": "ne"},
    {"code": "or", "name": "Odia", "native": "ଓଡ଼ିଆ", "locale": "or-IN", "edge": None, "espeak": "or"},
    {"code": "pa", "name": "Punjabi", "native": "ਪੰਜਾਬੀ", "locale": "pa-IN", "edge": None, "espeak": "pa"},
    {"code": "sa", "name": "Sanskrit", "native": "संस्कृतम्", "locale": "sa-IN", "edge": None, "espeak": None, "fallback": "hi"},
    {"code": "sat", "name": "Santali", "native": "ᱥᱟᱱᱛᱟᱲᱤ", "locale": "sat-IN", "edge": None, "espeak": None, "fallback": "hi"},
    {"code": "sd", "name": "Sindhi", "native": "سنڌي / सिन्धी", "locale": "sd-IN", "edge": None, "espeak": "sd"},
    {"code": "ta", "name": "Tamil", "native": "தமிழ்", "locale": "ta-IN", "edge": ("ta-IN-ValluvarNeural", "ta-IN-PallaviNeural"), "espeak": "ta"},
    {"code": "te", "name": "Telugu", "native": "తెలుగు", "locale": "te-IN", "edge": ("te-IN-MohanNeural", "te-IN-ShrutiNeural"), "espeak": "te"},
    {"code": "ur", "name": "Urdu", "native": "اُردُو", "locale": "ur-IN", "edge": ("ur-IN-SalmanNeural", "ur-IN-GulNeural"), "espeak": "ur"},
]


def decode(path):
    cmd = [FFMPEG, "-v", "quiet", "-i", path, "-f", "s16le", "-acodec", "pcm_s16le", "-ac", "1", "-ar", str(SR), "-"]
    raw = subprocess.check_output(cmd)
    return np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768.0


def wav_to_mp3(src, dst):
    subprocess.run([FFMPEG, "-v", "quiet", "-y", "-i", src, "-codec:a", "libmp3lame", "-q:a", "4", dst], check=True)


def f0_stats(x):
    frame = int(0.04 * SR)
    hop = int(0.02 * SR)
    vals = []
    for i in range(0, len(x) - frame, hop):
        s = x[i:i + frame] - x[i:i + frame].mean()
        if np.sqrt(np.mean(s ** 2)) < 0.012:
            continue
        s = s * np.hanning(len(s))
        ac = np.correlate(s, s, "full")[frame - 1:]
        if ac[0] <= 0:
            continue
        ac = ac / ac[0]
        lo, hi = int(SR / 320), int(SR / 70)
        k = lo + int(np.argmax(ac[lo:hi]))
        if ac[k] > 0.30:
            vals.append(SR / k)
    if not vals:
        return {"f0Hz": 0.0, "p25Hz": 0.0, "p75Hz": 0.0, "voicedFrames": 0, "durationSec": round(len(x) / SR, 2)}
    arr = np.array(vals)
    return {
        "f0Hz": round(float(np.median(arr)), 1),
        "p25Hz": round(float(np.percentile(arr, 25)), 1),
        "p75Hz": round(float(np.percentile(arr, 75)), 1),
        "voicedFrames": int(len(arr)),
        "durationSec": round(len(x) / SR, 2),
    }


async def build_edge(code, meta, gender, speed):
    import edge_tts

    voice = meta["edge"][0 if gender == "male" else 1]
    folder = os.path.join(BANK_DIR, code)
    os.makedirs(folder, exist_ok=True)
    out = os.path.join(folder, f"{gender}_{speed}.mp3")
    if os.path.exists(out) and os.path.getsize(out) >= 1000:
        return out

    last_error = None
    for attempt in range(1, 3):
        try:
            if os.path.exists(out):
                os.remove(out)
            tts = edge_tts.Communicate(SAMPLES[code], voice=voice, rate=EDGE_RATE[speed])
            await tts.save(out)
            if os.path.exists(out) and os.path.getsize(out) >= 1000:
                return out
        except Exception as exc:  # transient service-side closes are common
            last_error = exc
            print(f"[edge retry {attempt}/2] {code} {gender} {speed}: {type(exc).__name__}")
        await asyncio.sleep(1.2 * attempt)
    raise RuntimeError(f"edge-tts failed for {code} {gender} {speed}: {last_error}")


def build_espeak(code, meta, gender, speed):
    folder = os.path.join(BANK_DIR, code)
    os.makedirs(folder, exist_ok=True)
    wav = os.path.join(folder, f"{gender}_{speed}.wav")
    mp3 = os.path.join(folder, f"{gender}_{speed}.mp3")
    env = dict(os.environ, ESPEAK_DATA_PATH=ESPEAK_DATA)
    subprocess.run(
        [ESPEAK_EXE, "-v", f"{meta['espeak']}+{VARIANTS[gender]}", "-p", "50", "-s", str(ESPEAK_WPM[speed]), "-w", wav],
        input=SAMPLES[code].encode("utf-8"),
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=True,
    )
    wav_to_mp3(wav, mp3)
    try:
        os.remove(wav)
    except OSError:
        pass
    return mp3


async def main():
    os.makedirs(BANK_DIR, exist_ok=True)
    catalog = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "speeds": list(SPEEDS),
        "speed_factors": {"slow": 0.85, "normal": 1.0, "fast": 1.2},
        "engine_notes": {
            "edge": "One-time downloaded neural reference samples (build step only). Not called at runtime.",
            "espeak": "Rendered locally with the bundled eSpeak NG engine.",
            "fallback": "Language has no dedicated voice; the closest supported voice is used.",
        },
        "languages": [],
    }

    generated = {}
    for meta in LANGUAGES:
        code = meta["code"]
        entry = {
            "code": code,
            "name": meta["name"],
            "native": meta["native"],
            "locale": meta["locale"],
            "sample": SAMPLES.get(code, SAMPLES[meta.get("fallback", "en")]),
            "supports": {"edge": bool(meta.get("edge")), "espeak": bool(meta.get("espeak"))},
        }

        if meta.get("fallback"):
            src = meta["fallback"]
            entry["bank"] = {"engine": "fallback", "source": src, "folder": src}
            entry["live"] = {"engine": "espeak", "voice": next((l["espeak"] for l in LANGUAGES if l["code"] == src), "hi"), "fallback": True}
            entry["reference"] = {"source": src}
            catalog["languages"].append(entry)
            print(f"[fallback] {code} -> {src}")
            continue

        engine = "edge" if meta.get("edge") else "espeak"
        entry["bank"] = {"engine": engine, "source": code, "folder": code}
        entry["live"] = {"engine": "sapi"} if code == "en" else {"engine": "espeak", "voice": meta["espeak"], "fallback": False}

        voices = {}
        actual_engines = {}
        for gender in ("male", "female"):
            files = {}
            engines = {}
            for speed in SPEEDS:
                used = engine
                if engine == "edge":
                    try:
                        path = await build_edge(code, meta, gender, speed)
                    except Exception as exc:
                        # The public Edge endpoint sometimes closes mid-request.
                        # Keep the bank complete by rendering the same reference
                        # sentence with the bundled offline engine instead.
                        print(f"[edge->espeak] {code} {gender} {speed}: {type(exc).__name__}")
                        path = build_espeak(code, meta, gender, speed)
                        used = "espeak"
                else:
                    path = build_espeak(code, meta, gender, speed)
                files[speed] = os.path.relpath(path, BANK_DIR).replace("\\", "/")
                engines[speed] = used
                actual_engines[speed] = used
                print(f"[{used}] {code} {gender} {speed}: {os.path.basename(path)}")
            normal = os.path.join(BANK_DIR, files["normal"])
            stats = f0_stats(decode(normal))
            voices[gender] = {"files": files, "normal": stats, "engines": engines}
        entry["engines"] = actual_engines
        entry["voices"] = voices
        generated[code] = entry["voices"]
        catalog["languages"].append(entry)

    # Resolve fallback references to the measured source values so the runtime
    # can use one lookup path for every language.
    for entry in catalog["languages"]:
        if entry["bank"].get("engine") == "fallback":
            src = entry["bank"]["source"]
            entry["voices"] = generated.get(src, {})

    with open(os.path.join(BANK_DIR, "index.json"), "w", encoding="utf-8") as fh:
        json.dump({"generated_at": catalog["generated_at"], "voices": generated}, fh, ensure_ascii=False, indent=2)
    with open(os.path.join(BANK_DIR, "languages.json"), "w", encoding="utf-8") as fh:
        json.dump(catalog, fh, ensure_ascii=False, indent=2)

    print("BANK DONE")
    for code in generated:
        m = generated[code]["male"]["normal"]["f0Hz"]
        f = generated[code]["female"]["normal"]["f0Hz"]
        print(f"  {code}: male {m} Hz, female {f} Hz")


if __name__ == "__main__":
    asyncio.run(main())
