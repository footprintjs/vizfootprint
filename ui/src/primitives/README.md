# Drawing and interaction primitives

Charts share these functions for coordinates, input and accessible output. A point selection, for example, carries the bound field and the original cell value. A number or boolean can have the same label as a string on an axis.

```ts
import { pointEmission } from 'vizfootprint-ui';

pointEmission('region', 'East');
// { rawValue: 'East', encoding: { kind: 'point', field: 'region' } }
```

- [Scales](scales.ts), [axes](Axis.tsx), [labels](AxisLabel.tsx) and [ChartFrame](ChartFrame.tsx) handle the drawing area, ticks and units (an axis label given a `room` cuts a longer title with `clipToWidth`, the cut a slanted tick takes, and keeps the whole title in a `<title>`; the cut counts and falls between the characters a reader sees — grapheme clusters through `Intl.Segmenter` where the platform has it, code points otherwise — so an emoji or a letter with a combining mark is never split) (a ChartFrame `thumbnail` draws its chart at a size it draws in, scaled down to the frame as an inert picture). [Zero guides](zeroGuide.ts) and [y targets](yTarget.tsx) position reference marks.
- [Point selection](pointSelect.ts), [brushes](brush.tsx) and [slot values](slotValues.ts) translate pointer and keyboard actions into chart emissions. [Selection hooks](useSelection.ts) read the supplied selection.
- [announce](announce.ts) speaks an interaction through a live region. A chart's own notes are drawn by [MarginNotes](../charts/frameWarnings/MarginNotes.tsx), in its top margin.

The [index](index.ts) lists the primitives exposed by the package. For a complete chart, see the [chart guide](../charts/README.md).

[Brush geometry](brushAxis.tsx) places a single-axis drag in SVG coordinates and draws its band across the other axis, or a box across both. The scatter and the public horizontal brush use the same pointer completion rules: [one brush](brush.tsx) (`usePlaneBrush`) measures one axis, or two for the scatter's box, and a release that moved under four units on an axis it measures is a tap.

[The range in force](rangeInForce.ts) reads a chart's own clause onto its scales: `spanOnAxis` turns two bounds into the band's two edges (the scale's images of the bounds, cut at the plot's edge and marked `continues` when the range goes on past it), and `inForceOn` picks the axis an interval's field is drawn on, or both for a cell. A range it cannot draw comes back as a sentence for the chart's accessible name. Hand the result to `useHorizontalBrush` as `held` and the brush keeps a drag only while it lasts.

[The keyboard edges](brushKeys.tsx) draw each end of a brush as a `role="slider"` thumb, one tab stop per brush. A key moves an end as a preview, and Enter lands it through the brush's own completion, so a key and a drag emit the same act. Give `useHorizontalBrush` a `keys` option (`BrushKeyOptions`: the axis's title, what a position says, the stops it snaps to, and where the handle is drawn) and draw the `edges` it returns inside the svg; `valueOnScale` says a position on a number scale.
