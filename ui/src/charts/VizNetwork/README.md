# Network charts

Layout computes node positions, radii and walk descriptions. The chart publishes the projected nodes and handles keyboard and pointer input.

[chart](chart.tsx) · [layout](layout.tsx) · [walked nodes](walkedNodes.ts) · [types](types.ts)

## Two tables on one frame

Compute one pair of linear scales over both node positions and edge endpoints. The host can record positions with `layout` and copy them to the edge rows with `bringOver`. Keeping the layout in the record lets playback redraw the same links. The renderer wrapper owns any limit on what it can display.

Use `selection` for nodes and `edgeSelection` for edges. When a host omits the edge selection, use the endpoint rule. Dim rows excluded by other views while keeping the marks available.

## Keys that are not text

`NetworkNode.id` is the text a node is drawn and tied by. When the key in the data is a number, `true`/`false` or a `Date`, give it as `cell` beside the id: `{ id: '7', cell: 7, x, y }`. A press and a walk send `cell`, so the recorded act finds the node's rows. Without `cell` they send `id`. `networkRenderer` fills it in from the rows. If the edges table spells the same key another way (`"7"` there, `7` on the nodes), the renderer asks the walk in the edges' spelling (`NetworkWalk.keyOf`). When no edge row on screen names the node, it uses the kind of key the other edge rows have. A date needs no such care on the network itself: the session finds it in any spelling, and `walkedNodes` finds its node again in the answer, also in one read back from a saved record. A linked view of the nodes table compares the recorded ids with its own column. So hold a date the same way in both tables: as a `Date`, or as the same text.

## Walks and hover

Alt or Option on a node asks the session for a walk on the edge layer. The host chooses a one-hop or two-hop neighbourhood, a component, a path, or everything `upstream` or `downstream` of the node. The last two need a dashboard whose relations declare a direction ([law 8](../../../../src/def/README.md#relations--the-edges-between-tables)). The chart draws no arrowheads. A path takes two gestures. The first records the seed neighbourhood. The second reads that seed from the live selection and asks for the path. Looking up the seed again after a seek keeps playback consistent.

Hover highlights the node, its incident edges and the opposite endpoints without recording an action. Maintain independent pointer and focus targets so moving the mouse away cannot clear an active keyboard highlight.

Run `node_modules/.bin/vitest run ui/src/charts/VizNetwork.test.tsx` from the repository root.
