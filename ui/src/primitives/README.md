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

[The range in force](rangeInForce.ts) reads a chart's own clause onto its scales: `spanOnAxis` turns two bounds into the band's two edges (the scale's images of the bounds, cut at the plot's edge and marked `continues` when the range goes on past it), and `inForceOn` picks the axis an interval's field is drawn on, or both for a cell. A range it cannot draw comes back as a sentence for the chart's accessible name, naming the column by the title the axis gives it. The charts hand the range they read to `useHorizontalBrush` as `held` (a `HeldRange`, exported: the band's start and span in viewBox units, `continues` for an end past the plot, and the record's `bounds`); given `held`, the brush keeps a drag only while it lasts. `inForceOn` and `spanOnAxis` are the charts' own and are not exported; a host that brushes its own chart builds the `HeldRange` from its own scale.

[The keyboard brush](brushKeys.tsx) draws a brush as a multi-thumb slider: each end is a `role="slider"` thumb and its own tab stop (two for a range, four for a box, x before y, "from" before "to"), described by hidden text through `aria-describedby`, its limits following the other thumb. A thumb says the bound the record holds, past the drawn axis too, and an end not moved is landed as recorded. A key moves a thumb as a preview, and Enter lands it through the brush's own completion, so a key and a drag over the same positions emit the same act; a range by keys may be narrower than a drag can make, since a key has no tremor to read as a tap. With nothing in force it draws one button that starts a preview. Give `useHorizontalBrush` a `keys` option (`BrushKeyOptions`: the axis's title, an id, what a position says, what a recorded bound says, the stops it snaps to, and where the handle is drawn) and draw the `edges` it returns inside the svg; give it only where the chart can emit, and make the chart's root a `role="group"`, since an image hides its controls. `valueOnScale` says a position on a number scale to the precision of one step.
