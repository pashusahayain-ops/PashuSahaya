# Backend Analysis — PashuSahay (Node.js + SQLite)

## 1. Project Overview
PashuSahay is a multi-portal livestock welfare grid with four dashboards:
Citizen, Veterinary, NGO Rescue, and Government Command. The frontend
(`Frontent/`) is a React 18 + Vite + Tailwind SPA with rich mock data and
no live API integration. This backend replaces the documented Spring
Boot/PostgreSQL tier with a lightweight Node.js + SQLite implementation
suitable for local development, demos, and offline/edge deployment.

## 2. Technology Choice
- Runtime: Node.js 24
- Framework: Express 4
- Database: SQLite via better-sqlite3 (WAL mode)
- Auth: JWT (jsonwebtoken) + bcryptjs password hashing
- Logging: morgan, CORS enabled

Rationale: zero external DB service, single-file database, fast startup,
easy reset/seed, portable for rural/edge nodes.

## 3. Domain Model
Tables:
- users(id, username, password, role, name, created_at)
- incidents(case_number, priority, species, species_type, location, geo, lat,
  lng, description, assigned, eta, status, hospital, shelter_stall, reporter,
  stage, created_at, updated_at)
- teams(name, role, area, status, vehicle, lat, lng, updated_at)
- rescues(rescue_number, species, location, stage, status, elapsed,
  linked_case, created_at, updated_at)
- ledger(report_number, rescue_op, species, location, outcome, disposition,
  created_at)
- fleet(vehicle_id, type, location, driver, kit, status, updated_at)
- shelters(name, capacity, pct, slots, phone)
- vets(name, distance, beds, doctor, phone, status)
- advisories(title, message, created_by, created_at)

## 4. Roles & Demo Credentials
- CITIZEN: farmer1 / farmer123
- VETERINARY: vet1 / vet123
- NGO: ngo1 / ngo123
- GOVERNMENT: admin / admin123

## 5. API Surface
Auth: POST /api/auth/login, GET /api/auth/me
Incidents: GET/POST /api/incidents, GET/PATCH/DELETE /api/incidents/:id
Teams: GET/POST /api/teams, PATCH /api/teams/:id
Rescues: GET/POST /api/rescues, PATCH /api/rescues/:id
Ledger: GET/POST /api/ledger
Fleet: GET /api/fleet, PATCH /api/fleet/:id
Shelters: GET /api/shelters
Vets: GET /api/vets
Advisories: GET/POST /api/advisories
Metrics: GET /api/metrics
Health: GET /api/health

## 6. Seeding
On first run the backend auto-creates the schema and seeds demo users plus
representative records extracted from the frontend mock data (incidents,
teams, rescues, ledger, fleet, shelters, vets). Re-running is idempotent;
use `npm run reset` to wipe and reseed.

## 7. Frontend Integration Notes
The current frontend does not call any API. To connect, replace mock state
with fetch/axios calls to http://localhost:8080/api/* using the JWT from
/api/auth/login. CORS is open by default (CORS_ORIGIN).

## 8. Run
cd backend && npm install && npm start
Database file: backend/data/pashusahay.db