# Scripts

`npm run data:prepare` creates the one-hour demo file in `data/`. The steps are explained in [docs/DATA_PREPARATION.md](../docs/DATA_PREPARATION.md).

| File | Job |
|---|---|
| `prepare-data.js` | The command you run |
| `lib/config.js` | Source file, area, hour and measured values |
| `lib/download.js` | Downloads the first 40 MB and checks it |
| `lib/zip.js` | Opens the cut-off ZIP |
| `lib/csv.js` | Reads CSV records |
| `lib/time.js` | Reads times as UTC |
| `lib/clip.js` | Keeps one area and one hour, and counts every record |
| `lib/prepare.js` | Joins the steps and saves the files |

The raw download is kept in `data/raw/`, which Git ignores. To use a copy saved elsewhere:

```
npm run data:prepare -- --raw D:/some-folder/AIS_2023_01_01.first-40MB.bin
```
