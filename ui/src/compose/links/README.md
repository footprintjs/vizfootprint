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

Call `links.clear()` when ending a guide cue. Detaching a participating
mark, scrolling or resizing clears the cue too. Call `links.dispose()`
when withdrawing the scope. A retired link set cannot attach a new mark.
The UAE explorer and session replay test in the repository exercise both paths.
