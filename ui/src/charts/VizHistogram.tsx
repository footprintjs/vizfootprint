/**
 * `<VizHistogram>` — a responsive SVG histogram over HOST-COMPUTED buckets,
 * with a bucket-snapping interval brush. THE PROOF CHART for the primitives
 * tier: it is composed ONLY from the public pieces its five siblings already
 * ride (`../primitives`) — scales + date handling, `useHorizontalBrush` /
 * `BrushOverlay` (the gesture machinery + completion discipline),
 * `AxisLabel` / `useReencodePicker` / `defaultCompat` (the re-encode seam),
 * `keyActivates`, and the contract's `selfSelectedInterval` — no forked
 * internals anywhere.
 *
 * TRANSFORM OWNERSHIP (the load-bearing rule): the chart receives READY bins
 * (`{ x0, x1, count }`, numeric or ISO-date edges — `src/data`'s
 * `equalWidthBins`/`recountBins` is the canonical host helper) and NEVER
 * bins, counts, or re-buckets. Under a crossfilter the HOST recomputes the
 * counts against the same fixed edges (the VizBar recompute pattern) — the
 * edges must stay stable while this chart's own brush is live, or the
 * gesture would move its own target.
 *
 * GESTURES (all through the shared brush primitive — one pointer surface, no
 * competing click handlers):
 *   - drag across buckets → ONE interval emission from the first bucket's
 *     `x0` to the last one's `x1` — SNAPPED to bucket boundaries, so the
 *     filter names edges the host actually computed (the VizLine
 *     snap-to-data discipline); a drag over no bucket emits nothing (never
 *     fabricate);
 *   - click a single bar (the brush primitive's sub-4px tap arm) → that
 *     bucket's interval;
 *   - click the selected bucket AGAIN → the CLEARED interval (`rawValue:
 *     null`), releasing the filter — derived honestly from the fold's own
 *     clause (`selfSelectedInterval`), never from local state.
 * Buckets inside the view's own live interval wear the selection outline.
 * The emitted interval is THE BIN RULE AS A RANGE (`pressedRange` → the
 * library's `binRange`): `[x0, { exclusive: x1 }]`, and `[x0, x1]` when it
 * ends at the last bucket — d3-array's `bin` rule, so a press selects
 * exactly the rows the bars it covers count, and a row on a shared edge is
 * kept by the right-hand bucket alone. The left-out end is drawn hollow.
 *
 * The x axis label is the re-encode affordance (contract mode asks the HOST);
 * the built-in picker rides `defaultCompat`, so the x channel honestly
 * restricts to numeric/date columns. Counts have no axis and no picker —
 * they are the host's aggregate, not an encodable channel.
 *
 * DATE edges ride the same rail VizLine uses: ISO-8601 strings positioned by
 * epoch (`epochOf` — an unparseable edge's bucket is SKIPPED, never guessed)
 * and emitted through the one documented numeric-tuple cast.
 */
import { HISTOGRAM_PAD as PAD } from './chartPads.js';
export type { VizHistogramProps } from './VizHistogram/types.js';
export { VizHistogram } from './VizHistogram/chart.js';

export type { HistogramBinDatum } from './histogramBins.js';

/**
 * THE MARGIN BOX this chart draws inside — and its ONE owner. EXPORTED so a
 * frame can put this chart's plot box exactly where every other layer's is
 * (`VizFrame`): the frame offsets each layer by its own pad, so an alignment
 * computed there can never drift from the box drawn here.
 */
export { PAD };
