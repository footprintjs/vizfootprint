# The picture of a network

[`networkPicture`](picture.ts) takes a network and a place and a shape for each node. It answers everything a drawing, a pointer and a key press need, as plain data. It knows no renderer, no color and no session, so any drawing can use it. `vizfootprint/interaction` exports it, and it is **Experimental**.

```ts
import { networkPicture } from 'vizfootprint/interaction';

const network = {
  directed: true,
  nodes: [{ key: 'flour', row: 0 }, { key: 'bread', row: 1 }],
  edges: [{ row: 0, source: 0, target: 1 }], // positions in `nodes`
};
const picture = networkPicture(network, [{ x: 0, y: 0, r: 10 }, { x: 100, y: 0, r: 10 }]);
picture.edges[0].path;                   // 'M10,0L90,0'
picture.markAt({ x: 50, y: 4 }, 6);      // { edge: 0 }
picture.next({ node: 0 }, 'ArrowRight'); // { edge: 0, from: 'source' }
picture.counts.edgesBehindNodes;         // 'not checked'
```

Places are in pixels and y grows downward. A place is the middle of a circle (`r`) or of a box (`width`, `height`), and each node may have its own. A node with no place is `null` or `undefined` in the list, or has a coordinate that is not a finite number. A size below 0, and a node that ends less than 500 px inside the limit of a plot (1 billion px from 0), are refused with the node's number. Every place that is accepted can be drawn and pressed. Keep the answer until places, sizes or edges change. The same input gives the same picture, and hover and selection are not part of it.

| Module | Its one job |
| --- | --- |
| [picture](picture.ts) | puts the parts together and counts |
| [shape](shape.ts) | a circle or box: what it holds, where a line meets it, what lies over it |
| [line](line.ts) | one line or loop, its path data, its middle and its arrowhead |
| [bundle](bundle.ts) | how edges between the same two nodes part, and the sides that are theirs |
| [around](around.ts) | which nodes a line meets, and the way that meets none |
| [routes](routes.ts) | one route per edge, from the three above |
| [hit](hit.ts) | what is under a point |
| [keys](keys.ts) | where a key goes |
| [types](types.ts) | the input and the answer |

This folder imports the hit tests of [`../../interaction`](../../interaction/README.md) file by file, not through its public entry. That entry can then export this folder without a circle. `../../interaction` itself never imports from here.

## How lines run

1. **A line stops at the border.** A straight line aims at the other node's middle. A bowed one aims, at both ends, at the stop that pulls it aside, so it always leaves and arrives from outside and its arrowhead shows. That stop stands beside the middle of the gap between the two borders, so a large node does not swallow it. A line starts where its way leaves the circle or box, and never runs inside its own two nodes. When less than 2 px would show on the straight way, or when an end of it lies inside the other node, no edge between the two is drawn, and each one is counted.
2. **Edges between the same two nodes part, and are drawn all or none.** Their bows are 22 px apart. They are closer when there are many, so that the outermost two bows are less than 132 px apart, and when a bow would run into one of its own two nodes. Half way, a line passes at least its bow from the straight way and less than twice its bow: the larger the nodes, the farther. So the outermost two lines are always less than 264 px apart. When edges point both ways, each has its own right-hand side, so the side tells the direction (rule 5 has the one exception). When all point one way they part evenly to both sides, and one of an odd number runs straight.
3. **No direction, no difference.** In an undirected network it does not matter which end a row names first. Every line runs from the node that comes first in `nodes`.
4. **An edge to itself is a loop** at the top right corner. The next one reaches 8 px farther out, or less when there are many.
5. **Going around is a switch, `{ around: true }`.** A line that is clear stays where it was, whatever happens to the others. A line that would run behind another node, or closer than 4 px to one, moves to the nearest clear way, with a bow of up to 220 px. The ways it tries are as far apart as the bows of rule 2. A bundle that has to stand closer tries its own places first, and beyond them the places it would have had. The one it takes may be farther out than the spread of that rule. When no way is clear it takes the one behind the fewest nodes, and is counted. In a bundle that points both ways a line looks on its own right-hand side first. Where it would stay behind a node there, it crosses to a free way on the other side that is behind none, the line behind the most nodes first. Only its arrowhead tells the direction then. Loops do not move. The search goes along the line in twelve pieces and reads only the nodes close to one of them. Nodes of about one size are searched together, so a few large ones do not slow down the search among the small ones.

An arrowhead is three points, the tip first. It is not an SVG marker, so two charts on one page cannot share an id and a canvas can draw it.

## What is under a point

`markAt(point, reach)` answers a node, an edge or nothing. A node wins over a line, and the node drawn last wins over the ones below it. A node is found by its own shape, so the corner of a circle's box is not the circle. `reach` is for lines only. The nearest line within reach wins, and a tie goes to the one drawn last. Where two lines cross at the middle of both, only the last one is found there. A point that is not finite, or past the limit of a plot, has nothing under it, and a longer reach counts as that limit. The search indexes are built at the first question.

## Where a key goes

`next(mark, key)` takes the name a keyboard event gives. It answers `undefined` when the key leads nowhere, and the same mark at the end of a list.

| On | Key | Goes to |
| --- | --- | --- |
| a node | Right | the first edge that goes out |
| a node | Left | the first edge that comes in |
| a node | Up, Down | the node before or after it, read from the top and from the left |
| an edge | Right | the node it goes to |
| an edge | Left | the node it comes from |
| an edge | Up, Down | the edge beside it: those going out of the node you came from, or those coming in |
| an edge | Escape | the node you came from |
| anything | Home, End | the first or last node |

Without a direction an edge counts as going from the node that comes first in `nodes`, as its line does: this is the order of the table, not a claim about a direction. A mark from a press has no `from` and counts as reached from the node its line starts at. Before the first mark, or on a mark that is no longer drawn, an arrow key goes to the first node. Only what is drawn is ever reached.

## What is counted

Edges drawn, `edgesWithoutPlace` and `edgesWithoutRoom` add up to the edges of the network. `nodesOverlapping` counts nodes that lie over or under another one. Nodes that only touch do not count. `edgesBehindNodes` is `'not checked'` when going around was not asked for, never 0. When it is a number, loops are counted too. A curve is looked at as the twelve straight pieces in `points`, so a line that only grazes a node may be counted wrongly.

`edgeCount`, `edgesIn` and `edgesOut` on a node count the edges of the network, drawn or not. An edge to itself is one edge, one in and one out. Without a direction there is no `edgesIn` and no `edgesOut`.

[What a picture costs](https://github.com/footprintjs/vizfootprint/blob/v11.10.0/bench/network-picture/README.md) · Run `npx vitest run src/network/picture`.
