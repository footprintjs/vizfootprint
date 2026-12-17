# Query a view

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[View queries](query.ts) use [bindings](encodings.ts) and
[selections](selections.ts) at the requested position. The [engine](engine.ts)
talks to the provider. [Counts](counts.ts) and [find](find.ts) share that path.

Keep the row identity and its ordinal separate. A hit after sorting or
filtering may have a different position in the same view.

Run `npm test -- src/session/runtime/read/findInView.test.ts` to check offsets, ordering and missing rows.
