# Search costs

Build the library, then run this from the repository root to reproduce
[the recorded cases](results/2026-12-17.jsonl). Each line gives one
strategy on one deterministic distribution and query.

```sh
for n in 511 512 32768 200000
do
  node bench/interaction/run.mjs "$n"
done
```

- `firstMs` includes snapshot copying, index creation and the first query.
  `secondMs` includes any deferred build. `warmMs` is the median for queries
  3–51 and `medianMs` is the median for all 50 subsequent queries.
- `visits` counts queries by strategy. `totalMs` sums all 51 timed operations.
  `firstStrategy` and `secondStrategy` show the initial traversals.
- The clustered run places 80% of the points in the central 2% by 2% area.
  `nearest` probes the central 40% of each axis without a distance limit.
  A `tap` starts on a sampled mark with a 0.012 radius. Both request one
  neighbor and include ties. Append `nearest` to the command to run just these two.
- The boxes cover 1% and 25% of the unit square. The radius uses 0.05 units.
  The lasso draws a right triangle with two sides of 0.1 units.
- Every result is checked against an explicit scan outside the timer.
  A mismatch stops the run. [Reference tests](../../src/interaction/search/parity.test.ts)
  also compare with an independent full ordering.

## First gesture and repeated searches

Automatic search scans below 512 points and expands k-d tree branches on demand from
512 onwards. A broad envelope can scan in source order. [The strategy](../../src/interaction/search/README.md) is
fixed for a snapshot before any gesture. The grid remains an explicit option.

Run `node bench/interaction/mixed.mjs` for a second workload. Three quarters
of 200,000 points lie in a square of side 0.02. Open with two sparse or
two dense taps, then issue the same 300 nearest, 20-nearest or small-box
queries in the cluster. Each of five passes includes the snapshot and build.
The explicit scan checks every answer outside the timer. See the
[performance guide](../../PERFORMANCE.md) for the measured tradeoffs.

## Cold and repeated area queries

Run `node bench/interaction/regions.mjs` on a clean build. Each of five rotating
passes measures a fresh index for every query, followed by seven repetitions on
that same snapshot. Cold time adds creation and the first query within each pass.
Repeated time takes the median of all 35 subsequent queries. Results must match
an independent pinned scan in exact order, including the two coincident positions.
The clustered case places 80% of points inside the central 2% of each axis. Three
box sizes cover 6.25%, 12.5% and 25% of the unit square around the center. A
small central box tests a crowded region. Small off-center and broad central
radius and lasso cases check the same ordering through their exact predicates.

## Recorded timings before lazy construction

[Search samples](results/2026-12-17.jsonl) and [mixed samples](results/mixed-2026-12-17.jsonl) came from `6bf18e5aeeb5146c9614daee0f500eca83f1e49e` on Node 24.21.0.
The first table gives medians in milliseconds for queries 3–51 with 200,000 points.
At this earlier revision automatic and explicit tree timings were separate runs of the same eager algorithm.
The cutoff is a stable default. A scan may still win for a large region that returns most rows.

| Points | Query | Auto | Grid | Tree | Scan |
| --- | --- | ---: | ---: | ---: | ---: |
| uniform | nearest | 0.0098 | 0.0068 | 0.0072 | 5.6099 |
| uniform | tap | 0.0063 | 0.0060 | 0.0055 | 5.4452 |
| uniform | box01 | 0.4646 | 0.4518 | 0.4542 | 4.5013 |
| uniform | box25 | 13.9565 | 13.3727 | 13.3630 | 5.5617 |
| uniform | radius | 0.5213 | 0.5075 | 0.4915 | 4.5809 |
| uniform | lasso | 0.5202 | 0.5016 | 0.5257 | 4.6806 |
| clustered | nearest | 0.0067 | 0.0063 | 0.0065 | 6.2375 |
| clustered | tap | 0.0072 | 1.6075 | 0.0077 | 7.1829 |
| clustered | box01 | 0.1081 | 0.1182 | 0.1038 | 3.7939 |
| clustered | box25 | 61.9063 | 20.0210 | 65.0060 | 5.0594 |
| clustered | radius | 0.1675 | 0.1970 | 0.1312 | 5.4126 |
| clustered | lasso | 0.1708 | 0.2220 | 0.1610 | 4.5551 |

The mixed table includes the initial build, two opening taps and 300 further queries.
Each figure is the median of five runs in milliseconds. The separate first-two column
shows how much of a fresh automatic search is spent at the start.

| Opening taps | Then | Auto, first two | Auto, total | Grid, total | Tree, total |
| --- | --- | ---: | ---: | ---: | ---: |
| sparse | nearest | 127.5 | 133.5 | 587.1 | 122.4 |
| sparse | nearest20 | 74.8 | 78.3 | 159.3 | 65.9 |
| sparse | box | 46.6 | 48.5 | 94.0 | 43.9 |
| dense | nearest | 192.0 | 197.7 | 754.1 | 192.0 |
| dense | nearest20 | 42.0 | 44.1 | 145.4 | 43.4 |
| dense | box | 44.6 | 46.6 | 101.3 | 47.0 |

The sparse opening followed by 300 one-neighbor searches took 133.5 ms with automatic selection and 587.1 ms with a forced grid. A [second complete mixed run](results/repeat-2026-12-17.jsonl) measured 46.2 and 145.4 ms respectively. The tables use the first run throughout. The timing variation includes the cost of a fresh build. Compare strategies on the same host and workload.
