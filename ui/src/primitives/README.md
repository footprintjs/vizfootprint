# Drawing and interaction primitives

Charts share these functions for coordinates, input and accessible output. A point selection, for example, carries the bound field and the original cell value. A number or boolean can have the same label as a string on an axis.

```ts
import { pointEmission } from 'vizfootprint-ui';

pointEmission('region', 'East');
// { rawValue: 'East', encoding: { kind: 'point', field: 'region' } }
```

- [Scales](scales.ts), [axes](Axis.tsx), [labels](AxisLabel.tsx) and [ChartFrame](ChartFrame.tsx) handle the drawing area, ticks and units (an axis label given a `room` cuts a longer title with `clipToWidth`, the cut a slanted tick takes, and keeps the whole title in a `<title>`; the cut counts and falls between the characters a reader sees — grapheme clusters through `Intl.Segmenter` where the platform has it, code points otherwise — so an emoji or a letter with a combining mark is never split) (a ChartFrame `thumbnail` draws its chart at a size it draws in, scaled down to the frame as an inert picture). [Zero guides](zeroGuide.ts) and [y targets](yTarget.tsx) position reference marks.
- [Point selection](pointSelect.ts), [brushes](brush.tsx) and [slot values](slotValues.ts) translate pointer and keyboard actions into chart emissions. [Selection hooks](useSelection.ts) read the supplied selection.
- [Roving focus](rovingFocus.ts) makes a list of items one stop in the tab order, the WAI-ARIA roving `tabindex`: the arrow keys, Home, End, Page Up and Page Down move inside it, without wrapping, and the item that last held focus keeps the stop, by key, so a re-sort keeps it. When that item leaves the list, the item now at its place takes the stop, and if the item held focus as it left, focus goes with the stop (the Authoring Practices' rule); focus elsewhere on the page is never taken. Each key is one item. The table composes two of them, its header and its rows.
- [announce](announce.ts) speaks an interaction through a live region. A chart's own notes are drawn by [MarginNotes](../charts/frameWarnings/MarginNotes.tsx), in its top margin.

The [index](index.ts) lists the primitives exposed by the package. For a complete chart, see the [chart guide](../charts/README.md).

[Brush geometry](brushAxis.tsx) places a single-axis drag in SVG coordinates and draws its band across the other axis. The scatter and the public horizontal brush use the same pointer completion rules.
