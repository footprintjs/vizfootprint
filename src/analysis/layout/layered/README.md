# The steps of `layered`

A map that reads from top to bottom, in the way Sugiyama and colleagues described (1981). [`../layered.ts`](../layered.ts) runs the steps in this order. Each is one module that knows nothing of the others, and none of them calls itself, so a line of 20,000 nodes is no trouble.

1. **[downward.ts](downward.ts)** turns the circles around. `dough > bread > crumbs > dough` cannot all go down, so the last edge is read the other way round. The walk starts at the nodes nothing points at, then takes the rest in row order.
2. **[ranks.ts](ranks.ts)** gives each node its layer: one below the lowest node that points at it. A node nothing points at then moves down to stand right above its nearest target.
3. **[pieces.ts](pieces.ts)** finds the parts of the network that no edge joins. The next three steps run on one piece at a time.
4. **[lanes.ts](lanes.ts)** gives an edge that passes a layer a stand-in there, 40 wide, so its line has room.
5. **[order.ts](order.ts)** sweeps the layers 24 times, down and up in turn. Each spot moves to the average place of the spots it is tied to. The order with the fewest crossings is kept, as [crossings.ts](crossings.ts) counts them.
6. **[spread.ts](spread.ts)** pulls each spot towards the average x of its ties 24 times, and never closer to the spot beside it than the gap of 48.
7. **[block.ts](block.ts)** puts the layers under each other, 80 apart, each as tall as its tallest node.
8. **[rows.ts](rows.ts)** sets the pieces in rows, like words on a page, so a hundred nodes with no edges make a block and not a line.

## What holds for every network

`../layered.test.ts` checks these on 400 generated networks with circles, loops, repeated edges, lone nodes, several pieces and nodes of any size.

- No two nodes overlap, and no two pieces do.
- An edge that closes no circle goes down. No edge runs along a layer.
- The same rows give the same bytes. The edge rows in another order give a legal map too, and it may be another one.
- Only plus, minus, times, divide and `Math.sqrt` make the numbers, so every machine records the same ones.

**The numbers are part of what people saved.** A replay lays the network out again, so a change of a step or of a number on this page moves every saved map. [`../recorded.fixture.ts`](../recorded.fixture.ts) holds three maps to the last digit. Give a changed rule an option or a name of its own.

An edge that was turned around is drawn upward, between the nodes it joins. The columns hold positions only, so which edges were turned is not recorded.

## The ceiling

A step is one node, or one layer an edge goes down. Above `LAYERED_STEP_CAP` the layout refuses before it starts. The number comes from [`bench/layout/layered-table.md`](https://github.com/footprintjs/vizfootprint/blob/v11.1.0/bench/layout/layered-table.md).
