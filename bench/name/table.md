# name bench — 20a7e31, node v24.21.0, darwin arm64, 2026-12-03T18:51:28.320Z

Wall time of one call over the whole content, ms (median, max over n). A shared machine moves these by up to 1.5x between runs.

| size | shape | arm | median | max | MB/s | n |
|---|---|---|---|---|---|---|
| 1 KB | text | contentName | 0.0054 | 0.0761 | 184 | 2000 |
| 1 KB | text | fnv1a (today) | 0.0036 | 0.232 | 278 | 2000 |
| 1 KB | bytes | contentName | 0.0038 | 0.141 | 263 | 2000 |
| 1 KB | bytes | fnv1aBytes (today) | 0.0038 | 0.0466 | 260 | 2000 |
| 100 KB | text | contentName | 0.564 | 0.726 | 173 | 200 |
| 100 KB | text | fnv1a (today) | 0.705 | 0.802 | 139 | 200 |
| 100 KB | bytes | contentName | 0.315 | 0.371 | 311 | 200 |
| 100 KB | bytes | fnv1aBytes (today) | 0.792 | 1.242 | 123 | 200 |
| 10 MB | text | contentName | 61.5 | 65.4 | 163 | 9 |
| 10 MB | text | fnv1a (today) | 70.0 | 72.2 | 143 | 9 |
| 10 MB | bytes | contentName | 32.1 | 32.9 | 312 | 9 |
| 10 MB | bytes | fnv1aBytes (today) | 96.1 | 96.8 | 104 | 9 |
