# Read the current branch a page at a time

Use this for a short list of recent actions. A reader starts at the cursor and
walks one parent per step, newest first. It never seeks, changes a filter or
requests a sibling branch. Use [History Binding](https://github.com/footprintjs/vizfootprint/blob/v11.0.0-beta.0/ui/src/history/README.md)
for navigation, the entire timeline and bookmark tours.

```ts
import { openHistoryPages, type HistoryPageGrant, type InteractionSession } from 'vizfootprint/session'

export function recentSales(session: InteractionSession) {
  // A local example with one permitted view and field.
  let grant: HistoryPageGrant | undefined = {
    source: session, revision: 'sales-1',
    allows: step => step.viewId === 'sales' && step.field === 'region',
  }
  const reader = openHistoryPages(session, () => grant)
  return {
    next: () => reader.page(10),
    current: reader.current,
    revoke() { grant = undefined; reader.close() },
  }
}
```

Keep the reader between requests. Show a successful page only while
`reader.current()` is true. Append `result.steps` and offer another page if
`result.more` is true. Each step has `id`, `viewId`, `field` and `actor`.
The reader omits parent handles, values and run details. A parent may be
unavailable when requested even if a pointer to it exists.

- `page(limit, signal)` accepts 1–100 steps and defaults to 20. A page reads
  at most that many records. It retains visited IDs for cycle detection.
- `invalid-limit` and `busy` leave the reader in place. Retry a `cancelled`
  page at the same position. An async store must honor the signal to stop
  an outstanding read promptly.
- A changed cursor or grant, denied step, unreadable row or detected cycle
  makes the page `unavailable`. No part of that page is returned. Discard
  the list and open a fresh reader under the current authority.
- Close and clear the list when the view changes or access ends. Revalidate
  access before a seek. A displayed step is never permission to act.

## Connect an existing index

The built-in session uses its commit index. A host can supply a `HistoryIndex`
with `cursor()` and `lookup(id, signal)` instead. Lookup returns a
`HistoryRow` (the four step fields plus `parent`, null at the root), or
undefined, synchronously or by promise. Use immutable records from one
generation. The host must check access before serving any records.

Return the same immutable grant object while the source, viewer, policy and
data generation are unchanged. The grant must reference the exact source.
Replace it on a change, with a new nonempty revision of at most 128 characters.
Return undefined to withdraw access. Enforce this at the trusted store as well
as in the view. This reader does not add storage, replay checkpoints or
reduce the cost of building a complete session view.
