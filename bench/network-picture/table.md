# Network picture bench: b8dfd33d, node v24.21.0, 2026-12-22T04:06:28.231Z

| network | what | median ms | p95 ms | n |
|---|---|---|---|---|
| control | a block of 40 ms | 40.006 | 40.012 | 25 |
| 300 nodes, 450 edges | the picture, lines straight | 0.966 | 1.067 | 25 |
| 300 nodes, 450 edges | the picture, lines going around | 41.575 | 44.404 | 25 |
| 300 nodes, 450 edges | the first question at a point | 0.550 | 0.746 | 25 |
| 300 nodes, 450 edges | a later question at a point | 0.005 | 0.007 | 25 |
| 300 nodes, 450 edges | a key | 0.004 | 0.006 | 25 |
| 1000 nodes, 4000 edges | the picture, lines straight | 5.543 | 7.112 | 25 |
| 1000 nodes, 4000 edges | the picture, lines going around | 479.062 | 567.157 | 25 |
| 1000 nodes, 4000 edges | the first question at a point | 5.882 | 8.432 | 25 |
| 1000 nodes, 4000 edges | a later question at a point | 0.085 | 0.109 | 25 |
| 1000 nodes, 4000 edges | a key | 0.039 | 0.042 | 25 |

| network, lines going around | edges drawn | no room | still behind a node | nodes overlapping |
|---|---|---|---|---|
| 300 nodes, 450 edges | 450 | 0 | 323 | 120 |
| 1000 nodes, 4000 edges | 4000 | 0 | 3544 | 408 |
