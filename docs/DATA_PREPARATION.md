# Data preparation

**Status:** built on 24 December 2026. The real run matches every measured value below.

**Run it:** `npm run data:prepare`. The result is already in `data/`, so this is only needed to rebuild it. It needs Node.js, and the internet the first time.

**Test it:** `npm run test:scripts`

**Goal:** turn the start of one large NOAA file into one clean hour of vessel positions around Houston and Galveston.

```
first 40 MB of the ZIP  ->  CSV text  ->  one area, one hour  ->  small CSV + manifest
```

"Measured" below means counted from the real first 40 MB.

## 1. What the brief asks for

| Item | Value |
|---|---|
| Source | `https://coast.noaa.gov/htdata/CMSP/AISDataHandler/2023/` |
| File | `AIS_2023_01_01.zip`, 1 January 2023 |
| Download | About the first 40 MB of 320 MB, for example `curl -r 0-40000000` |
| Opening it | Skip the zip header, then use raw decompression, for example Python's `zlib.decompressobj(-15)` |
| Area | Latitude 29.2 to 29.9, longitude -95.3 to -94.5 |
| Duration | One hour |
| Time zone | UTC |

## 2. Download only the first 40 MB

```
curl -f -r 0-40000000 -o AIS_2023_01_01.first-40MB.bin https://coast.noaa.gov/htdata/CMSP/AISDataHandler/2023/AIS_2023_01_01.zip
```

Both ends of a range are included, so this gives 40,000,001 bytes.

| Measured | Value |
|---|---|
| Server reply | `206 Partial Content`, `bytes 0-40000000/319037508` |
| Full file size | 319,037,508 bytes |
| File version | ETag `"13042044-5fcec051b7ff8"`, last modified 30 May 2023 |
| SHA-256 of the 40,000,001 bytes | `51c34e8562fb80a9e3381c176f03fb2f35e21d6540b18927187e2f8a4d1205da` |

Two separate downloads gave the same SHA-256.

**Rules for the script**

- Continue only if the reply is `206` with the expected range. A `200` means the server is sending the whole file, so stop at once.
- Stop if no data arrives for 60 seconds.
- Check the size and SHA-256. If NOAA has changed the file, stop with a clear message.
- Reuse a file already downloaded if its SHA-256 matches.

### If the script cannot reach NOAA

Do not use the browser link, because it downloads all 319 MB. Run this in PowerShell from the project folder. `curl.exe` is needed because plain `curl` means something else in Windows PowerShell.

```
mkdir data\raw
curl.exe -f -r 0-40000000 -o data\raw\AIS_2023_01_01.first-40MB.bin https://coast.noaa.gov/htdata/CMSP/AISDataHandler/2023/AIS_2023_01_01.zip
(Get-Item data\raw\AIS_2023_01_01.first-40MB.bin).Length
```

The last line must print `40000001`. If the link is dead, reply to the email the task came with, as the brief says.

## 3. Open the cut-off ZIP

A ZIP keeps its table of contents at the **end**, and we only have the start. Normal tools therefore refuse it. Measured:

| Method | Result |
|---|---|
| `unzip` | Fails: end of ZIP not found |
| Python `zipfile` | Fails: `BadZipFile` |
| Node `inflateRawSync` with default settings | Fails: `Z_BUF_ERROR`, because the data stops early |
| Python `zlib.decompressobj(-15)` | **Works** |
| Node `inflateRawSync` with `finishFlush: Z_SYNC_FLUSH` | **Works**, with exactly the same output as Python |

The project can therefore stay in Node.js.

**Steps**

1. Check that the first four bytes are `50 4B 03 04`, the ZIP marker.
2. Check that the compression method, at byte 8, is `8` (DEFLATE).
3. Read the name length at byte 26 and the extra length at byte 28. The data starts at `30 + name length + extra length`. Measured: 30 + 18 + 0 = **48**. Calculate it rather than fixing it at 48.
4. Decompress from there, accepting that the data ends early.
5. Drop everything after the last line break. That last line is cut off. Measured: it was only `366978690`.

