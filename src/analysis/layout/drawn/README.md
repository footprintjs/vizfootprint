# A layout for a drawing

A chart that finds the places itself asks here. The sizes of the nodes and the edges go in. A map in pixels comes out, or one sentence that says why there is none. No React, and no other state.

```ts
drawnMap('layered', { nodes: [{ width: 168, height: 62 }, { width: 168, height: 62 }], edges: [{ source: 0, target: 1 }], directed: true });
// { width, height, places: [{ x, y }, { x, y }] }
drawnMap('spring', network);
// { rejected: 'there is no layout "spring"; the layouts are stress, layered, grid' }
```

| file | one job |
|---|---|
| [map.ts](map.ts) | `mapOf`: run one layout, move the map to 0, 0, measure it, or say why not |
| [named.ts](named.ts) | `layoutOf`: a name or a layout of the host's own to a layout. `drawnMap`: both in one call |
| [stressInPixels.ts](stressInPixels.ts) | `stress`, with a length for its steps |

- **A map is drawn one to one.** `x` and `y` are the middle of a node, with y growing downward, and the map holds every node whole. It goes into [`networkPicture`](../../../network/picture/README.md) as it is.
- **Fewer than two nodes need no layout.** None is asked: no node is an empty map, and one node is always drawn. A node with a side that is not above 0, or is above `MAP_SIDE_LIMIT`, is refused before any layout is asked.
- **`stress` counts steps, so a step gets a length.** One length for the whole map keeps the distances true to each other. It is the longest side of a node and a gap, and more where two nodes would meet. It stops at ten times that, because two nodes in nearly one place would push all others out of sight, and earlier where the map would pass `MAP_SIDE_LIMIT`. Nodes may lie over each other then, and `networkPicture` counts them.
- **Nothing a layout does is thrown.** It stops, answers too few places, or a place that is no number: [`placesOf`](../slot.ts) judges the answer, and its sentence comes back as `rejected`. So does a map with a side above `MAP_SIDE_LIMIT`.
- **`mapOf` carries no layout.** `named.ts` is the only file here that holds all three, so a chart that is handed a layout need not load the others.

These places are not in the record. A position that a replay must promise belongs to [the layout act](../README.md#why-coordinates-belong-to-the-record).

Run `npx vitest run src/analysis/layout` when you change this folder.
