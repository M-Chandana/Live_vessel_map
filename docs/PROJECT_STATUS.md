# Project status

Updated: 26 December 2026

**Stage:** all parts of the product are built and measured, the scaling answers are written, and the code is on GitHub. The video remains.

**Deadline:** 26 December 2026.

Requirements, proposed architecture and milestones are in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## Progress

| Milestone | State |
|---|---|
| Plan | Written |
| M0. Project skeleton | Done. The [GitHub test file](../.github/workflows/test.yml) runs all tests after every push |
| M1. Real hour of data | Done. See [DATA_PREPARATION.md](DATA_PREPARATION.md) and the [data profile](../data/houston_2023-01-01T00.profile.md) |
| M2. Damage script | Done. See [scripts/README.md](../scripts/README.md) |
| M3. Import | Done, reviewed twice. See [IMPORTS.md](IMPORTS.md) |
| M4. Fault finding and scoring | Built, reviewed twice, findings fixed. See [FAULTS.md](FAULTS.md) |
| M5. Position at a time | Built, reviewed twice, findings fixed. See [API.md](API.md) |
| M6. Replay stream | Built, reviewed twice, findings fixed. See [API.md](API.md) |
| M7. Map, M8. Fault page | Built, redesigned twice and reviewed, findings fixed. See [WEBSITE.md](WEBSITE.md). Not tested yet with a new person |
| M9. Hardening | Done: fresh clone from GitHub, another hour, broken rules, measurements. See [SCALING.md](SCALING.md). GitHub also starts the project on its own Linux computer after every push |
| M10. Submission | README, [code guide](CODE_GUIDE.md) and scaling answers written. The video is missing |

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
| Silences on the timeline | They come from the whole recording, also from later than the clock, and the page says so. Status and age never do |
| Dark design | Navy and electric blue. Each kind of vessel has its own colour and shape, and every number comes from the API and has an explanation beside it. See [WEBSITE.md](WEBSITE.md) |
| Signs as small 3D ships | Made by our own code on Leaflet's canvas, without a new library. The colours keep their meaning, and a direction is never guessed |
| A loaded file takes the map along | The map and the clock go to the vessels of the file by themselves, once. Before, a file from another port seemed to change nothing |
| Tiles instead of a legend | The five tiles above the map show the numbers, explain the signs and filter the list. One thing does the work of three |
| Colours changed after measuring | The old green and coral looked the same to people with red-green colour blindness. "Not shown" is now grey |
| Safety limits | File type and size, lines in a file, waiting files, connected browsers, messages from one browser, size of logs. No CORS headers are sent, because the website and API share one address |
| Silences are not stored | A later file can fill one, so they are worked out when asked |
| Planted list | Shipped with the demo so the fault page can show the score. Only `score.js` reads it, to compare. The checks never get it |
| D4. Commit the clipped demo hour | Decided: yes, about 2.3 MB |
| Default damage seed | `20230101`, chosen before seeing any result |

## Current structure

- `api/`: Express backend. `src/app.js` builds the app, `src/server.js` starts it, `src/config.js` checks settings, `src/migrate.js` keeps the tables up to date.
- `api/src/imports/`: `route.js` receives a file, `queue.js` makes files wait their turn, `run.js` and `worker.js` load each one in a separate thread, `parse.js` reads it, `store.js` saves it, `covers.js` works out when and where its vessels are.
- `api/src/faults/`: `clock.js` finds wrong clocks during an import, `silence.js` finds silences, `score.js` compares with the planted list, `report.js` joins them.
- `api/src/replay/`: `positions.js` reads positions, `summary.js` counts vessels over time for the chart, `session.js` is the clock of one browser, `socket.js` connects browsers.
- `shared/`: code used in more than one place. `picture.js` decides what the map shows at a time, for both the API and the website.
- `web/`: React frontend built with Vite. In development, Vite forwards the API addresses, so the browser uses one address. `src/map/` is the map page, `src/faults/` the fault page, `src/replay/` the connection to the API, and `src/styles/` the look.
- `scripts/`: creates the one-hour file. It uses no extra packages. `data/` holds the result and its manifest.
- One root `package.json` manages both apps through npm workspaces.
- `compose.yaml`: starts `db`, `api` and `web` in that order, each waiting for the one before to be healthy. A one-time `db-secret` step stores the password first.
- In Docker, nginx serves the site and forwards `/health`, `/imports`, `/vessels`, `/faults`, `/summary` and `/replay` to the API. Only the website port is published. New API addresses must be added to both `web/nginx.conf` and `web/vite.config.js`.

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
- 38 rules were broken on purpose, one at a time. For each of them a test fails.
- Another hour (01:00 to 02:00, 18,669 rows), not used before, loaded without changes to the code. The vessel numbers at 01:30 match a separate count from the files: 677 on the map, 563 current.
- The website was checked in Chrome at 17 screen sizes from 320 to 1920 pixels wide: nothing is cut off, nothing covers something else, and the map opens with every vessel in sight. It works in Firefox too. Every control works with the keyboard and has a name for screen readers.
- With 12,894 vessels the browser drops from 60 to between 13 and 21 frames a second at 10x, and 50 people opening a replay at the same moment overload the API. With the demo hour both are fine.

## How work is done

- Shared contracts are agreed before parallel work starts.
- Each milestone is tested, then independently reviewed, before it is committed.
- This file is updated at the end of each milestone.
