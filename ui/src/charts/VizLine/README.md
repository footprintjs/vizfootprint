# Line charts

Scales set the domain, missing positions and visible window. Marks coordinate line runs, dots and picking. The chart renders the axes and current evidence. Keep the hook order stable through refusals and resizes.

[chart](chart.tsx) · [marks](marks.tsx) · [scales](scales.ts) · [types](types.ts)

## What the line represents

The host supplies raw points after filtering. Draw the mean at each distinct x value per series. That keeps the measurement's units and avoids a change in row count alone changing a total. Keep the original x granularity.

## Plot a supplied statistic

When a source has already calculated one value for each time and series, pass its measurement with the points.

```tsx
import { VizLine } from 'vizfootprint/ui';

<VizLine dateField="day" valueField="wait"
  measurement={{ statistic: '95th percentile', unit: 'min', scope: 'Ticket desk', window: 'First shift' }}
  data={[{ date: '2026-04-06', value: 12.125 }, { date: '2026-04-13', value: 8.5 }]} />
```

The first point retains 12.125 minutes. Its title and the chart’s accessible name identify the percentile. A repeated value at the same position in a series would take a mean of statistics, so the chart refuses that input. Missing values leave gaps. Omit `measurement` when supplying raw readings.

The [dashboard context](../../chartContext/README.md) records the supplied statistic as `details.aggregate` and also carries `details.statistic`, `details.scope` and `details.window`. With `includeValues: false` the aggregate reads `supplied` and those three source details are withheld. Titles, units and field names remain readable.

## How x determines the selection

| Horizontal scale | Drag | Ordinary tap |
| --- | --- | --- |
| Numeric | Invert the scale at both ends and emit ascending numeric bounds. | Clear the interval. |
| Date | Snap each end to the nearest distinct source date and emit the actual ISO values. | Clear the interval. |
| Band | Collect crossed slot centres in band order and emit a membership selection. | Select the slot or clear it when already selected. |

Read the scale via `xKindOf`. A numeric position must never pass through date parsing. Doing so previously dropped some numeric values, reordered others and produced date-shaped bounds that a numeric column refused. Keep numeric bounds unrounded even under an explicit domain. A drag covering no values announces that result and leaves the selection unchanged.

Use the same `bandOrder` for marks and gestures. Append a category omitted from the declared order. Leave a gap at a slot with no point. A connector only joins adjacent occupied slots. The slots tile the plot for taps, while a drag uses `slotsCovered` in either direction. Warn when slots are too narrow for reliable pressing. Use the shared brush rules for tap distance, plus the mark action when nearby or series picking is enabled.

## Mark updates

Read the recorded selection for outlines. Keep the base paths and dots separate from selection and hover layers. Index updates by row ID. On large data the scheduler adds points and the portion of each path they complete in slices. Keep progress visible until the entire picture is drawn.

The x picker supports the chart's date, numeric and categorical scales. The y picker requires numeric values. Use a zero guide on a signed value axis when declared. A band has no intermediate values to zoom through.

Use the shared margin from [chartPads.ts](../chartPads.ts) when aligning this chart in a frame.

Run `node_modules/.bin/vitest run ui/src/charts/VizLine.test.tsx` from the repository root.
