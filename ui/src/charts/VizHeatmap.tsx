/**
 * `<VizHeatmap>` — a 2-D binned heatmap over HOST-COMPUTED cells, composed
 * entirely from the public primitives tier (the VizHistogram proof-chart
 * discipline): scales + date handling + the shared `rampStep` sequential
 * ramp, `AxisLabel` / `useReencodePicker` / `defaultCompat` (the re-encode
 * seam), `keyActivates`, and the contract's `selfSelectedCell`.
 *
 * TRANSFORM OWNERSHIP: the chart receives READY cells (`{ x0, x1, y, count }`
 * — x edges numeric or ISO-date, `y` a category value) and NEVER bins or
 * counts. The canonical host wiring: `equalWidthBins` over ALL rows fixes the
 * x edges, then one `recountBins` per category over the crossfiltered rows —
 * the edges must stay stable while this chart's own selection is live, or the
 * gesture would move its own target (the VizHistogram rule, one dimension up).
 *
 * v1 SCOPE (numeric/date × category, deliberate): the WIRE beneath already
 * carries any side mix — a cell side is an interval or a point value
 * (src/data `CellSide`), so a future numeric×numeric heatmap needs ZERO wire
 * change; the restriction is pure chart geometry. Category rows are the
 * dashboard's dominant ask (they crossfilter the bar chart's own vocabulary),
 * and category labels double as honest row headers — a second bucketed axis
 * would also need its own edge-stability story, so it waits for a real need.
 *
 * GESTURE (D30 — the compound cell): click a cell → ONE cell emission
 * `{ rawValue: [[x0, { exclusive: x1 }], y], encoding: { kind: 'cell',
 * fields: [xField, yField] } }` — one gesture, ONE commit ("price at least
 * 100, less than 150 AND category Formal"). The x side is the bucket as the
 * bins COUNT it (`binRange`, the library's one owner, d3-array's rule): a
 * column leaves out its top edge, which the next column counts, and the last
 * column keeps it, `[x0, x1]`, so a press selects exactly the rows its cell
 * counts; which column is last is read off the edges. Every cell inside the
 * cell in force is OUTLINED (by position, whatever range was recorded); a
 * cell says "click to clear" and is `aria-pressed` only when its press lands
 * the range in force, and that press emits the CLEARED cell (`rawValue:
 * null`), releasing BOTH constraints — derived honestly from the fold's own
 * clause (`selfSelectedCell`), never local state. Cells are
 * keyboard-focusable; Enter/Space selects.
 *
 * COLOR: the shared quantized five-step sequential ramp (`--vzf-seq-1..5`,
 * the map's magnitude scale — `rampStep` is single-sourced in primitives).
 * Zero-count cells wear the honest neutral (`--vzf-map-empty` + dashed edge,
 * the map precedent) — never step 1, which means "low", not "none".
 *
 * Both axis labels re-encode: x restricted to numeric/date columns
 * (`defaultCompat`), y to category/numeric columns (its own compat — a
 * boolean/unknown column has no honest row vocabulary).
 */
export type { HeatmapCellDatum, VizHeatmapProps } from './VizHeatmap/types.js';
export { VizHeatmap } from './VizHeatmap/chart.js';
