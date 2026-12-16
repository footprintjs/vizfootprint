# Link records across charts

Use one link set per viewer, dataset and relation. Keep it across renders of
the same dashboard. Match stable source keys, even when views translate,
abbreviate or reorder the displayed labels.

```tsx
import type { BarDatum } from 'vizfootprint-ui';
import { createRecordLinks } from 'vizfootprint-ui/compose';

const links = createRecordLinks();
const regionIds = new Map([['Ras Al Khaimah', 'RK'], ['Ajman', 'AJ']]);

// Pass these callbacks as recordRef to Layer, VizBar and VizMap.
const dotRef = (key: string | number) => links.bind('rates', key);
const barRef = (row: BarDatum) => links.bind('bars', row.rowIds?.length === 1 ? row.rowIds[0] : undefined);
const mapRef = (region: string) => links.bind('map', regionIds.get(region));
```

Here each bar represents one source ID. For a grouped bar, choose a key
that identifies its individual subslot. If a bar represents many records,
use the group's own stable ID. A blank or missing key gets no binding.
Numbers and text stay distinct. Repeated keys in one view make that
preview ambiguous and the library refuses it. A key that exists in just
one view can still outline its source.

Hover or focus a mark to outline its companions. A host that already
verified a native pointer landing may call `links.point('map', 'RK')` to
add the same temporary emphasis. This method reports whether the binding
could be highlighted. It supplies neither measurement authority nor proof
that a target is visible. Use the [screen tools](../../pointer/README.md)
for verification. Only the normal select callback advances history.

Call `links.endPoint()` when a guide finishes. A viewer's current pointer
or keyboard focus can then reappear. Call `links.clear()` to dismiss all
cues. Detaching a participating mark, resizing, or a scroll that moves one
of the marks also clears the active cue. A chat that scrolls beside the
charts does not. Dispose the link set with `links.dispose()` when the
viewer, data revision or authorization changes. Retired link sets refuse
future bindings.

## Preview the records in a histogram bin

Use the [prepared bin](../../contract/marks/README.md) as the source of
both the count and its members. Bind the destination once per row. Here
each detail bar represents one order.

```tsx
import type { BarDatum, HistogramBinDatum } from 'vizfootprint-ui';
import { createRecordLinks } from 'vizfootprint-ui/compose';

const links = createRecordLinks();
const binRef = (bin: HistogramBinDatum) => links.bindGroup('sizes', bin.x0, {
  target: 'orders', members: bin.rowIds, count: bin.count,
});
const orderRef = (row: BarDatum) =>
  links.bind('orders', row.rowIds?.length === 1 ? row.rowIds[0] : undefined);
```

Pass `binRef` as `recordRef` to `VizHistogram` or `histogramRenderer`
and `orderRef` to `VizBar` or `barRenderer`. Hovering or focusing the
bin outlines all its orders. After verifying a pointer landing,
`links.point('sizes', bin.x0)` uses that same group. A press still
emits one interval through the normal selection port. Use
`useViewInteractions(view, 'sizes', { hover })` from `vizfootprint-ui`
to get the histogram's `onEmit`, `selection` and `hover` props.
The detail chart can apply its own `useViewInteractions` result's
`keep` predicate to follow the filter and replay.

Only visible, nonempty, ungrouped bins offer a binding. The destination
must have exactly one mounted mark for every counted row. Missing,
duplicate or nested members disable the whole preview. Changing the
membership retires the old outline even if the count stays the same.

Across tables, supply keys resolved by a relation the host has approved.
Preserve missing entries so partial groups fail closed. Keep the two
tables separate when no mapping is authorized. For table-qualified
hover, partial counts or saved phrases, use the existing
[dashboard hover](../../linkedPhrases/README.md). These outlines add no
row IDs to chart text and do not change that hover store.
