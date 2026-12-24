# FS-1 implementation plan: live vessel map with honest replay

**This is the plan, not a record of what is built. See [PROJECT_STATUS.md](PROJECT_STATUS.md) for progress.**

Source: `RSKD_Intern_Task_FS-1.pdf` (RSKD Labs, 15 December 2026).

- **Part A** lists what the brief requires. These items are not negotiable.
- **Part B** lists my recommendations. Any of them can change without breaking the brief.
- **Part C** is the milestones, each with acceptance checks.
- **Part D** lists open decisions and risks.

Numbers marked *to measure* are unknown today and will be filled in from real runs.

---

## Part A. Requirements from the brief

### A1. Product

| ID | Requirement |
|---|---|
| R1 | One `docker compose up` starts the website, the API and the database, with one hour of demo data loaded automatically. |
| R2 | A map with playback controls and a list of vessels. |
| R3 | A fault report page that links to the affected vessels. |
| R4 | Works from a fresh clone with no manual fixes, on an ordinary laptop with a CPU and 8 GB of memory. |
| R5 | Includes sample inputs that may be shared, and fetches or includes any other files it needs. |
| R6 | Shows a clear message when given bad input. |
| R7 | API in Python or Node.js, storage in PostgreSQL, frontend in React with Leaflet or MapLibre. |

### A2. Fixed API addresses

More may be added, but these four must not change.

| Address | Must provide |
|---|---|
| `POST /imports` | Accepts a position file. Returns rows added, repeated and marked. |
| `GET /vessels?at=TIME` | Where every vessel was at that time, and how old each position is. |
| `GET /faults` | The fault report. |
| `WS /replay` | The stream of positions for playback. |

### A3. Input data

| Item | Value |
|---|---|
| Dataset | US vessel positions (AIS), 1 January 2023, file `AIS_2023_01_01.zip` |
| Location | `https://coast.noaa.gov/htdata/CMSP/AISDataHandler/2023/` |
| Download | Only the first 40 MB or so of about 320 MB, for example `curl -r 0-40000000`, then a partial decompress |
| Area | Houston and Galveston: latitude 29.2 to 29.9, longitude -95.3 to -94.5 |
| Duration | One hour |
| Time zone | Times in the file are UTC |

### A4. The three planted faults

A **seeded** script damages the data and keeps a list of what it changed.

1. **Repeated rows:** 2% of rows are repeated.
2. **Silent vessel:** one vessel is silent for 20 minutes.
3. **Wrong time zone:** one vessel's times are in Indian time (UTC+5:30), with nothing to say so.

### A5. Loading and cleaning

- Loading the same file twice must not change the data.
- Bad rows are marked, never quietly deleted.
- Report how many faults were planted, how many were caught, and how many good rows were marked by mistake.
- State what the time-zone check cannot detect.

### A6. Honest replay

- Play, pause, jump to a time, and 1x or 10x speed.
- Positions are sent over WebSockets or server-sent events. The fixed address is `WS /replay`, so WebSockets.
- Jumping to 00:40 shows the same picture as playing up to 00:40.
- A silent vessel must look out of date.
- No line is drawn across a gap as if the path were known.
- A new person understands the map in ten seconds.

### A7. Tests and submission

- Tests for the cleaning rules and for jumping to a time, all run with **one command**.
- Git repository with real commit history, not one upload at the end.
- README of about one page: run command, example API call, results table, one decision and what it cost, what still fails.
- The damage script and its list of planted faults.
- Video link and answers to the five scaling questions.

Results table for the README, with these exact columns, plus the name of the computer used:

| Fault | Planted | Caught | Marked by mistake |
|---|---|---|---|
| Repeated rows | *to measure* | *to measure* | *to measure* |
| Silent vessel | *to measure* | *to measure* | *to measure* |
| Wrong time zone | *to measure* | *to measure* | *to measure* |

### A8. Ground rules and scope

- AI tools are allowed, but every part must be explainable and changeable by me in the review call.
- Work alone and credit any code taken from others.
- Public or self-made data only, no full datasets in the repository, no paid services.
- Left out, as the brief allows: user accounts, live internet data, predicting where vessels will go.

### A9. Scoring

Finished product 25, data handling 25, replay 20, video 10, scaling questions 10, code and README 10.

---

## Part B. Recommendations

### B0. What was checked while planning

- The GitHub repository has no commits, so there is no existing code to fit around.
- The NOAA link works and honours partial downloads.
- The file is a CSV with these columns: `MMSI, BaseDateTime, LAT, LON, SOG, COG, Heading, VesselName, IMO, CallSign, VesselType, Status, Length, Width, Draft, Cargo, TransceiverClass`. MMSI is the vessel's radio identity number.
- `BaseDateTime` looks like `2023-01-01T00:00:05`, with no time-zone marker. This is why the third fault is hard to see.
- In a 2 MB slice, rows were **not** strictly in time order. An hour can only be cut by checking every row's time, not by stopping at the first later row.

