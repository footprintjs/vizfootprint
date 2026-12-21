# Draw a chart from source rows

In a page with the stylesheet and a VizTheme, import the components you use.

```tsx
import { VizBar } from 'vizfootprint/ui/bar';
import { VizLine } from 'vizfootprint/ui/line';

export function Readings() {
  const rows = [
    { id: 1, desk: 'North', day: '2026-03-01', minutes: 4 },
    { id: 2, desk: 'North', day: '2026-03-02', minutes: 8 },
    { id: 3, desk: 'South', day: '2026-03-02', minutes: 2 },
  ];
  return <>
    <VizBar data={rows} x="desk" y="minutes" aggregate="mean" />
    <VizLine data={rows} x="day" y="minutes" aggregate="sum" />
  </>;
}
```

North averages six minutes. On March 2 the line totals ten minutes. Supply a fresh array after a change. An existing session encoding takes precedence over a standalone field. Pass a stable `idField` for hover and evidence if the key is named differently. These charts read the supplied observations locally. Apply permissions and filters before handing over rows.

- Supply only `x` to count rows. With `y`, choose `mean` (default), `sum` or `count` of finite values. Missing values contribute nothing and a missing position interrupts a line.
- For lines, use numbers or ISO dates on x. Add `seriesField`, `selectSeries` and `onEmit` for interactive keys. Use `window` and `onWindow` to control zoom.
- A bar over `Date` cells draws one bar per moment. A press records the range that starts and ends at that moment, because only a range compares dates. A selection holds one date at a time. A drag over several date bars, or a press that would add a second date, records nothing and says why. See [dateBars.ts](dateBars.ts).
- Without `x` the original prepared inputs still work, including categorical lines and grouped bars. For prepared bars, `field` is the source column used in selection events. The label and height come from `category` and `count`.

The [observation reader](../../../../src/data/chartRows/README.md) handles raw cells. Lines use the same gap and position rules as prepared points. Check [rendered marks and context](observations.test.tsx) together.

For a typed wrapper, import `RawBarProps` from `vizfootprint/ui/bar` or `RawLineProps` from `vizfootprint/ui/line`. React’s `ComponentProps` still infers the prepared form for existing callers. Counts are unitless. Blank positions are omitted before grouping. Choose a smaller unit magnitude if a total exceeds the finite number range.
