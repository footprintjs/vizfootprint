# replay bench — 7cbb696, node v24.21.0, Apple M5 Pro, 18 cores, darwin arm64, 2026-12-03T20:19:50.192Z

## One replay of a recorded session (ms): the selections travel R relations, and the control with none

| engine | rows | arm | median | spread | per selection | n |
|---|---|---|---|---|---|---|
| memory | — | control: 40 ms block | 41.7 | max 46.2 | — | 3 |
| memory | 30,000 rows | replay, 5 relations, 30 selections | 16.3 | max 43.3 | 0.542 | 7 |
| memory | 30,000 rows | replay, no relation (control), 30 selections | 6.0 | max 13.6 | 0.199 | 7 |
| memory | 30,000 rows | replay, 5 relations, 100 selections | 11.3 | max 17.4 | 0.113 | 7 |
| memory | 30,000 rows | replay, no relation (control), 100 selections | 6.5 | max 18.7 | 0.065 | 7 |
| memory | 30,000 rows | replay, 5 relations, 300 selections | 20.6 | max 41.9 | 0.069 | 7 |
| memory | 30,000 rows | replay, no relation (control), 300 selections | 20.2 | max 27.3 | 0.067 | 7 |
| memory | 30,000 rows | replay, 5 relations, 1,000 selections | 42.4 | max 79.6 | 0.042 | 7 |
| memory | 30,000 rows | replay, no relation (control), 1,000 selections | 51.8 | max 72.7 | 0.052 | 7 |
| memory | 30,000 rows | replay, 1 relation, 30 selections | 7.5 | max 24.1 | 0.249 | 7 |
| memory | 30,000 rows | replay, no relation (control), 30 selections | 5.2 | max 42.8 | 0.174 | 7 |
| memory | 30,000 rows | replay, 1 relation, 100 selections | 10.7 | max 30.0 | 0.107 | 7 |
| memory | 30,000 rows | replay, no relation (control), 100 selections | 7.0 | max 36.4 | 0.070 | 7 |
| memory | 30,000 rows | replay, 1 relation, 300 selections | 10.0 | max 13.4 | 0.033 | 7 |
| memory | 30,000 rows | replay, no relation (control), 300 selections | 7.8 | max 12.5 | 0.026 | 7 |
| memory | 30,000 rows | replay, 1 relation, 1,000 selections | 22.1 | max 28.8 | 0.022 | 7 |
| memory | 30,000 rows | replay, no relation (control), 1,000 selections | 21.0 | max 26.8 | 0.021 | 7 |
| memory | 3,000 rows | replay, 5 relations, 30 selections | 2.4 | max 4.2 | 0.080 | 7 |
| memory | 3,000 rows | replay, no relation (control), 30 selections | 2.0 | max 3.3 | 0.066 | 7 |
| memory | 3,000 rows | replay, 5 relations, 300 selections | 7.7 | max 9.1 | 0.026 | 7 |
| memory | 3,000 rows | replay, no relation (control), 300 selections | 6.4 | max 7.9 | 0.021 | 7 |
| memory | 3,000 rows | replay, 5 relations, 1,000 selections | 15.8 | max 17.4 | 0.016 | 7 |
| memory | 3,000 rows | replay, no relation (control), 1,000 selections | 14.2 | max 19.5 | 0.014 | 7 |
| memory | 300,000 rows | replay, 5 relations, 30 selections | 51.5 | max 54.7 | 1.715 | 7 |
| memory | 300,000 rows | replay, no relation (control), 30 selections | 15.2 | max 16.6 | 0.507 | 7 |
| memory | 300,000 rows | replay, 5 relations, 300 selections | 40.4 | max 42.0 | 0.135 | 3 |
| memory | 300,000 rows | replay, no relation (control), 300 selections | 13.4 | max 13.5 | 0.045 | 3 |
| memory | 300,000 rows | replay, 5 relations, 1,000 selections | 151.1 | max 216.9 | 0.151 | 3 |
| memory | 300,000 rows | replay, no relation (control), 1,000 selections | 70.7 | max 121.9 | 0.071 | 3 |
| wasm | 30,000 rows | replay, 5 relations, 30 selections | 35.6 | max 64.7 | 1.187 | 7 |
| wasm | 30,000 rows | replay, no relation (control), 30 selections | 6.1 | max 15.3 | 0.205 | 7 |
| wasm | 30,000 rows | replay, 5 relations, 100 selections | 36.6 | max 52.8 | 0.366 | 7 |
| wasm | 30,000 rows | replay, no relation (control), 100 selections | 4.6 | max 14.0 | 0.046 | 7 |
| wasm | 30,000 rows | replay, 5 relations, 300 selections | 29.1 | max 39.1 | 0.097 | 7 |
| wasm | 30,000 rows | replay, no relation (control), 300 selections | 14.9 | max 21.5 | 0.050 | 7 |
| wasm | 300,000 rows | replay, 5 relations, 300 selections | 51.1 | max 51.4 | 0.170 | 3 |
| wasm | 300,000 rows | replay, no relation (control), 300 selections | 6.4 | max 8.2 | 0.021 | 3 |

## The live recording (ms, one sample): S dispatches that wrote the log, relations declared

| engine | rows | relations | selections | S dispatches | per dispatch |
|---|---|---|---|---|---|
| memory | 30,000 | 5 | 30 | 285.3 | 9.51 |
| memory | 30,000 | 5 | 100 | 859.8 | 8.60 |
| memory | 30,000 | 5 | 300 | 3092.1 | 10.31 |
| memory | 30,000 | 5 | 1,000 | 9566.0 | 9.57 |
| memory | 30,000 | 1 | 30 | 72.1 | 2.40 |
| memory | 30,000 | 1 | 100 | 200.9 | 2.01 |
| memory | 30,000 | 1 | 300 | 308.4 | 1.03 |
| memory | 30,000 | 1 | 1,000 | 1092.7 | 1.09 |
| memory | 3,000 | 5 | 30 | 15.4 | 0.51 |
| memory | 3,000 | 5 | 300 | 142.4 | 0.47 |
| memory | 3,000 | 5 | 1,000 | 366.4 | 0.37 |
| memory | 300,000 | 5 | 30 | 983.5 | 32.78 |
| memory | 300,000 | 5 | 300 | 8624.4 | 28.75 |
| memory | 300,000 | 5 | 1,000 | 37167.4 | 37.17 |
| wasm | 30,000 | 5 | 30 | 1628.8 | 54.29 |
| wasm | 30,000 | 5 | 100 | 2894.4 | 28.94 |
| wasm | 30,000 | 5 | 300 | 5107.8 | 17.03 |
| wasm | 300,000 | 5 | 300 | 22033.7 | 73.45 |

