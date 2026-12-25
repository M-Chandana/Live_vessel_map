# API

In Windows PowerShell, type `curl.exe` instead of `curl`. All times are UTC and look like `2023-01-01T00:40:00Z`. Problems are answered with `{ "error": "..." }`. Requests that a browser makes for a page on another website are refused with 403 on `POST /imports` and `WS /replay`.

| Address | Purpose |
|---|---|
| `POST /imports` | Load a file. See [IMPORTS.md](IMPORTS.md) |
| `GET /vessels?at=TIME` | Where every vessel was at a time |
| `GET /faults` | The fault report |
| `GET /summary` | Totals, and how many vessels moved over time |
| `WS /replay` | Positions for playback |
| `GET /health` | Is the API running? |
| `GET /health/database` | Can the API reach the database? |

[openapi.json](openapi.json) describes the same addresses for tools, except `WS /replay`, which OpenAPI cannot describe. A test checks real answers against it.

The fault report *page* is at `/fault-report`, because `/faults` is the API.

## A vessel

| Field | Meaning |
|---|---|
| `mmsi`, `name`, `vesselType` | Identity. The last two can be `null` |
| `latitude`, `longitude` | Last known position |
| `speed`, `course`, `heading` | Knots and degrees, or `null` if the ship did not say |
| `reportedAt`, `ageSeconds` | When that position was reported, and how old it is |
| `status` | `current` (up to 5 minutes old) or `outOfDate` |
| `trail` | The last 10 minutes as `[latitude, longitude, time]`, oldest first |

## `GET /vessels?at=TIME`

```json
{
  "at": "2023-01-01T00:40:00Z",
  "range": { "from": "2023-01-01T00:00:00Z", "to": "2023-01-01T00:59:59Z" },
  "imports": 1,
  "vessels": [],
  "notShown": [{ "mmsi": "566969000", "name": "THOR FEARLESS", "reason": "clockNotTrusted" }]
}
```

- Only reports at or before `at` are used.
- `range` covers the data that can be played. It is `null` if there is none.
- `imports` is the number of files loaded. When it changes, the faults may have changed too.
- `notShown` lists vessels without a position. `reason` is `notHeardYet` or `clockNotTrusted`.
- `at` is an ISO 8601 time. A zone such as `+05:30` is converted to UTC. A time without a zone is read as UTC. A time that cannot be read gives 400.
- Before the first report, `vessels` is empty and every vessel is in `notShown`.

```
curl "http://localhost:8080/vessels?at=2023-01-01T00:40:00Z"
```

One vessel from the answer. CAPT JIM was silent, so its position is almost 20 minutes old:

```json
{
  "mmsi": "367683020", "name": "CAPT JIM", "vesselType": 31,
  "latitude": 29.2489, "longitude": -95.00605, "speed": 6.5, "course": 40.2, "heading": null,
  "reportedAt": "2023-01-01T00:20:17Z", "ageSeconds": 1183, "status": "outOfDate", "trail": []
}
```

### How bad rows are handled

| Row | On the map |
|---|---|
| Unreadable, or an impossible position or time | Never. It is kept in `rejected_rows` |
| An exact copy | The first copy counts. The others add no movement and no point to the trail |
| From a vessel whose clock looks wrong | Never. Without other reports, the vessel is in `notShown` as `clockNotTrusted` |
| Impossible speed, course or heading | The position is used, and that value is `null` |
| Two different reports in the same second | The one stored last counts. Both are in the trail |
| Reported after `at` | Not used |
| During a silence | The last position stays, grows older and becomes `outOfDate`. Nothing in between is guessed |

## `WS /replay`

With no options, playback starts at once from the beginning at normal speed. The options are `?at=TIME`, `&rate=10` and `&paused=true`.

To see the stream without the website, this prints the start of the first three messages, from inside the API's container:

```
docker compose exec api node -e "const ws = new WebSocket('ws://web:8080/replay?rate=10'); let n = 0; ws.onmessage = ({ data }) => { console.log(data.slice(0, 160)); if (++n === 3) ws.close(); };"
```

**The browser sends:**

| Message | Effect |
|---|---|
| `{ "type": "play" }` | Play. At the end of the data, start again from the beginning |
| `{ "type": "pause" }` | Pause |
| `{ "type": "rate", "rate": 10 }` | Set the speed: 1 or 10 |
| `{ "type": "jump", "at": "...", "jump": 3 }` | Go to a time. `jump` is a number that the browser raises by one each time |

**The server sends:**

| Message | Contents |
|---|---|
| `picture` | The whole picture: everything from `GET /vessels` |
| `reports` | `reports`: the new vessel reports since the last message, oldest first, without `ageSeconds`, `status` or `trail`. Can be empty |
| `state` | Nothing more. Sent after play, pause and a speed change, and when the data ends |
| `error` | `error`: what was wrong with a message |

Examples, shortened to one vessel and a few of its fields:

