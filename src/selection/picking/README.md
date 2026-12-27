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
- For a custom transport, import [`picker`](pick.ts), [`validateNearby`](options.ts)
  and [`emitPick`](emission.ts) from `vizfootprint/selection`. The original
  [`markPicking`](index.ts) object remains available.
  Direct `emitPick` uses `idField: 'id'` by default. Set `idField` and
  `field` to the same alternate key when the source uses another column.
  An observer alone can preview a hit. Connect a session to commit it.
- [Brush release](../brushRelease.ts) accepts projected positions without
  browser events. The [React binding](../../../ui/src/charts/nearby/README.md)
  handles pointer capture, keyboard input and accessible feedback.
- [Choose a search method](../../interaction/search/README.md) for your workload.
  The [benchmark](https://github.com/footprintjs/vizfootprint/blob/v11.10.0/bench/interaction/README.md)
  measures the first, second and later queries separately.

## One press on one value

[pressed.ts](pressed.ts) says what a press asks for, given the values in force on its field. The charts and
[`bindNetwork`](../../session/bindNetwork.ts) both ask it, so a rule about a press is written there and nowhere else.

```js
const { clickEmission, toggleInSetEmission } = await import('vizfootprint/selection')
clickEmission('item', 'rye', { values: [], exclude: false }).rawValue // 'rye'
clickEmission('item', 'rye', { values: ['rye'], exclude: false }).rawValue // null: it is let go
toggleInSetEmission('item', 'oat', { values: ['rye'], exclude: false }).rawValue // { values: ['rye', 'oat'] }
```

## Pointer and keyboard input

Create a [press tracker](press.ts) for each new picture. Supply the same
projected coordinates as the picker. The renderer owns coordinate conversion
and pointer capture. Subscribe to `preview` to paint an outline or announce a
message. A draft does not commit a selection.

```js
const { pressTracker, pickKeys, pickRegion } = await import('vizfootprint/selection')
const mode = 'box'
const press = pressTracker({ mode, plot: { left: 0, top: 0, right: 100, bottom: 100 } })
press.down(1, { x: 8, y: 30 }) // draw
press.move(1, { x: 32, y: 80 })
const outline = pickRegion(mode, press.preview.read().path)
const target = press.up(1, { x: 32, y: 80 }) // same box as the outline
const start = pickKeys({ mode, marks, index: 0, path: [] }, { key: ' ' })
if (start?.kind === 'preview') press.preview.show(start.path, start.message)
```

- On `draw` capture the pointer. Send a shape returned by `up` to the picker.
  On `brush` use the ordinary brush. If that brush reports a tap, call
  `takeTap(markId)` once. Omit the ID to use the original position.
- A second touch during a drawing returns `pinch` and clears the draft.
  Forward cancellations to `cancel(pointerId)`. Pass `draws: false` on
  controls where the ordinary brush keeps priority.
- [Keyboard actions](keys.ts) return the next index, preview, selection or
  clear request. `consume` suppresses repeat activations. An undefined action
  leaves the key to the host. Submit only a final pick or an explicit clear.
  Keep pointer and keyboard previews on the same picture.
