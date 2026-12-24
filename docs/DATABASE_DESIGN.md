# Database design

PostgreSQL 17. The tables are created by the numbered files in `api/src/migrations/`.

```mermaid
erDiagram
  imports ||--o{ positions : "brought in"
  imports ||--o{ rejected_rows : "brought in"
  vessels ||--o{ positions : "reported"

  imports {
    integer id PK
    text file_name
    bytea file_hash UK "SHA-256 of the file"
    timestamptz received_at
    integer rows_read "equals the sum of the next five"
    integer clean
    integer repeated_in_file
    integer wrong_time_zone
    integer already_loaded
    integer unreadable
  }
  vessels {
    text mmsi PK "text keeps leading zeros"
    text name
    text call_sign
    integer vessel_type
  }
  positions {
    bigint id PK
    integer import_id FK
    integer line "line in the file"
    text mmsi FK
    timestamptz reported_at
    float8 latitude
    float8 longitude
    float8 speed
    float8 course
    float8 heading
    text original "the row as received"
    bytea row_hash UK "with copy_number"
    integer copy_number UK "with row_hash"
    text mark "repeated, wrongTimeZone or empty"
  }
  rejected_rows {
    bigint id PK
    integer import_id FK
    integer line
    text reason
    text original
    bytea row_hash UK "with copy_number"
    integer copy_number UK "with row_hash"
  }
  schema_migrations {
    text name PK
    timestamptz applied_at
  }
```

## Tables

| Table | One row is |
|---|---|
| `imports` | One different file, with its counts. The database refuses counts that do not add up |
| `vessels` | One vessel. A later file fills in missing details, but never changes known ones |
| `positions` | One report, good or marked |
| `rejected_rows` | One row that could not be read, with the reason |
| `schema_migrations` | One migration that has run |

## Why loading a file twice changes nothing

1. A file is known by its SHA-256. If `imports` already has it, nothing else is done.
2. A row is known by the SHA-256 of its values **plus its copy number**. The second copy of a row in one file has copy number 2. The database allows each pair only once, and `ON CONFLICT DO NOTHING` skips a pair it already has.

The second rule also covers a renamed file, other line endings, and files that overlap. Vessel number and time alone would not do: two different reports in the same second would look like one, and a real report would be lost.

One import is one transaction, sent 5,000 rows at a time. If anything fails, all of it is undone. Imports take turns.

## Time

- `timestamptz` everywhere. PostgreSQL stores the exact moment in UTC, and the server also runs in UTC.
- Times in a file have no zone and are read as UTC, as NOAA states.
- `reported_at` is when the ship says it was there. `received_at` is when we loaded the file.
- A wrong-clock row keeps the time it claimed. A corrected time would be a guess, so none is stored.

## Where faults are kept

| | Where | Why |
|---|---|---|
| Repeated rows, wrong time zone | `positions.mark` | They are facts about a row. A marked row stays, but every query for the map skips it |
| Unreadable rows | `rejected_rows` | They lack a usable vessel number, time or position |
| Silences, and how old a position is | Not stored. Worked out when asked | A later file can fill a silence. A stored finding would then be wrong |
| Planted faults | Not in the database at all. A separate file in `data/` | The checks never read it. Only `score.js` does, after the faults were found |

**The cost:** the fault report is worked out again on every request, and there is no history of old findings. A row has one mark, so a copy of a wrong-clock row is marked only as a copy.

## Indexes

Sizes are for the demo hour: 22,316 rows, 5.8 MB.

| Index on `positions` | Used for | Size |
|---|---|---|
| `(mmsi, reported_at DESC, id DESC)`, usable rows only | "Where was each vessel at this time?" One short look-up per vessel: 2.7 ms for all 672 | 1.3 MB |
| `(reported_at, id)`, usable rows only | "What was reported next?" during playback: 0.4 ms for 10 seconds of data | 0.9 MB |
| `(row_hash, copy_number)`, unique | Refusing rows that are already stored | 1.7 MB |
| `id`, primary key | Order of arrival. It decides between two reports in the same second | 0.5 MB |

- The first two leave out marked rows, so they are smaller, and a query for the map cannot find a marked row through them.
- There is no index on `import_id`. Only the score of the demo file needs it, and reading the whole table is fast enough at this size.
- Times were measured inside the database on a Dell Inspiron 14 5425, on 24 December 2026.

## Changing the tables

Add a file such as `002_add_something.sql` to `api/src/migrations/`. The API runs new files in order when it starts, all in one transaction, and notes them in `schema_migrations`. Never edit a file that was already released. If one fails, nothing changes and the API does not start.

A database from before migrations, which only existed during development, is refused with a clear message.
