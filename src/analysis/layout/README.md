# Graph layout

Three layouts, one act. [The act](../../calculations/layout/analysis.ts) reads the two tables, runs one layout and writes two columns. The guide for a person who declares one is [`../README.md`](../README.md#the-layout-a-position-is-data).

| file | one job |
|---|---|
| [contract.ts](contract.ts) | the names of the layouts, the limits and defaults of `stress` |
| [slot.ts](slot.ts) | what a layout is handed and answers, and the one caller that judges the answer |
| [reading.ts](../../calculations/layout/reading.ts) | rows to plain data: one reader for `stress`, one for every other layout |
| [options.ts](options.ts), [sizes.ts](sizes.ts) | which options belong to which layout, and the box of a node |
| [stress.ts](stress.ts), [graph.ts](graph.ts), [place.ts](place.ts) | `stress`: the ties, the hop distances, the placement |
| [layered.ts](layered.ts), [layered/](layered/README.md) | `layered`: its ceiling, and its steps |
| [grid.ts](grid.ts) | `grid`: cells from two columns, or a block |
| [drawn/](drawn/README.md) | a layout for a drawing: places in pixels, or a refusal in words |

## The slot

A layout is a name and one function. It is handed plain data and answers the middle of every node as `{ x, y }`, or `null` for a node it has no place for. An edge names its two ends as positions in `nodes`: `{ source: 0, target: 2 }`. These are the shapes of [`networkOf`](../../network/README.md) and [`networkPicture`](../../network/picture/README.md), so a network goes in and its picture comes out without a translation.

```ts
/** Every node on one line, from left to right. */
const line: NetworkLayout = {
  name: 'line',
  place: ({ nodes, options }) => nodes.map((_, i) => ({ x: i * Number(options?.['step'] ?? 100), y: 0 })),
};
layoutAnalysis({ layout: line, options: { step: 160 }, table: 'items', key: 'item', edges: 'steps' });
```

A definition kept as JSON can only name a built-in, so a layout of your own is passed in code. `vizfootprint/analysis` exports the slot's types (`NetworkLayout`, `LayoutInput`, `NodeSize`, `NodePlace`) with `layered` and `grid`. For a chart that finds the places itself it also has [`stress`, whose steps have a length, and `networkMap`](drawn/README.md). They are **Experimental** and may still change.

- **y grows downward in a layout, and upward in the columns**, because the chart draws a larger y higher up. `placesOf` hands the answer on as it is, and the act turns it over once with `turnOver`. `stress` counts y upward itself, so its adapter turns its answer over first. Twice gives the exact number back, and a zero keeps its sign, so its recorded bytes never moved.
- **The answer is judged in one place.** One answer for each node, `x` and `y` as finite numbers or `null`, else the act is refused by the layout's name: `the layout "line" must answer one place per node; nodes: 4, places answered: 3`. A layout that throws, or answers a promise, is refused the same way.
- **What a layout is handed is its own.** It may sort or change it. The rows it came from do not move. Its `options` are plain data. They are copied when you declare them and again for each run, so a replay lays out by the options the act had. An option that cannot be copied, such as a function, is refused. An object of a class arrives without its methods.
- **Two readers.** `stress` matches keys as text (`tiesByText` in `graph.ts`). Every other layout reads through `networkOf` ([`../../network`](../../network/README.md)).

Run `npx vitest run src/analysis/layout src/calculations/layout` when you change this folder. That runs `src/analysis/layout.test.ts` too.

## Why coordinates belong to the record

A brush or a second layout needs the same coordinates a person saw. Record the seed and algorithm, read nodes and edges together and write `x` and `y` as ordinary derived columns at the layout step. Replay can rebuild the positions and each step can read its predecessors.

## How `stress` works

1. `adjacencyOf` builds an undirected graph by key. A direction the relations declare with `end` names the two edge columns and does not move a node.
2. `distancesOf` runs breadth-first search from each node for exact unweighted hop distances.
3. `place` uses seeded stochastic gradient descent on graph stress. `makeRng` supplies the randomness.

An existing node with finite coordinates keeps them during a warm start. A new node starts at the centroid of its placed neighbours or on the seeded ring when none are placed. This keeps the existing picture recognizable.

The placement method follows Zheng, Pawar and Goodman, *Graph Drawing by Stochastic Gradient Descent* (2019). Preserving positions follows the mental map principle described by Misue and colleagues (1995).