### B1. Stack and layout

| Part | Choice | Reason |
|---|---|---|
| API, damage script, tests | Node.js | One language throughout, and one I already know |
| Database | PostgreSQL, plain SQL | The queries are part of what is assessed |
| Map | React with Leaflet, canvas drawing | Simpler than MapLibre, and enough for several hundred vessels |
| Web server | nginx, serving the site and forwarding API calls | One address, so no cross-origin setup |

```
api/        import, cleaning rules, queries, replay
web/        React map and fault report page
scripts/    fetch, clip, damage, score
data/       clipped demo hour, planted-fault list, bad-input samples
db/         schema
docs/       this plan, scaling answers
```

`GET /faults` is an API address, so the fault report **page** lives at `/fault-report`. Otherwise the two would collide.

### B2. Preparing the hour

- Use **00:00 up to but not including 01:00 UTC on 1 January 2023**. The brief's own example, 00:40, falls inside it.
- Steps: download the byte range, skip the zip header, decompress, drop the cut-off last line, then keep rows inside the area and hour. Area limits are inclusive.
- Commit only the small clipped hour, so the demo starts without NOAA being reachable. If it turns out too large to commit, fetch it at first start instead. Size *to measure*.
- Clipping happens in the script. `POST /imports` does **not** drop rows outside Houston or outside the hour, because reviewers will test with a file they choose.

### B3. Damage script

- Command takes a seed. The same seed and input give a byte-identical file.
- Order: remove the 20 minutes, shift one *different* vessel by +5:30, then add the repeats. The 2% is taken from the row count just before repeats are added.
- The silent vessel must report regularly before and after the removed period. This makes it an easier case, and the README will say so.
- The planted-fault list records the seed, file hashes, every repeated line, the silent vessel with its removed rows and times, and the shifted vessel with its old and new times.
- The damaged file carries no hint of what was changed. **The cleaning code never reads the list.** Only the separate scoring step does.

### B4. Database

| Table | Holds |
|---|---|
| `imports` | File hash, name, time received, row counts, main time window |
| `vessels` | MMSI (as text, to keep leading zeros), name, type |
| `positions` | Import, line number, vessel, original time text, parsed UTC time, position, speed, course, row hash, copy number, usable flag |
| `rejected_rows` | Import, line number, original text, reason |
| `faults` | Type, vessel, start, end, explanation, evidence |
| `fault_rows` | Which position rows belong to which fault |

Indexes on usable rows only:

- (vessel, time descending) answers "latest position at or before T".
- (time) feeds the replay stream.

### B5. Import rules

**Loading twice.** Two needs pull against each other: keep repeated rows inside a file, but add nothing when the file is loaded again. Each row is therefore identified by its **content hash plus its copy number** within the file.

- The second copy of a row in one file is stored and marked as repeated.
- Loading the file again produces the same identities, so nothing is added. This also holds if the file is renamed or its line endings change.
- An overlapping file adds only its new rows.

**Counts returned:**

| Field | Meaning |
|---|---|
| `added` | Rows newly stored, including marked ones |
| `repeated` | Rows identical to one already seen, in this file or an earlier one |
| `marked` | Newly stored rows that carry a fault mark |

These overlap, so the response also gives a breakdown in which every row read is counted exactly once. On a second load, `added` and `marked` are 0 and `repeated` equals the rows read.

**Bad input:**

- One import is one transaction. A failure leaves the database unchanged.
- An empty file, a zip, a missing column or a non-CSV returns a 4xx status with a message naming the problem and the fix.
- A few unreadable rows do not fail the file. They are kept in `rejected_rows` with a reason and counted.
- The file is accepted as a form upload or as a plain CSV body, since the brief does not say which will be used.

### B6. Finding the faults

| Fault | Rule | What it cannot detect |
|---|---|---|
| **Repeated rows** | Every field matches an earlier row. The first copy stays usable, later ones are marked. | Near copies with one field changed. A genuine repeat already in the source looks the same as a planted one. |
| **Silent vessel** | 20 minutes or more between two consecutive usable reports from one vessel. The gap is recorded; the good rows either side are **not** marked bad. | Why it went silent: radio off, out of range, or outside the clipped area. Silence before the first report. |
| **Wrong time zone** | A vessel's reports sit outside the file's main time window, and moving them back 5:30 puts them inside it. | See below. |

A vessel that stops reporting and never returns within the hour is shown as out of date and listed separately as "silent until the end of the data".

**Limits of the time-zone check:**

- It relies on the file covering a short period. In a file covering a whole day, shifted times look normal.
- It cannot prove the cause. A vessel that really reported 5:30 later looks the same.
- It misses small clock errors, other time zones, and a vessel whose clock is wrong for only part of its track.
- With only a few rows, the evidence is weak.

