# Live Vessel Map

A map that will replay one hour of real vessel positions and show clearly what is known and what is not.

**Status:** project foundation only. The demo hour loads into the database, and other files can be loaded with `POST /imports`. Finding silent and wrong-clock vessels, the map and replay are not built yet. See [project status](docs/PROJECT_STATUS.md) and the [implementation plan](docs/IMPLEMENTATION_PLAN.md).

## Run it with Docker

```
docker compose up --build
```

Open http://localhost:8080. This starts the website, the API and PostgreSQL, and loads the demo hour. No `.env` file is needed. See [docs/DOCKER.md](docs/DOCKER.md) for GitHub Codespaces, stopping, logs and checks.

## Run it without Docker

Needs Node.js 22.12 or newer. This runs the website and API only, with no database.

```
npm install
```

Then use two terminals:

```
npm run dev:api
npm run dev:web
```

Open http://127.0.0.1:5173. The page should say "Backend is running."

The defaults work without a `.env` file. To change the API port, copy `.env.example` to `.env`, edit it, then restart both servers.

## Load a file

```
curl.exe -F file=@data/samples/good.csv http://localhost:8080/imports
```

Use `curl` on Mac or Linux. See [docs/IMPORTS.md](docs/IMPORTS.md).

## Test and build

```
npm test
npm run build
```

Part of `npm test` uses a real PostgreSQL, so Docker must be running.

## Folders

| Folder | Contents |
|---|---|
| `api/` | Node.js and Express backend |
| `web/` | React frontend |
| `shared/` | CSV and time code used by the API and the scripts |
| `scripts/` | Scripts that prepare the data and damage a copy on purpose |
| `data/` | One hour of vessel positions, from NOAA |
| `docs/` | Plan, Docker guide and project status |
