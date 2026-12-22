node v24.21.0 · darwin arm64 · Apple M5 Pro · 2026-12-22T05:19:38.376Z

Medians of 9 runs after one warm-up, with the 95th percentile in brackets.

Controls: a block of 40 ms read 40.04 ms, and four times the rows cost more.

| step | 5,000 nodes, 400 boxes, 10,000 edges | 20,000 nodes, 1,600 boxes, 40,000 edges |
|---|---:|---:|
| read the two tables | 3.87 ms (7.43 ms) | 14.11 ms (21.92 ms) |
| find the boxes | 1.73 ms (3.09 ms) | 5.52 ms (6.84 ms) |
| draw up the first map | 2.42 ms (3.23 ms) | 11.75 ms (13.29 ms) |
| draw up the map inside one box | 0.48 ms (1.28 ms) | 3.71 ms (4.75 ms) |
| read the map from a pick | 0.21 ms (0.42 ms) | 0.32 ms (0.37 ms) |
| all of it, from the rows to the map inside one box | 7.4 ms (10.16 ms) | 26.81 ms (29.78 ms) |

With 5,000 nodes, 400 boxes, 10,000 edges: the first map holds 20 places and 378 lines, the map inside one box 36 places and 196 lines.
With 20,000 nodes, 1,600 boxes, 40,000 edges: the first map holds 80 places and 5,888 lines, the map inside one box 95 places and 535 lines.
