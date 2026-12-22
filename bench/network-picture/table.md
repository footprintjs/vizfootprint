# Network picture bench: 5772a70b, node v24.21.0, 2026-12-22T04:46:55.232Z

| network | what | median ms | p95 ms | n |
|---|---|---|---|---|
| control | a block of 40 ms | 40.006 | 40.009 | 25 |
| 300 nodes, 450 edges | the picture, lines straight | 0.876 | 1.101 | 25 |
| 300 nodes, 450 edges | the picture, lines going around | 40.554 | 43.410 | 25 |
| 300 nodes, 450 edges | the first question at a point | 0.537 | 0.728 | 25 |
| 300 nodes, 450 edges | a later question at a point | 0.005 | 0.005 | 25 |
| 300 nodes, 450 edges | a key | 0.004 | 0.005 | 25 |
| 1000 nodes, 4000 edges | the picture, lines straight | 5.617 | 6.221 | 25 |
| 1000 nodes, 4000 edges | the picture, lines going around | 447.611 | 476.128 | 25 |
| 1000 nodes, 4000 edges | the first question at a point | 4.327 | 5.899 | 25 |
| 1000 nodes, 4000 edges | a later question at a point | 0.038 | 0.049 | 25 |
| 1000 nodes, 4000 edges | a key | 0.030 | 0.033 | 25 |

| network, lines going around | edges drawn | no room | still behind a node | nodes overlapping |
|---|---|---|---|---|
| 300 nodes, 450 edges | 450 | 0 | 323 | 120 |
| 1000 nodes, 4000 edges | 4000 | 0 | 3543 | 408 |
