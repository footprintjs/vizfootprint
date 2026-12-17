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

## Repeated searches at 200,000 points

Median time in milliseconds for queries 3 through 51. All four strategies see the
same targets. The routes column lists the traversals used by automatic mode
over all 51 queries, including the initial scan on a fresh nearest search.

| Points | Query | Routes | Auto | Grid | Tree | Scan |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| uniform | nearest | scan + grid | 0.0060 | 0.0065 | 0.0847 | 4.1096 |
| uniform | tap | scan + grid | 0.0075 | 0.0045 | 0.1982 | 3.7204 |
| uniform | box01 | grid | 0.3815 | 0.3419 | 0.4041 | 3.0247 |
| uniform | box25 | scan | 3.7596 | 10.5605 | 10.9318 | 3.8576 |
| uniform | radius | grid | 0.4253 | 0.4092 | 0.6185 | 3.1617 |
| uniform | lasso | grid | 0.6631 | 0.5520 | 0.6944 | 3.6264 |
| clustered | nearest | scan + grid | 0.0029 | 0.0033 | 0.0139 | 7.8229 |
| clustered | tap | scan + kd-tree | 0.1798 | 0.7670 | 0.1472 | 4.3330 |
| clustered | box01 | kd-tree + scan | 0.1264 | 0.1265 | 0.0770 | 2.0813 |
| clustered | box25 | scan | 2.5439 | 11.5824 | 35.4055 | 2.6797 |
| clustered | radius | kd-tree + scan | 0.0981 | 0.1250 | 0.0805 | 1.9660 |
| clustered | lasso | kd-tree + scan | 0.1119 | 0.1008 | 0.0869 | 2.0173 |

[Automatic selection](../../src/interaction/search/README.md) defers the first
index build and keeps one index per picture. In the clustered run unbounded
nearest used a grid. Taps on the data used the tree. The early requests may
not represent later gestures. Compare the full time when the data changes often.
The [browser benchmark](../../PERFORMANCE.md) also includes rendering.
