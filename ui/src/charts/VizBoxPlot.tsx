/**
 * `<VizBoxPlot>` — a responsive SVG box plot over HOST-COMPUTED summary
 * statistics, composed entirely from the public primitives tier (the
 * VizHistogram/VizHeatmap proof-chart discipline): scales + date handling,
 * `AxisLabel`/`useReencodePicker`/`defaultCompat` (the re-encode seam),
 * `togglePointEmission`/`selectedValue`/`keyActivates` (the VizBar/VizMap
 * point-select language) — no forked internals anywhere.
 *
 * STATISTICS AS RENDER DATA (the load-bearing rule): the chart receives READY
 * `BoxPlotDatum[]` — one summary per category; `src/data`'s `boxSummary` is
 * the canonical host helper (type-7 quartiles, Tukey whiskers, listed
 * outliers) — and NEVER computes a quantile, a fence, or an outlier test
 * itself. Under a crossfilter the HOST recomputes each category's summary
 * from its own recomputed value array (the VizBar recount pattern, one tier
 * up: a summary, not a count).
 *
 * GESTURE: click a box → the R3 POINT emission `{ rawValue: category,
 * encoding: { kind: 'point', field: xField } }` (`togglePointEmission` — the
 * VizMap language); clicking the SELECTED category again emits the CLEARED
 * point (`rawValue: undefined`), releasing the filter — the outline and the
 * toggle comparison both derive from the fold's own point clause
 * (`selectedValue`, which reads `selfSelectedValue` when `selected` is
 * omitted), never local state. Boxes are keyboard-focusable; Enter selects.
 *
 * OUTLIERS (honest v1 scope): each outlier renders as its own dot, hoverable
 * via `<title>`/`aria-label` — but it carries NO click handler and NO
 * `tabIndex`. An outlier is evidence about the CATEGORY's distribution, not
 * an addressable row of its own; v1 does not invent a per-outlier selection
 * kind the R3 rail has no vocabulary for. Clicking anywhere in the category's
 * column (box, whiskers, OR an outlier dot) selects the whole category, same
 * as VizBar/VizMap.
 *
 * Axis labels both re-encode: y is restricted to numeric/date columns
 * (`defaultCompat` — the scatter/histogram rule, since y is the encoded
 * VALUE); x accepts string or numeric columns (its own compat, the
 * VizHeatmap `y`-channel precedent — x is the row CATEGORY, not a
 * positional channel).
 *
 * CATEGORY LABELS ARE WIDTH-AWARE (`fitCategoryLabel`): a squeezed cockpit
 * cell truncates each label to what its OWN band fits, honestly, rather than
 * letting neighbours' text collide — the VizHeatmap row-label discipline,
 * applied per-band; the full name always rides the hit column's
 * `aria-label`/`title`.
 */
import { BOXPLOT_PAD as PAD } from './chartPads.js';
export type { BoxPlotDatum, VizBoxPlotProps } from './VizBoxPlot/types.js';
export { VizBoxPlot } from './VizBoxPlot/chart.js';

/**
 * THE MARGIN BOX this chart draws inside — and its ONE owner. EXPORTED so a
 * frame can put this chart's plot box exactly where every other layer's is
 * (`VizFrame`): the frame offsets each layer by its own pad, so an alignment
 * computed there can never drift from the box drawn here.
 */
export { PAD };
