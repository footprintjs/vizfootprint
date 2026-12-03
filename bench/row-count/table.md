# row-count bench — edf497d, node v24.21.0, 2026-12-03T18:54:21.531Z

Milliseconds, the memory engine. One machine, one run: a ratio between two rows is the finding, not an absolute number.

| rows | arm | median | spread | n |
|---|---|---|---|---|
| — | control: 40 ms block | 40.02 | max 40.04 | 3 |
| 1,000 | 4 charts · brush + overview(), without the option | 0.35 | p95 0.59 | 20 |
| 1,000 | 4 charts · brush + overview({ rowCounts: true }) | 0.51 | p95 1.01 | 20 |
| 1,000 | 4 charts · overview({ rowCounts: true }) again, same position | 0.24 | p95 0.35 | 20 |
| 1,000 | 8 charts · brush + overview(), without the option | 0.37 | p95 0.45 | 20 |
| 1,000 | 8 charts · brush + overview({ rowCounts: true }) | 0.67 | p95 1.10 | 20 |
| 1,000 | 8 charts · overview({ rowCounts: true }) again, same position | 0.27 | p95 0.45 | 20 |
| 1,000 | 16 charts · brush + overview(), without the option | 0.43 | p95 0.55 | 20 |
| 1,000 | 16 charts · brush + overview({ rowCounts: true }) | 1.38 | p95 2.67 | 20 |
| 1,000 | 16 charts · overview({ rowCounts: true }) again, same position | 0.42 | p95 0.50 | 20 |
| 1,000 | 64 charts · brush + overview(), without the option | 1.93 | p95 2.28 | 20 |
| 1,000 | 64 charts · brush + overview({ rowCounts: true }) | 4.97 | p95 6.13 | 20 |
| 1,000 | 64 charts · overview({ rowCounts: true }) again, same position | 1.77 | p95 1.99 | 20 |
| 100,000 | 4 charts · brush + overview(), without the option | 3.87 | max 5.18 | 7 |
| 100,000 | 4 charts · brush + overview({ rowCounts: true }) | 20.13 | max 21.30 | 7 |
| 100,000 | 4 charts · overview({ rowCounts: true }) again, same position | 3.72 | max 4.92 | 7 |
| 100,000 | 8 charts · brush + overview(), without the option | 3.74 | max 5.25 | 7 |
| 100,000 | 8 charts · brush + overview({ rowCounts: true }) | 34.77 | max 36.94 | 7 |
| 100,000 | 8 charts · overview({ rowCounts: true }) again, same position | 3.71 | max 4.98 | 7 |
| 100,000 | 16 charts · brush + overview(), without the option | 4.23 | max 5.26 | 7 |
| 100,000 | 16 charts · brush + overview({ rowCounts: true }) | 64.75 | max 65.65 | 7 |
| 100,000 | 16 charts · overview({ rowCounts: true }) again, same position | 3.88 | max 5.07 | 7 |
| 100,000 | 64 charts · brush + overview(), without the option | 5.23 | max 6.37 | 7 |
| 100,000 | 64 charts · brush + overview({ rowCounts: true }) | 245.20 | max 255.59 | 7 |
| 100,000 | 64 charts · overview({ rowCounts: true }) again, same position | 5.38 | max 6.65 | 7 |
