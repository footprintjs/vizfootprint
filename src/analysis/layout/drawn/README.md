# A layout for a drawing

A chart that finds the places itself asks here. The sizes of the nodes and the edges go in. A map in pixels comes out, or one sentence that says why there is none. No React, and no other state.

```ts
networkMap(layered, { nodes: [{ width: 168, height: 62 }, { width: 168, height: 62 }], edges: [{ source: 0, target: 1 }], directed: true });
// { width, height, places: [{ x, y }, { x, y }] }
networkMap('layered', network);
// { rejected: 'a layout is an object with a "name" and a function "place", such as layered, grid or stress from "vizfootprint/analysis"' }
```

| file | one job |
|---|---|
| [map.ts](map.ts) | `networkMap`: run one layout, move the map to 0, 0, measure it, or say why not |
| [stressInPixels.ts](stressInPixels.ts) | `stress`, with a length for its steps. `vizfootprint/analysis` exports this one as `stress` |

- **A map is drawn one to one.** `x` and `y` are the middle of a node, with y growing downward, and the map holds every node whole. It goes into [`networkPicture`](../../../network/picture/README.md) as it is.
- **Fewer than two nodes need no layout.** None is asked: no node is an empty map, and one node is always drawn. A node with a side that is not above 0, or is above `MAP_SIDE_LIMIT`, is refused before any layout is asked.
- **`stress` counts steps, so a step gets a length.** One length for the whole map keeps the distances true to each other. It is the longest side of a node and a gap, and more where two nodes would meet. It stops at ten times that, because two nodes in nearly one place would push all others out of sight, and earlier where the map would pass `MAP_SIDE_LIMIT`. Nodes may lie over each other then, and `networkPicture` counts them.
- **Nothing a layout does is thrown.** It stops, answers too few places, or a place that is no number: [`placesOf`](../slot.ts) judges the answer, and its sentence comes back as `rejected`. So does a map with a side above `MAP_SIDE_LIMIT`.
- **`networkMap` takes the layout itself and never a name.** So a page carries only the layouts it imports: `import { layered } from 'vizfootprint/analysis'`. A record names one, because a record is JSON, and there [the layout act](../README.md) carries them all.

These places are not in the record. A position that a replay must promise belongs to [the layout act](../README.md#why-coordinates-belong-to-the-record).

Run `npx vitest run src/analysis/layout` when you change this folder.
