# Graph layout

[contract.ts](contract.ts) holds the input limits, seed and iteration defaults. [graph.ts](graph.ts) matches edge endpoints to node keys and measures distances. [place.ts](place.ts) uses those distances to place nodes. Neither step needs a chart or a display.

[analysis.ts](analysis.ts) connects these steps to FootPrintJS. Run `graph.test.ts` and the layout suite in `../layout.test.ts` when changing them.

## Why coordinates belong to the record

A brush or a second layout needs the same coordinates a person saw. Record the seed and algorithm, read nodes and edges together and write `x` and `y` as ordinary derived columns at the layout step. Replay can rebuild the positions and each step can read its predecessors.

1. `adjacencyOf` builds an undirected graph by key. A direction the relations declare with `end` does not move a node.
2. `distancesOf` runs breadth-first search from each node for exact unweighted hop distances.
3. `place` uses seeded stochastic gradient descent on graph stress. `makeRng` supplies the randomness.

An existing node with finite coordinates keeps them during a warm start. A new node starts at the centroid of its placed neighbours or on the seeded ring when none are placed. This keeps the existing picture recognizable.

The placement method follows Zheng, Pawar and Goodman, *Graph Drawing by Stochastic Gradient Descent* (2019). Preserving positions follows the mental map principle described by Misue and colleagues (1995).
