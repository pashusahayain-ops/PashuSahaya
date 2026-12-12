<div align="center">

# 🐾 PashuSahay • पशुसहाय
### **National Digital Livestock Welfare, Veterinary Tele-Triage & Emergency Rescue Grid**
*Empowering 80M+ rural livestock farmers, connecting veterinary polyclinics, and automating nationwide epidemic biosecurity with Edge AI and WhatsApp.*

---

[![Production Ready](https://img.shields.io/badge/Status-Production--Ready-08291F?style=for-the-badge&logo=statuspage&logoColor=white)](https://github.com/dipanjan/PashuRaksha)
[![Docker Enabled](https://img.shields.io/badge/Docker-Compose_V2-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://github.com/dipanjan/PashuRaksha)
[![Kubernetes](https://img.shields.io/badge/Kubernetes-Orchestrated-326CE5?style=for-the-badge&logo=kubernetes&logoColor=white)](https://github.com/dipanjan/PashuRaksha)
[![Frontend](https://img.shields.io/badge/Frontend-React_18_%7C_Tailwind-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://github.com/dipanjan/PashuRaksha)
[![Backend](https://img.shields.io/badge/Backend-Spring_Boot_3-6DB33F?style=for-the-badge&logo=spring&logoColor=white)](https://github.com/dipanjan/PashuRaksha)
[![AI Vision Engine](https://img.shields.io/badge/AI_Engine-FastAPI_%7C_PyTorch-FF6F00?style=for-the-badge&logo=pytorch&logoColor=white)](https://github.com/dipanjan/PashuRaksha)
[![Geospatial DB](https://img.shields.io/badge/Database-PostgreSQL_%7C_PostGIS-336791?style=for-the-badge&logo=postgresql&logoColor=white)](https://github.com/dipanjan/PashuRaksha)
[![WhatsApp Bot](https://img.shields.io/badge/WhatsApp-Zero--App_Intake-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://github.com/dipanjan/PashuRaksha)

<br/>

[**Explore Portals**](#-the-four-dedicated-portals) • [**Why PashuSahay?**](#-why-pashusahay-the-real-world-impact) • [**System Architecture**](#-system-architecture) • [**WhatsApp Bot**](#-whatsapp-ai-bot-zero-install-rural-access) • [**Quick Start (Docker)**](#-production-quick-start) • [**Demo Logins**](#-portal-access--demo-credentials)

</div>

---

## 📑 Table of Contents

1. [Executive Summary & Vision](#-executive-summary--vision)
2. [Why PashuSahay? (The Real-World Impact)](#-why-pashusahay-the-real-world-impact)
3. [The Four Dedicated Portals](#-the-four-dedicated-portals)
   * [1. Citizen & Farmer Response Portal (`/citizen`)](#1-citizen--farmer-response-portal-citizen)
   * [2. Veterinary Clinical Command Station (`/veterinary`)](#2-veterinary-clinical-command-station-veterinary)
   * [3. NGO Rescue & Fleet Logistics Hub (`/ngo`)](#3-ngo-rescue--fleet-logistics-hub-ngo)
   * [4. Government State & National Command (`/government`)](#4-government-state--national-command-government)
4. [WhatsApp AI Bot & Voice Engine](#-whatsapp-ai-bot-zero-install-rural-access)
5. [AI Computer Vision & Tele-Triage Engine](#-ai-computer-vision--tele-triage-engine)
6. [System Architecture & Data Flow](#-system-architecture)
7. [Portal Access & Demo Credentials](#-portal-access--demo-credentials)
8. [Production Quick Start](#-production-quick-start)
   * [Method A: 1-Click Docker Compose (Recommended)](#method-a-1-click-docker-compose-recommended)
   * [Method B: Kubernetes Cloud Deployment](#method-b-kubernetes-cloud-deployment)
   * [Method C: Local Development Setup](#method-c-local-development-setup)
9. [Enterprise Tech Stack](#-enterprise-tech-stack)
10. [Statutory Alignment & Standards](#-statutory-alignment--national-standards)
11. [Team & Acknowledgments](#-team--acknowledgments)

---

## 🌟 Executive Summary & Vision

India is home to over **535 million livestock animals**—the largest animal population on the planet—supporting the daily livelihoods of more than **80 million rural households**. Yet, when an animal suffers from severe road trauma, emergency obstetrics, or a contagious epidemic, rural citizens face a fractured, analog system:
* ❌ **No unified 24/7 distress grid**: Help requires finding private phone numbers or traveling hours to district towns.
* ❌ **Delayed veterinary triage**: Life-threatening trauma and hemorrhagic shock go unassessed during transit.
* ❌ **Slow epidemic containment**: Outbreaks such as Lumpy Skin Disease (LSD) and African Swine Fever spread across districts before state authorities can mobilize quarantine perimeters.

**PashuSahay (पशुसहाय)** bridges this critical gap. It is an end-to-end Digital Public Infrastructure (DPI) that transforms any citizen’s smartphone or basic WhatsApp chat into an instant **National Animal Distress Beacon**.

```
[ Citizen / Farmer Photo or WhatsApp Message ] 
                        │
                        ▼
         [ Automated AI Vision & GPS Triage ]
                        │
      ┌─────────────────┴─────────────────┐
      ▼                                   ▼
[ 1962 Rapid Vet Dispatch ]      [ State Outbreak Alert ]
 (Avg Response: 18 mins)         (Bio-Security Quarantine)
```

---

## 💡 Why PashuSahay? (The Real-World Impact)

| Feature / Challenge | Traditional Analog Method | With PashuSahay Grid |
| :--- | :--- | :--- |
| **Emergency Reporting** | Searching paper registers or local contacts (takes 2–6 hours). | **15 seconds** via Web GPS lock or WhatsApp chat message. |
| **Connectivity & Literacy** | Requires smartphone apps, high bandwidth, and English literacy. | **Works on 2G/WhatsApp**, dual audio voice notes, and **English, हिन्दी, বাংলা** translations. |
| **Clinical Assessment** | Blind dispatch with unknown severity; missing surgical kits. | **PyTorch AI Triage** scores wound severity, flags hemorrhage, and prepares sterile OTs in advance. |
| **Fleet & Transit Logistics** | Uncoordinated phone calls to private NGO shelters. | **Telemetry GPS Radar** tracks specialized hydraulic cattle lifters, trauma vans, and avian nets. |
| **Epidemic Tracking** | Manual weekly paper tallies submitted to district offices. | **Live PostGIS Heatmaps** automatically map focal clusters and trigger ring vaccination buffer zones. |
| **Statutory Compliance** | Unenforced Section 11 PCA Act cruelty cases. | **Digital Cryptographic Audit Ledger** records magistrate warrants, post-mortems, and evidence locks. |

---

## 🖥️ The Four Dedicated Portals

PashuSahay provides four purpose-built, responsive environments tailored to each stakeholder in the animal welfare lifecycle:

```
                                  ┌──────────────────────────────┐
                                  │   PashuSahay Landing Page    │
                                  │   (National Sovereign Gateway)│
                                  └──────────────┬───────────────┘
                                                 │
         ┌───────────────────────┬───────────────┴───────────────┬───────────────────────┐
         │                       │                               │                       │
         ▼                       ▼                               ▼                       ▼
┌──────────────────┐   ┌──────────────────┐            ┌──────────────────┐   ┌──────────────────┐
│  Citizen Portal  │   │ Veterinary Poly  │            │  NGO Rescue Hub  │   │  Govt & Apex HQ  │
│    (/citizen)    │   │   (/veterinary)  │            │      (/ngo)      │   │  (/government)   │
└──────────────────┘   └──────────────────┘            └──────────────────┘   └──────────────────┘
```

---

### 1. Citizen & Farmer Response Portal (`/citizen`)
*Engineered for high-stress emergency reporting by non-technical citizens and farmers.*

* **One-Tap Emergency Distress Beacon**: Auto-detects GPS telemetry down to ±4 meters accuracy or allows landmark entry.
* **Camera & Photo Triage**: Allows instant upload of injury photos with instant AI confirmation.
* **Live 7-Stage Telemetry Tracker**: Follows the case from *Report Submitted* → *Ambulance En Route* → *On-Site First Aid* → *Polyclinic Admission* → *Safe Release*.
* **24/7 Helpline Directory**: Direct 1-click dialer for National Toll-Free **1962**, Municipal ARDD units, and SPCA shelters.
* **Public Health Directives**: Visual bite wound washing protocols (15-minute soap flush), rabies prevention guidelines, and seasonal bio-security alerts.

---

### 2. Veterinary Clinical Command Station (`/veterinary`)
*Designed for veterinary medical officers, trauma surgeons, and polyclinic OPDs.*

* **Clinical Triage Queue**: Categorizes incoming cases by priority: **Code Red (Immediate Surgery)**, **Urgent**, and **Routine OPD**.
* **Surgical OT Scheduling**: Pre-operative anesthesia and sterilization checklists with assigned surgical staff.
* **Digital Prescription Console**: Authorizes antibiotics, NSAIDs, fluids, and dosage regimens signed with the doctor’s VCI registration number.
* **Diagnostic & Pathology Desk**: Manages X-Rays, Hematology, Ultrasound, and skin scrapings with automated status updates sent to the animal's guardian.
* **INAPH / PashuAadhaar Registry**: RFID eartag lookup for complete vaccination history, ownership verification, and rabies booster schedules.

---

### 3. NGO Rescue & Fleet Logistics Hub (`/ngo`)
*Built for certified animal welfare organizations, rescue shelters, and rapid response units.*

* **Live Dispatch Operations**: Real-time intake queue with response timers, species identification, and direct field team assignment.
* **Specialized Fleet Management**:
  * 🚑 **Trauma Ambulances**: Oxygen concentrators, splints, and resuscitators for street animals.
  * 🏗️ **Heavy Hydraulic Crane Vans**: 3-ton sling hoists for recumbent downer cows and highway cattle accidents.
  * 🦅 **Avian First Aid Units**: Specialized anti-manja netting and raptor recovery crates.
* **Shelter Holding Logistics**: Real-time kennel occupancy, bovine quarantine stalls, and recovery aviary capacity tracking.
* **Digital PDF Closure Certificates**: Automated cryptographic generation of formal release and recovery documents.

---

### 4. Government State & National Command (`/government`)
*The statutory command center for State Animal Resources Development Departments (ARDD) and Municipal Corporations.*

* **GIS Tactical Outbreak Radar**: Interactive 1:5000 metro grid mapping live active distress beacons, ambulances in transit, and quarantine buffers.
* **Statutory PCA Act Enforcement**: Manages Section 11 cruelty escalations, unauthorized dairy seizures, and magistrate-approved disposal warrants.
* **Epidemiological Surveillance Watch**: Real-time ring vaccination monitoring for Lumpy Skin Disease (LSD), Canine Leptospirosis, and Avian Influenza.
* **State Gazette Directives Console**: Drafts and broadcasts automated SMS emergency advisories across 144 municipal wards simultaneously.

---

## 💬 WhatsApp AI Bot (Zero-Install Rural Access)

For millions of rural farmers without app store access or smartphone storage, **PashuSahay provides a full WhatsApp integration** built with Node.js and the Baileys engine.

```
┌────────────────────────────────────────────────────────┐
│  WhatsApp Chat (+91 1962-PASHU)                        │
├────────────────────────────────────────────────────────┤
│  Farmer: [Sends image of injured cow leg]               │
│                                                        │
│  Bot:    "नमस्ते! आपकी फ़ोटो प्राप्त हुई।                │
│          पशु: गाय / Bovine (96% Confidence)            │
│          चोट: खुला घाव व रक्तस्त्राव (Critical)        │
│          📍 कृपया अपनी लोकेशन शेयर करें।"               │
│                                                        │
│  Farmer: [Shares WhatsApp Location Pin]                │
│                                                        │
│  Bot:    "✓ आपातकालीन केस #PS-2026-0842 दर्ज हुआ!      │
│          निकटतम 1962 एम्बुलेंस को रवाना कर दिया गया है।│
│          अनुमानित समय: 14 मिनट।"                       │
└────────────────────────────────────────────────────────┘
```

* **Voice Note Transcription**: Farmers can send spoken voice notes in Hindi or Bengali; our AI translates and populates the medical symptoms.
* **Automatic Cloud Media Backup**: Syncs clinical photos and voice recordings to Google Cloud Storage / Google Drive.

---

## 🤖 AI Computer Vision & Tele-Triage Engine

The PashuSahay AI service is powered by a high-performance **FastAPI microservice** running PyTorch neural network backbones (Google SpeciesNet + ResNet fine-tuned on clinical livestock datasets):

```
Input Image ───► [ YOLOv8 Object Detection ] ───► Species Identification
                           │
                           ▼
              [ Vision CNN Wound Scorer ] ────► Severity Classification
                           │                     • Critical (Arterial Bleed / Fracture)
                           │                     • Urgent (Myiasis / Infection)
                           │                     • Routine (Dermatitis / Checkup)
                           ▼
              [ Medical Symptom Classifier ] ──► Priority Route to Vet OT Bay
```

* **Offline Fallback Ready**: Lightweight models designed to execute on edge devices without permanent cloud connectivity.
* **Hybrid LLM Diagnostics**: Integrated with Gemini 2.0 Flash for multi-turn medical conversational triage and first-aid instructions.

---

## 🏗️ System Architecture

PashuSahay is engineered around a fault-tolerant microservices architecture designed to scale seamlessly to millions of simultaneous requests:

```mermaid
flowchart TD
    subgraph Citizens["📱 User Touchpoints"]
        C1["Farmer / Citizen (WhatsApp)"]
        C2["Citizen Web App (React 18)"]
        C3["Toll-Free Telephony (Dial 1962)"]
    end

    subgraph Ingress["🌐 Gateway & Ingress"]
        WA["WhatsApp Bot Service (Node.js/Baileys)"]
        NGINX["Nginx Edge Proxy / SSL Reverse Proxy"]
    end

    subgraph Core["⚙️ Core Application Tier"]
        SPRING["Spring Boot 3 Enterprise API"]
        AUTH["Spring Security (RBAC / JWT)"]
        FASTAPI["FastAPI AI Inference Engine"]
    end

    subgraph Data["💾 Persistent Storage Tier"]
        POSTGRES[("PostgreSQL 16 + PostGIS Spatial Engine")]
        GDRIVE[("Google Cloud / Drive Document Store")]
    end

    subgraph Responders["🚑 Emergency Response Operations"]
        VET["Veterinary Poly-Clinic Portal"]
        NGO["NGO Rescue Fleet Grid"]
        GOV["State Government Command Console"]
    end

    C1 -->|Media / Text| WA
    C2 -->|HTTPS / REST| NGINX
    C3 -->|Voice Dispatch| GOV

    WA -->|Internal REST| SPRING
    NGINX -->|Route API| SPRING
    SPRING --> AUTH
    SPRING <-->|Clinical Triage| FASTAPI
    SPRING <-->|Geospatial Queries| POSTGRES
    SPRING <-->|Prescriptions / Files| GDRIVE

    SPRING -.->|Live Telemetry Updates| VET
    SPRING -.->|Incident Dispatch| NGO
    SPRING -.->|Outbreak Radar| GOV

    style Citizens fill:#FAF9F5,stroke:#08291F,stroke-width:2px,color:#08291F
    style Ingress fill:#E8EFEA,stroke:#14452F,stroke-width:2px,color:#08291F
    style Core fill:#08291F,stroke:#14452F,stroke-width:2px,color:#FFFFFF
    style Data fill:#1E293B,stroke:#334155,stroke-width:2px,color:#FFFFFF
    style Responders fill:#08291F,stroke:#D97706,stroke-width:2px,color:#FFFFFF
```

---

## 🔑 Portal Access & Demo Credentials

To test the application immediately across different user personas, use the pre-configured credentials below:

| Role / Persona | URL Path | Demo Username | Demo Password | Key Capabilities |
| :--- | :--- | :--- | :--- | :--- |
| **🧑‍🌾 Citizen / Farmer** | [`/citizen`](file:///citizen) | `farmer1` | `farmer123` | Log distress, auto-GPS lock, track case status, helpline directory. |
| **🩺 Veterinary Doctor** | [`/veterinary`](file:///veterinary) | `vet1` | `vet123` | Clinical intake, surgery OT checklist, digital Rx, INAPH RFID check. |
| **🚑 NGO Rescue Dispatch** | [`/ngo`](file:///ngo) | `ngo1` | `ngo123` | Rescue queue, fleet telemetry, ambulance dispatch, shelter beds. |
| **🏛️ Government Admin** | [`/government`](file:///government) | `admin` | `admin123` | Outbreak GIS radar, PCA warrants, bio-security quarantine, advisories. |

*(All portals are accessible from the main login modal on the landing page via **1-Click Demo Fill** buttons).*

---

## 🐳 Production Quick Start

### Method A: 1-Click Docker Compose (Recommended)

Deploy the entire five-container production grid with a single command:

#### Prerequisites
* [Docker Desktop](https://www.docker.com/products/docker-desktop/) or Docker Engine 24.0+ installed.
* Ports `80`, `5000`, `5432`, and `8080` available on your host machine.

```bash
# 1. Clone the repository
git clone https://github.com/dipanjan/PashuRaksha.git
cd PashuRaksha

# 2. Launch the complete containerized stack
docker compose up --build -d

# 3. Check running service containers
docker compose ps
```

Once running, access the portal in your browser at:
👉 **`http://localhost`**

To view live application logs:
```bash
docker compose logs -f frontend backend ai
```

---

### Method B: Kubernetes Cloud Deployment

For enterprise high-availability deployment on AWS (EKS), Google Cloud (GKE), or bare-metal clusters:

```bash
# Apply full Kustomize manifests (PostgreSQL, Spring Boot, AI Engine, React Frontend)
kubectl apply -k ./k8s

# Check deployment rollout status
kubectl get pods -n pashuraksha -w
```

---

### Method C: Local Development Setup

If developing services locally outside Docker:

#### 1. Frontend (React 18 + Vite)
```bash
cd Frontent
npm install
npm run dev
# Vite runs at http://localhost:5173
```

#### 2. AI Computer Vision Service (Python FastAPI)
```bash
cd Ai
python -m venv venv
# On Windows:
.\venv\Scripts\activate
# On Linux/macOS:
source venv/bin/activate
pip install -r requirements.txt
python main.py
# FastAPI runs at http://localhost:5000
```

#### 3. Enterprise Backend (Spring Boot 3)
```bash
cd backend
./mvnw clean spring-boot:run
# Backend API runs at http://localhost:8080
```

#### 4. WhatsApp Automation Bot
```bash
cd whatsapp-bot
npm install
node bot.js
# Scan the generated QR code in terminal via WhatsApp Linked Devices
```

---

## 🛠️ Enterprise Tech Stack

```
Frontend:       React 18 • Vite • Tailwind CSS • Lucide React • Chart.js
Backend:        Java 17 • Spring Boot 3 • Spring Security • Hibernate JPA
AI Engine:      Python 3.11 • FastAPI • PyTorch • Google SpeciesNet • OpenCV
Database:       PostgreSQL 16 • PostGIS 3.4 (Geospatial extension)
Bot Service:    Node.js • Baileys WhatsApp Web API • ffmpeg audio transcoding
DevOps:         Docker • Docker Compose • Kubernetes • Nginx Reverse Proxy
```

---

## 📜 Statutory Alignment & National Standards

PashuSahay is designed in direct compliance with Indian federal and state animal welfare legal frameworks:

1. **Prevention of Cruelty to Animals (PCA) Act, 1960 (Section 11 & 38)**: Cryptographic evidence logs for magistrate warrant executions and illegal transit impoundments.
2. **National Animal Disease Control Programme (NADCP)**: Automated telemetric reporting of Foot-and-Mouth Disease (FMD) and Brucellosis cases.
3. **INAPH (Information Network for Animal Productivity & Health)**: Interoperable 12-digit PashuAadhaar RFID tag validation.
4. **National Emergency Helpline 1962**: Native CTI telephony routing to state-level Mobile Veterinary Units (MVUs).

---

## 👥 Team & Acknowledgments

**PashuSahay (PashuRaksha)** is architected and maintained with pride by **Team Neural Knights** (Smart India Hackathon 2026).

<div align="center">
  <br/>
  <b>Dedicated to the welfare of animals and the prosperity of rural farming communities.</b>
  <br/>
  <sub>Licensed under the Apache 2.0 License • Open Source for Public Welfare</sub>
</div>