**What happens to the wrong-clock vessel.** Its original times are kept and its rows are left off the map. It appears in the vessel list as "clock not trusted", with the likely offset as a suggestion. It is not silently corrected. Its times must not stretch the playback range to 06:30.

**Scoring:**

- Repeats are counted in rows, silence in gaps, and time zone in vessels, with affected rows also given.
- Natural silences that were not planted count as "marked by mistake" in the table, with a note explaining them.
- Also run the checks on the *undamaged* hour to see what they flag naturally, and on several seeds to show the result is not luck.
- Fix the thresholds before scoring, and report any later change.

For a file with no planted-fault list, `GET /faults` reports planted and mistaken counts as "unknown", not 0.

### B7. `GET /vessels?at=TIME`

- `TIME` is ISO 8601, such as `2023-01-01T00:40:00Z`. With no zone it is read as UTC, and the response repeats the time used. Anything unreadable returns 400 with an example.
- For each vessel, return its latest usable position **at or before** the time, the report time, the age in seconds and a status. Later rows are never used.
- Vessels not heard from yet, and vessels whose clock is not trusted, are listed separately with no position.

### B8. Replay rules

**One rule drives everything: the picture is a function of the replay time only.** Jumping and playing then have to agree.

1. On connect or jump, the server sends a full picture for time T, including recent trails. Without trails in it, a jump would look different from playing.
2. While playing, it sends every report after the last time sent, up to and including the new time.
3. Each jump gets a new number. The browser ignores messages with an older number, so late messages cannot spoil the picture.
4. The server holds each connection's replay time. If a browser falls behind, the server sends a fresh full picture instead of a growing queue.
5. Connecting with no options starts playback at 1x from the start of the data, so a simple test client sees positions. The website connects paused.

**Showing doubt:**

| State | Proposed rule | Look |
|---|---|---|
| Current | Up to 5 minutes old | Solid colour |
| Out of date | Over 5 minutes old | Grey, hollow, with its age in text |
| Clock not trusted | Time-zone fault | In the list only, with a warning |

- The 5-minute limit will be checked against real reporting intervals before it is fixed.
- Markers move only when a report arrives. Sliding them between reports would invent positions.
- Trails break wherever two reports are more than 5 minutes apart. No dotted line either.
- Status at time T never uses what happened later. A vessel is not labelled "silent for 20 minutes" at minute 6.
- A short legend, the replay time in UTC, and counts of current and out-of-date vessels are always visible.
- If background map tiles fail to load, vessels still appear, with a message.

### B9. Fault report page

- The results table, then faults grouped by type, each with a plain explanation and evidence.
- Each vessel links to the map, selected, at the time of the fault.
- The limits from B6 appear on the page, not only in the README.

### B10. Tests

One command, running in Docker against a real PostgreSQL.

| Area | Must catch |
|---|---|
| Repeats | A repeat being deleted; a near copy being marked |
| Loading twice | Any table changing on a second load, a renamed file or an overlapping file |
| Silence | Gaps just under, at and just over 20 minutes |
| Time zone | The shifted vessel being missed; a normal vessel being flagged; the playback range stretching |
| **Jump = play** | Full picture at 00:40 differing from playing to 00:40, trails included, at 1x and 10x, and at a report's exact second |
| No look-ahead | Any row later than T being returned |
| Trails | A line crossing a gap |
| Bad input | A failed import leaving rows behind; an unclear message |
| Accounting | Rows read not equal to rows accounted for |
| Damage script | Same seed giving different output |

To prove the tests are useful, break a rule on purpose, confirm a test fails, then restore it.

### B11. Docker

- Three services: `web`, `api`, `db`. The API waits for a healthy database, sets up the schema, then loads the demo hour. Restarting loads nothing twice.
- Pin image versions. Need no `.env` file or manual step.
- Test from a fresh clone, and run the same start-up and tests on GitHub Actions.

### B12. README and video

README: about one page with the A7 items, the limits, credits, and where AI was used. Longer material goes in `docs/`.

Video: 5 to 8 minutes, my own voice, and a link that opens without asking for access.

| Point from the brief | Plan |
|---|---|
| 1. Start it | Fresh clone, one command |
| 2. Use it | Play, jump to 00:40, find the silent vessel; then upload a bad file |
| 3. How it works | Follow one jump from the button to the SQL and back, showing code |
| 4. What you did | Main decisions, results table, what AI wrote and how it was checked |
| 5. What still fails | Time-zone limits, natural silences, next steps |

### B13. Five scaling answers

Each is up to 200 words, with my own measurements, arithmetic, assumptions and the cost of each change. These are starting directions, not final answers.

