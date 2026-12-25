# Code guide

For anyone who wants to understand this code, or explain it to someone else.

- Parts 1 to 4 are enough to explain the project. They take about ten minutes.
- Parts 5 to 9 are for looking things up.

## 1. In one minute

Ships report by radio where they are. This project replays one real hour of those reports and shows honestly what is known at each moment.

It has four parts:

| Part | What it does | Made with | Folder |
|---|---|---|---|
| Website | Shows the map, the numbers and the controls | React, Leaflet | `web/` |
| nginx | Hands out the website and passes questions on to the API | nginx | `web/nginx.conf` |
| API | Loads files, checks them, and says where every ship was at a time | Node.js, Express, ws | `api/` |
| Database | Keeps every report | PostgreSQL | `api/src/migrations/` |

```mermaid
flowchart LR
  browser["Website<br/>React, Leaflet"] <-->|"HTTP and WebSocket"| nginx["nginx<br/>port 8080"]
  nginx <--> api["API<br/>Node.js, Express, ws"]
  api <--> db[("PostgreSQL")]
```

`docker compose up` starts all four. `compose.yaml` says how.

**The most important idea.** All ships at one time together are called a *picture*. One function builds every picture: `advance` in `shared/picture.js`. The API uses it when you jump to a time. The website uses the same function while playing. That is why jumping to 00:40 and playing to 00:40 always show the same thing.

## 2. Words in the code

| Word | Meaning |
|---|---|
| `report` | One row of the file: one ship, one place, one time |
| `mmsi` | The radio number of a ship. Every ship has its own |
| `picture` | All ships at one time |
| `trail` | The path of a ship in the last 10 minutes |
| `status` | `current`, or `outOfDate` if the last report is more than 5 minutes old |
| `notShown` | Ships that are in the data but cannot be put on the map, each with a reason |
| `mark` in the database | Why a row is kept but not used: `repeated` or `wrongTimeZone` |
| `rate` | The speed of the replay, 1 or 10 |
| `range` | The first and the last time in the data |

## 3. Follow one jump to 00:40

This one trip goes through the whole project. It is the best thing to show someone.

```mermaid
sequenceDiagram
  actor You
  participant Website
  participant API
  participant Database
  You->>Website: type 00:40 and press Go
  Website->>API: jump to 00:40
  API->>Database: reports of each ship up to 00:40?
  Database-->>API: reports
  API-->>Website: the picture at 00:40
  Website-->>You: map, tiles, list and chart
```

| Step | File | What happens there |
|---|---|---|
| 1 | `web/src/map/JumpForm.jsx` | Reads what you typed. `readJump` in `web/src/text/time.js` turns `00:40` into a full time |
| 2 | `web/src/replay/connection.js` | `sendJump` sends the time to the API, with a number that goes up by one each time |
| 3 | `api/src/replay/socket.js` | Receives the message and gives it to the session of this browser |
| 4 | `api/src/replay/session.js` | `jump` checks the time, and `carryOutJump` sets the clock |
| 5 | `api/src/replay/positions.js` | `pictureAt` asks the database for two things: all reports of the last 10 minutes, and for each ship its last report from before that. It never uses a report from after 00:40 |
| 6 | `shared/picture.js` | `advance` works out the age, the status and the path of each ship |
| 7 | `web/src/replay/messages.js` | `applyMessage` puts the new picture in place of the old one. An answer to an earlier jump has a lower number and is ignored |
| 8 | `web/src/map/MapPage.jsx` | Hands the picture to every part of the page, and each part draws itself again |

**And while playing?** Steps 1 to 5 are not repeated. `tick` in `session.js` runs four times a second and sends only the reports that are new. The website adds them to its picture with `advance`, the same function as in step 6.

## 4. Follow one file

| Step | File | What happens there |
|---|---|---|
| 1 | `web/src/components/LoadFile.jsx` | The "Load a file" window. `sendFile.js` sends the file |
| 2 | `api/src/imports/route.js` | Receives the file and refuses one above 60 MB |
| 3 | `api/src/imports/queue.js`, `run.js`, `worker.js` | Files wait their turn. Each is loaded in its own thread, so a large file cannot freeze the API |
| 4 | `api/src/imports/parse.js` | Turns the text into rows. A row that cannot be read gets a reason. Every row gets a fingerprint |
| 5 | `api/src/faults/clock.js` | Finds ships whose clock is 5:30 ahead |
| 6 | `api/src/imports/store.js` | Saves everything together, or nothing at all. A row with a known fingerprint is not saved again, so loading a file twice changes nothing |
| 7 | `api/src/imports/covers.js` | Asks the database when and where the ships of the file are now, for the answer |
| 8 | `api/src/replay/socket.js` | Tells every open page that there is new data |
| 9 | `web/src/map/MapPage.jsx` | Takes the map and the clock to the ships of the file, once |

The demo file goes the same way from step 4 on. `api/src/setup.js` loads it when the API starts.

