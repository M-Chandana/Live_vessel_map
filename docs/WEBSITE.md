# The website

React and Leaflet, in `web/`. It has two pages: the map at `/` and the fault report at `/fault-report`. Everything shown comes from the API. The website contains no sample data.

## How a position reaches the screen

1. The page opens `WS /replay` and gets a `picture`: every vessel at one time.
2. While playing, it gets `reports` and adds them with `advance()` from `shared/picture.js`. The server builds pictures with the same function, so jumping to a time and playing to it show the same thing.
3. A marker stays exactly where the last report was. Nothing is drawn between two reports that are more than 5 minutes apart.
4. Pressing "Load a file" uses `POST /imports`. The answer says when and where the vessels of the file are, and the map goes there by itself, once. Selecting a vessel also reads `GET /faults?mmsi=...`, which gives the striped silences on the timeline.
5. The panels under the map read `GET /summary` and `GET /faults`, again after each loaded file.

Which file draws which part of the page is in [CODE_GUIDE.md](CODE_GUIDE.md).

The status and age of a vessel use only what was known at the time on the clock. The striped silences do not: they come from the whole recording, so the page may already show one that starts later. The text beside them says so. The chart covers the whole recording too, and is faint after the time on the clock.

## Design

The idea is a ship's bridge at night: calm navy surfaces, one electric blue for what can be pressed, and bright signs that each have one meaning.

- **Five tiles above the map** say how many vessels there are and of which kind. They add up. They are also the key to the map and a filter: pressing one keeps only that kind in the list and makes the others faint on the map.
- **Every number has an "i"** that says in plain words what it means and how it adds up. These texts are in `text/explain.js`, and those about the types of fault in `faults/groups.js`. A number that is not known yet is a dash, never 0.
- **One vessel** opens in place of the list, with what it last reported and the same in everyday words: 6.5 knots is about 12 km/h, and 40° is north-east.
- **One screen.** From 1100 by 620 pixels, everything fits without scrolling. Smaller screens scroll. On a phone, the controls stay at the bottom.
- **One place for each thing.** Every colour, letter size and corner is in `styles/tokens.css`. A test stops them from being written in any other style file.

## Colours

On the map, on the timeline and in the vessel list, each colour has one meaning. The shapes differ too, so nobody has to tell the colours apart.

| Meaning | Colour | Shape |
|---|---|---|
| Moving: 0.5 knots or more | Green | Ship with a wake, pointing where it is going. A diamond if it did not say where |
| Not moving: under 0.5 knots. A vessel that gave no speed is here too, and its text says "Speed not known" | Blue | Ship without a wake, with its bow where the vessel says. A disc if it did not say |
| Out of date, and silences on the timeline | Amber | Hollow ring with its age, stripes |
| Path of the last 10 minutes | Violet | Line |
| Not shown on the map | Grey | Dash |
| Selected vessel, keyboard focus | White | Circle or outline |
| The main button, the chosen page and speed, and the time played | Electric blue | Filled buttons and bars, never a mark on the map |

**The signs are small 3D models.** They are made of flat faces in `map/shapes.js`, without a library, and the map and the tiles use the same ones. The foot of a sign is exactly at the reported position, and a direction that a vessel did not give is never guessed. The signs grow when the map comes closer, but all have the same size: they do not show how large a vessel is. Each look is painted once and then copied, so the 3D signs cost no speed: the demo hour stays at 60 frames a second at 10x.

The API has one word, `current`, for moving and not moving together. The map cannot read `styles/tokens.css`, so it has the same colours in `map/colours.js`, and a test checks that they match. The letters beside its signs are set in `map/shipMarker.js`. Another test measures that all text can be read on every surface (contrast of at least 4.5 to 1) and that every sign can be seen (at least 3 to 1).

## The background map

The pictures come from OpenStreetMap's own server. It is free and needs no key, but it has [rules](https://operations.osmfoundation.org/policies/tiles/):

- The credit "© OpenStreetMap contributors" must stay visible.
- The browser must say which site it comes from, so our `Referrer-Policy` allows that.
- No downloading in advance and no offline copies.
- There is no promise that it works, and heavy use can be blocked without notice.

This is fine for a demo. A busy site, or a room without internet, needs its own map server. The pictures are made for a white page, so the website shows them darkened. If they do not arrive, the page says so and the vessels are still shown.

## Checking it by hand

About five minutes. Start with only the demo data.

| Do this | You should see |
|---|---|
| Open http://localhost:8080 | 00:10:00, "Replay of 1 January 2023, not live", green ships with a wake, blue ships and discs, and amber rings |
| Press 10x, then Play | The clock moves ten seconds for each second, and vessels move in steps |
| Pause, type `00:40` in "Go to time" and press Go. Dragging the timeline also works | 00:40:00, and the tiles say 672 vessels: 90 moving, 500 not moving, 74 out of date and 8 not shown |
| Press the "i" on "All vessels" | The sum: 90 + 500 + 74 + 8 = 672. Escape closes it |
| Press the tile "Out of date", then "Show all" | The list has 74 vessels and the others are faint on the map, then all 672 are back |
| Look at the three panels | 22,316 rows loaded, 21,824 used, 492 marked. The chart shows the same numbers as the tiles, and pressing it jumps to that time |
| Press "Wrong time zone" under "Faults to look at" | THOR FEARLESS opens, with the reason why it is not on the map |
| Go to `00:39`, play at 1x until 00:40:00 and pause there | The same four numbers |
| Search for `CAPT JIM`, or its number `367683020`, and select it | An amber ring, "19 min ago" in the list, no line, and a striped silence on the timeline from about 00:20 to 00:41 |
| Go to `00:42` | CAPT JIM is no longer a ring, and no line crosses the silence |
| Search for `THOR FEARLESS` | "Not shown", with the reason |
| Rest the pointer on a vessel | Its name, number, and when it last reported |
| Fault report, then "Open this vessel" for any entry | The map page opens with that vessel |
| Load a file: `data/samples/missing-column.csv` | A clear message, and nothing changes |
| Load a file: `data/samples/some-bad-rows.csv` | 6 rows added, 1 repeated and 4 marked. The map goes to the vessel SAMPLE ONE, at 00:12:00. To remove it again, run `docker compose down -v` and start again |
| Run `docker compose stop api`, wait, then `docker compose start api` | "Connection lost", then the page continues at the same time by itself. A page opened in between says that the server cannot be reached, and its tiles have a dash |
| Use only the Tab, Enter and arrow keys | Every control can be reached, and the current one has a white outline |
