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
- Set `{ strategy: 'scan' }`, `'grid'` or `'kd-tree'` on creation to pin the
  lookup method. Read `index.lastStrategy` after a query to inspect the choice.
  A scan often wins for one lookup. For large repeated queries, reuse the
  snapshot. Building the index is synchronous. Time cold and warm queries
  separately, and use a worker for expensive batches.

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