**Finding faults.** Repeated rows and wrong clocks are marked while a file is loaded. Long silences are worked out when someone asks, in `api/src/faults/silence.js`, because a later file can fill one. `report.js` puts everything together for the fault report. Only `score.js` reads the list of planted faults, to compare. The checks never get it.

## 5. What is on the screen

| On the page | Drawn by | Where its numbers come from |
|---|---|---|
| Menu | `components/SiteHeader.jsx` | |
| Five tiles above the map | `map/FleetTiles.jsx` | `countFleet` in `map/fleet.js` counts the ships of the picture |
| Map | `map/VesselMap.jsx` | The picture. `vesselLayer.js` decides what changed, `shipMarker.js` draws one ship, `shapes.js` has the 3D models, and `labels.js` finds room for the text |
| Vessel list | `map/VesselList.jsx` | The picture. `vesselRows.js` makes the rows and does the search |
| One ship | `map/VesselDetails.jsx` | The picture, and `GET /faults?mmsi=` for its silences |
| Play, clock, timeline, speed | `map/Controls.jsx`, `Timeline.jsx`, `JumpForm.jsx` | The clock of the replay |
| Data quality | `overview/Quality.jsx` | `GET /summary` and `GET /faults`. `splitRows.js` says where the rows went |
| Vessels over time | `overview/ActivityChart.jsx` | `GET /summary`. `activity.js` turns numbers into shapes |
| Faults to look at | `overview/FaultExamples.jsx` | `GET /faults`. `examples.js` picks one ship for each fault |
| Fault report page | `faults/FaultReportPage.jsx` | `GET /faults` |
| Every "i" button | `components/Explain.jsx` | The words are in `text/explain.js`, and those about one type of fault in `faults/groups.js` |

All these files are in `web/src/`. The tiles, their explanations and the numbers above the chart come from the same count, so they cannot disagree. The curves of the chart, and the numbers above it while you point at a minute, are counted by the API, in `summary.js`, with the same limits. A dash instead of a number means that it is not known yet, which is not the same as 0.

## 6. Where to change something

| To change | Go to |
|---|---|
| When a ship is out of date (5 minutes) | `CURRENT_SECONDS` in `shared/picture.js` |
| How long the path is (10 minutes) | `TRAIL_SECONDS` in `shared/picture.js` |
| The longest silence that a line may cross (5 minutes) | `GAP_SECONDS` in `shared/picture.js` |
| When a ship counts as moving (0.5 knots) | `MOVING_KNOTS` in `shared/picture.js` |
| When a silence is a fault (20 minutes) | `SILENT_MINUTES` in `api/src/faults/silence.js`, and the words in `faults/groups.js` and `VesselDetails.jsx` |
| Which wrong clock is looked for (5:30) | `SHIFT` in `api/src/faults/clock.js`, and the words in `api/src/faults/report.js`, `faults/groups.js` and `overview/examples.js` |
| The speeds (1x and 10x) | `SPEEDS` in `map/Controls.jsx`, `RATES` and its message in `api/src/replay/session.js`, and `rate` in `api/src/replay/socket.js`, for a page that connects again |
| The largest file (60 MB) | `MAX_MB` in `api/src/imports/route.js` and `components/sendFile.js`, `MAX_LINES` in `api/src/imports/parse.js`, and `web/nginx.conf` |
| A colour, a letter size or a corner | `styles/tokens.css`. The signs on the map have the same colours in `map/colours.js`, and a test compares the two. The letters beside them are set in `map/shipMarker.js` |
| The shape of a ship, or the light on it | `map/shapes.js`. The map, the tiles and the list follow |
| The words behind an "i" | `text/explain.js`, or `faults/groups.js` for a type of fault |
| The words for a kind of ship | `text/words.js` |

The four rules in `shared/picture.js` change the map, the list, the tiles, the chart and most explanations together.

## 7. What every file does

**`shared/`: used by the API and by the website**

| File | Job |
|---|---|
| `picture.js` | What the map shows at one time. The rules are here |
| `time.js` | Reads and writes times in UTC, and refuses dates that do not exist |
| `csv.js` | Splits a CSV file into rows |
| `ais.js` | The columns of the ship data, and why a row cannot be used |

**`api/src/`: the server**

| File | Job |
|---|---|
| `server.js` | Starts everything in the right order |
| `app.js` | The addresses, such as `/vessels` and `/faults`, and the answer when something goes wrong |
| `config.js`, `times.js`, `errors.js` | Checks the port, reads times, and makes messages a person can use |
| `origin.js` | Refuses requests that come from another website |
| `db.js` | The connection to the database |
| `migrate.js`, `migrations/` | Creates the tables, and later changes them, in numbered steps |
| `setup.js` | Loads the demo hour |
| `imports/` | Loads files. See part 4. `log.js` writes one line about each |
| `faults/` | Finds faults and scores the checks. See part 4 |
| `replay/` | The replay. See part 3. `summary.js` counts ships over the whole hour for the chart |

**`web/src/`: the website**

