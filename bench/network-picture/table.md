# Network picture bench: e6b7143e, node v24.21.0, 2026-12-22T05:51:47.592Z

| network | what | median ms | p95 ms | n |
|---|---|---|---|---|
| control | a block of 40 ms | 40.006 | 40.012 | 25 |
| 300 nodes, 450 edges | the picture, lines straight | 0.877 | 0.973 | 25 |
| 300 nodes, 450 edges | the picture, lines going around | 38.588 | 39.190 | 25 |
| 300 nodes, 450 edges | the first question at a point | 0.470 | 0.584 | 25 |
| 300 nodes, 450 edges | a later question at a point | 0.005 | 0.005 | 25 |
| 300 nodes, 450 edges | a key | 0.004 | 0.004 | 25 |
| 1000 nodes, 4000 edges | the picture, lines straight | 5.901 | 6.665 | 25 |
| 1000 nodes, 4000 edges | the picture, lines going around | 431.925 | 451.844 | 25 |
| 1000 nodes, 4000 edges | the first question at a point | 4.413 | 5.883 | 25 |
| 1000 nodes, 4000 edges | a later question at a point | 0.054 | 0.063 | 25 |
| 1000 nodes, 4000 edges | a key | 0.028 | 0.031 | 25 |

| network, lines going around | edges drawn | no room | still behind a node | nodes overlapping |
|---|---|---|---|---|
| 300 nodes, 450 edges | 450 | 0 | 323 | 120 |
| 1000 nodes, 4000 edges | 3999 | 1 | 3543 | 408 |
