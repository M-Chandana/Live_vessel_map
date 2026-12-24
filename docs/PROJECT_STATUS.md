# Project status

Updated: 24 December 2026

**Stage:** import done. Fault finding, positions, replay and the map are being built.

**Deadline:** 26 December 2026.

Requirements, proposed architecture and milestones are in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## Progress

| Milestone | State |
|---|---|
| Plan | Written |
| M0. Project skeleton | Partly done. Folders, health endpoint, page and tests work. Docker runs all three services from a fresh copy. Remaining: show a database value on the page, GitHub Actions |
| M1. Real hour of data | Done. See [DATA_PREPARATION.md](DATA_PREPARATION.md) and the [data profile](../data/houston_2023-01-01T00.profile.md) |
| M2. Damage script | Done. See [scripts/README.md](../scripts/README.md) |
| M3. Import | Done, reviewed twice. See [IMPORTS.md](IMPORTS.md) |
| M4 to M10 | Not started |

## Decisions

| Decision | State |
|---|---|
| D1. Where Docker runs | Decided: Docker Desktop on the laptop, with its data on D:. GitHub Codespaces is the backup, not tested yet |
| Database password | A random one is created on first start and kept in a Docker volume, so there is no secret in the repository and no setup step |
| D2. TypeScript or JavaScript | Decided: JavaScript |
| D3. Wrong-clock vessel | Decided: kept off the map, and shown in the faults list with a warning |
| One line is one row | A quoted value may not contain a line break. AIS data has none, and a stray quote can then never hide good rows |
| Imports run one at a time, in their own thread | A large file cannot freeze or stop the API |
| D4. Commit the clipped demo hour | Decided: yes, about 2.3 MB |
| Default damage seed | `20230101`, chosen before seeing any result |

## Current structure

- `api/`: Express backend. `src/app.js` builds the app, `src/server.js` starts it, `src/config.js` checks settings.
- `api/src/imports/`: `route.js` receives a file, `queue.js` makes files wait their turn, `run.js` and `worker.js` load each one in a separate thread, `parse.js` reads it, `store.js` saves it.
- `shared/`: CSV, time and row-checking code used by both the API and the scripts.
- `web/`: React frontend built with Vite. In development, Vite forwards `/health` and `/imports` to the API, so the browser uses one address.
- `scripts/`: creates the one-hour file. It uses no extra packages. `data/` holds the result and its manifest.
- One root `package.json` manages both apps through npm workspaces.
- `compose.yaml`: starts `db`, `api` and `web` in that order, each waiting for the one before to be healthy. A one-time `db-secret` step stores the password first.
- In Docker, nginx serves the site and forwards `/health` and `/imports` to the API. Only the website port is published. New API addresses must be added to both `web/nginx.conf` and `web/vite.config.js`.

## Verified facts

- The NOAA file is reachable and supports partial downloads.
- Its rows are not in time order: rows from the first hour continue almost to the end of the 40 MB part.
- 00:00 to 01:00 UTC in the Houston and Galveston area has 21,896 rows from 672 vessels, with no exact repeats.
- 20 of those vessels already have a gap of 20 minutes or more between two reports, before any fault is planted.
- In Docker: the API logs in to PostgreSQL, data survives `docker compose down`, a stopped database gives a clear 503 and recovers, and the password appears in no log or container setting.
- Import, measured on the development laptop: a real 50 MB file (463,944 rows) took 62 seconds, and the slowest health check during it was 0.24 seconds. Loading it again changed nothing. 30 different files sent together were all loaded.
- The API restarts by itself after a crash.

## How work is done

- Shared contracts are agreed before parallel work starts.
- Each milestone is tested, then independently reviewed, before it is committed.
- This file is updated at the end of each milestone.
