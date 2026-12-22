# Network

[ties.ts](ties.ts) reads the rows of an edge table as the ties of a network. The session's walks ([`../session/neighbourhood.ts`](../session/neighbourhood.ts)) use it. [network.ts](network.ts) reads a node table and an edge table together, for the layouts `layered` and `grid`. The layout `stress` and the network chart still read edge rows on their own: `stress` matches keys as text, and the positions it has recorded rest on that ([`../analysis/layout/graph.ts`](../analysis/layout/graph.ts)). `ties.ts` and `network.ts` import the data readers file by file and nothing else, and [picture/](picture/README.md) imports the types of `network.ts` and the hit tests of `../interaction`. So opening `vizfootprint/interaction` loads no data engine. `vizfootprint/interaction` exports `networkOf` and `networkPicture` with their types. They are **Experimental**.

```ts
import { oneNodePerDate, sameKey, tiesOf } from './ties.js';

tiesOf([{ from: 'flour', to: 'bread' }, { from: 'salt' }], ['from', 'to']); // [['flour', 'bread']]
sameKey(1, '1');                                                           // false

const day = () => new Date('2026-03-01');
const { rows, nodeOf } = oneNodePerDate([{ from: day(), to: 'a' }, { from: day(), to: 'b' }], ['from', 'to']);
rows[0].from === rows[1].from;                                             // true
nodeOf('2026-03-01') === rows[0].from;                                     // true
```

[picture/](picture/README.md) draws up a network, with a place for each node, as plain data: lines, arrowheads, what is under a point and where a key goes.

Three rules.

1. **Two keys are the same node when they have the same type and the same value.** `1` and `"1"` are two nodes. This is the rule a `Map` key follows, so `NaN` is itself and `0` is `-0`.
2. **An end with no value names no node.** A row that misses either end is not a tie. Only `null` and `undefined` are missing. `0`, `''` and `false` are ordinary keys.
3. **A date is one node by its moment.** Every row holds its own `Date` object, so `oneNodePerDate` hands on one object per moment. This is the rule a selection finds `Date` cells by ([A `Date` cell is a moment](../data/README.md#a-date-cell-is-a-moment)).
   - A node may be asked for with a `Date` or with ISO text. The end with the very same text answers first, then the `Date` end of that moment, and then the first text end that names the moment, because DuckDB hands its dates back as text.
   - Text ends stay text. `2026-03-01` and `2026-03-01T00:00:00.000Z` in one column are two nodes.
   - An invalid `Date` names no node. A `Date` that is not a plain one, such as an instance of a subclass, is handed on, and the session refuses the walk that reaches it.

A tie keeps the order its columns were named in. Name the source column first and the ties point from source to target. Which column is the source is the dashboard's to declare ([Relations, law 8](../def/README.md#relations--the-edges-between-tables)).

## A whole network, read once

`networkOf` joins the two tables into plain data, or answers one sentence that says why not. An edge holds the positions of its two nodes, so nothing after it compares keys again.

```ts
import { networkOf } from './network.js';

const items = [{ id: 'flour' }, { id: 'bread' }];
const steps = [{ from: 'flour', to: 'bread' }, { from: 'salt', to: 'bread' }];
networkOf(items, steps, { key: 'id', source: 'from', target: 'to' }, { directed: true });
// { directed: true,
//   nodes: [{ key: 'flour', row: 0 }, { key: 'bread', row: 1 }],
//   edges: [{ row: 0, source: 0, target: 1 }],
//   omitted: { nodesWithoutKey: 0, edgesWithoutEnd: 0, edgesWithoutNode: 1 } }
```

| what the rows hold | what comes back |
|---|---|
| a node with no key, an edge with an empty end, an edge to a node that is not there | left out, and counted under `omitted` |
| an edge that names node `1` as `"1"`, or a date as its text | left out and counted, and `typesDiffer` holds the sentence. The caller decides: a layout refuses |
| two node rows with one key | refused |
| a key column with both `1` and `"1"`, or a date and a text of the same moment | refused: two spellings of one key |
| a key that is an object and not a plain `Date` | refused, in the node table and at an end |
| a column that no row has | refused, with the columns there are |

Name the edge table's own key as `edgeKey` when it has one, and each edge carries its cell as `key`. The key rules above hold for that column too. An edge with an empty key cell stays, without `key`.

`row` is the row's place in the table that was handed in, counted from 0. The edge from a node to itself is an edge, and so is one that is there twice.

Run `npx vitest run src/network`.
