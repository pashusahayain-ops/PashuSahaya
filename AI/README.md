# Local AI — GGUF model + llama.cpp

This folder is for running the PashuSahay AI on **your own machine**, with no cloud
API key: a **GGUF** model file executed by **llama.cpp** (`llama-server`).

```
Landing page chat (Anaya / Arjun iframe)   React assistant (Ngo dashboard)
                │                                   │
                └────────── POST /api/ai/chat ───────┘
                                    ▼
                  Node backend (:8080)  ──►  llama-server (:8081, OpenAI-compatible)
                                                     │
                                                     ▼
                                            models/<name>.gguf
```

The backend route lives in `backend/src/routes/ai.js` and is mounted at `/api/ai`.
Both chats call it automatically and fall back to their keyword replies when the
model is not running, so the site never breaks.

## 1. Get the llama.cpp binaries

Download the latest **CUDA x64** build for Windows from the llama.cpp releases page:

- https://github.com/ggml-org/llama.cpp/releases
- File looks like `llama-b####-bin-win-cuda-x64.zip`

Extract it so you get:

```
AI/
├── bin/
│   ├── llama-server.exe
│   ├── llama-cli.exe
│   └── *.dll
└── models/
```

If the CUDA build complains about DLLs, also grab the matching
`cudart-llama-bin-win-cuda-x64.zip` from the same release and extract it into `AI/bin/`.
A CPU-only build (`...-bin-win-cpu-x64.zip`) works too, just slower.

## 2. Download a GGUF model

Your GPU is an RTX 3050 Laptop with **4 GB VRAM**, so stay at **3B–4B parameters, Q4_K_M**
(≈2.0–2.6 GB). Recommended, because it handles **Bengali and Hindi** well:

| Model | File | Size | Notes |
|---|---|---|---|
| **Gemma 3 4B IT** ✅ | `gemma-3-4b-it-Q4_K_M.gguf` | ~2.5 GB | Best Bangla/Hindi, fits in 4 GB |
| Qwen2.5 3B Instruct | `Qwen2.5-3B-Instruct-Q4_K_M.gguf` | ~2.0 GB | Fast, good English/Hindi |
| Llama 3.2 3B Instruct | `Llama-3.2-3B-Instruct-Q4_K_M.gguf` | ~2.0 GB | Fastest |

Search Hugging Face for e.g. `bartowski google_gemma-3-4b-it GGUF` or
`bartowski Qwen2.5-3B-Instruct-GGUF`, then download the `Q4_K_M` file into `AI/models/`.

> Do **not** put a 7B/8B model here — Q4 is ~4.5 GB and will spill into system RAM,
> making replies very slow on a 4 GB card.

## 3. Start the model server

```powershell
cd AI

# easiest: helper script (picks the first .gguf in models/)
.\run-local-ai.ps1

# or run llama-server directly
.\bin\llama-server.exe `
  -m .\models\gemma-3-4b-it-Q4_K_M.gguf `
  -ngl 99 -c 4096 `
  --host 127.0.0.1 --port 8081
```

- `-ngl 99` = offload all layers to the GPU
- `-c 4096` = context window (raise to 8192 if you have room)
- Port **8081** so it does not collide with the backend on 8080

Check it is alive:

```powershell
curl.exe http://127.0.0.1:8081/v1/models
```

## 4. Point the backend at it

`backend/.env` (copy from `.env.example` if missing):

```env
LLAMA_SERVER_URL=http://127.0.0.1:8081/v1
LLM_MODEL=local-model
LLM_TIMEOUT_MS=60000
LLM_RATE_LIMIT=20
```

`LLM_MODEL` is only a label — llama-server serves whatever `.gguf` it was started with.

## 5. Run the app

```powershell
# terminal 1 — model
cd AI; .\run-local-ai.ps1

# terminal 2 — backend
cd backend; npm run dev

