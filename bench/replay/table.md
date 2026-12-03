# replay bench — median ms (spread: the max under 20 samples), side by side

- **before-125**: head 7cbb696, node v24.21.0, Apple M5 Pro, 18 cores, darwin arm64, 2026-12-03T20:41:48.997Z; the 40 ms clock control read 40.0 ms
- **main**: head 24e4737, node v24.21.0, Apple M5 Pro, 18 cores, darwin arm64, 2026-12-03T20:53:17.675Z; the 40 ms clock control read 40.0 ms
- **fixed**: head 8b9292a, node v24.21.0, Apple M5 Pro, 18 cores, darwin arm64, 2026-12-03T20:55:45.858Z; the 40 ms clock control read 40.0 ms

| engine | rows | arm | before-125 | main | fixed | n |
|---|---|---|---|---|---|---|
| memory | 30,000 rows | replay, 5 relations, 30 selections | 3.7 (7.4) | 62.6 (73.6) | 19.5 (23.8) | 7/7/7 |
| memory | 30,000 rows | replay, no relation (control), 30 selections | 1.9 (2.7) | 1.2 (2.4) | 1.3 (2.3) | 7/7/7 |
| memory | 30,000 rows | replay, 5 relations, 100 selections | 4.1 (7.4) | 202.6 (207.6) | 50.9 (54.7) | 7/7/7 |
| memory | 30,000 rows | replay, no relation (control), 100 selections | 1.9 (2.7) | 2.0 (3.3) | 1.8 (2.6) | 7/7/7 |
| memory | 30,000 rows | replay, 5 relations, 300 selections | 6.1 (9.5) | 590.5 (604.3) | 55.8 (61.8) | 7/7/7 |
| memory | 30,000 rows | replay, no relation (control), 300 selections | 3.5 (4.7) | 3.9 (5.1) | 4.5 (5.7) | 7/7/7 |
| memory | 30,000 rows | replay, 5 relations, 1,000 selections | 17.1 (20.4) | 2161.3 (2379.1) | 63.8 (73.0) | 7/7/7 |
| memory | 30,000 rows | replay, no relation (control), 1,000 selections | 10.9 (11.2) | 10.1 (11.2) | 10.6 (10.9) | 7/7/7 |
| memory | 30,000 rows | replay, 1 relation, 30 selections | 1.7 (3.4) | 15.5 (18.9) | 13.7 (18.1) | 7/7/7 |
| memory | 30,000 rows | replay, 1 relation, 100 selections | 2.3 (4.0) | 51.4 (54.4) | 43.3 (48.1) | 7/7/7 |
| memory | 30,000 rows | replay, 1 relation, 300 selections | 4.2 (5.5) | 140.9 (147.5) | 47.6 (50.8) | 7/7/7 |
| memory | 30,000 rows | replay, 1 relation, 1,000 selections | 9.8 (12.1) | 438.3 (470.1) | 54.2 (61.6) | 7/7/7 |
| memory | 30,000 rows | replay, 5 relations, 300 distinct picks | 8.5 (8.9) | 1069.3 (1085.3) | 221.7 (235.2) | 7/7/7 |
| memory | 30,000 rows | replay, no relation (control), 300 distinct picks | 3.9 (4.0) | 3.8 (4.1) | 4.1 (5.1) | 7/7/7 |
| memory | 30,000 rows | replay, 5 relations, 1,000 distinct picks | 14.3 (14.7) | 3844.2 (4069.6) | 707.9 (717.6) | 7/7/7 |
| memory | 30,000 rows | replay, no relation (control), 1,000 distinct picks | 10.2 (10.6) | 10.1 (10.6) | 9.9 (10.8) | 7/7/7 |
| memory | 3,000 rows | replay, 5 relations, 30 selections | 1.3 (1.4) | 14.0 (14.8) | 3.5 (5.0) | 7/7/7 |
| memory | 3,000 rows | replay, no relation (control), 30 selections | 0.8 (1.0) | 0.8 (0.9) | 0.9 (1.1) | 7/7/7 |
| memory | 3,000 rows | replay, 5 relations, 300 selections | 3.8 (4.0) | 122.5 (127.9) | 12.4 (13.3) | 7/7/7 |
| memory | 3,000 rows | replay, no relation (control), 300 selections | 3.2 (3.4) | 3.1 (3.3) | 3.3 (4.0) | 7/7/7 |
| memory | 3,000 rows | replay, 5 relations, 1,000 selections | 9.6 (10.4) | 407.6 (441.8) | 21.9 (23.0) | 7/7/7 |
| memory | 3,000 rows | replay, no relation (control), 1,000 selections | 9.1 (10.3) | 11.7 (13.3) | 9.4 (11.5) | 7/7/7 |
| memory | 300,000 rows | replay, 5 relations, 30 selections | 50.6 (56.4) | 1290.7 (1414.2) | 289.1 (298.3) | 7/7/7 |
| memory | 300,000 rows | replay, no relation (control), 30 selections | 10.1 (10.7) | 8.2 (10.3) | 8.4 (10.6) | 7/7/7 |
| memory | 300,000 rows | replay, 5 relations, 300 selections | 51.6 (52.4) | 21650.9 (29484.0) | 941.6 (942.7) | 3/3/3 |
| memory | 300,000 rows | replay, no relation (control), 300 selections | 11.0 (11.1) | 12.6 (12.6) | 11.0 (11.2) | 3/3/3 |
| memory | 300,000 rows | replay, 5 relations, 1,000 selections | 60.7 (73.2) | 56604.0 (106798.4) | 949.6 (955.1) | 3/3/3 |
| memory | 300,000 rows | replay, no relation (control), 1,000 selections | 17.7 (18.0) | 17.2 (17.4) | 18.6 (19.3) | 3/3/3 |
| wasm | 30,000 rows | replay, 5 relations, 30 selections | 9.7 (12.1) | 134.1 (146.1) | 71.4 (76.8) | 7/7/7 |
| wasm | 30,000 rows | replay, no relation (control), 30 selections | 1.9 (2.2) | 1.8 (2.2) | 2.0 (3.2) | 7/7/7 |
| wasm | 30,000 rows | replay, 5 relations, 100 selections | 9.4 (10.1) | 425.4 (446.2) | 214.8 (223.2) | 7/7/7 |
| wasm | 30,000 rows | replay, no relation (control), 100 selections | 2.6 (3.0) | 2.5 (2.8) | 2.6 (2.8) | 7/7/7 |
| wasm | 30,000 rows | replay, 5 relations, 300 selections | 11.8 (12.2) | 1184.4 (1239.2) | 200.2 (211.8) | 7/7/7 |
| wasm | 30,000 rows | replay, no relation (control), 300 selections | 4.1 (4.4) | 4.3 (4.6) | 4.6 (4.8) | 7/7/7 |
| wasm | 300,000 rows | replay, 5 relations, 300 selections | 46.2 (48.8) | 9867.6 (10338.6) | 1713.8 (1725.5) | 3/3/3 |
| wasm | 300,000 rows | replay, no relation (control), 300 selections | 6.0 (6.1) | 5.9 (6.0) | 6.4 (6.6) | 3/3/3 |
| memory | 300,000 rows | record, 5 relations, 1,000 live picks | 22043.7 (22496.2) | 22952.4 (25507.0) | 5384.0 (6921.2) | 3/3/3 |

