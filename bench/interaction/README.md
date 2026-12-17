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

Automatic mode scans on the first nearest query. After that it uses a grid for
small neighborhoods on evenly spread data, including unbounded nearest.
It keeps the tree available for dense clusters and scans for broad requests
that need many points. A forced strategy can pay its build cost on query one.
An automatic choice can pay on query two. Always compare both.

[Recorded nearest and tap results](results/2026-12-17.jsonl) include automatic
placement and all three explicit strategies for the sizes above. These are
search timings only. Repeat them with the redraw rate and distribution you
expect. The density check does not know where a future tap will land.

## Repeated searches at 200,000 points

Median time in milliseconds for queries 3 through 51. The build and first lookup are excluded here and recorded in the linked file. Each row used the same targets for every strategy.

| Points | Query | Auto | Grid | Tree | Scan |
| --- | --- | ---: | ---: | ---: | ---: |
| uniform | nearest | 0.0078 | 0.0052 | 0.1425 | 4.8048 |
| uniform | tap | 0.0053 | 0.0048 | 0.2499 | 5.1898 |
| clustered | nearest | 0.0237 | 0.0052 | 0.0153 | 5.2519 |
| clustered | tap | 0.2396 | 0.9175 | 0.2756 | 4.8822 |

The grid won for well-spread targets. Taps on the dense cluster favored the tree. For the same cloud, nearest queries aimed across its much broader middle region favored the grid. Auto uses the overall density and cannot predict where the user will tap.
