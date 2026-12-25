# Sample files

Small files made up for this project. Use them to try `POST /imports`.

| File | What should happen |
|---|---|
| `good.csv` | 2 rows added |
| `some-bad-rows.csv` | Loads. Bad and repeated rows are kept and marked, with reasons |
| `missing-column.csv` | Refused: "This file cannot be loaded. The CSV is missing these columns: LAT." |
| `not-vessel-data.txt` | Refused: not a vessel file |
| `empty.csv` | Refused: the file is empty |
