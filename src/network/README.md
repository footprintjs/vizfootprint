# Network

[ties.ts](ties.ts) reads the rows of an edge table as the ties of a network. The session's walks ([`../session/neighbourhood.ts`](../session/neighbourhood.ts)) use it. The layout and the network chart still read edge rows on their own. This folder imports the data readers and nothing else, and no public entry exports it yet.

```ts
import { sameKey, tiesOf } from './ties.js';

tiesOf([{ from: 'flour', to: 'bread' }, { from: 'salt' }], ['from', 'to']); // [['flour', 'bread']]
sameKey(1, '1');                                                           // false
```

Two rules.

1. **Two keys are the same node when they have the same type and the same value.** `1` and `"1"` are two nodes. This is the rule a `Map` key follows, so `NaN` is itself and `0` is `-0`.
2. **An end with no value names no node.** A row that misses either end is not a tie. Only `null` and `undefined` are missing. `0`, `''` and `false` are ordinary keys.

A tie keeps the order its columns were named in. Name the source column first and the ties point from source to target. Which column is the source is the dashboard's to declare ([Relations, law 8](../def/README.md#relations--the-edges-between-tables)).

Run `npx vitest run src/network`.
