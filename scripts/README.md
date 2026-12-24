# Scripts

## Prepare the clean hour

`npm run data:prepare` creates the one-hour demo file in `data/`. The steps are explained in [docs/DATA_PREPARATION.md](../docs/DATA_PREPARATION.md).

| File | Job |
|---|---|
| `prepare-data.js` | The command you run |
| `lib/config.js` | Source file, area, hour and measured values |
| `lib/download.js` | Downloads the first 40 MB and checks it |
| `lib/zip.js` | Opens the cut-off ZIP |
| `../shared/` | Reads CSV records and UTC times, and checks rows. The API uses the same code |
| `lib/clip.js` | Keeps one area and one hour, and counts every record |
| `lib/prepare.js` | Joins the steps and saves the files |
| `lib/files.js` | Saves files safely |

The raw download is kept in `data/raw/`, which Git ignores. To use a copy saved elsewhere:

```
npm run data:prepare -- --raw D:/some-folder/AIS_2023_01_01.first-40MB.bin
```

To cut a different hour, give its UTC start. The result goes to `data/other/`, which Git ignores:

```
npm run data:prepare -- --start 2023-01-01T01:00:00
```

## Profile the clean hour

`npm run data:profile` counts what is in the clean hour: rows, vessels, times, bounds, missing values and repeats. It also checks that every row is inside the area and hour. It stops with an error if one is not. If the clean file is missing, the report says "pending" and holds no numbers.

The result is [a page to read](../data/houston_2023-01-01T00.profile.md) and a JSON file beside it. `lib/profile.js` does the counting.

## Damage a copy on purpose

`npm run data:damage` reads the clean hour and writes two files. The clean file is never changed.

| File in `data/` | Contents |
|---|---|
| `houston_2023-01-01T00.damaged.csv` | The hour with three faults added |
| `houston_2023-01-01T00.planted-faults.json` | Every change, for scoring only. The code that finds faults must never read it |

| Order | Fault | How it is made |
|---|---|---|
| 1 | Silent vessel | All reports of one vessel are removed for 20 minutes |
| 2 | Wrong time zone | A different vessel has 5:30 added to every time |
| 3 | Repeated rows | 2% of the rows left after step 1 are copied, each to a random later place |

The choices are random but fixed by a seed, so the same seed always gives the same files. The default is `20230101`. To try another without touching `data/`:

```
npm run data:damage -- --seed 5 --out some-folder
```

**The silent vessel is an easier case than most.** It is chosen only from vessels that never go quiet for more than 5 minutes and are always moving: 45 of the 672. This makes the gap clearly ours and makes a line drawn across it clearly wrong. The wrong-time vessel must have at least 20 reports.

| Code | Job |
|---|---|
| `damage-data.js` | The command you run |
| `lib/damage.js` | Adds the faults and lists them |
| `lib/random.js` | Random choices from a seed. Uses the public-domain mulberry32 generator by Tommy Ettinger |
