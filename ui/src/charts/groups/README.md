# `charts/groups` — the group channel

A bar or a histogram bound on `group` draws one mark per group. The bar puts each category's bars side by side in its band, one sub-slot per group (Vega-Lite's `xOffset`, ggplot2's `position_dodge`, Observable Plot's `fx` within a band). The histogram draws each group's bins over the same shared edges as an outline step, stroke and no fill, so where groups overlap every shape stays visible (Observable Plot's `rectY` + `binX` with `stroke`, ggplot2's `geom_step`, matplotlib's `histtype='step'`).

## Why

Comparing groups inside a category, or the shapes of two distributions, is the commonest figure that a single bar or histogram cannot draw. Stacking hides every group but the first against a shared baseline; filled histograms painted over each other hide the one beneath. Side-by-side bars and overlaid outlines keep every group readable, and colour is never the only cue: each group has its place (a bar's sub-slot) or its dash (an outline), and its name in words.

## The rules (`groups.ts`, the one owner)

- **A group is its value, with its type** (SameValueZero, as a selection compares a row's key; a date by its instant). One owner, in the library: `groupValueOf` (`vizfootprint/def`, from `src/encoding/groupValues.ts`). The frame fold and these charts read the same owner. `1` and `"1"` are two values. Because they print alike, a reader could not tell their bars, colours or key entries apart, so the chart is refused in words naming both values and their types. It never merges them into one group, and never draws one and drops the other. The law is frame-wide: `1` in one layer and `"1"` in another refuse the frame, naming the layers, and so do grouped layers bound to different columns.
- **Order, one owner (`groupOrder`):** group n takes sub-slot n, hue n and dash n. The host hands the order as `ChartDomain.groups`. The frame fold makes the `group` channel a LIST of its groups whatever the column's type (text, number, date or boolean), sorted, over the unfiltered table. The supply doors fold it for every view that binds `group`: `frameFor` for layers, and `viewFrameFor` for a plain view even when nothing was declared. Every grouped layer gets that list, then any group the layers hold that it does not name, sorted. So a group keeps its sub-slot and colour across filters, updates and layers. A group of the list with no row here keeps its empty sub-slot and its key entry, draws no outline, and the chart's name says `(no rows for 2023)`. The frame's key lists each group once, under the grouped column. **Only a host that passes rows by hand with no domain** gets the fallback: the groups those rows hold, sorted (numbers ascending, then dates ascending, then booleans, then text by code unit). Row order never matters there, but a group a filter removed gives up its place.
- **One mark per place:** the chart never aggregates, so two rows for one category and group draw the first (what an ungrouped bar shows for a repeated category) and the rest are named in the warning list (`1 bar repeats a category and group already drawn and is not drawn (the first is): East · 2024: 9.`). The same holds for two bins of one group on one pair of edges.
- **One set of bin edges:** the histogram never bins, so it cannot move a group onto the others' edges. Two bins either share both edges or do not overlap; when they overlap without sharing them (one group's 0–10 against another's 5–15), the chart is refused in words naming the groups and edges. A group that lacks a bin the others have is not an overlap: that bin is drawn missing.
- **Missing shown as missing:** a category with no row for a group keeps that sub-slot empty; a group with no row for a bin breaks its step there. Neither is drawn as zero.
- **`MAX_GROUPS` = 8:** counted over the whole order, including given groups with no rows; one hue each from the group palette (`--vzf-group-blue` … `--vzf-group-red`, in the theme with its own dark values), which holds eight hues validated together. A ninth would repeat a colour, so more groups are refused in words with the count, never cut short.
- **`groupColor(names, name, colorOf?, fallback?)`** from `vizfootprint/ui` gives a companion key or table the same CSS colour as the chart. Pass the names in drawing order, including any empty slots. An optional `colorOf` supplies a host colour for each known group. For a table that may render without the UI stylesheet, supply `slateLight.colors` as the fallback. Unknown names and slots past eight return `undefined`.
- **Dashes:** solid, dashed, dotted, dash-dot. A group past the fourth is drawn solid and the chart says so.
- **Rows no group stands for** are not drawn and never become a group of their own. Each kind is counted and said in its own true words in the warning list, and a present value is never called missing:
  - null or undefined: `1 bar has no value in "year"`;
  - empty or blank text: `1 bar has empty text in "year"`;
  - NaN, an infinity or an invalid date, named as it is: `2 bars have a value in "year" that no group can stand for (NaN and Infinity)`.
- **A value that is no category** (an object or an array) refuses the chart: `"year" holds {"y":2024}, which is not a category — a group value must be text, a number, a boolean or a date.`
- **Words:** each bar's name says its category, group and count (`East, 2024: 12 — selects East`), each histogram column every group's count in it; the chart's name lists the groups; a key names them, inside the chart's box when it stands alone (`GroupKey.tsx`), beside the plot on a frame (the adapter's `seriesKey`).
- **Selection is unchanged:** a press selects the category, a drag a run of categories, a histogram press or drag a bin interval. A point clause carries one field, so a press cannot select one group in one category; the bar's name says what it selects.
- **A selected bin is marked without hiding a group.** It wears the ungrouped histogram's selection, an ink stroke with no fill, round the bar it would draw: as tall as the bin's tallest group, drawn under the outlines (`.vzf-hist-selected`). The bin's column keeps `aria-pressed` and its words, and paints nothing, so no group's outline is covered. The outline is never shorter than 4 px (`MIN_SELECTED_HEIGHT`, [`../selectedBin.tsx`](../selectedBin.tsx)), so a selected bin whose groups all count zero is still seen selected, as a short outline on the baseline.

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

`groups.ts` the rules and sentences (its four dashes serve the kinds of edges too, `../edgeKinds`) · `plan.ts` what a grouped chart draws (read by the chart and its adapter's words alike) and the shared-edges check · `bandSlots.ts` a band's sub-slots · `GroupedBand.tsx` one band of bars · `steps.ts` the shared bins and a group's step · `OverlaidBins.tsx` the overlaid histogram's columns and outlines · `GroupKey.tsx` the key in a chart's own box · the refusal in place of the chart is [`../refusal/ChartRefusal.tsx`](../refusal/ChartRefusal.tsx), shared with every chart.
