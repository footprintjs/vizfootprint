# Search costs

After building the library, run `node bench/interaction/run.mjs 32768` from the repository root.
Try a second run with 200000 for a larger plot. Each line is one strategy on one deterministic distribution and query.

- `firstMs` includes snapshot copying, index creation and the first query.
- `medianMs` measures 50 subsequent queries against the same snapshot. The targets vary.
- The two square boxes cover 1% and 25% of the unit square. The clustered run moves 80% of the points into its central 2% by 2% area.
- Every result is checked against an explicit scan outside the timer. A mismatch stops the run. [Reference tests](../../src/interaction/search/parity.test.ts) also compare with an independent full ordering.

A zoom or replacement can make the next query cold. Use the first column for that workload. For a moving pointer over a fixed snapshot, use the second. The [browser benchmark](../../PERFORMANCE.md) also includes rendering.