Step 5 matters because a half-written number can still look valid.

Measured output: 109,168,284 bytes of text with 1,013,010 complete rows. The ZIP's own checksum cannot be tested, because it covers the whole file.

## 4. The CSV

Plain ASCII text with Windows line endings (CRLF), a header row and 17 columns:

| Column | Meaning | Note |
|---|---|---|
| `MMSI` | Vessel's radio identity | Keep as text |
| `BaseDateTime` | Report time in UTC | Like `2023-01-01T00:00:05`, with no time-zone marker |
| `LAT`, `LON` | Position in degrees | |
| `SOG` | Speed over ground, knots | `102.3` means not available |
| `COG` | Course over ground, degrees | `360.0` means not available |
| `Heading` | Direction the bow points, degrees | `511.0` means not available |
| `VesselName`, `IMO`, `CallSign` | Identity details | Often empty |
| `VesselType`, `Status`, `Cargo` | Number codes | Often empty |
| `Length`, `Width`, `Draft` | Size in metres | Often empty |
| `TransceiverClass` | `A` or `B` | B is the simpler kind, common on small craft |

- Check the header by name. Stop if a needed column is missing.
- Treat every line as one record. No AIS value contains a line break, and a stray quote must not hide the rows after it.
- 461 rows have a quote in the middle of a name, such as `BIG "D"`. A quote is special only at the start of a value; many strict CSV readers would reject these rows.
- NOAA says this data is already reduced to about one report per minute per vessel.

## 5. Read times as UTC

The text has no time-zone marker, so JavaScript assumes **local** time. Measured on a laptop set to Indian time:

| Code | Result |
|---|---|
| `new Date('2023-01-01T00:00:05')` | `2022-12-31T18:30:05Z`, **wrong by 5:30** |
| `new Date('2023-01-01T00:00:05' + 'Z')` | `2023-01-01T00:00:05Z`, correct |

This mistake is the same size as the Indian-time fault we must plant in one vessel, but it would affect every row.

**Rules**

1. Accept only the exact form `YYYY-MM-DDTHH:MM:SS`.
2. Add `Z` before parsing.
3. Convert back to text and compare. JavaScript silently turns 30 February into 2 March, and this catches it.
4. Test with the computer set to both UTC and Indian time.

## 6. Keep one area and one hour

Keep a row when **all** of these are true:

- latitude is from 29.2 to 29.9, ends included
- longitude is from -95.3 to -94.5, ends included
- time is from `00:00:00` up to but **not including** `01:00:00` UTC

**Read every row. Never stop at the first later time.** Rows are not in time order. The first 01:00 row is row 318,482, but 00:00-hour rows continue until row 949,591.

Kept rows stay in their original order with their original text, so nothing is changed by accident.

## 7. Why 00:00 to 01:00

The brief's example, 00:40, falls in this hour. Measured inside the area:

| Hour (UTC) | Rows | Vessels | Minutes with data | Rows per minute | Vessels silent 20 minutes or more |
|---|---|---|---|---|---|
| **00:00 to 01:00** | **21,896** | **672** | **60 of 60** | **328 to 405** | **20** |
| 01:00 to 02:00 | 18,669 | 671 | 60 of 60 | 204 to 390 | 47 |
| 02:00 to 03:00 | 17,849 | 663 | 60 of 60 | 174 to 349 | 41 |

"Silent" here means a gap between two reports from the same vessel. Counting silence from the start of the hour, or until its end, as well gives 58 vessels in the 00:00 hour.

The 00:00 hour runs from its first second to its last with no empty minute. As CSV it is about 2.3 MB.

**Is the hour complete?** Probably, but this cannot be proved from 40 MB. About 5% of its area rows (1,009) arrive late, after row 600,000. The last one is at row 948,105, and none appear in the final 64,000 rows. Some could still exist later in the full file. This limit belongs in the README.

**Two results that affect later work**

