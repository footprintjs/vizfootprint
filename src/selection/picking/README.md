# Connect a mark to session history

Use [`bindMarkPicker`](../../session/bindMarkPicker.ts) with plain JavaScript, D3,
Canvas or a renderer of your own. The renderer supplies the marks it actually drew
in plot coordinates. Each mark has a unique ID and names its source rows. A typed
row key can differ from the mark ID, axis label and array position.

```js
import { createPointIndex } from 'vizfootprint/interaction'
import { bindMarkPicker } from 'vizfootprint/session'

export function bindPlot(session, marks) {
  return bindMarkPicker(session, {
    viewId: 'plot',
    field: 'id',
    read: () => marks,
    createIndex: createPointIndex,
    maxDistance: 12,
  })
}
```

For example, use `{ id: 'dot-a', x: 24, y: 60, rowIds: ['a'] }` for a mark
from row `a`. After a person taps that mark, pass the point and the actual
cause to the returned function. Use the same function for keyboard and region
selection. The caller supplies the actor and any required session permissions.

```js
const pick = bindPlot(session, marks)
const outcome = await pick({ x: 24, y: 60 }, { requestedBy: 'user', computedBy: 'user' })
if (outcome.kind === 'dispatched' && outcome.result.ok) {
  console.log(session.cursor())
}
```

A miss, invalid index answer or unavailable identity writes nothing. A dispatched
request may still be refused. Only an accepted selection belongs in the history.
Read the session after dispatch to draw the result. The session records one match
including all ties. The actor remains responsible for the cause on each call.

- The session checks `field` against the declared key of the addressed
  table, including a layer's own table. A missing or mismatched key returns
  `unavailable` for a hit. A host exposing only `dispatch` must supply
  `idField` naming the field from which it built `rowIds`. A `cells` resolver
  preserves types and cannot change this binding.
- Keep both coordinates within ±1,000,000,000 inclusive. The picker skips
  non-finite and out-of-range marks before indexing. A point outside this
  range misses. A region with out-of-range coordinates returns `invalid`.
- Create one binding per picture. Rebind after a filter, resize or projection
  changes the marks. The first lookup reads them. Custom indexes receive only
  coordinates. Reuse the binding for later queries on the same picture.
- Supply `cells(ids)` for typed keys. Return the original values in ID order or
  `undefined` if even one is ambiguous. In particular, a text ID alone cannot
  distinguish numeric `1` from string `"1"`.
- For a custom transport, [`markPicking`](index.ts) in `vizfootprint/selection`
  exposes [lookup](pick.ts), [validation](options.ts) and [emission](emission.ts).
  Direct `emitPick` uses `idField: 'id'` by default. Set `idField` and
  `field` to the same alternate key when the source uses another column.
  An observer alone can preview a hit. Connect a session to commit it.
- [Brush release](../brushRelease.ts) accepts projected positions without
  browser events. The [React binding](../../../ui/src/charts/nearby/README.md)
  handles pointer capture, keyboard input and accessible feedback.
- [Choose a search method](../../interaction/search/README.md) for your workload.
  The [benchmark](https://github.com/footprintjs/vizfootprint/blob/v10.1.0/bench/interaction/README.md)
  measures the first, second and later queries separately.
