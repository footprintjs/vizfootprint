node v24.21.0 · darwin arm64 · Apple M5 Pro · 2026-12-22T03:12:57.525Z

Medians of 5 runs after one warm-up. A step is one node, or one layer an edge goes down. Processor time is beside the wall clock because other work on the machine disturbs it less.

Controls: a block of 40 ms read 40 ms, and every shape costs more when it grows.

| shape | nodes | edges | layers | steps | wall | processor | per step | the layout |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| lone | 12,500 | 0 | 1 | 12,500 | 27.8 ms | 44.2 ms | 3.5 µs | draws |
| lone | 25,000 | 0 | 1 | 25,000 | 50.9 ms | 50.4 ms | 2 µs | draws |
| lone | 50,000 | 0 | 1 | 50,000 | 104.9 ms | 107.1 ms | 2.1 µs | draws |
| lone | 100,000 | 0 | 1 | 100,000 | 219.3 ms | 232 ms | 2.3 µs | refuses |
| line | 6,250 | 6,249 | 6,250 | 12,499 | 16.4 ms | 25.1 ms | 2 µs | draws |
| line | 12,500 | 12,499 | 12,500 | 24,999 | 42.3 ms | 41.6 ms | 1.7 µs | draws |
| line | 25,000 | 24,999 | 25,000 | 49,999 | 81.2 ms | 124.3 ms | 2.5 µs | draws |
| line | 50,000 | 49,999 | 50,000 | 99,999 | 155.4 ms | 208 ms | 2.1 µs | refuses |
| dense | 224 | 12,544 | 2 | 12,768 | 10.4 ms | 13.7 ms | 1.1 µs | draws |
| dense | 316 | 24,964 | 2 | 25,280 | 19.4 ms | 19 ms | 0.8 µs | draws |
| dense | 448 | 50,176 | 2 | 50,624 | 38.1 ms | 37.9 ms | 0.7 µs | refuses |
| dense | 632 | 99,856 | 2 | 100,488 | 61.8 ms | 60 ms | 0.6 µs | refuses |
| long edges | 100 | 238 | 100 | 12,552 | 82 ms | 81.9 ms | 6.5 µs | draws |
| long edges | 100 | 396 | 100 | 25,071 | 232.2 ms | 223.8 ms | 8.9 µs | draws |
| long edges | 100 | 756 | 100 | 50,017 | 588.3 ms | 588.2 ms | 11.8 µs | refuses |
| long edges | 100 | 1,703 | 100 | 100,027 | 1,837.2 ms | 1,852.8 ms | 18.5 µs | refuses |
| wide | 79 | 1,303 | 11 | 12,407 | 133.1 ms | 137.2 ms | 11.1 µs | draws |
| wide | 109 | 2,608 | 11 | 25,217 | 292.6 ms | 279.9 ms | 11.1 µs | draws |
| wide | 151 | 5,191 | 11 | 50,711 | 728.8 ms | 691.4 ms | 13.6 µs | refuses |
| wide | 209 | 10,208 | 11 | 100,417 | 1,391.8 ms | 1,371.3 ms | 13.7 µs | refuses |
| random | 514 | 771 | 90 | 12,228 | 131.7 ms | 125.9 ms | 10.3 µs | draws |
| random | 727 | 1,091 | 117 | 21,752 | 254.4 ms | 253.4 ms | 11.6 µs | draws |
| random | 1,029 | 1,544 | 180 | 48,745 | 676.4 ms | 673.2 ms | 13.8 µs | draws |
| random | 1,455 | 2,183 | 168 | 68,288 | 987.2 ms | 1,014.7 ms | 14.9 µs | refuses |

The ceiling is 50,000 steps (`LAYERED_STEP_CAP`).
