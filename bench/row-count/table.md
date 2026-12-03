# row-count bench — 2b21ebb, node v24.21.0, 2026-12-03T18:16:07.663Z

Milliseconds, the memory engine. One machine, one run: a ratio between two rows is the finding, not an absolute number.

| rows | arm | median | spread | n |
|---|---|---|---|---|
| — | control: 40 ms block | 40.02 | max 40.04 | 3 |
| 1,000 | 4 charts · brush + first overview (highlight: no count) | 0.38 | p95 0.51 | 20 |
| 1,000 | 4 charts · overview again, same position (highlight) | 0.26 | p95 0.39 | 20 |
| 1,000 | 4 charts · brush + first overview (filter: 4 counts) | 0.46 | p95 0.79 | 20 |
| 1,000 | 4 charts · overview again, same position (filter) | 0.23 | p95 0.28 | 20 |
| 1,000 | 16 charts · brush + first overview (highlight: no count) | 0.44 | p95 0.48 | 20 |
| 1,000 | 16 charts · overview again, same position (highlight) | 0.36 | p95 0.39 | 20 |
| 1,000 | 16 charts · brush + first overview (filter: 16 counts) | 1.17 | p95 1.94 | 20 |
| 1,000 | 16 charts · overview again, same position (filter) | 0.43 | p95 0.63 | 20 |
| 1,000 | 64 charts · brush + first overview (highlight: no count) | 2.19 | p95 2.49 | 20 |
| 1,000 | 64 charts · overview again, same position (highlight) | 1.84 | p95 2.01 | 20 |
| 1,000 | 64 charts · brush + first overview (filter: 64 counts) | 5.01 | p95 6.15 | 20 |
| 1,000 | 64 charts · overview again, same position (filter) | 1.93 | p95 2.36 | 20 |
| 100,000 | 4 charts · brush + first overview (highlight: no count) | 4.09 | max 5.44 | 7 |
| 100,000 | 4 charts · overview again, same position (highlight) | 3.84 | max 5.06 | 7 |
| 100,000 | 4 charts · brush + first overview (filter: 4 counts) | 21.31 | max 21.87 | 7 |
| 100,000 | 4 charts · overview again, same position (filter) | 4.26 | max 5.35 | 7 |
| 100,000 | 16 charts · brush + first overview (highlight: no count) | 4.10 | max 5.47 | 7 |
| 100,000 | 16 charts · overview again, same position (highlight) | 4.17 | max 5.33 | 7 |
| 100,000 | 16 charts · brush + first overview (filter: 16 counts) | 66.39 | max 81.75 | 7 |
| 100,000 | 16 charts · overview again, same position (filter) | 3.89 | max 5.23 | 7 |
| 100,000 | 64 charts · brush + first overview (highlight: no count) | 5.56 | max 6.78 | 7 |
| 100,000 | 64 charts · overview again, same position (highlight) | 6.27 | max 7.65 | 7 |
| 100,000 | 64 charts · brush + first overview (filter: 64 counts) | 267.41 | max 319.08 | 7 |
| 100,000 | 64 charts · overview again, same position (filter) | 5.55 | max 7.00 | 7 |
