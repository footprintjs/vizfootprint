/**
 * `<VizBar>` — a responsive SVG bar chart (count by category), click-to-select.
 * Controlled: bar heights come from `data` (host-aggregated counts — the
 * transform-ownership rule: this chart never bins or counts), the outline
 * from `selected`, OR — RP-1 — from the clause-addressable `selection`'s own
 * point clause when `selected` is omitted. A click emits the R3 POINT shape
 * `{ rawValue: category, encoding: { kind:'point' } }` — the chart never
 * builds a clause. The category axis label is an interactive affordance:
 * `onReencodeRequest` asks the HOST (contract mode); otherwise it opens the
 * built-in {@link EncodingPicker} for the categorical channel.
 *
 * A MARK A READER IS MEANT TO PRESS MUST BE REACHABLE. The drawn bar is a poor
 * target — 185 categories in a 940px pane make it ~5px wide, and a bar of 2 in
 * a chart of 200 is ~3px tall — so each bar carries a TRANSPARENT POINTER
 * TARGET over its whole slot column (`pointerTargetWidth`, the WCAG 2.2 AA
 * floor of 24, or the SLOT when the slot is narrower) and the bar itself is
 * drawn exactly as the data says: a hit area is not a mark. Bounded by the
 * slot because overlapping targets would land a press on a NEIGHBOUR, and
 * when the slot is under the floor the chart says so (`crowdedMarksNote`) in
 * the picture and in its accessible name.
 *
 * ON A FRAME it draws the guide it is told to (`axes`): both its own, none at
 * all while the frame draws one merged guide — or, with `axes="y"`, its COUNT
 * axis alone on the LEFT edge, from zero, in the hue the frame handed it. That
 * last one is the two-scale figure a bar may stand in: bars of a count on the
 * left with a line of a rate on the right (a bar takes the FIRST scale and
 * never the second — `mayTakeFirstScale`, the one predicate the def door and
 * the frame both ask).
 */
import { BAR_PAD as PAD } from './chartPads.js';
export { VizBar } from './VizBar/chart.js';

export type { BarDatum, VizBarProps } from './barProps.js';

/**
 * THE MARGIN BOX this chart draws inside — and its ONE owner. EXPORTED so a
 * frame can put this chart's plot box exactly where every other layer's is
 * (`VizFrame`): the frame offsets each layer by its own pad, so an alignment
 * computed there can never drift from the box drawn here.
 */
export { PAD };
