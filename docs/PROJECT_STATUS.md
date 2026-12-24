# Project status

Updated: 24 December 2026

**Stage:** damaged copy of the data built, awaiting review. No import, fault finding, map or replay yet.

**Deadline:** 26 December 2026.

Requirements, proposed architecture and milestones are in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## Progress

| Milestone | State |
|---|---|
| Plan | Written |
| M0. Project skeleton | Partly done. Folders, health endpoint, page and tests work. Docker runs all three services from a fresh copy. Remaining: show a database value on the page, GitHub Actions |
| M1. Real hour of data | Done. See [DATA_PREPARATION.md](DATA_PREPARATION.md) |
| M2. Damage script | Built and tested, awaiting review. See [scripts/README.md](../scripts/README.md) |
| M3 to M10 | Not started |

## Decisions

| Decision | State |
|---|---|
| D1. Where Docker runs | Decided: Docker Desktop on the laptop, with its data on D:. GitHub Codespaces is the backup, not tested yet |
| Database password | A random one is created on first start and kept in a Docker volume, so there is no secret in the repository and no setup step |
| D2. TypeScript or JavaScript | Decided: JavaScript |
| D3. Wrong-clock vessel stays off the map | Open. Recommended: yes |
| D4. Commit the clipped demo hour | Decided: yes, about 2.3 MB |
| Default damage seed | `20230101`, chosen before seeing any result |

## Current structure

- `api/`: Express backend. `src/app.js` builds the app, `src/server.js` starts it, `src/config.js` checks settings.
- `web/`: React frontend built with Vite. In development, Vite forwards `/health` to the API, so the browser uses one address.
- `scripts/`: creates the one-hour file. It uses no extra packages. `data/` holds the result and its manifest.
- One root `package.json` manages both apps through npm workspaces.
- `compose.yaml`: starts `db`, `api` and `web` in that order, each waiting for the one before to be healthy. A one-time `db-secret` step stores the password first.
- In Docker, nginx serves the site and forwards `/health` to the API. Only the website port is published. New API addresses must be added to both `web/nginx.conf` and `web/vite.config.js`.

## Verified facts

- The NOAA file is reachable and supports partial downloads.
- Its rows are not in time order: rows from the first hour continue almost to the end of the 40 MB part.
- 00:00 to 01:00 UTC in the Houston and Galveston area has 21,896 rows from 672 vessels, with no exact repeats.
- 20 of those vessels already have a gap of 20 minutes or more between two reports, before any fault is planted.
- In Docker: the API logs in to PostgreSQL, data survives `docker compose down`, a stopped database gives a clear 503 and recovers, and the password appears in no log or container setting.

## How work is done

- Shared contracts are agreed before parallel work starts.
- Each milestone is tested, then independently reviewed, before it is committed.
- This file is updated at the end of each milestone.
