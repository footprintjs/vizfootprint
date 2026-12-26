# session-record bench — c033098, foottrace 3.3.1, node v24.21.0, Apple M5 Pro, 18 cores, darwin arm64, 2026-12-26T09:52:23.341Z

Milliseconds. One machine, one run: a ratio between two rows is the finding, not an absolute number. “Names” is how many keys the steps wrote.

| path | names | arm | median | spread | n |
|---|---|---|---|---|---|
| — | — | control: 40 ms block | 40.0 | max 40.0 | 3 |
| 1,000 steps | 8 | same names · sessionRecord, from records | 14.8 | max 16.6 | 7 |
| 1,000 steps | 8 | same names · sessionRecord, from the saved text | 14.1 | max 14.7 | 7 |
| 1,000 steps | 8 | same names · the log alone: parseCommitLog | 2.6 | max 2.6 | 7 |
| 1,000 steps | 8 | same names · foottrace’s writer alone, the same entries | 6.7 | max 6.7 | 7 |
| 1,000 steps | 8 | same names · foottrace’s sliceForKey, the last answer | 0.3 | max 0.5 | 7 |
| 1,000 steps | 380 | new names · sessionRecord, from records | 35.1 | max 35.9 | 7 |
| 1,000 steps | 380 | new names · sessionRecord, from the saved text | 35.0 | max 36.5 | 7 |
| 1,000 steps | 380 | new names · the log alone: parseCommitLog | 2.6 | max 2.7 | 7 |
| 1,000 steps | 380 | new names · foottrace’s writer alone, the same entries | 28.0 | max 28.4 | 7 |
| 1,000 steps | 380 | new names · foottrace’s sliceForKey, the last answer | 0.4 | max 0.4 | 7 |
| 2,000 steps | 8 | same names · sessionRecord, from records | 25.2 | max 26.5 | 7 |
| 2,000 steps | 8 | same names · sessionRecord, from the saved text | 26.6 | max 27.0 | 7 |
| 2,000 steps | 8 | same names · the log alone: parseCommitLog | 5.1 | max 5.3 | 7 |
| 2,000 steps | 8 | same names · foottrace’s writer alone, the same entries | 13.0 | max 13.4 | 7 |
| 2,000 steps | 8 | same names · foottrace’s sliceForKey, the last answer | 0.5 | max 0.5 | 7 |
| 2,000 steps | 755 | new names · sessionRecord, from records | 140.3 | max 148.6 | 7 |
| 2,000 steps | 755 | new names · sessionRecord, from the saved text | 139.6 | max 142.1 | 7 |
| 2,000 steps | 755 | new names · the log alone: parseCommitLog | 5.0 | max 5.1 | 7 |
| 2,000 steps | 755 | new names · foottrace’s writer alone, the same entries | 126.1 | max 129.1 | 7 |
| 2,000 steps | 755 | new names · foottrace’s sliceForKey, the last answer | 0.7 | max 0.7 | 7 |
| 4,000 steps | 8 | same names · sessionRecord, from records | 49.4 | max 50.3 | 7 |
| 4,000 steps | 8 | same names · sessionRecord, from the saved text | 52.2 | max 53.3 | 7 |
| 4,000 steps | 8 | same names · the log alone: parseCommitLog | 10.3 | max 10.7 | 7 |
| 4,000 steps | 8 | same names · foottrace’s writer alone, the same entries | 25.3 | max 26.5 | 7 |
| 4,000 steps | 8 | same names · foottrace’s sliceForKey, the last answer | 1.1 | max 1.3 | 7 |
| 4,000 steps | 1,505 | new names · sessionRecord, from records | 639.9 | max 642.7 | 7 |
| 4,000 steps | 1,505 | new names · sessionRecord, from the saved text | 642.2 | max 647.6 | 7 |
| 4,000 steps | 1,505 | new names · the log alone: parseCommitLog | 10.5 | max 10.7 | 7 |
| 4,000 steps | 1,505 | new names · foottrace’s writer alone, the same entries | 607.8 | max 615.5 | 7 |
| 4,000 steps | 1,505 | new names · foottrace’s sliceForKey, the last answer | 1.2 | max 1.3 | 7 |
| 8,000 steps | 8 | same names · sessionRecord, from records | 94.6 | max 100.1 | 7 |
| 8,000 steps | 8 | same names · sessionRecord, from the saved text | 101.1 | max 103.7 | 7 |
| 8,000 steps | 8 | same names · the log alone: parseCommitLog | 21.4 | max 21.9 | 7 |
| 8,000 steps | 8 | same names · foottrace’s writer alone, the same entries | 49.0 | max 50.7 | 7 |
| 8,000 steps | 8 | same names · foottrace’s sliceForKey, the last answer | 1.8 | max 2.0 | 7 |
| 8,000 steps | 3,005 | new names · sessionRecord, from records | 2719.2 | max 2729.2 | 3 |
| 8,000 steps | 3,005 | new names · sessionRecord, from the saved text | 2726.9 | max 2735.4 | 3 |
| 8,000 steps | 3,005 | new names · the log alone: parseCommitLog | 21.7 | max 22.1 | 7 |
| 8,000 steps | 3,005 | new names · foottrace’s writer alone, the same entries | 2648.9 | max 2663.3 | 3 |
| 8,000 steps | 3,005 | new names · foottrace’s sliceForKey, the last answer | 2.6 | max 2.7 | 7 |
