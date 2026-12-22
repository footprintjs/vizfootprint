node v24.21.0 · darwin arm64 · Apple M5 Pro · 2026-12-22T05:38:41.241Z

One act through a session, from asking to landed. Medians and the longest of 7 runs after one warm-up.

Controls: a block of 40 ms read 40 ms, and ten times the rows cost more.

| rows read | rows written | columns landed | rows tied | median | longest |
|---:|---:|---:|---:|---:|---:|
| 10,000 | 1,000 | 6 | 8,965 | 16.3 ms | 20.6 ms |
| 100,000 | 1,000 | 6 | 89,913 | 121.9 ms | 131.1 ms |
| 100,000 | 1,000 | 1 | 89,913 | 111 ms | 115.3 ms |
| 100,000 | 50,000 | 6 | 89,913 | 341.7 ms | 389.9 ms |
