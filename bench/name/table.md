# name bench — 661a301, node v24.21.0, darwin arm64, 2026-12-03T19:40:56.074Z

Wall time of one call over the whole content, ms (median, max over n). A shared machine moves these by up to 1.5x between runs.

| size | shape | arm | median | max | MB/s | n |
|---|---|---|---|---|---|---|
| 1 KB | text | contentNameOf… | 0.0055 | 0.130 | 180 | 2000 |
| 1 KB | text | fnv1a (today) | 0.0038 | 0.0912 | 263 | 2000 |
| 1 KB | bytes | contentNameOf… | 0.0039 | 0.0525 | 254 | 2000 |
| 1 KB | bytes | fnv1aBytes (today) | 0.0040 | 0.0374 | 252 | 2000 |
| 100 KB | text | contentNameOf… | 0.569 | 0.785 | 172 | 200 |
| 100 KB | text | fnv1a (today) | 0.731 | 0.997 | 134 | 200 |
| 100 KB | bytes | contentNameOf… | 0.315 | 0.459 | 310 | 200 |
| 100 KB | bytes | fnv1aBytes (today) | 0.796 | 1.264 | 123 | 200 |
| 10 MB | text | contentNameOf… | 64.3 | 68.9 | 156 | 9 |
| 10 MB | text | fnv1a (today) | 71.0 | 71.9 | 141 | 9 |
| 10 MB | bytes | contentNameOf… | 32.1 | 32.6 | 311 | 9 |
| 10 MB | bytes | fnv1aBytes (today) | 100.4 | 106.6 | 100 | 9 |
