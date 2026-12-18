# Searching a snapshot of points

Use `createPointIndex` from `vizfootprint/interaction`. The [public entry](../pointIndex.ts)
copies and checks the projected coordinates. Reuse one index while the picture stays
fixed. Replace it when the visible points, projection or scales change.

## Automatic selection

[One rule](choose.ts) applies to nearest, box, radius and lasso queries.

- Below 512 points, scan in source order.
- At 512 or more, [build](pack.ts) a static k-d tree. Each median split uses
  the longer axis. Source positions and node boxes live in two typed arrays.
  [Search](kdTree.ts) reads them without partitioning any points.

This is a size heuristic. Neither the first tap nor the distribution of points
changes the method for a snapshot. `index.lastStrategy` reports it immediately.
[Prepared indexes](../../execution/points/README.md) follow the same rule.

## Choosing a strategy

`createPointIndex(points, { strategy: 'scan' })` avoids building a tree for a
single lookup or a broad region. Pin `'grid'` to try [cells](grid.ts) with
regularly spaced data, or `'kd-tree'` to use the tree at any size. The direct
factory builds the chosen structure synchronously. Include that cost when you
[compare strategies](https://github.com/footprintjs/vizfootprint/blob/v11.0.0-beta.0/bench/interaction/README.md)
at your redraw rate.

## Result guarantees

- The same inclusive box and [Euclidean distance](nearest.ts) tests run in every
  mode. The original array position breaks distance ties in output order. A tie
  at the kth distance returns every matching position. Regions return source order.
- A broad region or a large tie can visit every point. Ordering m hits can cost
  O(m log m). Coincident points stay together when a tree node has zero extent.
- The [radius envelope](bounds.ts) includes a rounding margin for candidates only.
  The final comparison uses the requested distance exactly.
- Queries compare centers. To determine which mark receives a click, check the
  renderer’s visible shapes, clipping and paint order.
