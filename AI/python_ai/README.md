# PashuSahay — Local File-Reading AI (Python)

Fully offline, modular Python subsystem that lets a local GGUF model "read" many
file types. The model never receives raw bytes: each file is first converted to
text (and optionally to images), cached, chunked, indexed with local embeddings,
and only then appended to the prompt.

This subsystem now lives at `AI/python_ai/`, next to `AI/models/` and `AI/bin/`.
It is still separate from the Node/React app: nothing in `backend/` or `Frontent/`
is modified by it.

---

## 1. Layout

```
AI/
├── bin/                    llama.cpp CUDA DLLs (only used by CUDA wheels)
├── models/                 local GGUF files
└── python_ai/              this subsystem
    ├── app.py              FastAPI: /health, /upload, /ask, /ask/files, /ask/stream
    ├── benchmark.py        Extraction timing per file type
    ├── config.yaml         All tunables (paths, model, RAG, safety)
    ├── requirements.txt    Core + optional extractor dependencies
    └── local_ai/
        ├── config.py       YAML + env loading, path resolution
        ├── router.py       Magic-byte + extension routing
        ├── extractors/     One module per file family (lazy imports)
        ├── vision.py       Optional mmproj vision helper
        ├── cache.py        xxhash + SQLite + on-disk images
        ├── chunker.py      Tokenizer-based ~800/100 chunking
        ├── rag.py          fastembed (offline) or hashing embeddings + FAISS/numpy
        ├── prompt.py       Evidence prompt + reasoning-leak cleanup
        ├── safety.py       Anonymisation + human-scope guard + disclaimer
        ├── runtime.py      One-time GGUF load, GPU auto-detect, streaming
        ├── pipeline.py     Orchestration
        ├── models.py       Answer model
        ├── cli.py          ask / serve / benchmark
        └── logging_utils.py Stage timers
```

---

## 2. Install (offline-first)

Run from `AI\python_ai`:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
```

### llama-cpp-python (Windows / Python 3.11)

**Use the pinned CPU wheel below.** It is the tested, stable option on this
machine and supports the Gemma-3 GGUFs shipped in `AI/models/`:

```powershell
python -m pip install "llama-cpp-python==0.3.36" `
  --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cpu
```

Why pinned:

- Unpinned `pip install llama-cpp-python` downloads an sdist and tries to build
  with CMake/nmake, which fails here (`nmake not found`).
- The `cu121` index only has Windows wheels up to `0.3.4`; that version cannot
  load the Gemma-3 architecture used by `anaya.gguf`.
- The `cu124` `0.3.37` wheel loads Gemma-3, but its CPU path crashed with
  `0xc000001d` on this machine. Avoid it unless you have verified your CUDA
  runtime separately.

```powershell
# Only if you explicitly want to try CUDA 12.4 again:
python -m pip install "llama-cpp-python==0.3.37" `
  --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cu124
```

The runtime calls `llama_cpp.llama_supports_gpu_offload()` before deciding where
to run. With the CPU wheel it reports `False`, so `n_gpu_layers` is forced to
`0` even if `nvidia-smi` finds an RTX 3050. A CUDA wheel that reports `True`
gets `n_gpu_layers=99` automatically.

> Downloading the wheel needs internet **once**. The system itself makes no
> network calls thereafter.

### Dependencies

Install the core set first:

```powershell
pip install fastapi "uvicorn[standard]" python-multipart PyYAML xxhash filetype Pillow numpy tqdm PyMuPDF
```

Then add only the extractors you need:

```powershell
pip install python-docx openpyxl python-pptx          # Office
pip install pydicom nibabel hl7 fhir.resources        # DICOM / NIfTI / HL7 / FHIR
pip install mne wfdb matplotlib                       # EDF / ECG plots
pip install biopython cyvcf2                          # FASTA / VCF
pip install fastembed faiss-cpu                       # local RAG (FAISS optional)
```

OCR is intentionally disabled. Images and text-less PDF pages are kept as PNGs
for the optional mmproj vision path only; no OCR engine or tessdata is required.

### Model

The repo already has `AI/models/anaya.gguf` and `AI/models/arjun.gguf`.
`config.yaml` points to `anaya.gguf`. Override without editing YAML:

```powershell
$env:LAI_MODEL_PATH = "C:\Users\Aniketh\Desktop\PashuSahaya\AI\models\arjun.gguf"
```

`n_gpu_layers: -1` means "use every layer on CUDA only when `nvidia-smi` finds a
GPU **and** the installed wheel reports GPU offload support; otherwise run on
CPU". The model is loaded exactly once per process. Generation uses
`create_chat_completion()` so Gemma-3's chat template is applied.

---

## 3. CLI

```powershell
# Text question only
python -m local_ai ask "Summarise this case"

# With files (repeat --file)
python -m local_ai ask "Any fracture in the radiograph?" --file C:\cases\xray.dcm --file C:\cases\notes.pdf

