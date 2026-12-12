# PashuSahay • desktop database (PostgreSQL)

SQL files for the **desktop page content** (`src/desktop.backup.html` — all 10 sections + nav).

| File         | Kaaj |
| ------------ | ---- |
| `schema.sql` | Tables + constraints + indexes (nav, hero, telemetry, services, report meta, GIS, advisories, cases, vet, sanctuary, notices) |
| `seed.sql`   | Seed rows matching the page content (idempotent — re-run safe) |

## Run

```bash
psql "$DATABASE_URL" -f schema.sql -f seed.sql
```

Windows (PowerShell):

```powershell
$env:DATABASE_URL = "postgres://user:pass@localhost:5432/pashusahay"
psql "$env:DATABASE_URL" -f schema.sql -f seed.sql
```

## Tables → page sections

| Table                | Section |
| -------------------- | ------- |
| `site_nav`           | top nav (8 tabs) |
| `hero_content`       | home hero |
| `telemetry_metrics`  | telemetry banner |
| `services`           | citizen service cards (8) |
| `report_options`     | form dropdowns (animal/condition/urgency) |
| `report_steps`       | "How your report moves" (4) |
| `report_helplines`   | 1962 / 1800-425-0012 / 112 |
| `gis_facility_types` | finder filter options |
| `gis_featured`       | selected facility (WB-VET-0091) |
| `advisories` + `advisory_bullets` | health guideline cards (01–04 + 16 bullets) |
| `cases`              | case ledger (5 rows) |
| `vet_checklist`      | veterinary cards (4) |
| `sanctuary_intro` + `sanctuary_stats` | sanctuary spotlight |
| `notices`            | gazettes / circulars (4) |

> Live form submissions → mobile DB `reports` table (`database/mobile/`). AI personas → `database/mobile/ai_personas`.
