# Running with Docker

**Status:** tested on 25 December 2026 with a fresh clone from GitHub and no `.env` file. It was ready after 29 seconds with Docker 29.10.2 on Windows 11, where PostgreSQL and part of the build were already downloaded, and after 33 seconds on GitHub's Linux computer. GitHub repeats that start after every push. A first start at home also has to download everything, which takes some minutes. Not yet tested in GitHub Codespaces.

## On your own computer

1. Start Docker Desktop and wait until it says it is running.
2. In the project folder, run `docker compose up`.
3. When the window says "Live Vessel Map is ready", open http://localhost:8080. The demo hour is loaded before that.

The window stays busy while the map runs, and Ctrl+C stops everything. If the map was already running, the line does not come again: just open the address.

After changing code, use `docker compose up --build` so the images are rebuilt.

On Windows, Docker stores its data on C: by default. If C: is short of space, change **Settings > Resources > Advanced > Disk image location**.

## In GitHub Codespaces

1. On the GitHub repository page, choose **Code**, **Codespaces**, **Create codespace on main**. The code must be pushed first.
2. In the terminal, run `docker compose up --build -d --wait`.
3. Open the **Ports** tab and open port 8080 in the browser.

Stop the codespace when finished, because running time uses the free allowance. After reopening it, run `docker compose up -d --wait` again.

## Everyday commands

| Task | Command |
|---|---|
| Start, showing logs | `docker compose up --build` |
| Start in the background and wait until healthy | `docker compose up --build -d --wait` |
| Show status | `docker compose ps -a` |
| Follow all logs | `docker compose logs -f` |
| Follow one service | `docker compose logs -f api` (or `web`, `db`, `db-secret`) |
| Stop and keep the data | `docker compose down` |
| Stop and **delete all data** | `docker compose down -v` |

`db-secret` showing "Exited (0)" is normal. It runs once and stops.

## Settings

No `.env` file is needed. To change a setting, copy `.env.example` to `.env`.

- `WEB_PORT` is the port of the website. Set another one if 8080 is already in use.
- A random database password is created on first start and kept in the `db_secret` volume. It is not in the repository or in the logs.
- Set `POSTGRES_*` values before the first start. Changing the user or database name later breaks the API's connection, and a changed password is ignored. To apply a change, run `docker compose down -v`, which deletes the data, and start again.
- Do not remove only one of the two volumes. The password would stop matching the database.

## Checks

Run from the project folder in Git Bash, Codespaces or another Linux-style terminal. PowerShell handles the quotes differently.

```bash
# 1. The configuration is valid
docker compose config --quiet && echo "config ok"

# 2. Everything starts and becomes healthy
docker compose up --build -d --wait; echo "exit code $?"
docker compose ps -a

# 3. Website, API and database respond
curl -i http://localhost:8080/
curl -i http://localhost:8080/health
curl -i http://localhost:8080/health/database

# 4. Data survives down and up
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "CREATE TABLE persistence_check AS SELECT 42 AS value"'
docker compose down
docker compose up -d --wait
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT value FROM persistence_check"'
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "DROP TABLE persistence_check"'

# 5. A stopped database is reported, and recovers
docker compose stop db
curl -i http://localhost:8080/health/database
docker compose start db
sleep 15
curl -i http://localhost:8080/health/database

# 6. The website finds the API after its container is replaced
docker compose up -d --wait --force-recreate api
sleep 10
curl -i http://localhost:8080/health
```

Expected: check 2 prints exit code 0, check 3 returns 200 three times, check 4 prints 42, check 5 returns 503 and then 200, and check 6 returns 200.

**If the demo file is missing**, the API stops and its log says: "the demo file is missing. It belongs at data/houston_2023-01-01T00.damaged.csv in the project folder", with the commands that bring it back. This was tested.

Logs are limited to three files of 10 MB for each service. The API writes one line for each import, never the rows themselves.

If something fails, `docker compose ps -a` and `docker compose logs` show which service and why.
