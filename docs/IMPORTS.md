# Loading vessel files

`POST /imports` loads a CSV file of vessel positions into PostgreSQL.

## Try it

Start the project with `docker compose up --build`, then in a second terminal:

```
curl.exe -F file=@data/samples/some-bad-rows.csv http://localhost:8080/imports
```

On Mac or Linux, use `curl` instead of `curl.exe`. The CSV can also be sent as the request body with `--data-binary @file.csv`.

## The answer

| Field | Meaning |
|---|---|
| `added` | Rows newly stored, including marked ones |
| `repeated` | Readable rows identical to one earlier in this file, plus any row loaded from an earlier file |
| `marked` | Newly stored rows with a problem: repeats inside this file, and unreadable rows |
| `breakdown` | Every row read, counted exactly once: `clean`, `repeatedInFile`, `alreadyLoaded`, `unreadable` |
| `unusableValues` | Speeds, courses, headings and vessel types in this file that are impossible, such as course -5. They are stored as unknown |
| `ignoredColumns` | Columns this project does not use |

`rowsRead` always equals the sum of `breakdown`, and the database refuses to save an import where it does not. Silent vessels and wrong time zones are not looked for yet; that is milestone M4.

| Status | When |
|---|---|
| 201 | A new file was loaded |
| 200 | Exactly this file was loaded before. Nothing changed |
| 400 | Empty, no rows, a missing or doubled column, no readable row, or a damaged upload |
| 413 | Over 60 MB, or over 600,000 lines |
| 415 | Compressed or not text |
| 503 | The database is down, or too many files are waiting. Try again |

## Rules

1. **Everything or nothing.** One import is one transaction. A refused or failed file leaves nothing behind.
2. **Loading twice is safe.** A row is identified by its values plus its copy number in the file. The second copy of a row inside one file is stored and marked. Loading the file again finds both copies and adds nothing. Renaming the file, or changing its line endings, column order or the quoting of readable rows, makes no difference. Rows that differ in any value, even in an unknown column, are different rows. Values are compared as text, so `29.5` and `29.50` differ.
3. **Nothing disappears.** Unreadable rows go to `rejected_rows` with their line, reason and original text. Empty lines are not rows. Each line is one row, so a stray quote spoils only its own line.
4. **Original text is kept** for every row, next to the values read from it.
5. **"Not available" codes** are stored as unknown, never as real values.
6. **Needed columns:** `MMSI`, `BaseDateTime`, `LAT`, `LON`, in any order and any letter case. Other known columns are optional. Unknown ones are listed in `ignoredColumns`.
7. **Times** must look like `2023-01-01T00:40:00` and are read as UTC. A space instead of the `T`, or a `Z` at the end, is also accepted.
8. **One file at a time.** Files sent together wait for their turn. Each is loaded in a separate thread, so the rest of the API keeps answering.

## Tables

| Table | Holds |
|---|---|
| `imports` | One row for each different file, with its counts |
| `vessels` | Identity number, name, call sign, type |
| `positions` | One row for each report. `usable` is false for marked rows |
| `rejected_rows` | Rows that could not be read |

They are defined in `api/src/schema.sql`. Fault tables are added in M4.

## Limits

- The whole file is read into memory, which is why there is a size limit. A 50 MB file took about one minute and 850 MB of memory.
- Up to 50 files or 200 MB can wait. An upload is held in memory while it arrives, before this limit applies.
- If the sender disconnects after the whole file has arrived, the file is still loaded. A file cut off while being sent stores nothing.
- If two files give different details for one vessel, the first known name stays.
- The demo contains planted faults. Loading the clean hour on top adds the 18 removed rows and the 54 rows with changed times, so the silent vessel is no longer silent. Use `docker compose down -v` to start again.
