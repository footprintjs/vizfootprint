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

Automatic search scans below 512 points and uses a static k-d tree from
512 onwards. [The strategy](../../src/interaction/search/README.md) is
fixed for a snapshot before any gesture. The grid remains an explicit option.

Run `node bench/interaction/mixed.mjs` for a second workload. Three quarters
of 200,000 points lie in a square of side 0.02. Open with two sparse or
two dense taps, then issue the same 300 nearest, 20-nearest or small-box
queries in the cluster. Each of five passes includes the snapshot and build.
The explicit scan checks every answer outside the timer. See the
[performance guide](../../PERFORMANCE.md) for the measured tradeoffs.