## The live recording (ms, one sample per arm): the S dispatches that wrote each log, relations declared

| engine | rows | relations | selections | before-125 | main | fixed |
|---|---|---|---|---|---|---|
| memory | 30,000 | 5 | 30 | 78.4 | 92.4 | 28.2 |
| memory | 30,000 | 5 | 100 | 198.9 | 208.4 | 60.6 |
| memory | 30,000 | 5 | 300 | 608.5 | 605.4 | 167.6 |
| memory | 30,000 | 5 | 1,000 | 2022.3 | 2227.2 | 564.9 |
| memory | 30,000 | 1 | 30 | 14.1 | 14.2 | 14.8 |
| memory | 30,000 | 1 | 100 | 43.2 | 51.7 | 45.0 |
| memory | 30,000 | 1 | 300 | 129.7 | 163.4 | 131.5 |
| memory | 30,000 | 1 | 1,000 | 444.8 | 430.5 | 422.9 |
| memory | 30,000 | 5 | 300 distinct | 1049.4 | 1158.3 | 216.1 |
| memory | 30,000 | 5 | 1,000 distinct | 3702.8 | 3589.7 | 753.0 |
| memory | 3,000 | 5 | 30 | 15.1 | 14.6 | 3.8 |
| memory | 3,000 | 5 | 300 | 122.5 | 138.8 | 32.1 |
| memory | 3,000 | 5 | 1,000 | 404.7 | 420.4 | 102.6 |
| memory | 300,000 | 5 | 30 | 1281.1 | 1339.5 | 287.2 |
| memory | 300,000 | 5 | 300 | 12418.5 | 12797.9 | 2846.2 |
| memory | 300,000 | 5 | 1,000 | 41044.6 | 46947.6 | 9411.8 |
| wasm | 30,000 | 5 | 30 | 275.4 | 271.6 | 188.4 |
| wasm | 30,000 | 5 | 100 | 523.9 | 463.8 | 253.4 |
| wasm | 30,000 | 5 | 300 | 1356.3 | 1311.0 | 645.7 |
| wasm | 300,000 | 5 | 300 | 10643.0 | 9824.2 | 5387.1 |

