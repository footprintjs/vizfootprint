/**
 * `<VizScatter>` — a responsive SVG scatter (x × y, coloured by category) with a
 * brush on one axis (horizontal by default) or on both (a box). It is a CONTROLLED component and a REFERENCE IMPLEMENTATION
 * of the renderer contract (RP-1): dimming comes from the clause-addressable
 * `selection` — the chart folds every OTHER view's clause over each datum's
 * source `row` (dim under everyone's brush but my own; the self clause is
 * excluded by `keepPredicate`), never from a host-computed flat keep-predicate.
 * The regression overlay comes from `regression`. On brush it emits the R3
 * shape `{ rawValue, encoding }` in DATA space (never pixels) — the chart
 * NEVER builds a clause. On either axis it draws a ZERO GUIDE when it is told
 * to (`ChartDomain.zeroGuide`, law 12) — one line where a signed scale crosses
 * zero, so positive and negative read as two sides of an origin; a φ-against-ψ
 * plot is the figure that asked for it, and an axis with no zero on it is
 * refused in words rather than given a line at its edge.
 *
 * Each axis label is an interactive affordance: with `onReencodeRequest` it
 * ASKS THE HOST (the contract's `reencodeRequest` verb — the host owns the
 * picker); otherwise it opens the built-in {@link EncodingPicker} (the React
 * convenience layer).
 *
 * Composed from the chart primitives (`../primitives`): scales +
 * `usePlaneBrush` (the gesture machinery + completion
 * discipline) + `useBrightPredicate`/`dimClass` (self-excluded dim-not-hide) +
 * `AxisLabel`/`useReencodePicker` (the re-encode seam).
 *
 * COLOURED BY A GROUP, IT DRAWS THE LEGEND BAND (`./legend`) above its
 * plot: each group, its count of the points painted, and `n of m` under a
 * selection made elsewhere; with `selectGroups` an entry's press lands the act a
 * press on that category's bar lands, and the locate port finds the entry.
 *
 * ITS POINTS ARE THREE DRAWINGS (`./markLayers`): all the points, memoised on
 * the data, the encoding and the plot's size; the selection's dimming laid on
 * them, decided again only when the selection changes; and the hover laid on
 * them from an index of row ids. A hover or a selection change rebuilds no
 * point it does not change. Past `WHOLE_DRAW_MARKS` points the first drawing
 * is done in slices through the frame scheduler, and the chart says how far
 * it has come until its last point is in.
 */
import { POINT_PAD as PAD } from './chartPads.js';
export type { ScatterDatum, RegressionGeom, VizScatterProps } from './VizScatter/types.js';
export { scatterBrushMode } from './VizScatter/marks.js';
export { VizScatter } from './VizScatter/chart.js';

/**
 * THE MARGIN BOX this chart draws inside — and its ONE owner. EXPORTED so a
 * frame can put this chart's plot box exactly where every other layer's is
 * (`VizFrame`): the frame offsets each layer by its own pad, so an alignment
 * computed there can never drift from the box drawn here.
 */
export { PAD };
