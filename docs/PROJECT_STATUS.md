# Project status

Updated: 24 December 2026

**Stage:** all parts of the product are built. Measurements, scaling answers and the video remain.

**Deadline:** 26 December 2026.

Requirements, proposed architecture and milestones are in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## Progress

| Milestone | State |
|---|---|
| Plan | Written |
| M0. Project skeleton | Done, except GitHub Actions |
| M1. Real hour of data | Done. See [DATA_PREPARATION.md](DATA_PREPARATION.md) and the [data profile](../data/houston_2023-01-01T00.profile.md) |
| M2. Damage script | Done. See [scripts/README.md](../scripts/README.md) |
| M3. Import | Done, reviewed twice. See [IMPORTS.md](IMPORTS.md) |
| M4. Fault finding and scoring | Built, reviewed twice, findings fixed. See [FAULTS.md](FAULTS.md) |
| M5. Position at a time | Built, reviewed twice, findings fixed. See [API.md](API.md) |
| M6. Replay stream | Built, reviewed twice, findings fixed. See [API.md](API.md) |
| M7. Map, M8. Fault page | Built, reviewed twice, findings fixed. Not tested yet with a new person |
| M9, M10 | Not started |

## Decisions

| Decision | State |
|---|---|
| D1. Where Docker runs | Decided: Docker Desktop on the laptop, with its data on D:. GitHub Codespaces is the backup, not tested yet |
| Database password | A random one is created on first start and kept in a Docker volume, so there is no secret in the repository and no setup step |
| D2. TypeScript or JavaScript | Decided: JavaScript |
| D3. Wrong-clock vessel | Decided: kept off the map, and shown in the faults list with a warning |
| One line is one row | A quoted value may not contain a line break. AIS data has none, and a stray quote can then never hide good rows |
| Imports run one at a time, in their own thread | A large file cannot freeze or stop the API |
| Jump = play | One function, `shared/picture.js`, builds the picture in the API and in the browser |
| Database changes | Numbered files in `api/src/migrations/`, run when the API starts. See [DATABASE_DESIGN.md](DATABASE_DESIGN.md) |
| Silences are not stored | A later file can fill one, so they are worked out when asked |
| Planted list | Shipped with the demo so the fault page can show the score. Only `score.js` reads it, after the faults were found |
| D4. Commit the clipped demo hour | Decided: yes, about 2.3 MB |
| Default damage seed | `20230101`, chosen before seeing any result |

## Current structure

- `api/`: Express backend. `src/app.js` builds the app, `src/server.js` starts it, `src/config.js` checks settings, `src/migrate.js` keeps the tables up to date.
- `api/src/imports/`: `route.js` receives a file, `queue.js` makes files wait their turn, `run.js` and `worker.js` load each one in a separate thread, `parse.js` reads it, `store.js` saves it.
- `api/src/faults/`: `clock.js` finds wrong clocks during an import, `silence.js` finds silences, `score.js` compares with the planted list, `report.js` joins them.
- `api/src/replay/`: `positions.js` reads positions, `session.js` is the clock of one browser, `socket.js` connects browsers.
- `shared/`: code used in more than one place. `picture.js` decides what the map shows at a time, for both the API and the website.
- `web/`: React frontend built with Vite. In development, Vite forwards the API addresses, so the browser uses one address. `src/map/` is the map page, `src/faults/` the fault page, `src/replay/` the connection to the API.
- `scripts/`: creates the one-hour file. It uses no extra packages. `data/` holds the result and its manifest.
- One root `package.json` manages both apps through npm workspaces.
- `compose.yaml`: starts `db`, `api` and `web` in that order, each waiting for the one before to be healthy. A one-time `db-secret` step stores the password first.
- In Docker, nginx serves the site and forwards `/health`, `/imports`, `/vessels`, `/faults` and `/replay` to the API. Only the website port is published. New API addresses must be added to both `web/nginx.conf` and `web/vite.config.js`.

## Verified facts

- The NOAA file is reachable and supports partial downloads.
- Its rows are not in time order: rows from the first hour continue almost to the end of the 40 MB part.
- 00:00 to 01:00 UTC in the Houston and Galveston area has 21,896 rows from 672 vessels, with no exact repeats.
- 20 of those vessels already have a gap of 20 minutes or more between two reports, before any fault is planted.
- In Docker: the API logs in to PostgreSQL, data survives `docker compose down`, a stopped database gives a clear 503 and recovers, and the password appears in no log or container setting.
- Import, measured on the development laptop: a real 50 MB file (463,944 rows) took 62 seconds, and the slowest health check during it was 0.24 seconds. Loading it again changed nothing. 30 different files sent together were all loaded.
- The API restarts by itself after a crash.
- Jumping to 00:40 gives exactly the same picture as playing there at 1x and 10x, trails included. The picture was also worked out separately from the file.
- All planted faults were caught for the demo seed and five others.

## How work is done

- Shared contracts are agreed before parallel work starts.
- Each milestone is tested, then independently reviewed, before it is committed.
- This file is updated at the end of each milestone.
