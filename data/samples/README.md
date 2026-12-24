# Sample files

Small files made up for this project. Use them to try `POST /imports`.

| File | What should happen |
|---|---|
| `good.csv` | 2 rows added |
| `some-bad-rows.csv` | Loads. Bad and repeated rows are kept and marked, with reasons |
| `missing-column.csv` | Refused: the `LAT` column is missing |
| `not-vessel-data.txt` | Refused: not a vessel file |
| `empty.csv` | Refused: the file is empty |
