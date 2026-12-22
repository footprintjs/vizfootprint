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
| [onMap.ts](onMap.ts) | `placesOnMap`: the places of one map of a network with boxes, what stands beside it included |
| [stressInPixels.ts](stressInPixels.ts) | `stress`, with a length for its steps. `vizfootprint/analysis` exports this one as `stress` |

- **A map is drawn one to one.** `x` and `y` are the middle of a node, with y growing downward, and the map holds every node whole. It goes into [`networkPicture`](../../../network/picture/README.md) as it is.
- **Fewer than two nodes need no layout.** None is asked: no node is an empty map, and one node is always drawn. A node with a side that is not above 0, or is above `MAP_SIDE_LIMIT`, is refused before any layout is asked.
- **`stress` counts steps, so a step gets a length.** One length for the whole map keeps the distances true to each other. It is the longest side of a node and a gap, and more where two nodes would meet. It stops at ten times that, because two nodes in nearly one place would push all others out of sight, and earlier where the map would pass `MAP_SIDE_LIMIT`. Nodes may lie over each other then, and `networkPicture` counts them.
- **Nothing a layout does is thrown.** It stops, answers too few places, or a place that is no number: [`placesOf`](../slot.ts) judges the answer, and its sentence comes back as `rejected`. So does a map with a side above `MAP_SIDE_LIMIT`.
- **`networkMap` takes the layout itself and never a name.** So a page carries only the layouts it imports: `import { layered } from 'vizfootprint/analysis'`. A record names one, because a record is JSON, and there [the layout act](../README.md) carries them all.

**One map of a network with boxes.** `placesOnMap(map, { size, sizes, layout })` is **Experimental** and exported from `vizfootprint/analysis`. It takes the room there is and the size of each mark, and answers a map in pixels, as `networkMap` does, with a layout given the same way.

- **What stands beside goes along an edge.** At the top when its lines come from it, at the bottom when they go to it. With lines of both kinds it stands where it has more, counted by the edge rows they stand for, and at the top when they are equal. With no direction it stands at the bottom.
- **Its room is taken off first**, and the layout's map stands in the middle of the rest. The marks of an edge stand in the order of what they are joined to, from left to right, and start another row when one is full.
- **A map that needs more room gets it.** The answer's `width` and `height` are then larger than `size`, so nothing is pressed together or cut off. A drawing scales or scrolls it.
- **Every size is checked first**: one for each mark, each side above 0 and at most `MAP_SIDE_LIMIT`, and a room with sides from 0 to that limit. What is wrong comes back as one sentence, and so does a map that would grow past the limit.
- Same input, same places. The same function serves a network without boxes.

These places are not in the record. A position that a replay must promise belongs to [the layout act](../README.md#why-coordinates-belong-to-the-record).

Run `npx vitest run src/analysis/layout` when you change this folder.
