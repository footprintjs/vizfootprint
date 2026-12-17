# Candlestick chart

Import this entry only on pages that show prices. Each period has one selectable
candle and four independently measurable endpoints. The example uses synthetic
prices. Import `vizfootprint/ui/styles.css` once in the host.

```tsx
import { useState } from 'react';
import { VizCandlestick, type Candle } from 'vizfootprint/ui/candlestick';

const prices: readonly Candle[] = [
  { period: 'Mon', open: 24, high: 33, low: 23, close: 30 },
  { period: 'Tue', open: 30, high: 32, low: 25, close: 26 },
  { period: 'Wed', open: 26, high: 28, low: 22, close: 26 },
];

export function PriceHistory() {
  const [period, select] = useState<string | null>(null);
  return <VizCandlestick viewId="prices" title="Daily prices" unit="USD"
    width={320} height={212} data={prices} selected={period} onSelect={select} />;
}
```

The opening tick extends left and the closing tick extends right. A hollow body
shows a rise, a filled body a fall, and a horizontal stroke an unchanged close.
The wick caps show high and low. Even when all four prices coincide, their
horizontal positions are distinct. Click, Enter or Space selects a period.
Activating it again requests `null`. The chart reflects the host's accepted
`selected` value. Omit `onSelect` for a read-only picture.

## Data and scales

Pass one plain record per period in display order. Use distinct, nonblank
period names up to 150 UTF-16 units. A duplicate after trimming makes the
chart unavailable. A missing or invalid period name, nonfinite or absent
price, or open or close outside the low–high interval leaves a gap. A fixed
`domain={[low, high]}` also leaves a gap for candles extending beyond the
scale. The omission count is in periods. No complete periods yields a visible
status instead of a fictitious price axis.

Allow at least 130 pixels of height and `max(180, 64 + 32 × periods)` pixels
of width. For SVG guides supply `guides={({ width, height, x, y }) => …}`.
The origin is the plot's top left. The horizontal domain is 0.5 through
the number of periods plus 0.5. Centres are 1, 2, 3 and so on, including
gaps. The price domain rises from bottom to top. A caption at plot y = −13
has room from x = 45 to the right edge. Keep decorative guides transparent
to pointer events. A measured reference needs its own address and grant.

## Screen evidence

Under [DashboardContextProvider](../chartContext/README.md) the chart publishes
one custom description with `details.glyph` set to `candlestick`. Declare
`prices` in the provider's `expectedCharts` above a lazy boundary. To grant
measurements, register that view with the [assistant](../pointer/README.md)
using field `period` and the chart's title and unit. Pass
`screen={assistant.marks('prices')}` to the chart. Each complete candle adds
four marks, in open, high, low and close order. Use the exact label, such as
`Mon · close`, from a fresh measurement. All four share the selection outline.
For a question about closing prices, compare only the close marks. Ranking
all four fields together answers a different question. Five periods give 20 marks. The ordinary dashboard read accepts up to 24
marks across all charts. Page or narrow the data for larger pictures.

With `includeValues: false`, the provider withholds domains, selection values,
custom details and measurement refs. Keep the host's permission checks in
place. After an edit, read both the description and measurements again.
A fixed axis can leave the description unchanged while a price moves.
