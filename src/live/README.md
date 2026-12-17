# Ordered live tables

Use `vizfootprint/live` when a producer supplies a bounded table, stable row IDs and one increasing sequence of numbered updates. Every update belongs to one authorized dataset. Start a new table when the dataset or access grant changes.

```ts
import { createLiveTable } from 'vizfootprint/live'

const table = createLiveTable({
  rows: [{ id: 'a', x: 1, y: 7 }], version: 0,
  maxRows: 500, maxPending: 8, maxChanges: 64,
})
const start = table.read() // keep this reference for the gesture

table.push({ version: 2, changes: [
  { op: 'put', row: { id: 'a', x: 1, y: 9 } },
] })
table.status() // { version: 0, pending: 1, missing: 1 }
table.read() === start // true

table.push({ version: 1, changes: [
  { op: 'put', row: { id: 'b', x: 2, y: 12 } },
] })
table.read() // version 2 with corrected a and inserted b
table.select(start, ['a']) // { ok: false, reason: 'stale' }
table.select(table.read(), ['a']) // ok, y is 9
table.push({ version: 3, changes: [{ op: 'delete', id: 'b' }] })
```

## Delivery and replay

Start at a nonnegative safe integer version, default zero. Supply the next positive integer for each batch. A put inserts a new row at the end or fully replaces an existing row in place. Deleting an absent ID has no effect. A version may carry no changes. Use plain records with unique nonempty string IDs and string, boolean, finite number or null cells. Invalid keys, repeated keys in a batch, invalid versions and malformed rows raise errors.

Every receipt includes the committed `version`, number of `pending` batches and first `missing` version, or null if caught up with all observed versions.

| Status | What happened | Producer response |
| --- | --- | --- |
| `committed` | All consecutive batches through the reported version are visible together. | Acknowledge that version. If missing is set, request it. |
| `buffered` | A future version is retained behind a gap. | Request the first missing version. |
| `duplicate` | The same version is already buffered. Its first payload wins. | Keep version contents stable across retries. |
| `stale` | The version was already committed. | Resume after the committed version. |
| `backpressure` | Queue full or batch too large. The rejected batch was not retained. | Pause, fill the gap and replay. For an oversized batch, resync from a bounded authoritative snapshot. |
| `capacity` | The first batch that would exceed the row limit was refused atomically. Earlier consecutive batches may have committed. | Resume at `missing` from an authoritative bounded window. |

The reorder buffer holds up to `maxPending` future batches, default 16. Set zero to require in-order delivery. The next missing batch can always enter a full queue if its size fits `maxChanges`, default 1,024. The required `maxRows` applies to the result of each batch. It permits an insert and a delete together at the limit. The producer owns the byte limit, source authentication, transport, persistence and replay. Only observed gaps are known. The table has no way to detect a lost final message without a later version.

## One picture per version

`read()` returns the same frozen snapshot through duplicate deliveries and gaps. Retain that reference throughout a drag. `select(snapshot, ids)` checks identity before looking up any rows and fails the whole request if a key is missing. Don't substitute a later snapshot for the one the user saw. When a scope closes, discard outstanding callbacks and old snapshots.

`subscribe(listener)` returns a detach function. It notifies after a committed picture or a status change. In React, subscribe separately with `useSyncExternalStore(table.subscribe, table.read)` and `useSyncExternalStore(table.subscribe, table.status)`. Prepare the [dense chart](../../ui/src/dense/README.md) once per committed snapshot. The table copies admitted cells, shares unchanged frozen rows and creates a new row array once per committed drain. The host controls how many old snapshots it keeps.
