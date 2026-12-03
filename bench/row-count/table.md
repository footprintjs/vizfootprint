# row-count bench — 98d94b2+dirty, node v24.21.0, 2026-12-03T16:46:24.375Z

Milliseconds, the memory engine. One machine, one run: a ratio between two rows is the finding, not an absolute number.

| rows | arm | median | spread | n |
|---|---|---|---|---|
| — | control: 40 ms block | 40.02 | max 40.03 | 3 |
| 1,000 | 4 charts · brush + first overview (highlight: no count) | 0.40 | p95 0.61 | 20 |
| 1,000 | 4 charts · overview again, same position (highlight) | 0.28 | p95 0.37 | 20 |
| 1,000 | 4 charts · brush + first overview (filter: 4 counts) | 0.54 | p95 0.82 | 20 |
| 1,000 | 4 charts · overview again, same position (filter) | 0.23 | p95 0.29 | 20 |
| 1,000 | 16 charts · brush + first overview (highlight: no count) | 0.44 | p95 0.53 | 20 |
| 1,000 | 16 charts · overview again, same position (highlight) | 0.39 | p95 0.55 | 20 |
| 1,000 | 16 charts · brush + first overview (filter: 16 counts) | 1.14 | p95 1.95 | 20 |
| 1,000 | 16 charts · overview again, same position (filter) | 0.38 | p95 0.41 | 20 |
| 1,000 | 64 charts · brush + first overview (highlight: no count) | 1.98 | p95 2.29 | 20 |
| 1,000 | 64 charts · overview again, same position (highlight) | 1.92 | p95 2.11 | 20 |
| 1,000 | 64 charts · brush + first overview (filter: 64 counts) | 5.20 | p95 6.88 | 20 |
| 1,000 | 64 charts · overview again, same position (filter) | 1.82 | p95 1.95 | 20 |
| 100,000 | 4 charts · brush + first overview (highlight: no count) | 3.99 | max 5.29 | 7 |
| 100,000 | 4 charts · overview again, same position (highlight) | 3.98 | max 6.13 | 7 |
| 100,000 | 4 charts · brush + first overview (filter: 4 counts) | 20.86 | max 21.89 | 7 |
| 100,000 | 4 charts · overview again, same position (filter) | 3.87 | max 5.01 | 7 |
| 100,000 | 16 charts · brush + first overview (highlight: no count) | 3.98 | max 5.37 | 7 |
| 100,000 | 16 charts · overview again, same position (highlight) | 3.93 | max 5.20 | 7 |
| 100,000 | 16 charts · brush + first overview (filter: 16 counts) | 64.63 | max 65.51 | 7 |
| 100,000 | 16 charts · overview again, same position (filter) | 3.99 | max 5.41 | 7 |
| 100,000 | 64 charts · brush + first overview (highlight: no count) | 5.45 | max 6.73 | 7 |
| 100,000 | 64 charts · overview again, same position (highlight) | 5.34 | max 6.70 | 7 |
| 100,000 | 64 charts · brush + first overview (filter: 64 counts) | 250.52 | max 410.27 | 7 |
| 100,000 | 64 charts · overview again, same position (filter) | 5.10 | max 6.43 | 7 |
