# Live Vessel Map

Replays one real hour of ship positions near Houston, and shows honestly what is known and what is not. A ship that has gone quiet looks out of date, and no line is drawn where its path is not known.

## Run it

You need Docker. Nothing else has to be installed or set up.

```
git clone https://github.com/M-Chandana/Live_vessel_map.git
cd Live_vessel_map
docker compose up
```

Open http://localhost:8080. The demo hour loads by itself. Try jumping to `00:40` and searching for `CAPT JIM`, the silent ship.

## Use the API

```
curl "http://localhost:8080/vessels?at=2023-01-01T00:40:00Z"
curl -F file=@data/samples/some-bad-rows.csv http://localhost:8080/imports
```

In Windows PowerShell, type `curl.exe`. There are also `GET /faults` and `WS /replay`: see [docs/API.md](docs/API.md). More sample files are in [data/samples](data/samples).

## Results

A script with a fixed seed planted three faults in the demo hour. Measured with `npm run data:score` on a Dell Inspiron 14 5425 (Ryzen 5 5625U, 16 GB):

| Fault | Planted | Caught | Marked by mistake |
|---|---|---|---|
| Repeated rows | 438 rows | 438 | 0 |
| Silent vessel | 1 | 1 | 20 |
| Wrong time zone | 1 vessel | 1 | 0 |

The 20 are ships that really were quiet for 20 minutes in the original data. No good row was marked, and nothing is ever deleted. The rules and their limits are in [docs/FAULTS.md](docs/FAULTS.md). The [damage script](scripts/README.md) lists [everything it planted](data/houston_2023-01-01T00.planted-faults.json).

## One decision and what it cost

The ship with the wrong clock is **left off the map** and listed with a warning, instead of being corrected by 5:30. The correction would be a guess, and a map that shows guesses as facts is not honest. The cost: the map lacks a ship that was really there, and its 54 reports are not used even though the guess is probably right.

## What still fails

- The time-zone check finds only Indian time, only when all reports of a ship are shifted, and only in files that cover less than about 4 hours and where most ships have a right clock.
- It cannot tell why a ship is silent. Leaving the area looks the same as switching off the radio.
- Impossible movement is not checked. NEDA J crosses the map at about 100 knots in the original data.
- A 50 MB file takes about a minute to load. Larger files are refused.
- The background map needs the internet. Without it, the ships still show.

## Tests

```
npm install
npm test
```

You need Node.js 22.12 or newer, and Docker must be running, because part of the tests use a real PostgreSQL. They cover the cleaning rules, loading a file twice, and that jumping to 00:40 gives exactly the same picture as playing to it.

## More

| | |
|---|---|
| [docs/DOCKER.md](docs/DOCKER.md) | Stopping, resetting, logs, GitHub Codespaces |
| [docs/API.md](docs/API.md), [openapi.json](docs/openapi.json) | Every address and message |
| [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) | Tables, indexes, and why loading twice is safe |
| [docs/IMPORTS.md](docs/IMPORTS.md) | Loading files |
| [docs/DATA_PREPARATION.md](docs/DATA_PREPARATION.md) | Where the hour comes from |
| [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) | Progress, decisions and code structure |

**Credits.** Data: NOAA Office for Coastal Management, Marine Cadastre, AIS Data for 2023. Map: OpenStreetMap contributors, shown with Leaflet. Random numbers: mulberry32 by Tommy Ettinger.

**AI tools** wrote most of the code, tests and documents, working from my instructions. I made the main decisions and approved each step. A separate AI review checked the work, and its findings were fixed and tested.
