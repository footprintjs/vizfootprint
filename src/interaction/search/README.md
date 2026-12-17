# Searching a snapshot of points

Use `createPointIndex` from `vizfootprint/interaction`. The [public entry](../pointIndex.ts)
copies the projected coordinates and validates the query. Reuse that index while the
picture stays fixed. Rebuild it after a filter, zoom, resize or projection change.

[Selection](choose.ts) chooses which candidates to examine. The same inclusive box
and [Euclidean distance](nearest.ts) tests run in all modes. The original array
position breaks ties in output order. A tie at the kth distance returns every
matching position, even if that means returning the whole set.

## Automatic selection

An explicit `scan`, `grid` or `kd-tree` strategy applies from the first query.
In automatic mode the policy uses these rules in order.

1. Scan fewer than 512 points. Also scan a single nearest tap on a fresh picture.
   This avoids building an index for one click after a redraw.
2. Estimate the work from a [sample](density.ts) of 128 evenly spaced input
   positions. For a region, or a request for at least one eighth of the
   points, scan when the search box contains at least 16 samples. A scan
   returns region hits in source order without sorting.
3. Reuse the existing spatial index. When a new one is needed, divide the
   extent into 8 × 8 cells. A cell holding at least 16 samples is dense.
   For unbounded nearest use the cell at the pointer. For a bounded tap
   or a region check whether any cell is dense. Choose the [k-d tree](kdTree.ts)
   for dense data and the [grid](grid.ts) otherwise.

The thresholds are heuristics. A sample can miss a regularly spaced set.
Only the cost can change. Every candidate still gets the exact predicate.
[Compare the strategies](https://github.com/footprintjs/vizfootprint/blob/v10.1.0/bench/interaction/README.md)
at the redraw rate and data size you expect.

## Limits

- The first query that needs a structure builds it synchronously. Grid construction
  takes O(n) time. The tree keeps one packed array of positions and splits a
  branch only when a search reaches it. Splitting m points usually takes O(m)
  work, with a bounded partition budget and an O(m log m) sort fallback.
  Moving into a new region can cost more than revisiting an earlier one.
  Automatic mode builds at most one spatial index per snapshot. For a single query on
  many points, consider `strategy: 'scan'`.
- A large tie or a wide region can still require a full traversal. Returning m hits
  can cost O(m log m) to order them. A completely coincident group stays in one leaf.
- Distances use `Math.hypot` in the supplied coordinate system. The [radius envelope](bounds.ts)
  includes a rounding margin for candidates only. The final comparison uses the
  requested distance exactly.
- This search compares centers. It cannot establish whether a mark is covered or
  which shape receives a click. Keep the renderer’s reachability checks for pointing.
