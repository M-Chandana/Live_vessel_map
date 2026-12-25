# Five scaling answers

None of these changes are built. The numbers were measured on 24 and 25 December 2026 on a Dell Inspiron 14 5425 (Ryzen 5 5625U, 16 GB), with everything running in Docker on that one laptop. How they were measured is at the end.

## 1. A year of positions

300,000 × 24 × 365 = **2.63 billion rows**.

My rows take 474 bytes with indexes and the original line: 1.25 TB a year. With original lines in compressed files, a row took 130 bytes: 342 GB.

**Split:** one partition per day, 7.2 million rows.

**Index:** by time, and by vessel and time.

I built one day with 8.5 million rows and 12,894 vessels:

| Way to answer | Time |
|---|---|
| Read the whole day so far | 2.4 to 2.7 s |
| One index lookup per vessel, as today | 0.15 to 0.16 s |
| Hourly snapshot and 5 minutes | 0.08 to 0.11 s |
| Snapshot and a whole hour, the worst case | 0.50 s |

Today's lookup is fast enough for one day. By March, a vessel last heard in January makes it search about 60 partitions. So every hour I would save every vessel's last position. For 14:05 on 3 March, read the 14:00 snapshot and five minutes of reports: always one partition.

Not measured: a full year, or reading from disk.

**Cost:** 8,760 snapshots × 1.35 MB = 12 GB, an hourly job, and repairs when late data arrives.

## 2. Too many dots

I played one real hour of the whole country, 12,894 vessels, at 10x.

| Part | Measured |
|---|---|
| Database | 4.5 ms to read ten seconds of reports |
| Stream | 181 KB a second for one person |
| Browser | From 60 down to **13 to 21 frames a second** in three runs, busy 77 to 90% of the time |

**The browser breaks first.** With my demo's 664 vessels it stays at 60. My page checks every vessel for every message. The first picture is also heavy: up to 5.4 MB. For 15,000 vessels, 181 × 15,000 / 12,894 = 211 KB a second.

**I would send** only vessels in the visible area, and only number, position, course and time. **How often:** once a second instead of four times. At 10x that is a step of ten seconds. Trails only for the selected vessel.

**In the browser** I would draw with WebGL and touch only what changed. Zoomed out, nearby vessels become one dot with a number.

**Cost:** the server must know what each person sees, moving the map needs a new request, and grouped dots hide silent ships, so those need their own count.

## 3. Fifty replays at once

Each person's replay position is a few small values in the API's memory: time, speed, playing, and jump number.

I opened 50 replays at different times, half at 10x:

| Data | Result |
|---|---|
| Demo hour, 664 vessels | At most 0.2 s late, API at 7% of a core and 29 MB. The last first picture took 1.9 s |
| Whole country, 12,894 vessels | **Failed.** 30 of 50 had a picture after 25 s, and some connections ended with an error |

Playing is cheap. Fifty first pictures at once are not: 50 × 5 MB = 250 MB. I would cache one picture per minute of data, shared by everyone.

**Server restarts:** the browser knows its time, speed and playing state. It reconnects and sends them, so nobody starts again. This works today.

**Slow connection:** when more than 1 MB is waiting for one person, the server stops sending to them and later sends one new picture. Others do not notice.

**Cost:** the slow person skips steps, and cached pictures need 60 × 5 MB = 300 MB for each hour in use.

## 4. Late and corrected data

Every position needs two times: when it happened and when we received it.

Today I store the received time once per file, and every row points to its file. A late file is added like any other.

**A correction** is a new row that points to the row it replaces. The old row stays, as marked rows do now.

- *What do we know now about 14:05?* Use all rows up to 14:05, without replaced ones.
- *What did the operator see at 14:05?* The same, but only rows and corrections **received** by 14:05.

I tested the second question on 372,000 rows, 331,000 of them late. It took 0.25 to 0.29 s, against 0.09 s for the first, because late rows are read and thrown away.

For a live feed I would store the received time in each row: 2.63 billion × 12 bytes = 32 GB a year.

Six late hours also make six hourly snapshots wrong. I would add new versions and keep the old ones, because those are what the operator saw: 6 × 1.35 = 8 MB.

**Cost:** more storage, slower questions, and a second time on the screen that people can misunderstand.

## 5. Air-gapped control room

**Map tiles:** from our own tile server in the room, made from OpenStreetMap's free data, because it does not allow bulk downloads of tiles. My area needs 7,522 tiles down to zoom 15 × 23 KB = 173 MB. Without internet, my map today shows only the ships.

**Data in:** a sender outside writes one numbered file a minute, with a checksum, and sends it twice. Loading a file twice already changes nothing. The link cannot ask again, so a missing number raises an alarm. The whole country is 38 MB an hour: 38 × 8 / 3,600 × 2 = 0.17 Mbit/s.

**Security patch:** the four images are 91 + 262 + 439 + 244 MB = 1.04 GB at most, because some share layers. They are built, tested and signed outside, carried in on approved media, and checked before starting. The old images stay.

**Which version is running:** an image digest is a checksum of its contents. The digests of the running images are compared with the signed list. A page showing them is not built yet.

**Cost:** patches arrive days later, someone must carry them, and the map ages until new tiles are brought in.

## How it was measured

- **Real rows.** The whole country between 00:00 and 01:00 UTC, taken from the first 40 MB of the NOAA file: 353,258 rows, 12,894 vessels, 38.1 MB. It loaded in 46 seconds through `POST /imports`.
- **The one-day table** is that hour copied 24 times, without its 6 exact copies, so it has 8,478,048 rows. Real days vary more. Each query ran twice with `EXPLAIN ANALYZE`, and both times are given.
- **Table sizes** come from `pg_table_size` and `pg_indexes_size`. The 474 bytes were measured with 372,419 rows. The smaller demo has other text lengths and gives a slightly different number.
- **Replays.** A small program opened the WebSocket connections and compared the time in each message with a real clock. It ran on the same laptop, so there was no network delay.
- **Browser.** Chrome without a window, 1440 × 900, using the graphics chip, with all vessels in view. Three runs of 8 seconds with the current website gave 13.3, 20.9 and 15.3 frames a second. Without the graphics chip it was 3 frames a second, measured before the new design.
- **First picture.** 5.4 MB at 00:40. The 50 replays got 4.8 MB on average, because early pictures have shorter trails.
- **Tiles.** 24 tiles seen while opening the map near Houston, 23.0 KB on average. Zoomed out to the whole country they were 13.1 KB.
