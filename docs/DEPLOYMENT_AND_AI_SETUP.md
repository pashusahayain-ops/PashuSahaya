# PashuSahay — Deployment, All-in-One Container & AI Setup Guide

![PashuSahay System Architecture & Workflow](./PashuSahay_System_Architecture.jpg)

### Live Workflow Animation
![PashuSahay Live Workflow Animation](./PashuSahay_Workflow_Animation.gif)

## 1. Single-Command Local / Cloud Run (`npm`)
- **Build**: `npm run build` (builds `Frontent/dist` and installs `backend/` dependencies)
- **Start**: `npm start` (runs `node backend/src/server.js`, serving both the React UI and `/api/*` on `PORT`, default `8080`)

## 2. All-in-One Single-Container Docker & Kubernetes
All services run inside one container supervised by `supervisord`:
- **Frontend + Node.js/SQLite Backend**: `:8080`
- **Python Voice Service (Edge-TTS + eSpeak NG)**: `:5055`
- **Python File AI (FastAPI)**: `:8090`

### Docker Compose
```bash
docker compose up -d --build
```

### Kubernetes
```powershell
.\k8s\deploy.ps1
```
Or on Linux/macOS:
```bash
./k8s/deploy.sh
```
Check all services inside the container: `GET /api/health/services`.

## 3. Cloud AI & Colab GPU Setup
- **24/7 Cloud AI (Recommended for Free Hosting)**:
  - Set `GEMINI_API_KEY` (default `gemini-3.5-flash-lite`) and/or `GROQ_API_KEY` (`llama-3.3-70b-versatile` + `meta-llama/llama-4-scout-17b-16e-instruct`) in `backend/.env` or Render **Environment**.
- **Google Colab T4 GPU (`colab/PashuSahay_Colab_GPU_Server.ipynb`)**:
  - Runs `Arjun_Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf` + `Anaya_mmproj-Qwen2.5-VL-3B-Instruct-Q8_0.gguf` on Colab T4 GPU and auto-connects via `/api/ai/remote-url` using `LLAMA_REMOTE_SECRET`.

## 4. 24/7 Keep-Alive for Render Free Tier
- `.github/workflows/keep-alive.yml` pings `https://pashusahaya.onrender.com/api/health` every 10 minutes.
- Optionally add an UptimeRobot HTTP(s) monitor on `https://pashusahaya.onrender.com/api/health` (every 5 minutes).
