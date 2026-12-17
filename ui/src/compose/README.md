# Compose measured marks

For a line with a confidence ribbon and custom point markers, use [XYPlot](xy/README.md).

For coordinated views, start with [the shared period control](period/README.md), [record and group previews](links/README.md) or [reopening a geographic finding](geography/README.md).

Import this entry when a dashboard needs a custom quantitative chart. It draws
one horizontal scale and a separate band per visible observation in each
layer. For overlaid series, shared axes and independent y scales, use the
[layer renderer](../contract/layers/README.md).

```tsx
import { Plot, Layer, Stem, Dot, Rule } from 'vizfootprint/ui/compose';

export function Routes() {
  const data = [{ id: 'north', route: 'North', rate: 73 },
    { id: 'east', route: 'East', rate: 0 }, { id: 'west', route: 'West', rate: null }];
  return <Plot id="delivery" title="On time" keyField="id" data={data}
    width={370} height={180} domain={[0, 100]}>
    <Layer id="rates" category="route" value="rate" unit="%">
      <Stem /><Dot />
    </Layer>
    <Rule value={80} label="Goal" />
  </Plot>;
}
```

Give each layer a stable name and distinct string or finite numeric record
keys. Values must be finite numbers. A missing key, category or measurement
or a value outside the declared domain contributes one omission. Zero is
visible. A stem and dot count once. A guide adds no observation. Use one
of Dot, Bar or Glyph per layer. Bars start at zero and cannot take a stem. A Glyph receives a
function that draws one visible, centred SVG shape at the origin. The
wrapper owns the measurement, keyboard target and accessible name.
Arbitrary SVG outside this contract contributes no evidence.

Use ChartFrame from `vizfootprint/ui/frame` for a responsive cell. Allow
at least 180 pixels wide and 54 plus 24 pixels per row high. Each drawn
observation takes one row. An empty layer uses a single row to show its
name and omission count while the remaining layers stay readable.
A smaller picture retires its measurements. Use the host's existing
pagination or filtering before binding dense data.

## Context and interaction

With a [dashboard provider](../chartContext/README.md), the example registers
one description at `layerAddress('delivery', 'rates')` from `vizfootprint/def`.
Declare that address in the provider's `expectedCharts` above lazy loads
and error boundaries. A missing layer then makes coverage incomplete.
Give the [assistant](../pointer/README.md) a separate grant for each
authorized address. Put description-only addresses in `describeOnly`.
For measured layers pass a stable `screen` function to Plot that resolves
only granted addresses to `assistant.marks(address)`. Set `includeValues`
to false to withhold domains, custom details and measurement refs.
Keep keys private and label every measured mark unambiguously.

Read `prepareWithMeasurements` after commit. A fixed scale can keep the
same description when an observation changes. Retain both chains only
after delivery and discard old answers after a revision change. The host
owns viewer authorization and advances its revision when the picture changes.

A Layer's optional `onSelect` receives the typed key, or null when the
selected observation is activated again. Route it through the existing
selection port once and reflect the committed value with `selectedKey`.
For temporary emphasis supply `recordRef={key => links.bind(view, key)}`
with one [`createRecordLinks()`](links/README.md) per authorized dataset. Clear the link set
at withdrawal. No history write occurs during a preview.