# JSON output, no RAG, streaming
python -m local_ai ask "Summarise this note" --file C:\cases\notes.txt --json --stream --no-rag
```

Start the API:

```powershell
python -m local_ai serve --host 127.0.0.1 --port 8090
# or
python -m uvicorn app:app --host 127.0.0.1 --port 8090
```

---

## 4. FastAPI endpoints

| Endpoint | Purpose |
|---|---|
| `GET /health` | Model path exists, device, cache/RAG stats |
| `GET /status` | Same without the `ok` flag |
| `POST /upload` | Multipart `files`; returns hashes + extraction summary |
| `POST /ask` | JSON `{question, hashes?, paths?, stream?}` |
| `POST /ask/files` | Multipart `question` + `files` in one call |
| `POST /ask/stream` | JSON like `/ask`, streams plain text tokens |

Example:

```powershell
curl -F "files=@C:\cases\report.pdf" http://127.0.0.1:8090/upload
curl -H "Content-Type: application/json" `
     -d '{"question":"Summarise the report","hashes":["<hash-from-upload>"]}' `
     http://127.0.0.1:8090/ask
```

Uploaded bytes are saved under `.cache/uploads/<hash><ext>` and are never sent
anywhere. `/ask` with `hashes` reuses those cached extractions.

---

## 5. Supported inputs

| Family | Extensions | Output |
|---|---|---|
| Text | txt, md, csv, tsv, json, xml, html, log, yaml | decoded text; JSON pretty-printed |
| PDF | pdf | embedded text; text-less pages rendered as PNGs (no OCR) |
| Image | png, jpg, jpeg, webp, bmp, tif | normalised PNG for optional vision; no text extracted |
| Office | docx, xlsx, pptx | paragraphs/tables, sheet rows, slide text |
| DICOM | dcm, dicom | metadata + rendered middle slice |
| NIfTI | nii, nii.gz, hdr, img | header + middle axial slice PNG |
| Messages | hl7, FHIR JSON | segment/resource fields, identifiers redacted |
| ECG | edf, hea, rec | channel list, signal stats, optional plot |
| Genomics | vcf, fa, fasta, fna, ffn | variant/sequence summary |

Unknown files still produce an `ExtractResult` with a warning — the batch
continues. All optional imports are lazy, so a missing library affects only its
own file type.

---

## 6. Safety behaviour

- `safety.anonymize: true` (default) removes patient name / ID / DOB from **all**
  extracted text (including plain `.txt` notes) before it reaches the model.
  DICOM/HL7/FHIR also have field-level redaction. Set `LAI_NO_ANONYMIZE=1` only
  for local debugging.
- Questions that are clearly about **human** health are refused with a fixed
  reply pointing to a doctor / 112 / 108 and back to animal cases. Animal terms
  in the same question disable the refusal.
- Any answer based on medical file evidence ends with the configured disclaimer,
  which always contains **"not a medical diagnosis"**.
- Prompt-level rules plus `finalise_answer()` strip accidental reasoning headings
  such as `Analysis:` or `Planning:`.

---

## 7. Performance notes

- Extraction runs in a `ProcessPoolExecutor` (one worker per core by default);
  text-less PDF pages are rendered to PNGs in parallel.
- The GGUF is pre-warmed in a background thread while files are extracted.
- A single `Llama` instance is reused for every request.
- Content is hashed with `xxhash`; repeated uploads skip extraction entirely.
- Embeddings are cached on disk; numpy cosine is used unless FAISS is enabled.
- `/ask` reports `timings_ms` for ingest/load, chunking, RAG and generation.

Benchmark:

```powershell
python benchmark.py --generate --dir benchmark_samples --no-cache
python benchmark.py --dir C:\cases --json
```

---

## 8. Troubleshooting

| Problem | Fix |
|---|---|
| `llama-cpp-python` import fails | Reinstall the pinned CPU wheel command above |
| `nmake` / CMake build error | You used an unpinned version; install `==0.3.36` from the `whl/cpu` index |
| `unknown model architecture: gemma3` | Wheel is older than `0.3.36`; reinstall the pinned wheel |
| `Windows Error 0xc000001d` | Bad CUDA wheel build; use the CPU wheel command above |
| Model not found | Check `model.path` or set `LAI_MODEL_PATH` |
| Image/PDF page has no text | Expected — OCR is disabled; only the optional mmproj vision path can inspect images |
| `pydicom`/`nibabel`/`mne` errors | Install that one optional package; other formats still work |
| `fastembed` logs a missing model tar.gz | Harmless offline fallback; hashing embeddings are used until that ONNX model is cached locally |
| Slow first `/ask` | Expected: model load + local embedding init happen once |
| No GPU used | Expected with the CPU wheel; install a verified CUDA wheel if you need offload |

No cloud APIs, no telemetry, no automatic model downloads. Everything runs from
local files in this workspace.
