# Show a share and a comparison

Load `vizfootprint/ui/infographic` in the chart that needs it. Both components
work without a dashboard. Import `vizfootprint/ui/styles.css` for the themed
layout and focus indicators. This example renders two observations
and lets readers select the first one using a click, Enter or Space.

```tsx
import { useState } from 'react';
import { IconArray, Headline } from 'vizfootprint/ui/infographic';

export function Visits() {
  const [selection, select] = useState<string | number | null>(null);
  return <>
    <IconArray id="visits" label="Completed" field="completed" unit="visits"
      value={13} total={20} recordKey="today" icon="person"
      selectedKey={selection} onSelect={select}
      callout="The count excludes cancellations." />
    <Headline id="wait" label="Median wait" field="median" unit="minutes"
      value={11} recordKey="today"
      comparison={{ label: 'yesterday', value: 14, unit: 'minutes' }} />
  </>;
}
```

The first figure reads “Completed. 13 of 20 visits.” Ten outlined icons divide
the whole into equal shares. Six are filled and the seventh is half filled.
Set `icons` to an integer from 1 to 100 and `icon` to `tile` (default) or
`person`. The fill spans a fraction of each icon’s width. Use tiles for
uniform filled area. Exact numbers stay visible even when a fraction is
smaller than a screen pixel. The decorative icons create no individual
targets or screen reader stops.

The headline reads “Median wait. 11 minutes. Below yesterday (14 minutes).”
It compares finite values with matching units, including zero and negative
numbers. The host chooses comparable time windows and measures. The chart
performs no unit conversion and draws no conclusion about whether an
increase is desirable.

## Interaction and missing values

Pass a stable `recordKey` (nonblank string or finite number) and a unique
`id` per view. Supply a label, field and unit. A read-only observation
exposes one named image. With `onSelect` it becomes a native button.
Activation requests the typed key, or `null` when already selected. Reflect
the committed choice back through `selectedKey`. For a temporary preview,
supply `recordRef={key => links.bind('visits', key)}` with
[record links](../compose/links/README.md).

A `callout` belongs to its observation and supplies a visible, accessible
description. A missing measurement or key, nonpositive total, share outside
the total or invalid icon settings leave only an explanation. The callout
and action disappear with the measurement. An invalid comparator leaves the
headline intact and says why the comparison is unavailable.

## Measured marks

Under [DashboardContextProvider](../chartContext/README.md), each figure
publishes one custom chart. The description identifies the figure type,
selection state and visible scale (total, icon count and shape). The
measurement, comparison and note stay out of the description. Use approved
labels and units. `includeValues: false` withholds all custom details and
measurement refs while keeping the label, field and unit.

To offer a [data table](../accessibility/README.md), give the observation
`screen={access.screen}` and mount `<ChartAccess access={access} />` beside it.
Use the same view ID and unit throughout. For [pointing](../pointer/README.md),
pass `screen={assistant.marks}` directly or give `createChartAccess` the
assistant’s mark port for that address. Authorize only the active views and
advance the host revision when the displayed data or permissions change.

The table and pointer share one measured mark. For the first example this
is **13 visits**. The denominator, comparison and callout are
context for that number. They cannot be targeted separately.
