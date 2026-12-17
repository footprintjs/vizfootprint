# Searching a snapshot of points

Use `createPointIndex` from `vizfootprint/interaction`. The [public entry](../pointIndex.ts)
copies the projected coordinates and validates the query. Reuse that index while the
picture stays fixed. Rebuild it after a filter, zoom, resize or projection change.

[Selection](choose.ts) chooses which candidates to examine. The same inclusive box
and [Euclidean distance](nearest.ts) tests run in all modes. The original array
position breaks ties in output order. A tie at the kth distance returns every
matching position, even if that means returning the whole set.

## Automatic selection

If the first query on a new snapshot is `nearest`, automatic mode scans once.
This avoids building a grid or tree for a single tap after a redraw. The next
query can pay the cost of building an index. A region first uses the table
immediately, so a later nearest search can reuse its index. An explicit
`scan`, `grid` or `kd-tree` strategy applies from the first query.

| Query | Choice | Reason |
| --- | --- | --- |
| Fewer than 512 points | Scan | Avoid building an index over a short array. |
| Envelope covers at least 1/8 of the data extent, and a box or k ≥ 1/8 of all points | Scan | A broad result already needs many positions. A scan gives source order for free on boxes. |
| Broad or unbounded nearest query with smaller k | [KD-tree](kdTree.ts) | After k hits, the current kth distance can rule out whole subtrees. |
| Narrow region on clustered data with at least 16 of 128 sampled marks inside | Scan | Avoid sorting a large share of the original positions. The sample decides only how to search. |
| Narrow envelope on clustered data | KD-tree | A fixed grid can put almost every point in the same cell. |
| Other narrow envelopes | [Sparse grid](grid.ts) | Visit the cells that overlap the query. |

Coverage measures the fraction of the data extent overlapped along each axis,
multiplied together. An axis with zero span contributes one when covered and zero
otherwise. Radius and lasso searches refine a box in the public entry.

The thresholds are heuristics for repeated queries. Run the [comparison](https://github.com/footprintjs/vizfootprint/blob/v10.1.0/bench/interaction/README.md)
on your data size to compare cold and repeated queries. The density check divides
the extent into 8 × 8 cells. At 512 points that averages eight per cell.
Fewer than half the cells occupied, or more than 1/8 of all points in a single
cell, favors the tree. Both grid cells and tree leaves target 16 points to keep
small groups cheap to scan.

## Limits

- The first query that needs a structure builds it synchronously. Grid construction
  takes O(n) time. The tree keeps one packed array of positions and splits a
  branch only when a search reaches it. Splitting m points usually takes O(m)
  work, with a bounded partition budget and an O(m log m) sort fallback.
  Moving into a new region can cost more than revisiting an earlier one.
  Both indexes can be retained for the same snapshot. For a single query on
  many points, consider `strategy: 'scan'`.
- A large tie or a wide region can still require a full traversal. Returning m hits
  can cost O(m log m) to order them. A completely coincident group stays in one leaf.
- Distances use `Math.hypot` in the supplied coordinate system. The [radius envelope](bounds.ts)
  includes a rounding margin for candidates only. The final comparison uses the
  requested distance exactly.
- This search compares centers. It cannot establish whether a mark is covered or
  which shape receives a click. Keep the renderer’s reachability checks for pointing.
