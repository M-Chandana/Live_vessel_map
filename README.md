# Live Vessel Map

A map that will replay one hour of real vessel positions and show clearly what is known and what is not.

**Status:** project foundation only. The one-hour data file and a damaged copy of it are ready. Loading it into the database, the map and replay are not built yet. See [project status](docs/PROJECT_STATUS.md) and the [implementation plan](docs/IMPLEMENTATION_PLAN.md).

## Run it with Docker

```
docker compose up --build
```

Open http://localhost:8080. This starts the website, the API and PostgreSQL. No `.env` file is needed. See [docs/DOCKER.md](docs/DOCKER.md) for GitHub Codespaces, stopping, logs and checks.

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

## Test and build

```
npm test
npm run build
```

## Folders

| Folder | Contents |
|---|---|
| `api/` | Node.js and Express backend |
| `web/` | React frontend |
| `scripts/` | Scripts that prepare the data and damage a copy on purpose |
| `data/` | One hour of vessel positions, from NOAA |
| `docs/` | Plan, Docker guide and project status |
