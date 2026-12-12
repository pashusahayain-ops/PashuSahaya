# PashuSahay • mobile database (PostgreSQL)

SQL files for the **mobile app's container pages** (`home`, `report`, `nearby`, `cases`).

| File         | Kaaj |
| ------------ | ---- |
| `schema.sql` | Tables + constraints + indexes (mobile pages, services, facilities, units, cases, advisories, reports, AI personas) |
| `seed.sql`   | Seed rows matching the mobile UI (idempotent — re-run safe) |

## Run

```bash
# database thakte hobe (example: createdb pashusahay)
psql "$DATABASE_URL" -f schema.sql -f seed.sql
```

Windows (PowerShell):

```powershell
$env:DATABASE_URL = "postgres://user:pass@localhost:5432/pashusahay"
psql "$env:DATABASE_URL" -f schema.sql -f seed.sql
```

## Tables → mobile pages

| Table             | Mobile page |
| ----------------- | ----------- |
| `mobile_pages`    | bottom bar (4 tabs) |
| `quick_services`  | home tiles |
| `facilities`      | nearby list |
| `field_units`     | nearby live units |
| `cases`           | cases ledger + tracking |
| `advisories`      | home advisories |
| `reports`         | report form submissions |
| `ai_personas`     | Anaya (female) / Arjun (male) greetings EN+BN+HI |
