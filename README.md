# Live Vessel Map

One real hour of ship positions near Houston, replayed honestly. The map shows what is known at each moment and what is not: a ship that has gone quiet looks out of date, and no line is drawn where its path is not known.

## Run it

You need only Git and Docker, with its Compose plugin.

```
git clone https://github.com/M-Chandana/Live_vessel_map.git
cd Live_vessel_map
docker compose up
```

When the window says "Live Vessel Map is ready", open http://localhost:8080. The first start takes some minutes. The demo hour loads by itself. More commands are in [DOCKER.md](docs/DOCKER.md).

**Try this:** type `00:40` in "Go to time", press Go, and search for `CAPT JIM`. It has been silent for 19 minutes, so the map shows where it last was and how old that is. The fault report lists every fault it found, with a link to each ship. To see a file go wrong, load `data/samples/missing-column.csv`.

## Results

The [damage script](scripts/README.md) planted three faults in the hour and wrote [a list of them](data/houston_2023-01-01T00.planted-faults.json). Measured with `npm run data:score` on a Dell Inspiron 14 5425 (Ryzen 5 5625U, 16 GB):

| Fault | Planted | Caught | Marked by mistake |
|---|---|---|---|
| Repeated rows | 438 rows | 438 | 0 |
| Silent vessel | 1 | 1 | 20 |
| Wrong time zone | 1 vessel | 1 | 0 |

The 20 are ships that really were quiet for 20 minutes in the original data. No good row was marked, and no row is ever deleted. The checks never see the list. Two of the three results rest on a single planted fault, so they prove little, but five other seeds gave the same numbers.

## API

`POST /imports`, `GET /vessels?at=TIME`, `GET /faults` and `WS /replay` are described in [API.md](docs/API.md). An example, with a shortened answer. In Windows PowerShell, type `curl.exe`.

```
curl "http://localhost:8080/vessels?at=2023-01-01T00:40:00Z"
```
```json
{ "at": "2023-01-01T00:40:00Z",
  "vessels": [{ "mmsi": "367683020", "name": "CAPT JIM", "latitude": 29.2489, "longitude": -95.00605,
    "reportedAt": "2023-01-01T00:20:17Z", "ageSeconds": 1183, "status": "outOfDate" }] }
```

## One decision and what it cost

The ship with the wrong clock is **left off the map** and listed with the reason, instead of being corrected by 5:30. The correction would be a guess, and a map that shows guesses as facts is not honest. The cost: a ship that was really there is missing, with its 54 reports.

## Tests

Run `npm install`, then `npm test`. You need Node.js 24, version 24.15 or newer, and Docker must be running. The tests cover the cleaning rules, loading a file twice, and that jumping to 00:40 gives exactly the same picture as playing to it. GitHub runs them after every push, and also starts the project with the command above.

## What still fails

- The time-zone check finds only Indian time, only when all reports of a ship are shifted, and only in files that cover less than about 4 hours and where most ships have a right clock.
- It cannot tell why a ship is silent. Leaving the area looks the same as switching off the radio.
- Impossible movement is not checked. NEDA J crosses the map at about 100 knots.
- With the ships of the whole country, about 13,000, the browser becomes slow at 10x.
- The background map needs the internet. Without it, the ships still show.
- The hour comes from the first 40 MB of the source file, so a few late reports may be missing.

## Read more

**[Code guide](docs/CODE_GUIDE.md): start here for the code.** Also: [scaling answers](docs/SCALING.md), [fault checks and their limits](docs/FAULTS.md), [database](docs/DATABASE_DESIGN.md), [loading files](docs/IMPORTS.md), [website](docs/WEBSITE.md), [making the data again](docs/DATA_PREPARATION.md), [status and decisions](docs/PROJECT_STATUS.md).

## AI tools and credits

**AI tools** wrote most of the code, tests and documents, working from my instructions. I made the main decisions and approved each step. A separate AI review checked the work, and its findings were fixed and tested.

Data: NOAA Office for Coastal Management, Marine Cadastre, AIS Data for 2023. Map: OpenStreetMap contributors, shown with Leaflet. Font: IBM Plex Sans by IBM, SIL Open Font License. Random numbers: mulberry32 by Tommy Ettinger.
