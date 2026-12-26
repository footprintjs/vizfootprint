# session-record bench — 1b6bf45, foottrace 3.3.1, node v24.21.0, Apple M5 Pro, 18 cores, darwin arm64, 2026-12-26T11:44:55.110Z

Milliseconds. One machine, one run: a ratio between two rows is the finding, not an absolute number. “Names” is how many keys the steps wrote.

| path | names | arm | median | spread | n |
|---|---|---|---|---|---|
| — | — | control: 40 ms block | 40.0 | max 40.0 | 3 |
| 1,000 steps | 8 | same names · sessionRecord, from records | 16.1 | max 18.6 | 7 |
| 1,000 steps | 8 | same names · sessionRecord, from the saved text | 14.9 | max 15.3 | 7 |
| 1,000 steps | 8 | same names · the log alone: parseCommitLog | 2.6 | max 2.7 | 7 |
| 1,000 steps | 8 | same names · foottrace’s writer alone, the same entries | 7.4 | max 8.0 | 7 |
| 1,000 steps | 8 | same names · foottrace’s sliceForKey, the last answer | 0.4 | max 0.6 | 7 |
| 1,000 steps | 380 | new names · sessionRecord, from records | 39.0 | max 44.6 | 7 |
| 1,000 steps | 380 | new names · sessionRecord, from the saved text | 38.4 | max 39.9 | 7 |
| 1,000 steps | 380 | new names · the log alone: parseCommitLog | 2.8 | max 2.9 | 7 |
| 1,000 steps | 380 | new names · foottrace’s writer alone, the same entries | 29.2 | max 29.7 | 7 |
| 1,000 steps | 380 | new names · foottrace’s sliceForKey, the last answer | 0.4 | max 0.5 | 7 |
| 2,000 steps | 8 | same names · sessionRecord, from records | 27.5 | max 28.7 | 7 |
| 2,000 steps | 8 | same names · sessionRecord, from the saved text | 29.6 | max 30.1 | 7 |
| 2,000 steps | 8 | same names · the log alone: parseCommitLog | 5.5 | max 6.2 | 7 |
| 2,000 steps | 8 | same names · foottrace’s writer alone, the same entries | 14.2 | max 14.4 | 7 |
| 2,000 steps | 8 | same names · foottrace’s sliceForKey, the last answer | 0.5 | max 0.6 | 7 |
| 2,000 steps | 755 | new names · sessionRecord, from records | 154.0 | max 166.4 | 7 |
| 2,000 steps | 755 | new names · sessionRecord, from the saved text | 149.2 | max 152.0 | 7 |
| 2,000 steps | 755 | new names · the log alone: parseCommitLog | 5.7 | max 6.3 | 7 |
| 2,000 steps | 755 | new names · foottrace’s writer alone, the same entries | 134.5 | max 145.2 | 7 |
| 2,000 steps | 755 | new names · foottrace’s sliceForKey, the last answer | 0.8 | max 0.9 | 7 |
| 4,000 steps | 8 | same names · sessionRecord, from records | 55.8 | max 59.3 | 7 |
| 4,000 steps | 8 | same names · sessionRecord, from the saved text | 58.6 | max 60.3 | 7 |
| 4,000 steps | 8 | same names · the log alone: parseCommitLog | 11.5 | max 12.6 | 7 |
| 4,000 steps | 8 | same names · foottrace’s writer alone, the same entries | 27.6 | max 29.2 | 7 |
| 4,000 steps | 8 | same names · foottrace’s sliceForKey, the last answer | 1.1 | max 1.2 | 7 |
| 4,000 steps | 1,505 | new names · sessionRecord, from records | 698.2 | max 726.5 | 7 |
| 4,000 steps | 1,505 | new names · sessionRecord, from the saved text | 713.2 | max 731.5 | 7 |
| 4,000 steps | 1,505 | new names · the log alone: parseCommitLog | 11.5 | max 11.8 | 7 |
| 4,000 steps | 1,505 | new names · foottrace’s writer alone, the same entries | 667.7 | max 689.6 | 7 |
| 4,000 steps | 1,505 | new names · foottrace’s sliceForKey, the last answer | 1.5 | max 1.7 | 7 |
| 8,000 steps | 8 | same names · sessionRecord, from records | 105.2 | max 106.9 | 7 |
| 8,000 steps | 8 | same names · sessionRecord, from the saved text | 114.5 | max 124.7 | 7 |
| 8,000 steps | 8 | same names · the log alone: parseCommitLog | 25.1 | max 28.5 | 7 |
| 8,000 steps | 8 | same names · foottrace’s writer alone, the same entries | 53.8 | max 57.9 | 7 |
| 8,000 steps | 8 | same names · foottrace’s sliceForKey, the last answer | 2.2 | max 2.3 | 7 |
| 8,000 steps | 3,005 | new names · sessionRecord, from records | 3038.7 | max 3050.1 | 3 |
| 8,000 steps | 3,005 | new names · sessionRecord, from the saved text | 3054.1 | max 3065.6 | 3 |
| 8,000 steps | 3,005 | new names · the log alone: parseCommitLog | 23.2 | max 23.7 | 7 |
| 8,000 steps | 3,005 | new names · foottrace’s writer alone, the same entries | 2985.7 | max 2988.0 | 3 |
| 8,000 steps | 3,005 | new names · foottrace’s sliceForKey, the last answer | 3.2 | max 3.5 | 7 |
