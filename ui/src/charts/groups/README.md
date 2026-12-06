# `charts/groups` — the group channel

A bar or a histogram bound on `group` draws one mark per group. The bar puts each category's bars side by side in its band, one sub-slot per group (Vega-Lite's `xOffset`, ggplot2's `position_dodge`, Observable Plot's `fx` within a band). The histogram draws each group's bins over the same shared edges as an outline step, stroke and no fill, so where groups overlap every shape stays visible (Observable Plot's `rectY` + `binX` with `stroke`, ggplot2's `geom_step`, matplotlib's `histtype='step'`).

## Why

Comparing groups inside a category, or the shapes of two distributions, is the commonest figure that a single bar or histogram cannot draw. Stacking hides every group but the first against a shared baseline; filled histograms painted over each other hide the one beneath. Side-by-side bars and overlaid outlines keep every group readable, and colour is never the only cue: each group has its place (a bar's sub-slot) or its dash (an outline), and its name in words.

## The rules (`groups.ts`, the one owner)

- **Order:** first appearance in the rows, the same sub-slot (or dash) for a group in every category. Sort the rows to choose another order.
- **Missing shown as missing:** a category with no row for a group keeps that sub-slot empty; a group with no row for a bin breaks its step there. Neither is drawn as zero.
- **`MAX_GROUPS` = 8:** one hue each from the group palette (`--vzf-group-blue` … `--vzf-group-red`, in the theme with its own dark values), which holds eight hues validated together. A ninth would repeat a colour, so more groups are refused in words with the count, never cut short.
- **Dashes:** solid, dashed, dotted, dash-dot. A group past the fourth is drawn solid and the chart says so.
- **Rows with no group** (null, an empty string, anything that is not a string, a finite number or a boolean) are not drawn and never become a group of their own; the chart counts and says them in its warning list.
- **Words:** each bar's name says its category, group and count (`East, 2024: 12 — selects East`), each histogram column every group's count in it; the chart's name lists the groups; a key names them, inside the chart's box when it stands alone (`GroupKey.tsx`), beside the plot on a frame (the adapter's `seriesKey`).
- **Selection is unchanged:** a press selects the category, a drag a run of categories, a histogram press or drag a bin interval. A point clause carries one field, so a press cannot select one group in one category; the bar's name says what it selects.

Rows arrive host-aggregated, as for any bar or histogram: one row per category and group with its count, or one per bin and group on shared edges.

## Example

```tsx
<VizBar groupField="year" data={[
  { category: 'East', group: '2023', count: 5 },
  { category: 'East', group: '2024', count: 12 },
  { category: 'West', group: '2024', count: 7 },  // West's 2023 place stays empty
]} />

barRenderer();        // with encodings { category: 'region', y: 'count', group: 'year' }
histogramRenderer();  // with encodings { x: 'age', group: 'year' } and rows { x0, x1, year, count }
```

## Files

`groups.ts` the rules and sentences · `bandSlots.ts` a band's sub-slots · `GroupedBand.tsx` one band of bars · `steps.ts` the shared bins and a group's step · `OverlaidBins.tsx` the overlaid histogram's columns and outlines · `GroupKey.tsx` the key in a chart's own box · `GroupRefusal.tsx` the refusal in place of the chart.
