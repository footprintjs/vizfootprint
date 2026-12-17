# Search costs

After building the library, run `node bench/interaction/run.mjs 32768` from the repository root.
Try a second run with 200000 for a larger plot. Each line is one strategy on one deterministic distribution and query.

- `firstMs` includes snapshot copying, index creation and the first query.
- `secondMs` times the next query on that snapshot. `warmMs` gives the median for queries 3–51. `medianMs` retains the median for all 50 subsequent queries.
- `firstStrategy` and `secondStrategy` report the actual traversals. The targets vary.
- The two square boxes cover 1% and 25% of the unit square. The clustered run moves 80% of the points into its central 2% by 2% area.
- Every result is checked against an explicit scan outside the timer. A mismatch stops the run. [Reference tests](../../src/interaction/search/parity.test.ts) also compare with an independent full ordering.

A zoom or replacement can make the next query cold. Use `firstMs` for that workload. For a moving pointer over a fixed snapshot, check both `secondMs` and `warmMs`. The [browser benchmark](../../PERFORMANCE.md) also includes rendering.

## Nearest after a redraw

```sh
node bench/interaction/run.mjs 512 nearest
node bench/interaction/run.mjs 32768 nearest
node bench/interaction/run.mjs 200000 nearest
```

`nearest` uses unbounded queries in the central 40% of each axis. `tap` starts
on a sampled mark with a maximum distance of 0.012, equivalent to 12 units
on a 1,000-unit square. Both request one neighbor and include ties.

Automatic mode scans on the first nearest query. On a local Apple M5 Pro
with Node 24.21, one 200,000-point run took 9.0 ms for the first uniform
tap, 18.4 ms for the second while building the grid, then 0.006 ms at
the median. Clustered taps took 8.5 ms, 20.0 ms while starting the tree,
then 0.165 ms at the median. These are search timings on one machine.
Repeat the comparison with your own redraw rate and distribution before
pinning a strategy. A tree can split more branches as a pointer moves.
