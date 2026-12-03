# replay bench — 89eb629, node v24.21.0, Apple M5 Pro, 18 cores, darwin arm64, 2026-12-03T20:26:29.361Z

## One replay of a recorded session (ms): the selections travel R relations, and the control with none

| engine | rows | arm | median | spread | per selection | n |
|---|---|---|---|---|---|---|
| memory | — | control: 40 ms block | 40.0 | max 40.0 | — | 3 |
| memory | 30,000 rows | replay, 5 relations, 30 selections | 59.7 | max 65.4 | 1.990 | 7 |
| memory | 30,000 rows | replay, no relation (control), 30 selections | 1.8 | max 2.8 | 0.061 | 7 |
| memory | 30,000 rows | replay, 5 relations, 100 selections | 204.9 | max 211.9 | 2.049 | 7 |
| memory | 30,000 rows | replay, no relation (control), 100 selections | 2.0 | max 3.2 | 0.020 | 7 |
| memory | 30,000 rows | replay, 5 relations, 300 selections | 592.2 | max 641.0 | 1.974 | 7 |
| memory | 30,000 rows | replay, no relation (control), 300 selections | 4.0 | max 5.2 | 0.013 | 7 |
| memory | 30,000 rows | replay, 5 relations, 1,000 selections | 2264.7 | max 2382.1 | 2.265 | 7 |
| memory | 30,000 rows | replay, no relation (control), 1,000 selections | 12.1 | max 15.7 | 0.012 | 7 |
| memory | 30,000 rows | replay, 1 relation, 30 selections | 16.1 | max 21.1 | 0.537 | 7 |
| memory | 30,000 rows | replay, no relation (control), 30 selections | 2.0 | max 3.1 | 0.065 | 7 |
| memory | 30,000 rows | replay, 1 relation, 100 selections | 55.6 | max 60.4 | 0.556 | 7 |
| memory | 30,000 rows | replay, no relation (control), 100 selections | 2.7 | max 3.6 | 0.027 | 7 |
| memory | 30,000 rows | replay, 1 relation, 300 selections | 184.1 | max 195.1 | 0.614 | 7 |
| memory | 30,000 rows | replay, no relation (control), 300 selections | 4.7 | max 6.0 | 0.016 | 7 |
| memory | 30,000 rows | replay, 1 relation, 1,000 selections | 504.7 | max 533.1 | 0.505 | 7 |
| memory | 30,000 rows | replay, no relation (control), 1,000 selections | 13.5 | max 14.5 | 0.013 | 7 |
| memory | 3,000 rows | replay, 5 relations, 30 selections | 11.7 | max 15.9 | 0.391 | 7 |
| memory | 3,000 rows | replay, no relation (control), 30 selections | 1.3 | max 1.6 | 0.045 | 7 |
| memory | 3,000 rows | replay, 5 relations, 300 selections | 78.5 | max 86.9 | 0.262 | 7 |
| memory | 3,000 rows | replay, no relation (control), 300 selections | 4.3 | max 4.4 | 0.014 | 7 |
| memory | 3,000 rows | replay, 5 relations, 1,000 selections | 234.1 | max 247.0 | 0.234 | 7 |
| memory | 3,000 rows | replay, no relation (control), 1,000 selections | 10.9 | max 12.3 | 0.011 | 7 |
| memory | 300,000 rows | replay, 5 relations, 30 selections | 688.7 | max 1607.1 | 22.958 | 7 |
| memory | 300,000 rows | replay, no relation (control), 30 selections | 11.6 | max 13.3 | 0.387 | 7 |
| memory | 300,000 rows | replay, 5 relations, 300 selections | 6468.1 | max 6833.5 | 21.560 | 3 |
| memory | 300,000 rows | replay, no relation (control), 300 selections | 7.5 | max 11.4 | 0.025 | 3 |
| memory | 300,000 rows | replay, 5 relations, 1,000 selections | 27403.6 | max 57082.3 | 27.404 | 3 |
| memory | 300,000 rows | replay, no relation (control), 1,000 selections | 16.1 | max 17.1 | 0.016 | 3 |
| wasm | 30,000 rows | replay, 5 relations, 30 selections | 159.3 | max 223.0 | 5.311 | 7 |
| wasm | 30,000 rows | replay, no relation (control), 30 selections | 2.1 | max 2.4 | 0.069 | 7 |
| wasm | 30,000 rows | replay, 5 relations, 100 selections | 438.2 | max 459.4 | 4.382 | 7 |
| wasm | 30,000 rows | replay, no relation (control), 100 selections | 2.9 | max 3.1 | 0.029 | 7 |
| wasm | 30,000 rows | replay, 5 relations, 300 selections | 1879.8 | max 2519.3 | 6.266 | 7 |
| wasm | 30,000 rows | replay, no relation (control), 300 selections | 6.9 | max 7.7 | 0.023 | 7 |
| wasm | 300,000 rows | replay, 5 relations, 300 selections | 11787.5 | max 12307.0 | 39.292 | 3 |
| wasm | 300,000 rows | replay, no relation (control), 300 selections | 7.6 | max 8.6 | 0.025 | 3 |

## The live recording (ms, one sample): S dispatches that wrote the log, relations declared

| engine | rows | relations | selections | S dispatches | per dispatch |
|---|---|---|---|---|---|
| memory | 30,000 | 5 | 30 | 77.5 | 2.58 |
| memory | 30,000 | 5 | 100 | 212.0 | 2.12 |
| memory | 30,000 | 5 | 300 | 634.4 | 2.11 |
| memory | 30,000 | 5 | 1,000 | 2013.6 | 2.01 |
| memory | 30,000 | 1 | 30 | 18.8 | 0.63 |
| memory | 30,000 | 1 | 100 | 58.8 | 0.59 |
| memory | 30,000 | 1 | 300 | 156.1 | 0.52 |
| memory | 30,000 | 1 | 1,000 | 506.9 | 0.51 |
| memory | 3,000 | 5 | 30 | 10.3 | 0.34 |
| memory | 3,000 | 5 | 300 | 93.7 | 0.31 |
| memory | 3,000 | 5 | 1,000 | 257.3 | 0.26 |
| memory | 300,000 | 5 | 30 | 833.8 | 27.79 |
| memory | 300,000 | 5 | 300 | 7027.0 | 23.42 |
| memory | 300,000 | 5 | 1,000 | 78664.1 | 78.66 |
| wasm | 30,000 | 5 | 30 | 297.0 | 9.90 |
| wasm | 30,000 | 5 | 100 | 486.9 | 4.87 |
| wasm | 30,000 | 5 | 300 | 1353.3 | 4.51 |
| wasm | 300,000 | 5 | 300 | 13619.1 | 45.40 |