| Question | Direction | Measure first |
|---|---|---|
| **1. A year of positions** | 300,000 × 24 × 365 = **2.628 billion rows**. Split by time, index by vessel and time, and store regular "latest position" snapshots so a query reads one snapshot plus a few minutes. Cost: more storage and more work for late data. | Bytes per row, query time and plan |
| **2. Too many dots** | Test which breaks first; the browser is my guess. Send only changes, in batches, for the visible area, and draw with WebGL. Cost: more complex client. | Frame rate and message size with generated vessels |
| **3. Fifty replays at once** | Replay position is small: time, speed, paused. Keep it on the server and echo it to the browser, which reconnects with its last time after a restart. Slow users get a fresh full picture. Cost: they skip steps. | Memory and database load with 50 connections |
| **4. Late and corrected data** | Store both when a position happened and when it was received. Add corrections as new rows. "What did the operator see" filters on received time. Cost: larger indexes and harder queries. | Extra size and query time |
| **5. Air-gapped control room** | Map tiles stored locally. Data enters as numbered, checksummed files over the one-way link, so losses are noticed though not re-requested. Patches arrive as signed images on approved media; a version page shows the running image digest. Cost: manual updates. | Tile pack and image sizes |

---

## Part C. Milestones

Each milestone ends with its checks passing and at least one commit. Work moves on only after that.

### Day 1: something working end to end

**M0. Project skeleton**
- [ ] `docker compose up` starts all three services from a fresh clone.
- [ ] A page in the browser shows a value read from the database through the API.
- [ ] The test command runs, locally and on GitHub Actions.

**M1. Real hour of data**
- [ ] One command produces the clipped hour from NOAA.
- [ ] Every row is inside the area and the hour, and a second run gives an identical file.
- [ ] Row count, vessel count, file size and typical reporting interval are written down from real output.

### Days 2 to 3: main feature and tests

**M2. Damage script**
- [ ] The same seed gives an identical file and list.
- [ ] Undoing the listed changes gives back the clean rows.
- [ ] The silent and shifted vessels are different.

**M3. Import**
- [ ] The demo file loads and every row read is accounted for.
- [ ] A second load changes no data.
- [ ] Every bad-input sample gets a clear message and leaves no rows behind.

**M4. Fault finding and scoring**
- [ ] Each rule has tests that pass at its boundaries.
- [ ] Planted, caught and mistaken counts come from one command.
- [ ] The clean hour and several seeds have been scored too.

**M5. Position at a time**
- [ ] `GET /vessels?at=` matches a hand-checked example.
- [ ] No later row is ever used, and the query plan uses the index.

**M6. Replay stream**
- [ ] The jump = play test passes at 1x and 10x.
- [ ] Rapid jumping never shows an old picture.
- [ ] A plain WebSocket client with no options receives positions.

**M7. Map**
- [ ] Play, pause, jump, 1x, 10x and the vessel list work.
- [ ] The silent vessel visibly goes out of date and no line crosses its gap.
- [ ] Someone who has not seen the map can explain it within ten seconds.

**M8. Fault report page**
- [ ] All three faults appear, and each link opens the right vessel at the right time.

### Day 4: break it and measure it

**M9. Hardening**
- [ ] A fresh clone on another machine or Codespace works with one command.
- [ ] A different valid area and hour, chosen without tuning, loads and replays.
- [ ] Deliberately broken rules make tests fail.
- [ ] Scaling measurements are recorded, with the computer named.

### Day 5: hand in

**M10. Submission**
- [ ] README is complete, and its results table matches a fresh scoring run.
- [ ] Five scaling answers are done, each 200 words or fewer.
- [ ] The video covers all five points, and its link opens in a private window.
- [ ] I can explain every file and have practised a small live change.

**If time runs short, cut in this order:** visual polish, extra seeds, vessel list filters. Never cut loading twice, marking rows, jump = play, gap display or one-command start. State every cut in the README.

---

## Part D. Decisions and risks

### Decisions needed

| # | Question | Recommendation |
|---|---|---|
| D1 | Where will Docker run? | **Decided: Docker Desktop locally**, with GitHub Codespaces as the backup |
| D2 | JavaScript or TypeScript? | **Decided: JavaScript** |
| D3 | Leave the wrong-clock vessel off the map, or show it at a corrected time? | Leave it off and list it with the suggested offset |
| D4 | Commit the clipped hour, or fetch it on first start? | Commit it, if the measured size is small |

### Risks

| Risk | Response |
|---|---|
| Real vessels have natural silences, raising "marked by mistake" | Report them honestly with the clean-hour comparison |
| Vessels leaving the clipped area look silent | State the limit on the page and in the README |
| Reviewer's file covers a long period and defeats the time-zone check | Say on the page when the check cannot be relied on |
| Background map tiles depend on the internet | Vessels still show without them |
| Docker problems found late | Run it from M0 onwards, not at the end |
