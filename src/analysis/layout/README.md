# Graph layout

[contract.ts](contract.ts) holds the input limits, seed and iteration defaults. [graph.ts](graph.ts) matches edge endpoints to node keys and measures distances. [place.ts](place.ts) uses those distances to place nodes. Neither step needs a chart or a display.

[analysis.ts](analysis.ts) connects these steps to FootPrintJS. Run `graph.test.ts` and the layout suite in `../layout.test.ts` when changing them.