# terminal 3 — frontend
cd Frontent; npm run dev
```

Open http://localhost:5173 and use the floating AI button. Health check:

```powershell
curl.exe http://localhost:8080/api/ai/status
```

```json
{ "engine": "llama.cpp", "online": true, "activeModel": "gemma-3-4b-it" }
```

### Which chats use the local model?

| Where | Persona | How it is wired |
|---|---|---|
| Landing page (desktop + mobile iframes in `Frontent/src/pages/Landing.jsx`) | **Arjun** (male) and **Anaya** (female) | `window.pslAskAI()` in `LANDING_BRIDGE_SCRIPT` → `POST /api/ai/chat` |
| NGO dashboard (`AnikethAIAssistant.jsx`, mounted in `pages/dashboard/Ngo.jsx`) | Anaya / Arjun | `askLocalModel()` → `POST /api/ai/chat` |

The landing chat sends `{ persona: "Arjun", messages: [...] }`. The backend adds
the PashuSahay system prompt plus the persona line, so greetings say "I am Arjun"
or "I am Anaya". Each persona keeps its own last 12 messages for context.

Romanized Bengali (e.g. *"amar kukur er pawe chot laglo"*) is detected on the
server and the model is nudged to answer in **Bengali script (বাংলা)** with
English technical terms; plain English questions still get English answers.

The assistant answers as a senior veterinarian: definition → cause → spread →
signs → treatment → prevention → when to call 1962. Common topics (rabies,
parvo, distemper, leptospirosis, mastitis, vaccination, bleeding, poisoning) are
grounded with short authoritative reference notes sent to the model, which stops
a 4B model from inventing facts or mixing up Bengali medical terms.

If llama-server is off, or the request fails, the chat shows the built-in
keyword reply instead; medical keywords such as rabies get a doctor-style
fallback answer, so the UI keeps working even without the model.

## Option B — Python service (`llama-cpp-python`)

Only needed if you specifically want the model **inside a Python process** instead of
llama.cpp's `llama-server`. `AI/python_server.py` exposes the same OpenAI-compatible
endpoints, so the backend needs no change.

The newer **offline file-reading subsystem** lives in `AI/python_ai/`. It extracts
text/images from PDFs, Office files, images, DICOM/NIfTI, HL7/FHIR, ECG and genomics
files before prompting the same local GGUF models. See `AI/python_ai/README.md` and
run its commands from `AI/python_ai/`.

```powershell
cd AI
python -m venv .venv
.\.venv\Scripts\activate

# CPU
pip install -r requirements-python.txt

# GPU (RTX 3050, CUDA 12.1) — prebuilt wheels, no compiler needed:
pip install llama-cpp-python --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cu121

python python_server.py
```

`AI/python_server.py` auto-picks the `.gguf` in `AI/models/`, or use:

```powershell
$env:GGUF_PATH="C:\models\gemma-3-4b-it-Q4_K_M.gguf"
$env:AI_N_GPU_LAYERS="-1"   # all layers on GPU
$env:AI_N_CTX="4096"
python python_server.py
```

Health check: `curl.exe http://127.0.0.1:8081/health`

| | `llama-server` (default) | `llama-cpp-python` |
|---|---|---|
| Install | unzip binaries | pip wheels (+ VS Build Tools if no wheel) |
| Startup | instant | ~5–20 s model load |
| Speed | slightly faster | near-identical |
| Concurrency | built-in queueing | one request at a time (GIL) |
| Best for | production-ish local demo | quick Python scripts / experiments |

Either way the rest of the app is identical — only `LLAMA_SERVER_URL` matters.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `online: false` in `/api/ai/status` | llama-server is not running or the port differs from `LLAMA_SERVER_URL` |
| Reply takes > 30 s | Model too big for 4 GB VRAM — use a 3B/4B Q4, lower `-c` to 2048 |
| Garbled / repeated text | Add `--jinja` to the llama-server command |
| Answer in English when asked in Bangla | Use the Gemma 3 4B model; the backend already adds a Bengali-script hint for romanized input |
| `CUDA out of memory` | Lower `-ngl` to 20–25 (partial GPU offload) or use a smaller quant (`Q4_0`) |
| Site answers from the old keyword logic | The fetch failed — open DevTools → Network → `/api/ai/chat` for the error |

## Notes

- The GGUF models are the **text decision engine**. Image understanding is handled
  locally by `AI/vision-models/mobilenetv2-7.onnx` through `onnxruntime-node`, with
  `sharp` preprocessing; its labels and species hints are injected into the
  llama.cpp prompt. See `AI/vision-models/README.md`.
- llama.cpp's API is OpenAI-compatible, so you can later switch to Ollama by pointing
  `LLAMA_SERVER_URL` at `http://127.0.0.1:11434/v1` — no code change.
- Model files are git-ignored (`AI/models/`, `AI/bin/`); do not commit them.
