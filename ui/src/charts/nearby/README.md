# Select nearby marks

Scatter and line charts can send one selection for a tap, a radius, a box or a lasso.
Mount the provider once around the linked views. Pass the same authorized session view
that your dashboard uses for its history controls.

```tsx
import { createPointIndex } from 'vizfootprint/interaction'
import { useViewInteractions, VizScatter, type SessionView } from 'vizfootprint/ui'
import { createDashboardContext, DashboardContextProvider } from 'vizfootprint/ui/context'

import { useState } from 'react'

function Readings({ view }: { view: SessionView }) {
  const [context] = useState(() => createDashboardContext({ includeHover: false }))
  const { chart } = useViewInteractions(view, 'latency', {
    nearby: { createIndex: createPointIndex, field: 'id', mode: 'nearest', k: 5 },
  })
  const data = [
    { id: 'a', x: 10, y: 40, rowIds: ['a'] },
    { id: 'b', x: 12, y: 41, rowIds: ['b'] },
  ]
  return <DashboardContextProvider session={view} context={context}>
    <VizScatter {...chart} data={data} width={500} height={300} />
  </DashboardContextProvider>
}
```

Give each dashboard its own context. In an app, keep the data reference stable
until its rows change. Here the declared view is `latency`, `id` holds stable
string keys, and links listening for a `match` decide what other charts do.
The session still decides whether to accept the action. Use
`readOnly: true` in the binding for an inactive surface. [Studio cells](../../../../studio/src/desk/README.md)
can use the same hook with `desk.view`.

| Mode | Pointer | Keyboard on the mark control |
| --- | --- | --- |
| nearest | Tap within `maxDistance` of a dot. A drag retains the ordinary brush. | Move with arrows, Home or End. Press Enter or Space. |
| radius | Drag out from a center or tap to use the configured radius. | Pick a center and press Enter or Space. |
| box | Drag between opposite corners. | Press Space for one corner, move and press Enter. |
| lasso | Draw around the points. | Use Space for successive vertices and Enter to close. |

Escape cancels a keyboard draft. A pinch cancels a pending region. Drawing,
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
The [query contract](../../../../src/interaction/README.md) defines inclusive
edges, distance ties and result order. The optional `createIndex` implementation
can be replaced by a `PointIndexFactory`. It receives projected centers and
search options, and supplies four synchronous queries. Invalid positions
or repeated indexes reject the group. An adapter is responsible for geometric
correctness. Compare it with a scan on the same coordinates.

The stock index is built on first use. Pick distances use SVG coordinates,
defaulting to 12 units. `bind` and `bindRegion` expose commands for the current
picture. A retired command returns false. A precise agent target still requires
its own exact address, and cannot be replaced by a neighbor.
