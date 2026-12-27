<div align="center">

# 🐾 PashuSahay • पशुसहाय
### **Digital Animal Welfare, Veterinary AI Assistant & Emergency Response Platform**
*Unified frontend portal connecting citizens, farmers, NGO rescue squads, veterinary hospitals, and district authorities across **22 Official Indian Languages**.*

[![Live Demo](https://img.shields.io/badge/Live_Demo-pashusahaya.onrender.com-0F4A3C?style=for-the-badge)](https://pashusahaya.onrender.com/)
[![Frontend](https://img.shields.io/badge/Frontend-React_18_%7C_Vite_%7C_Tailwind-61DAFB?style=for-the-badge&logo=react&logoColor=black)](./Frontent)
[![Languages](https://img.shields.io/badge/Languages-22_Indian_%2B_English-059669?style=for-the-badge)](#3-22-official-indian-languages-switcher)
[![Maps](https://img.shields.io/badge/GIS_Maps-Leaflet-199900?style=for-the-badge&logo=leaflet&logoColor=white)](./Frontent)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue?style=for-the-badge)](./LICENSE)

<br/>

[**Live Demo Clips**](#-live-frontend-demo-clips) • [**Key Features**](#-frontend-features) • [**How It Works**](#-how-it-works) • [**Portals**](#-the-four-dedicated-portals) • [**Quick Start**](#-frontend-quick-start)

</div>

---

## 🎬 Live Frontend Demo Clips

All clips below were captured directly from the live PashuSahay web platform (`demo.mp4`).

### 1. Live Platform Launch & AI Assistant Entry
Opens the PashuSahay landing page with live rescue telemetry (`42 Active Rescue Incidents`, `281 Response Teams`, `312 Polyclinics`, `14.8 min Latency`), hero banner, and launches the floating **Anaya Sen AI** assistant.

<div align="center">
  <img src="./docs/demo_gifs/01_live_platform_launch.gif" alt="Live Platform Launch and AI Assistant Entry" width="800"/>
</div>

---

### 2. Dual-Persona AI Switch (Anaya Sen AI ↔ Arjun AI)
Instantly toggles between **Anaya Sen AI** *(Female — Clinical Veterinary Medicine)* and **Arjun AI** *(Male — Animal First Aid & Rescue Triage)* with localized greetings and speaker/download controls.

<div align="center">
  <img src="./docs/demo_gifs/02_dual_persona_ai.gif" alt="Dual-Persona AI Switch between Anaya and Arjun" width="800"/>
</div>

---

### 3. 22 Official Indian Languages Switcher
Opens the **Eighth Schedule — 22 Official Indian Languages + English** live selector, switches to **हिन्दी (Hindi)**, and instantly translates the AI assistant, greeting, and quick-action buttons.

<div align="center">
  <img src="./docs/demo_gifs/03_22_language_selector.gif" alt="22 Official Indian Languages Switcher" width="800"/>
</div>

---

### 4. Real-Time Banglish / Multilingual AI Chat
Switches to **বাংলা (Bengali)**, types a natural mixed-language (Banglish) question (`"omar kukur r infection hoyeche ki kora uchit amar ?"`), and receives a structured veterinary response in Bengali.

<div align="center">
  <img src="./docs/demo_gifs/04_banglish_ai_chat.gif" alt="Banglish and Multilingual AI Chat" width="800"/>
</div>

---

### 5. Structured Clinical Guidance & Voice Controls
Scrolls through the full multi-step Bengali veterinary guidance *(Skin Scrape & Cytology, Secondary Infection, Flea & Tick Control, Follow-up & 1962 Helpline)* with click-to-speak TTS audio and reply download buttons.

<div align="center">
  <img src="./docs/demo_gifs/05_clinical_answer_scroll.gif" alt="Structured Clinical Response and Voice Controls" width="800"/>
</div>

---

## ✨ Frontend Features

- **Unified Sovereign Gateway UI**: Built with React 18, Vite, Tailwind CSS, and Lucide icons with responsive desktop & mobile layouts.
- **Floating Dual-Persona AI Assistant**:
  - **Arjun AI** — Animal first-aid, emergency triage, and 1962 rescue coordination.
  - **Anaya Sen AI** — Clinical veterinary guidance, lab report reading, and dosage safety.
- **Click-to-Speak Voice & Microphone UI**: Speaker playback (`🔊` / `■`) triggered only on click (no unwanted auto-play on language change), voice message input, and response download buttons.
- **22 Indian Languages + English**: Searchable modal supporting instant live localization across Bengali, Hindi, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Assamese, Urdu, Nepali, Sindhi, Konkani, Maithili, Dogri, Manipuri, Bodo, Kashmiri, Sanskrit, Santali, and English.
- **GIS Tactical Map & Telemetry**: Interactive Leaflet map displaying active distress beacons, ambulances, shelters, and veterinary clinics.
- **Emergency Quick Actions**: One-tap access to **Report Emergency**, **Track Case ID**, and **Call 1962 / 1800-425-0012**.

---

## 🖥️ The Four Dedicated Portals

| Portal | Route | Purpose |
| :--- | :--- | :--- |
| **🧑‍🌾 Citizen & Farmer** | `/citizen` | One-tap emergency distress reporting, photo upload, live case tracking, and 1962 helpline. |
| **🩺 Veterinary Clinic** | `/veterinary` | Clinical triage queue, OPD/OT workflow, digital prescriptions, and diagnostic review. |
| **🚑 NGO Rescue Hub** | `/ngo` | Rescue dispatch queue, ambulance/fleet coordination, and shelter bed management. |
| **🏛️ Government Command** | `/government` | District/state GIS outbreak radar, compliance oversight, and public advisories. |

---

## 🔄 How It Works

![PashuSahay Live Workflow Animation](./docs/PashuSahay_Workflow_Animation.gif)

![PashuSahay System Architecture](./docs/PashuSahay_System_Architecture.jpg)

---

## 🚀 Frontend Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/pashusahayain-ops/PashuSahaya.git
cd PashuSahaya

# 2. Install & start the frontend dev server
cd Frontent
npm install
npm run dev
# Opens at http://localhost:5173
```

To build the production frontend bundle:

```bash
cd Frontent
npm run build
# Output generated in Frontent/dist/
```

---

## 🛠️ Frontend Tech Stack

- **Framework**: React 18 + Vite 6
- **Styling**: Tailwind CSS + Custom Cyber-Emerald Scrollbars
- **Maps**: Leaflet GIS
- **Icons**: Lucide React + Material Symbols
- **Localization**: 22 Official Indian Languages + English (`Frontent/src/locales/`)

---

## 👥 Team & License

**PashuSahay** is developed by **Team Neural Knights** (Aniketh).

<div align="center">
  <sub>Licensed under the <a href="./LICENSE">Apache 2.0 License</a> • © 2026 PashuSahay (Aniketh)</sub>
</div>
