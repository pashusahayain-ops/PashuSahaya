# Google Drive backend (storage + separated content)

PashuSahay uses the shared Google Drive folder as the binary/content store and
SQLite as the fast metadata index.

**Drive folder:** <https://drive.google.com/drive/folders/1QaiycD9a98ubnQLC3QVggW_SCd9wU-Qr>

## What was added

| Layer | File | Purpose |
| --- | --- | --- |
| Config | `backend/src/drive/config.js` | Drive folder id, service account / API key, local mirror |
| Auth | `backend/src/drive/auth.js` | Service-account JWT → OAuth access token (cached) |
| Client | `backend/src/drive/client.js` | Drive REST v3: list, create folder, upload, update, download, delete |
| Store | `backend/src/drive/store.js` | Folder tree, SQLite index, local mirror, sync |
| Content | `backend/src/drive/content.js` | Per-client / per-section JSON documents |
| REST | `backend/src/routes/storage.js` | `/api/storage/*` |
| REST | `backend/src/routes/content.js` | `/api/content/*` |
| Setup | `backend/scripts/drive-init.js` | `npm run drive:init` |

SQLite tables added in `backend/src/schema.js`:

- `drive_folders` — logical path → Google Drive folder id
- `drive_files` — file metadata + local mirror path
- `content_items` — one JSON document per `scope/client/section`
- `storage_events` — audit trail

## Folder tree

The folder tree is created automatically on startup (`DRIVE_AUTO_BOOTSTRAP=true`)
and by `npm run drive:init`.

```
<Drive root>/
├── citizen/
│   ├── mobile/
│   │   ├── content/     home.json, report.json, nearby.json, ...
│   │   └── uploads/     photos, documents
│   └── desktop/
│       ├── content/     hero.json, services.json, gis.json, ...
│       └── uploads/
├── veterinary/
│   └── desktop/{content,uploads}
├── ngo/
│   ├── mobile/{content,uploads}
│   └── desktop/{content,uploads}
├── government/
│   └── desktop/{content,uploads}
├── shared/
│   ├── assets/
│   └── exports/
└── system/
    └── backups/
```

Content is stored as one JSON file per section. Uploaded files keep their
original names under `uploads/`. Every write is mirrored locally to
`backend/storage/` so the API still works offline.

## Setup (uploads)

Uploads need a Google **service account**:

1. Open <https://console.cloud.google.com/> → create/select a project.
2. Enable **Google Drive API**.
3. IAM & Admin → Service Accounts → create a service account.
4. Keys → Add key → JSON → download it.
5. Save it as `backend/secrets/service-account.json` (already gitignored).
6. In Google Drive, open the shared **PashuSahaya** folder → Share → paste the
   service account email (`...@....iam.gserviceaccount.com`) → **Editor**.
7. Run:

```bash
cd backend
npm run drive:init
npm start
```

`GET /api/storage/status` should then show `"mode":"service_account"`,
`"reachable":true`, `"writable":true`.

`drive:init` also creates the folder tree and pushes all seeded content JSON
documents to Drive.

> The service account must be an **Editor** on the folder. A public “anyone with
> the link” permission is not enough for uploads.

### Read-only / no credentials

- `GOOGLE_API_KEY` enables listing/downloading a **public** folder (read-only).
- With no credentials the backend runs in `local` mode and stores everything in
  `backend/storage/` using the same folder tree. Uploads still work; only the
  Drive mirror is skipped.

### Uploads and service-account quota

Service accounts have **no storage quota** in a normal "My Drive" folder, so
file uploads fail with:

> Service Accounts do not have storage quota. Leverage shared drives, or use
> OAuth delegation instead.

Two ways to fix this:

1. **OAuth (recommended, keeps your folder)** — create an OAuth client
   (Web application) in Google Cloud Console, set the redirect URI to
   `http://localhost:8080/api/storage/oauth/callback`, put the client id/secret
   in `.env`, then open `http://localhost:8080/api/storage/oauth/start` once.
   The refresh token is saved to `backend/secrets/oauth.json` and the backend
   switches to `oauth` mode (uploads use your own Drive quota).