- **20 vessels are already silent for 20 minutes or more**, before we plant anything. Fault finding will flag them too. They must be reported honestly as natural silences.
- The usual time between reports is 69 seconds, and 95% are within 184 seconds. This supports treating a position as out of date after 5 minutes.

## 8. Rows that are wrong or unusual

| Case | Measured in all 1,013,010 rows | In our area and hour | Action |
|---|---|---|---|
| Wrong number of columns | 0 | 0 | Set aside with a reason |
| Unreadable time or position | 0 | 0 | Set aside with a reason |
| Position outside the globe | 0 | 0 | Set aside with a reason |
| Cut-off last line | 1 | 0 | Drop and record |
| MMSI not 9 digits | 1,005 | 0 | Keep and count |
| Exact repeated rows | not counted | 0 | Keep and count |
| Time at 06:00 or later | 323, from 200 vessels | 0 | Outside the hour; record the count |
| Line break inside a value | 0 | 0 | Set aside. It usually means a stray quote joined several rows |
| "Not available" codes | Many | Speed 1, course 1,825, heading 8,362 | Keep. Show as unknown, never as a real value |

- "Set aside" means written to `data/houston_2023-01-01T00.rejects.jsonl` with the line number, original text and reason. Nothing disappears silently. The file is empty for our source, because no row was bad.
- Zero repeats in the clean hour is useful: every repeat found later is one we planted.
- Every row read must be counted once: kept, outside the area or hour, or set aside. The script fails if the totals do not match.
- The script also compares its result with the measured values and saves nothing if any differ.

## 9. Manifest

The script writes `data/houston_2023-01-01T00.manifest.json`, so anyone can check where the data came from.

| Group | Contents |
|---|---|
| Source | URL, byte range, full size, ETag, last-modified date, SHA-256 of the part |
| Extraction | Data offset, decompressed size, cut-off line |
| Filter | Area limits, start and end time, which ends are included |
| Counts | Rows read, kept, outside, set aside by reason, vessels |
| Output | File name, size, SHA-256, first and last time |

It holds no "created at" time, so running the script twice gives identical files. Values come from the run and are never typed by hand.

This is not the list of planted faults. The damage script writes that separately.

## 10. What goes into Git

| File | In Git? |
|---|---|
| `data/raw/` (40 MB part, any full CSV) | **No**, already in `.gitignore` |
| Clipped hour, about 2.3 MB | Proposed: yes, so the demo starts without NOAA |
| Manifest | Yes |

- Decompress in memory. Do not save the 109 MB CSV.
- Mark the data files so Git leaves their line endings alone. Otherwise Git on Windows can change them and the SHA-256 no longer matches.

**Sharing.** NOAA's FAQ says the content is under CC0 1.0 (public domain) and that derived products may be released, and asks for the source to be cited. The same FAQ quotes a US Coast Guard notice limiting redistribution to the intended purpose, with no fee. A small, free, credited extract appears reasonable, but this is a reading of the FAQ, not legal advice.

Credit line: *NOAA Office for Coastal Management. (2023). AIS Data for 2023. Marine Cadastre. https://marinecadastre.gov.*

## 11. Checks

- [x] The part has 40,000,001 bytes and the SHA-256 above.
- [x] 1,013,010 rows are read and all are accounted for.
- [x] The output has 21,896 rows and 672 vessels, all inside the area and hour.
- [x] Running it twice gives identical files.
- [x] It gives the same result on a computer set to UTC and one set to Indian time.
- [x] A `200` reply, a wrong SHA-256, a missing column and an empty result each stop with a clear message.
- [x] `git status` never shows the raw file.

## Sources

- Task brief `RSKD_Intern_Task_FS-1.pdf`, page 2
- [NOAA 2023 file list](https://coast.noaa.gov/htdata/CMSP/AISDataHandler/2023/index.html)
- [NOAA data dictionary](https://coast.noaa.gov/data/marinecadastre/ais/data-dictionary.pdf)
- [NOAA AIS FAQ](https://coast.noaa.gov/data/marinecadastre/ais/faq.pdf)