```json
{ "type": "picture", "at": "2023-01-01T00:40:00Z", "jump": 3, "playing": false, "rate": 1,
  "range": { "from": "2023-01-01T00:00:00Z", "to": "2023-01-01T00:59:59Z" }, "imports": 1,
  "vessels": [{ "mmsi": "367683020", "name": "CAPT JIM", "reportedAt": "2023-01-01T00:20:17Z", "ageSeconds": 1183, "status": "outOfDate", "trail": [] }],
  "notShown": [{ "mmsi": "566969000", "name": "THOR FEARLESS", "reason": "clockNotTrusted" }] }

{ "type": "reports", "at": "2023-01-01T00:41:30Z", "jump": 3, "playing": true, "rate": 10,
  "reports": [{ "mmsi": "367683020", "name": "CAPT JIM", "reportedAt": "2023-01-01T00:41:28Z" }] }

{ "type": "state", "at": "2023-01-01T00:41:30Z", "jump": 3, "playing": false, "rate": 10 }

{ "type": "error", "error": "The speed must be 1 or 10." }
```

At most 200 browsers can be connected; the next one gets 503. A connection that sends messages much faster than they can be answered is closed with code 1008, and so is one after 20 wrong messages. Messages over 1,000 bytes also end it.

Each connection has its own time, speed and playing state, so two people can watch different times. There is no separate "start" or "resume": connecting starts it, and `play` resumes it.

Every message except `error` also has `jump`, `at`, `playing` and `rate`. `jump` is the number of the latest jump the server has carried out, starting at 0. The browser must ignore messages with an older number.

A vessel in `notShown` leaves that list when its first report arrives.

A jump outside `range` goes to the nearest end. With no data, `at` and `range` are `null`.

The browser applies `reports` with `advance()` in `shared/picture.js`. The server builds `picture` with the same code, so both give the same result. If a browser falls behind, the server waits and then sends one new `picture`, instead of a queue of reports or of answers to old jumps.

A new `picture` is also sent when another file has been loaded.

## `GET /faults`

```json
{
  "scores": [
    { "type": "repeatedRows", "countedIn": "rows", "planted": 438, "caught": 438, "missed": 0, "markedByMistake": 0, "precision": 1, "recall": 1 },
    { "type": "silentVessel", "countedIn": "gaps", "planted": 1, "caught": 1, "missed": 0, "markedByMistake": 20, "precision": 0.0476, "recall": 1 },
    { "type": "wrongTimeZone", "countedIn": "vessels", "planted": 1, "caught": 1, "missed": 0, "markedByMistake": 0, "precision": 1, "recall": 1 }
  ],
  "counts": { "repeatedRows": 299, "silentVessel": 21, "wrongTimeZone": 1, "stoppedReporting": 23 },
  "faults": [
    {
      "id": 318, "type": "silentVessel", "mmsi": "367683020", "name": "CAPT JIM",
      "from": "2023-01-01T00:20:17Z", "to": "2023-01-01T00:41:28Z", "dataStopsAt": null,
      "rows": 0, "explanation": "No report for 21 minutes, then it came back. Its path in between is not known.", "planted": true
    }
  ],
  "limits": ["..."]
}
```

- `?type=silentVessel` and `?mmsi=367683020` shorten `faults`. `scores` and `counts` always cover everything.
- There are no pages: the demo has 344 entries, about 94 KB. A much larger area would need them.
- `rows` is the number of rows that were marked. 0 means that the fault is only listed.
- `missed` is planted minus caught. `precision` is the share of findings that were planted. `recall` is the share of planted faults that were found.
- All numbers in `scores` are `null` when nobody knows what was planted, which is the case for any file except the demo.
- `type` is one of:
  - `repeatedRows`: one for each vessel, with the number of marked rows in `rows`.
  - `silentVessel`: no report for 20 minutes or more, and then it came back.
  - `wrongTimeZone`: all its times are 5:30 ahead of the rest of the file.
  - `stoppedReporting`: silent for the last 20 minutes or more before the data stops. `to` is `null`, and `dataStopsAt` says when the data stops. This is not scored, because a vessel that leaves the area looks the same.
- `limits` says in plain words what the checks cannot find.

## `GET /summary`

What the panels under the map need. It has no options.

```
curl http://localhost:8080/summary
```
```json
{
  "rows": 22316, "marked": 492, "vessels": 672,
  "range": { "from": "2023-01-01T00:00:00Z", "to": "2023-01-01T00:59:59Z" },
  "activity": [{ "at": "2023-01-01T00:40:00Z", "moving": 90, "notMoving": 500, "outOfDate": 74 }]
}
```

- `rows` are all rows kept, and `marked` are those of them that are not used.
- `activity` has one entry for each minute, or for more minutes in a long recording: never more than 61. The example shows one of them.
- The numbers follow the same rules as the map. A test compares them with `GET /vessels` at every step.
- Without data, `range` is `null` and `activity` is empty.
