# PashuSahay — How The System Works

![PashuSahay System Architecture & Workflow](./PashuSahay_System_Architecture.jpg)

### Live System Workflow Animation
![PashuSahay Live Workflow Animation](./PashuSahay_Workflow_Animation.gif)

---

## 1. Citizen, Farmer, NGO, Vet & Government Portals
- **4 Dedicated Portals**: Citizens & Farmers, NGOs & Rescue Teams, Veterinary Hospitals, and Government Officials.
- **22 Indian Languages**: Full UI + AI + Voice support across English, Bengali, Hindi, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Assamese, Urdu, Nepali, Sindhi, Konkani, Maithili, Dogri, Manipuri, Bodo, Kashmiri, and Sanskrit.

## 2. PashuSahay UI, GIS Radar & Floating AI Assistant
- **Live GIS Map & Telemetry**: Tracks active animal distress cases, nearby veterinary hospitals, ambulances, and shelters using GPS coordinates.
- **Dual-Persona AI Assistant**:
  - **Arjun AI**: Animal First-Aid, Emergency Triage & 1962 Rescue Coordination.
  - **Anaya Sen AI**: Clinical Veterinary Diagnostics, Pharmacology & Disease Guidance.

## 3. Core Backend Engine & 1962 Emergency Dispatch
- **Unified Node.js + Express Server (`:8080`)**: Handles JWT authentication, Role-Based Access Control (RBAC), 1962 rescue dispatch, fleet/shelter/vet coordination, and automated email alerts.
- **SQLite (WAL) + Storage**: Stores cases, medical records, and rescue ledgers locally in SQLite with optional Google Drive mirror sync.

## 4. AI, Veterinary RAG, Voice & Medical File Engines
- **Veterinary Knowledge RAG**: Grounds every AI response in curated veterinary first-aid, vaccine, and clinical protocols (`backend/knowledge/`).
- **Photo, Video & Medical Report Analysis**: Analyzes animal wound/injury photos, videos, and lab reports (PDF, DICOM, ECG, text).
- **Voice & NLP Tone Service (`:5055`)**: Detects user distress/intent via NLP and synthesizes natural multilingual speech (Edge-TTS + eSpeak NG).

## 5. Quick Run
- **Build & Start**: `npm run build` then `npm start` (runs on port `8080`).
- **Docker / Kubernetes**: `docker compose up -d --build` or `.\k8s\deploy.ps1`.
