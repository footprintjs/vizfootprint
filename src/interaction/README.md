# Selecting nearby marks

[Try the interactive comparison](https://footprintjs.github.io/vizfootprint/neighbors/) · [Run a four-point example](../../examples/nearby.mjs) · [How automatic search works](search/README.md)

Use `vizfootprint/interaction` for a picture whose marks have projected centers.
It has no dependency on a renderer or agent. The result is an array of positions in
the input. Map those positions to your own authorized row IDs.

```ts
const { createPointIndex } = await import('vizfootprint/interaction');
const marks = [{ x: 12, y: 5 }, { x: 18, y: 5 }, { x: 24, y: 5 }];
const index = createPointIndex(marks); // default strategy is 'auto'
index.nearest(marks[1]!, { k: 1, exclude: 1 }); // [0, 2] tied
index.box({ left: 12, top: 5, right: 18, bottom: 8 }); // [0, 1]
index.radius({ x: 18, y: 5 }, 6); // [0, 1, 2]
index.lasso(marks); // [0, 1, 2] all three lie on the edge
```

- Keep one index per committed picture. Rebuild when zoom, filtering, dimensions
  or projection move or remove marks. Use one coordinate system throughout.
  For geography, project first. Pixel distance and geographic distance differ.
- `nearest` defaults to one neighbor and unbounded distance. Pass `k` from 1 to
  256, a nonnegative `maxDistance`, or an input index to `exclude`. Ties at the
  last distance all count, so the result can be larger than `k`. Distance sorts
  first and input order breaks ties. An empty result means nothing qualified.
- Regions include their edges and return input order. A box can be drawn in
  either direction. A lasso closes automatically and uses even-odd fill on
  3–512 vertices. A self-crossing loop can leave a hole. A collapsed loop
  can still select a point on its edge. Coordinates must be finite and within
  ±1 billion. The map filter has its own geographic validation.
- Automatic search scans fewer than 512 points. At 512 or more, the direct
  index builds k-d tree branches as needed. Broad area searches can scan
  in source order. Read `index.lastStrategy` for the snapshot strategy. Pin `'scan'`, `'grid'` or `'kd-tree'`
  with the `strategy` option. For one lookup, try a scan to skip index
  construction. For expensive builds, [prepare the index](../execution/points/README.md)
  with an executor.

## A network as data

**Experimental.** `networkOf` reads a node table and an edge table as one [network](../network/README.md). `networkPicture` makes the [lines, the hit test and the key steps](../network/picture/README.md) for it. [Draw your own network](../../ui/src/binding/network/README.md) puts them to use.

## Use the same gestures with another index

[Bind a chart to a session](../../ui/src/charts/nearby/README.md) for keyboard,
pointer and programmatic picks. A custom `PointIndexFactory` takes projected
centers and options and returns `PointQueries`. Only `nearest`, `box`,
`radius` and `lasso` are required. The `size` and `lastStrategy` diagnostics
belong to the built-in implementation. Never return a row object. Return
the original zero-based positions, in the order above, with no duplicates.

## Pick the painted shape

A pointer can land far from the center of a long bar. For a custom layer, supply
the visible geometry in plot units. The result includes every overlapping shape
in input order, including its boundary.

```ts
const { createGeometryIndex } = await import('vizfootprint/interaction');
const index = createGeometryIndex([
  { kind: 'box', left: 5, right: 25, top: -10, bottom: 180 },
  { kind: 'segment', from: { x: 10, y: 2 }, to: { x: 70, y: 2 }, radius: 1 },
  { kind: 'area', rings: [[{ x: 40, y: 6 }, { x: 90, y: 6 }, { x: 40, y: 90 }]] },
], { clip: { left: 0, right: 100, top: 0, bottom: 200 } });
index.hit({ x: 12, y: 2 });  // [0, 1]
index.hit({ x: 12, y: -1 }); // [] outside the clip
```

Use one segment per drawn connection and leave gaps out. A stroke has round
caps and a radius of half its width, defaulting to zero. Each area ring closes
automatically. Even-odd fill handles holes and islands. Ring edges still count.
For a custom layer where a shared border must hit both neighbors, use this
geometry index. For renderer hit testing, `ringsHold` follows the fill's ray
crossings instead. Opposite sides of a shared edge can give different results.
A candle might have separate shapes for its body and wick. Map both positions
to the same authorized ID and combine duplicates in the host. Rebuild the
index when a picture changes. Keep exact agent targets on the ID lookup path.

The default `tree` strategy bulk-loads an R-tree to narrow the candidates.
Use `{ strategy: 'scan' }` for a direct comparison. The final geometry tests are
the same. Coordinates and radii use the point index's limits.

## Look up ordered observations

```ts
const { createTimeIndex } = await import('vizfootprint/interaction');
const times = createTimeIndex([0, 10_000, 10_000, 20_000]);
times.nearest(15_000);        // [1, 2, 3]
times.nearest(15_000, 4_999); // [] beyond the allowed distance
times.range(20_000, 10_000);  // [1, 2, 3]
```

Supply ascending integer epoch milliseconds in the JavaScript Date range.
Binary search preserves duplicates and every nearest tie. Distance limits are
in milliseconds. Range queries include both endpoints in either direction.
Both operations return positions in the original array.

## Connect a chart

Import the factory only in a panel that needs it. Both `VizScatter` and `VizLine`
accept the following option. Supply stable row IDs with your data.

```tsx
import { createPointIndex } from 'vizfootprint/interaction';
import { VizScatter, type NearbyPick } from 'vizfootprint/ui/scatter';

function Locations({ inspect }: { inspect: (pick: NearbyPick) => void }) {
  return <VizScatter width={420} height={240} data={[
    { id: 'A', x: 1, y: 2, rowIds: ['west'] },
    { id: 'B', x: 2, y: 3, rowIds: ['east'] },
  ]} nearby={{ createIndex: createPointIndex, k: 3, maxDistance: 24, onPick: inspect }} />;
}
```

The default chart radius is 12 SVG units and the default count is one.
Press a scatter dot or a nearby blank position. A line requires a drawn dot
and gives series selection priority. Drags keep the normal brush. Supply
`bind` to connect the current mark-ID command to a keyboard action. The command
returns false for a stale or ambiguous anchor and is retired on replacement.
Use the scatter datum’s ID or the exact ID from a previous pick’s `markIds`.
For a line, the current dot also exposes this ID as `data-vzf-nearby`.
Treat these IDs as opaque. Changing modes during a press cancels the gesture.

`onPick` receives mark IDs and, only when all contributors are known, distinct
row IDs. A chart can aggregate several rows into one dot. The host decides
whether to preview the matches or commit a selection. A nearby mark cannot
substitute for an exact agent target. A filtered or hidden target stays unavailable.

## Hit testing rectangles

`createBoundsCandidates(entries)` accepts a fixed array of objects carrying a
`bounds` box with left, top, right and bottom coordinates. Ask the returned
function for the candidates at a point. An undefined function means the boxes
overlap too much or the extent is degenerate. Use the original list then.
Candidates are in input order. Test the exact shape and resolve overlap in your
renderer. Build a new lookup when geometry changes.

The [cell grid](search/cells.ts) is shared by these boxes and point queries
that explicitly request `'grid'`. A nearest grid search visits cells outward until even the boundary ties fit within the
searched square. The lasso includes points on its boundary.
