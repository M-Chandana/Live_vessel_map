# Finding faults

`GET /faults` gives the fault report. The page is at `/fault-report`.

## The checks

| Fault | Rule | What happens to it |
|---|---|---|
| Repeated rows | Every value is the same as in an earlier row of the file | The first is used. Copies are marked and kept |
| Wrong time zone | All reports of a vessel, at 3 or more different times, are after the main block of time in the file, and moving them back 5:30 puts them inside it (10 minutes of margin) | Its rows are marked and kept with their original times. The vessel is left off the map and listed with a warning |
| Silent vessel | 20 minutes or more between two reports | Nothing is marked, because the reports on both sides are good. The gap is listed |

The main block is the stretch of time, without an hour of complete quiet, in which more than half of the vessels reported.

**Breaks in the data.** When no vessel at all reported for an hour or more, the data is taken to be missing, for example between files of two different days. Nobody is called silent across such a break. In any shorter silence the full time counts, even if no other vessel reported in it.

Vessels that were silent until the data stops are listed separately as "stopped reporting". They are not scored, because a vessel that left the area looks the same.

These limits were fixed before anything was scored.

## Results

From `npm run data:score`, on 24 December 2026. It needs Docker.

| Fault in the demo file | Planted | Caught | Missed | Marked by mistake | Precision | Recall |
|---|---|---|---|---|---|---|
| Repeated rows | 438 rows | 438 | 0 | 0 | 100% | 100% |
| Silent vessel | 1 gap | 1 | 0 | 20 | 5% | 100% |
| Wrong time zone | 1 vessel | 1 | 0 | 0 | 100% | 100% |

Precision is the share of findings that were planted. Recall is the share of planted faults that were found.

- **The 20 are real silences.** The clean hour, with nothing planted, has the same 20. They were not caused by us, but they are not errors in the check either: those vessels really did not report for 20 minutes. No good row was marked by mistake.
- **Most of these percentages say little.** The 5% counts real silences as mistakes. Two of the 100% values rest on a single planted fault. Only the repeated rows, with 438 cases, are enough to judge by.
- Five other seeds gave the same numbers.
- This is an easy test. The faults were planted by our own script, exactly as the checks expect. The silent vessel was chosen from vessels that report often.

The checks never read the list of planted faults. Without that list, the same faults are found and only the scores are missing.

The score counts only the rows of the demo file. The list of faults covers everything that is loaded. After loading the clean hour as well, CAPT JIM's silence is filled and leaves the list, and THOR FEARLESS appears on the map from its good rows. Its wrong rows stay marked.

## What the checks cannot find

- **Repeated rows:** a copy with one changed value. A genuine repeat looks the same as a planted one.
- **Silent vessel:** the reason for the silence, or a silence before the first report, or before the first one after a break in the data. After loading files of different areas, vessels of the area that ends first are listed as "stopped reporting".
- **Wrong time zone:** other zones, small clock errors, and a vessel whose clock is wrong only part of the time. The file must cover less than about 4 hours. Each file is checked alone, when it is loaded, and more than half of its vessels must have a right clock. In a very small file nothing is found, and its rows are not checked again later. The check cannot prove the cause.
- **Not checked at all:** impossible movement. The demo hour has one case in the original data. From 00:33, NEDA J (367437840) moves in a straight line at about 100 knots, over land too, while reporting a speed of 0. The map shows it as reported.