2. **Shared Drive** — create a Shared Drive, share it with the service account as
   Manager/Contributor, and set `GOOGLE_DRIVE_ROOT_FOLDER_ID` to that Shared
   Drive's folder id. No OAuth setup needed.

## Environment variables

```ini
GOOGLE_DRIVE_ROOT_FOLDER_ID=1QaiycD9a98ubnQLC3QVggW_SCd9wU-Qr
GOOGLE_SERVICE_ACCOUNT_JSON=./secrets/service-account.json
# or inline: GOOGLE_SERVICE_ACCOUNT_JSON={"type":"service_account",...}
GOOGLE_API_KEY=
STORAGE_LOCAL_ROOT=./storage
STORAGE_LOCAL_FALLBACK=true
DRIVE_AUTO_BOOTSTRAP=true
STORAGE_OPEN=true
```

`STORAGE_OPEN=false` makes all write endpoints require
`Authorization: Bearer <token>`.

## REST API

### Storage

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/storage/status` | Mode, root folder, reachability, counts |
| GET | `/api/storage/clients` | The separated folder tree |
| GET | `/api/storage/folders` | Known folders + Drive ids |
| GET | `/api/storage/tree?path=citizen/mobile` | Immediate child folders + files |
| POST | `/api/storage/bootstrap` | Create/repair the whole folder tree |
| POST | `/api/storage/folders` | Create one folder `{ "path": "citizen/mobile/uploads" }` |
| POST | `/api/storage/upload` | Multipart upload (`file` + `path`) |
| POST | `/api/storage/upload-raw?path=...&name=...` | Raw binary upload |
| GET | `/api/storage/files/:id` | File metadata |
| GET | `/api/storage/files/:id/download` | Download the file |
| DELETE | `/api/storage/files/:id` | Delete from Drive + local mirror |
| POST | `/api/storage/sync` | Pull the Drive tree into SQLite |
| GET | `/api/storage/events` | Recent storage audit events |
| GET | `/api/storage/oauth/start` | Start Google OAuth consent (uploads as you) |
| GET | `/api/storage/oauth/callback` | OAuth callback, saves refresh token |

### Content (separated by citizen/mobile, citizen/desktop, ...)

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/content/scopes` | Scopes, clients and section counts |
| GET | `/api/content/:scope/:client` | List sections |
| GET | `/api/content/:scope/:client/:section` | Read one JSON document |
| PUT | `/api/content/:scope/:client/:section` | Save + mirror to Drive |
| DELETE | `/api/content/:scope/:client/:section` | Delete DB row + Drive mirror |
| POST | `/api/content/seed` | Re-seed default documents |
| POST | `/api/content/push` | Upload every content document to its Drive folder |
| POST | `/api/content/pull` | Read content JSON files from Drive into SQLite |

Valid clients:

- `citizen/mobile`, `citizen/desktop`
- `veterinary/desktop`
- `ngo/mobile`, `ngo/desktop`
- `government/desktop`

## Examples

```bash
# Status
curl http://localhost:8080/api/storage/status

# Read mobile home content
curl http://localhost:8080/api/content/citizen/mobile/home

# Save desktop hero content
curl -X PUT http://localhost:8080/api/content/citizen/desktop/hero \
  -H "Content-Type: application/json" \
  -d '{"title":"Hero","body":{"headline":"One nation. One animal welfare grid."}}'

# Upload a photo
curl -X POST "http://localhost:8080/api/storage/upload?path=citizen/mobile/uploads" \
  -F "file=@photo.jpg"

# Raw upload
curl -X POST "http://localhost:8080/api/storage/upload-raw?path=shared/exports&name=report.pdf" \
  -H "Content-Type: application/pdf" --data-binary @report.pdf

# Sync Drive metadata into SQLite
curl -X POST http://localhost:8080/api/storage/sync
```

## Notes

- Content saves write SQLite first, then upload `<section>.json` to
  `<scope>/<client>/content/` and store the Drive file id on the content row.
- `upload` reuses the existing Drive file id, so re-saving the same section
  updates the file instead of creating duplicates.
- Drive calls are wrapped in `try/catch`; if Drive is temporarily unreachable the
  write still succeeds locally and the response includes a `warning`.
- `backend/storage/` and `backend/secrets/` are gitignored.
