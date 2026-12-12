# PashuSahay Backend (Node.js + SQLite)

Node.js/Express backend with SQLite (`node:sqlite`) and a Google Drive-backed
storage/content layer for the PashuSahay livestock welfare grid.

## Run (Node.js 22.5+ required, uses built-in node:sqlite)

```bash
cd backend
npm install
npm start
# API: http://localhost:8080
```

Demo logins (username / password):
- citizen1 / citizen123 (CITIZEN)
- vet1 / vet123 (VETERINARY)
- ngo1 / ngo123 (NGO)
- admin / admin123 (GOVERNMENT)

## API

- `POST /api/auth/login` { username, password } -> { token, user }
- `GET /api/auth/me`
- `GET /api/incidents` (filters: priority, status, species, q)
- `POST /api/incidents`, `GET /api/incidents/:id`, `PATCH /api/incidents/:id`, `DELETE /api/incidents/:id`
- `GET/POST/PATCH /api/teams`
- `GET/POST/PATCH /api/rescues`
- `GET/POST /api/ledger`
- `GET/PATCH /api/fleet`
- `GET /api/shelters`
- `GET /api/vets`
- `GET/POST /api/advisories`
- `GET /api/metrics`
- `GET /api/health`

### Google Drive storage

- `GET /api/storage/status` — mode, root folder, reachability, counts
- `GET /api/storage/tree?path=citizen/mobile` — child folders + files
- `POST /api/storage/bootstrap` — create the separated folder tree
- `POST /api/storage/upload` — multipart upload (`file` + `path`)
- `POST /api/storage/upload-raw?path=...&name=...` — raw binary upload
- `GET /api/storage/files/:id/download` — download
- `DELETE /api/storage/files/:id` — delete
- `POST /api/storage/sync` — pull Drive metadata into SQLite
- `GET /api/content/scopes` — separated content clients
- `GET/PUT/DELETE /api/content/:scope/:client/:section` — JSON content docs

Drive folder tree: `citizen/mobile`, `citizen/desktop`, `veterinary/desktop`,
`ngo/desktop`, `government/desktop`, `shared/*`, `system/backups`.

Setup: put a service account key at `backend/secrets/service-account.json`,
share the Drive folder with it as **Editor**, then run `npm run drive:init`.
Without credentials the backend runs in `local` mode and mirrors everything to
`backend/storage/`.

Full guide: [`docs/GOOGLE_DRIVE_BACKEND.md`](../docs/GOOGLE_DRIVE_BACKEND.md).

All protected routes require `Authorization: Bearer <token>`.

Database file: `backend/data/pashusahay.db` (auto-created and seeded on first run). Reset with `npm run reset`.