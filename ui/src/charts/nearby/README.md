# Select nearby marks

Scatter and line charts can send one selection for a tap, a radius, a box or a lasso.
The [plain JavaScript tracker and keyboard rules](../../../../src/selection/picking/README.md)
also work with custom renderers. This adapter projects SVG coordinates, captures
the pointer and draws the shared preview.
Mount the provider once around the linked views. Pass the same authorized session view
that your dashboard uses for its history controls.

```tsx
import { createPointIndex } from 'vizfootprint/interaction'
import { useViewInteractions, VizScatter, type SessionView } from 'vizfootprint/ui'
import { createDashboardContext, DashboardContextProvider } from 'vizfootprint/ui/context'

import { useState } from 'react'

const data = [
  { id: 'a', x: 10, y: 40, rowIds: ['a'] },
  { id: 'b', x: 12, y: 41, rowIds: ['b'] },
]

function Readings({ view }: { view: SessionView }) {
  const [context] = useState(() => createDashboardContext({ includeHover: false }))
  const { chart, clear } = useViewInteractions(view, 'latency', {
    nearby: { createIndex: createPointIndex, field: 'id', mode: 'nearest', k: 5 },
  })
  return <DashboardContextProvider session={view} context={context}>
    <VizScatter {...chart} data={data} width={500} height={300} />
    <button type="button" onClick={() => void clear()}>Clear selection</button>
  </DashboardContextProvider>
}
```

Give each dashboard its own context. In an app, keep the data reference stable
until its rows change. Here the declared view is `latency`, `id` holds stable
string keys declared with `key: 'id'` on the source table, and links listening for a `match` decide what other charts do.
The session still decides whether to accept the action. Use
`readOnly: true` in the binding for an inactive surface. It keeps verified row outlines without
enabling input. If your keys are numeric, supply a `cells` resolver that maps
each text ID back to its original typed key. Return `undefined` on ambiguity.
When two keys such as `1` and `"1"` share a label, the session keeps the original
selection and the chart withholds ambiguous outlines. [Studio cells](../../../../studio/src/desk/README.md)
can use the same hook with `desk.view`.

| Mode | Pointer | Keyboard on the mark control |
| --- | --- | --- |
| nearest | Tap a visible dot or tap the scatter background within `maxDistance` of one. | Move with arrows, Home or End. Press Enter or Space. |
| radius | Drag out from a center or tap to use the configured radius. | Pick a center and press Enter or Space. |
| box | Drag between opposite corners. | Press Space for one corner, move and press Enter. |
| lasso | Draw around the points. | Use Space for successive vertices and Enter to close. |

## Picking and clearing

In nearest mode a hit takes priority over clearing an existing range. With
`onPick` alone, the range stays in force. With `field` and a session binding,
an accepted hit replaces the selection at that address with one row match.
You can also observe that same hit with `onPick`. The session records the
accepted keys and an intent naming the method, mark count, ties and row count.
An unavailable identity or a malformed index result leaves the selection alone.

A scatter background tap that misses clears the brush. This also applies
while the selectable picture is still drawing or no dots were painted.
A stale or duplicate dot ID misses without snapping to a neighbor. A blank line-chart
tap keeps its usual axis behavior. A pick must stay within four SVG units
of the press on both axes, excluding the boundary. A range needs at least
four units on each brushed axis. A vertical flick on an x brush or a flat
drag on a box brush therefore runs the ordinary scatter clear.

Keep a **Clear selection** button available for touch and pointer users,
especially where every tap can hit a dot. With keyboard focus on the mark
control, Delete or Backspace clears its confirmed row match. A range can
also be cleared from a brush thumb. Escape cancels a keyboard draft.
A pinch cancels a pending region. Drawing,
moving focus and hover create no history entries. A match stores the accepted
keys, so seeking after resize never reruns a spatial query. Live regions are
bounded to 512 vertices. At most 256 rings are painted for a large selection.
The status reports the row count. Permissions, scope and data retention remain
with the host.

## Context and history

Use `context.forTurn(previous)` with the last snapshot the recipient retained.
The [context guide](../../chartContext/README.md) covers a lost baseline and
value visibility. The provider tracks the session cursor. The current mode and
readiness are separate from the method named in the recorded selection intent.
The actual clause supplies the keys. A large selection can be partial in the
description. Use an authorized data read for the full set.

With `onPick` alone a hit is an inspection. Its count and revision follow
`includeHover`. The preview summary carries no row identifiers. Add `field`
to route the hit through `onEmit`. If a mark represents several rows, list
every contributor. An unknown contributor prevents the whole selection.
The session binding uses the declared key for each view or layer. A missing
key or a conflicting `field` prevents a selection and its row outlines.
Direct charts default to `nearby.idField: 'id'`. For a different source key
use, for example, `nearby={{ createIndex: createPointIndex, idField: 'ticket', field: 'ticket' }}`
when `rowIds` comes from the ticket column.
For direct charts with numeric keys, use `cells` to resolve text IDs to
their original cells. Stock line and scatter renderers resolve `idField`
from the source rows and reject ambiguous keys.

For keyed renderers use `useViewInteractions(view, 'limits').byKey('id')`.
Spread `single` on an XY plot or `multiple` on a dense plot. Both use the
same session match and clear. A live data owner must still validate the
snapshot before accepting a pick across a feed update.

## Choose a search implementation

Use `NearbyInput` for a chart with a row key or a custom index. Use
`NearbyOptions` when your code calls `onPick` directly or reads the full
index's `size` and `lastStrategy`. Both types are available from
`vizfootprint/ui`, `vizfootprint/ui/line` and `vizfootprint/ui/scatter`.

Pass `strategy: 'auto'` (default), `'grid'`, `'scan'` or `'kd-tree'`.
Automatic mode scans below 512 marks and uses a static k-d tree otherwise.
This choice is independent of the first gesture.
The [query contract](../../../../src/interaction/README.md) defines inclusive
edges, distance ties and result order. Supply `createIndex` using
`createPointIndex` or a custom `PointIndexFactory`. It receives projected centers and
search options, and supplies four synchronous queries. Invalid positions
or repeated indexes reject the group. An adapter is responsible for geometric
correctness. Compare it with a scan on the same coordinates.

The chart checks the options at render. Use an integer `k` from 1 to 256
(default 1) and a nonnegative `maxDistance` in SVG units (default 12,
`Infinity` for unbounded search). Ties can return more marks than `k`.
The first use of a new picture builds a snapshot of every visible center.
If data changes between queries, compare the total time including that work
with `strategy: 'scan'`.

`bind` and `bindRegion` expose commands for the current picture. A retired
command returns false. For `bind`, use the mark ID returned by `onPick` or
the dot's `data-vzf-nearby` attribute. Scatter uses the datum's `id`. A
line dot has an opaque ID for its series, section and bucket. Source rows
are listed separately in `rowIds`. A precise agent target still requires
its own exact address, and cannot be replaced by a neighbor.
