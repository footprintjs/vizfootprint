Chromium 149.0.7827.55 · node v24.21.0 · darwin arm64 · Apple M5 Pro · 2026-12-22T11:43:27.384Z

Medians of 9 runs after one warm-up, with the 95th percentile in brackets.

Controls: a block of 40 ms read 40 ms, and opening the chart on twice the rows costs more.

| step | 5,000 nodes, 400 boxes, 10,000 edges | 10,000 nodes, 800 boxes, 20,000 edges |
|---|---:|---:|
| nothing at all, until the page has drawn again | 16.6 ms (18.6 ms) | 16.6 ms (18.1 ms) |
| open the chart on the first map | 59.2 ms (74.8 ms) | 172.7 ms (181.1 ms) |
| press a box, until the map inside it is on the page | 28.4 ms (33 ms) | 47.1 ms (52.8 ms) |
| press the first step of the path, until the first map is back | 34 ms (49.1 ms) | 117 ms (126.6 ms) |

With 5,000 nodes, 400 boxes, 10,000 edges: the first map draws 20 places and 378 lines, the map inside one box 36 places and 196 lines.
With 10,000 nodes, 800 boxes, 20,000 edges: the first map draws 40 places and 1,483 lines, the map inside one box 56 places and 332 lines.
