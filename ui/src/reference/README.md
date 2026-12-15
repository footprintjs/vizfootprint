# Reference lines

Draw a fixed target, mean or median on an existing numeric axis. The dashed
rule shows the reference. Its diamond gives the assistant one visible mark to
point to, separate from the observations in the chart.

```tsx
import { ReferenceLine } from 'vizfootprint-ui/reference';
import type { MarkScreen } from 'vizfootprint-ui/pointer';

export function PriceGuide({ screen }: { screen?: MarkScreen }) {
  return <svg width={400} height={220} role="group" aria-label="Closing price">
    <g transform="translate(48 28)">
      <ReferenceLine viewId="mean-price" label="Mean close" unit="USD"
        axis="y" width={340} height={160} domain={[90, 120]}
        statistic="mean" values={[105, 98, null, 100, 115]}
        caption={{ x: 40, y: -13, width: 300 }} screen={screen} />
    </g>
  </svg>;
}
```

Place the guide inside the plot group, after the data marks. Use the plot’s
inner width, height and increasing domain. The x axis runs left to right and
y runs bottom to top. Pass `scale="log"` for a logarithmic axis with positive
bounds. The guide keeps that scale and never changes the host’s range.

- Pass `value={112}` for a fixed target or supply `statistic="mean"` or
  `statistic="median"` with the sample you want to summarize. The example
  averages four closing prices to 104.5 USD. Zero counts and `null` is missing.
  The calculation uses original values before applying the axis transform.
- An empty sample, malformed number, invalid domain or result outside the
  displayed range leaves no line or pointing target. The committed description
  reports the unavailable guide.
- By default the caption sits beside the line. Reserve a separate slot with
  `caption` to keep it clear of the data. Specify the left edge, vertical
  centre and available width in plot coordinates. A negative y places it
  above the plot, so leave space in the enclosing SVG. A shortened label
  retains its full text in the accessible name.

## Use the chart’s scales

A `VizCandlestick` supplies the plot’s `width`, `height`, `x` and `y` to its
`guides` callback. For example, `axis="x"` with `domain={x}` and `value={5}`
marks the fifth period, even when an earlier period has a missing price.

In a `VizFrame`, the same callback receives `width`, `height` and `domain`
in shared plot coordinates. Use a numeric span only when it is present.
On a frame with separate y axes, put each y reference on its own layer.

```tsx
import type { VizFrameProps } from 'vizfootprint-ui/frame';
import { ReferenceLine } from 'vizfootprint-ui/reference';

export const atFive: VizFrameProps['guides'] = ({ width, height, domain }) =>
  domain.x && <ReferenceLine viewId="elapsed" axis="x" label="Five seconds" unit="s"
    value={5} width={width} height={height} domain={domain.x} scale={domain.transform?.x} />;
```

## Screen evidence

Give the guide its own `viewId` under [DashboardContextProvider](../chartContext/README.md).
The description identifies the axis, unit and guide type. For a statistic it
also records how many values contributed and how many were missing. A fixed
domain can keep the description unchanged as the measured value moves.

To enable [pointing](../pointer/README.md), register the guide in the
assistant’s `charts` with its own `viewId`, `field: 'reference'`, title and
unit. Pass `screen={assistant.marks('mean-price')}` and use
`prepareWithMeasurements` for a fresh read. The mark carries the exact label
and numeric result. Only the diamond intercepts pointer events. The rule and
caption let the underlying chart handle gestures.

With `includeValues: false` the host can still draw the guide, while the
assistant receives no domain, custom details or measured mark. Use only
authorized text in the label and unit.
