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
- A bar over `Date` cells draws one bar per moment. A press selects that date, Shift adds one and a drag takes all it crosses. The bar stays outlined when the selection comes back from a saved record as ISO text. See [dateBars.test.tsx](dateBars.test.tsx).
- Both charts name the measure in the same words ([measureWords.ts](measureWords.ts)): the statistic and the column, `mean minutes`. The column's declared label and unit are used where there are any, `mean Wait (min)`. Your own unit (`measure.unit` on a bar) replaces the declared one and stands with each value: `mean Wait 3 h`. Your own label (`measure.label` on a bar, `yLabel` on a line) takes the column's place and the statistic stays: `mean Minutes`. So write the label without the statistic. A count has no statistic to add, so your label stands alone, and without one it reads `count minutes`, or `count` for a count of rows.
- Both charts say what they leave out in the same words ([leftOut.ts](leftOut.ts)): missing values, values that are not numbers, rows whose label stands for two different values, and sums too large for a number. The rest is drawn.
- On a line, one number in x puts the axis on numbers. Dates and text in the same column then have no place and are counted. Only rows that can be drawn decide this: a number with no measurement, no series or a label that stands for two values does not.
- On a line with a given category order (`domain={{ categories: [...] }}`) every x is a category. A value the order does not name gets its own slot after it. A `Date` is named by its ISO text there.
- Without `x` the original prepared inputs still work, including categorical lines and grouped bars. For prepared bars, `field` is the source column used in selection events. The label and height come from `category` and `count`.

The [observation reader](../../../../src/data/chartRows/README.md) handles raw cells. Lines use the same gap and position rules as prepared points. Check [rendered marks and context](observations.test.tsx) together.

For a typed wrapper, import `RawBarProps` from `vizfootprint/ui/bar` or `RawLineProps` from `vizfootprint/ui/line`. React’s `ComponentProps` still infers the prepared form for existing callers. Counts are unitless. Blank positions are omitted before grouping. Choose a smaller unit if a sum is too large for a number.
