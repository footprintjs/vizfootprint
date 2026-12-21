# Searching a snapshot of points

Use `createPointIndex` from `vizfootprint/interaction`. The [public entry](../pointIndex.ts)
copies and checks the projected coordinates. Reuse one index while the picture stays
fixed. Replace it when the visible points, projection or scales change.

## Automatic selection

The [size rule](choose.ts) selects an index. The query envelope determines whether to use it.

- Below 512 points, scan in source order.
- At 512 or more, the direct index [builds](pack.ts) branches as queries
  reach them. Each median split uses the longer axis. Repeated queries reuse
  the same partition. [Prepared indexes](../../execution/points/README.md)
  build the entire tree before returning.
- A box, radius or lasso whose envelope covers at least one eighth of the
  picture's bounding area uses a [source-order scan](area.ts). Each axis
  contributes its overlapping fraction. A collapsed axis contributes one
  when covered. For a smaller region, the same shortcut applies when at least
  16 of 127 evenly spaced input positions fall inside. The estimate applies
  only to the current query. Final distance and polygon checks stay exact.

These are workload heuristics. `index.lastStrategy` reports the snapshot
choice immediately. It stays fixed across gestures, including broad scans.

## Choosing a strategy

`createPointIndex(points, { strategy: 'scan' })` avoids building a tree for a
single lookup or a broad region. Pin `'grid'` to try [cells](grid.ts) with
regularly spaced data, or `'kd-tree'` to use the tree at any size. The direct
factory builds a pinned grid or tree synchronously. Include that cost when you
[compare strategies](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.2/bench/interaction/README.md)
at your redraw rate.

## Result guarantees

- The same inclusive box and [Euclidean distance](nearest.ts) tests run in every
  mode. The original array position breaks distance ties in output order. A tie
  at the kth distance returns every matching position. Regions return source order.
- A broad region or a large tie can visit every point. Sparse regions sort their
  positions. At 128 or more hits covering at least 1/32 of the snapshot, a
  one-byte-per-point mask restores order in linear time. Coincident points stay together when a tree node has zero extent.
- The [radius envelope](bounds.ts) includes a rounding margin for candidates only.
  The final comparison uses the requested distance exactly.
- Queries compare centers. To determine which mark receives a click, check the
  renderer’s visible shapes, clipping and paint order.