A name that ends in `.jsx` is a part of the page, made with React. A name that ends in `.js` is ordinary code. Most of it draws nothing, so it can be tested without a browser.

| File | Job |
|---|---|
| `main.jsx`, `App.jsx` | Starts the page and chooses between the map and the fault report |

| `components/` | Parts for both pages |
|---|---|
| `SiteHeader.jsx` | The menu |
| `Tile.jsx`, `Explain.jsx` | One number with its meaning, and the "i" button |
| `Mark.jsx`, `Icon.jsx` | The sign of each kind of ship, with the same 3D models as on the map, and the line drawings on buttons |
| `LoadFile.jsx`, `sendFile.js` | The "Load a file" window, and sending the file |

| `map/` | The map page. See also part 5 |
|---|---|
| `MapPage.jsx` | Remembers what you chose, and hands the picture to every part |
| `VesselMap.jsx`, `background.js` | Joins React and Leaflet, and adds the land and water |
| `vesselLayer.js`, `shipMarker.js`, `shapes.js`, `labels.js`, `colours.js` | Draws the ships |
| `fleet.js`, `vesselRows.js`, `timeline.js` | Counts the ships, makes the rows of the list, and places times on the timeline |
| `Notices.jsx`, `useFaults.js` | Messages on the map, and the silences of the open ship |

| `overview/` | The three panels under the map. See also part 5 |
|---|---|
| `Overview.jsx`, `Panel.jsx`, `useOverview.js` | Puts the panels together, draws their frame, and reads their data |

| `faults/` | The fault report page |
|---|---|
| `FaultReportPage.jsx`, `ScoreTable.jsx`, `FaultGroup.jsx` | The page, its table, and the list for one type of fault |
| `groups.js`, `scores.js`, `fetchReport.js` | The words for each fault, two questions about the score, and reading `GET /faults` |

| `replay/` | The connection to the API |
|---|---|
| `connection.js`, `messages.js`, `useReplay.js` | Connects, jumps and connects again, applies messages, and joins all that to React |

| `text/` | All words |
|---|---|
| `words.js`, `explain.js` | The words for ships and numbers, and the words behind the "i" buttons |
| `time.js`, `links.js`, `answers.js` | Times, links to a ship or a loaded file on the map, and answers of the API |

`styles/` has one style file for each part of the page. `tokens.css` has every colour, letter size and corner, and `base.css` the plain buttons and texts.

**`scripts/`: makes the demo data.** Not needed to run the project.

| File | Job |
|---|---|
| `prepare-data.js` | Downloads part of the NOAA file and keeps one hour and one area |
| `damage-data.js` | Plants the faults, always the same ones for the same seed |
| `score.js` | Compares what was planted with what was found |
| `profile-data.js` | Writes down what the data looks like |

**Tests** are in `test/` beside each part. Those in `api/test/db/` use a real PostgreSQL. `web/test/page.test.js` tries the whole map page.

## 8. How to explain it in five minutes

1. **Show the page.** "This is one real hour near Houston. The five tiles say how many ships there are of each kind, and they add up to 672. The 'i' on every number says what it means."
2. **Show the honest part.** Go to `00:40` and open `CAPT JIM`. "This ship has been silent for 19 minutes. We show where it last was and how old that is. We do not guess."
3. **Follow the jump** in part 3, one file after the other.
4. **Show the proof.** Open the fault report. "We planted these faults ourselves. The checks caught all of them without seeing the list."
5. **Say what it cannot do.** The end of the fault report and the README list the limits.

## 9. Questions people ask

**Why a WebSocket and not normal requests?** While playing, the server has something new to send several times a second. A WebSocket stays open, so it can send without being asked. Normal requests are used for everything else.

**Why PostgreSQL?** Two things. An index finds the last report of a ship before a time quickly. A rule in the table makes sure that loading a file twice saves nothing twice.

**What if the same file is loaded twice?** Nothing changes. Each row has a fingerprint and a copy number, and that pair must be unique.

**Why is the ship with the wrong clock not corrected?** Subtracting 5:30 would be a guess. The map shows only what is known, so the ship is listed with the reason instead.

**Why were 20 silent ships marked by mistake?** They are not planted, so they count as mistakes in the score. But they are real silences in the original data.

**What happens if the server stops?** The page says so, stays at the same time, and connects again by itself.

**Is it safe?** It can only be reached from the computer it runs on. The database password is made on the first start and is in no file of the project. The browser may only run the website's own code. Ship names are always shown as plain text, never as code.

**Do the checks know which faults were planted?** No. Only `score.js` reads that list, to compare it with what was found. It runs the silence check once more, for the demo file alone, because another file can fill a silence. That check does not get the list either.

**How do you know that it works?** About 300 tests run with `npm test`. One of them plays to 00:40 at 1x and at 10x, jumps to 00:40, and compares every ship.

**What would you do next?** See [SCALING.md](SCALING.md): send only the ships in view, and draw them with the graphics card.
