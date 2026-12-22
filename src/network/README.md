# Network

[ties.ts](ties.ts) reads the rows of an edge table as the ties of a network. The session's walks ([`../session/neighbourhood.ts`](../session/neighbourhood.ts)) use it. The layout and the network chart still read edge rows on their own. This folder imports the data readers and nothing else, and no public entry exports it yet.

```ts
import { oneNodePerDate, sameKey, tiesOf } from './ties.js';

tiesOf([{ from: 'flour', to: 'bread' }, { from: 'salt' }], ['from', 'to']); // [['flour', 'bread']]
sameKey(1, '1');                                                           // false

const day = () => new Date('2026-03-01');
const { rows, nodeOf } = oneNodePerDate([{ from: day(), to: 'a' }, { from: day(), to: 'b' }], ['from', 'to']);
rows[0].from === rows[1].from;                                             // true
nodeOf('2026-03-01') === rows[0].from;                                     // true
```

Three rules.

1. **Two keys are the same node when they have the same type and the same value.** `1` and `"1"` are two nodes. This is the rule a `Map` key follows, so `NaN` is itself and `0` is `-0`.
2. **An end with no value names no node.** A row that misses either end is not a tie. Only `null` and `undefined` are missing. `0`, `''` and `false` are ordinary keys.
3. **A date is one node by its moment.** Every row holds its own `Date` object, so `oneNodePerDate` hands on one object per moment. This is the rule a selection finds `Date` cells by ([A `Date` cell is a moment](../data/README.md#a-date-cell-is-a-moment)).
   - A node may be asked for with a `Date` or with ISO text. The `Date` end of that moment answers. Without one, the end with the very same text does, and then the first text end that names the moment, because DuckDB hands its dates back as text.
   - Text ends stay text. `2026-03-01` and `2026-03-01T00:00:00.000Z` in one column are two nodes.
   - An invalid `Date` names no node. A `Date` that is not a plain one, such as an instance of a subclass, is handed on, and the session refuses the walk that reaches it.

A tie keeps the order its columns were named in. Name the source column first and the ties point from source to target. Which column is the source is the dashboard's to declare ([Relations, law 8](../def/README.md#relations--the-edges-between-tables)).

Run `npx vitest run src/network`.
