# PashuSahay multi-language voice bank

This folder defines the Anaya (female) and Arjun (male) speaking characters for
every supported Indian language. The goal is the same as the standalone `tone`
generator: **each language gets its own natural voice, but every language keeps
exactly the same tone** (rate, pitch, volume and formant shift).

## Same tone across languages

`tone.json` declares the tone once, for example:

```json
"calm": {
  "voice": {
    "gender": "female",
    "edge_rate": "-16%",
    "edge_pitch": "+0Hz",
    "edge_volume": "-6%",
    "edge_pitch_factor": 0.90
  }
}
```

The backend (`backend/src/services/voiceTone.js`) resolves the language and
gender to a neural voice, then applies those exact `edge_*` values to it. That
is why Anaya sounds equally calm in Hindi, Bengali, Tamil, Telugu, Marathi,
Gujarati, Kannada, Malayalam, Nepali, Urdu and English. Arjun uses the matching
male voice with the same tone values.

The tone dropdown works like this:

* There is no `Auto` choice any more. The default is `friendly`, which keeps
  Anaya female and Arjun male.
* `Male` / `Female` deliberately switch the voice itself.
* Every other tone (`calm`, `elder`, `child`, `friendly`, …) only changes
  prosody, so Anaya stays female and Arjun stays male while both speak with the
  exact same rate, pitch, volume and formant shift in every language.

## NLP follows the user's message

`backend/src/services/voiceNlp.js` reads the message the user actually sent and
adjusts the delivery of the reply (it never changes any words):

| Detected intent | Effect |
| --- | --- |
| `emergency` | switches to `calm`, slower and lower |
| `sad` | switches to `calm`, softer |
| `question` | small pitch lift |
| `excited` | faster and brighter |
| `greeting` / `gratitude` | slightly warmer |
| `neutral` | selected tone unchanged |

The intent is detected in every Indic script plus English, so the same calm
delivery works in Hindi, Bengali, Tamil, Telugu, Marathi and the rest.

| Tone | Anaya / Arjun | Character |
| --- | --- | --- |
| `male` | Arjun | Confident, direct |
| `female` | Anaya | Gentle, caring |
| `professional` | Female | Clinical, precise |
| `friendly` | Female | Warm, everyday |
| `calm` | Female | Slow, reassuring |
| `elder` | Male | Slow, respectful |
| `child` | Female | Bright, playful |
| `energetic` | Male | Fast, positive |

## Runtime path

| Language | Neural voice (Edge) | Offline fallback |
| --- | --- | --- |
| English (India) | `en-IN-NeerjaNeural` / `en-IN-PrabhatNeural` | Windows SAPI |
| Bengali | `bn-IN-TanishaaNeural` / `bn-IN-BashkarNeural` | eSpeak NG |
| Gujarati | `gu-IN-DhwaniNeural` / `gu-IN-NiranjanNeural` | eSpeak NG |
| Hindi | `hi-IN-SwaraNeural` / `hi-IN-MadhurNeural` | eSpeak NG |
| Kannada | `kn-IN-SapnaNeural` / `kn-IN-GaganNeural` | eSpeak NG |
| Malayalam | `ml-IN-SobhanaNeural` / `ml-IN-MidhunNeural` | eSpeak NG |
| Marathi | `mr-IN-AarohiNeural` / `mr-IN-ManoharNeural` | eSpeak NG |
| Nepali | `ne-NP-HemkalaNeural` / `ne-NP-SagarNeural` | eSpeak NG |
| Tamil | `ta-IN-PallaviNeural` / `ta-IN-ValluvarNeural` | eSpeak NG |
| Telugu | `te-IN-ShrutiNeural` / `te-IN-MohanNeural` | eSpeak NG |
| Urdu | `ur-IN-GulNeural` / `ur-IN-SalmanNeural` | eSpeak NG |
| Assamese, Odia, Punjabi, Sindhi, Konkani | — (no Edge voice) | eSpeak NG |
| Bodo, Dogri, Kashmiri, Maithili, Manipuri, Sanskrit, Santali | — | Closest bundled eSpeak NG voice |

The browser uses `SpeechSynthesis` only for English or when the backend cannot
produce audio. Otherwise `POST /api/speech/synthesize` returns the native voice,
and falls back to the bundled eSpeak NG engine if the machine is offline.

## Fast voice service (optional, recommended)

`fast_voice_service.py` keeps a warm, multi-threaded edge-tts service on port
`5055` so replies start faster. The Node backend sends it the already-resolved
`voice`, `locale`, `gender` and the tone's exact `rate` / `pitch` / `volume` /
`pitch_factor`, so the service cannot drift to another language or tone.

```powershell
# from this folder
.\start_voice_service.bat

# or
python fast_voice_service.py
```

If the service is not running, the backend silently uses the slower one-shot
`edge_synth.py` worker and then eSpeak NG, so voice never breaks.

## Build the reference bank (one-time, optional)

```powershell
python AI/tone_ai_voice/build_voice_bank.py
```

- `edge-tts` is used to download the optional reference MP3s for the neural
  languages, and the bundled eSpeak NG engine renders the rest.
- `voice_bank/index.json` and `voice_bank/languages.json` hold the measured
  fundamental frequency and speed variants used by `voiceTone.js`.

## Speeds

The UI offers `0.75x`, `1x`, `1.25x` and `1.5x`. The bank is generated at slow,
normal and fast reference speeds; live playback maps the chosen UI speed to the
browser rate or the eSpeak words-per-minute value.

## eSpeak NG license

The bundled `espeak/` runtime is eSpeak NG 1.51 (x64) and is distributed under
the GNU GPL v3. See `espeak/COPYING`.
