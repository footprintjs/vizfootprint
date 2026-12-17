/**
 * `<VizLine>` — a responsive SVG series (mean of a numeric column per x
 * bucket, optionally split into coloured series) with a horizontal BRUSH.
 *
 * THREE KINDS OF X, AND THE KIND DECIDES THE CLAUSE (see `xKindOf`, the one
 * owner of "which x am I on"): a RUN OF DATES emits an interval of ISO dates,
 * a RUN OF NUMBERS emits an interval of NUMBERS, and a BAND emits the match
 * its slots speak. An interval addresses the axis it was drawn on or the
 * gesture is decoration.
 * Controlled like its siblings: the consumer passes the (already
 * crossfiltered) raw points and the chart renders them — its own line
 * recomputes under other views' selections because the CONSUMER recomputes
 * `data`, exactly the {@link VizBar} pattern.
 *
 * AGGREGATION (design call): the chart takes RAW points and draws the MEAN of
 * `value` per distinct `date` (per series). Raw multi-row-per-date data would
 * zigzag vertically (several y at one x) and a per-bucket SUM would conflate a
 * crossfilter's row-count effect with magnitude; the mean keeps y in data
 * units and lets the line's SHAPE change honestly under selections. The
 * bucket is the data's own date granularity — the chart never invents a
 * coarser bucketing.
 *
 * A RUN OVER NUMBERS EMITS NUMBERS — the numeric arm, and the defect that
 * bought it. On a consumer's page two line charts invited a drag over a
 * residue-number axis. The brush DREW, the gesture FIRED, and nothing
 * happened: 162 marks before the drag and 162 after, with the session's own
 * refusal ledger climbing once per drag (3 at boot, 4 after one). The cause
 * was HERE: this chart positioned every run through `epochOf` — date
 * semantics — and snapped each endpoint to the nearest distinct data DATE, so
 * a numeric axis was handed a clause of date-shaped STRINGS, which a numeric
 * column cannot answer.
 *
 * THE EARLIER RECORDED CAUSE WAS WRONG, twice: two briefs before this one said
 * the x was a BAND and the band brush was built on that reading. The band arm
 * below earns its place (it shipped law 13's door and the `declared-delivered`
 * conformance step) but it never addressed this, and it is recorded here
 * because a wrong recorded cause is worse than none — the next reader builds
 * on it. What a numbers axis was actually doing before this arm, measured over
 * residues 1…241 through `Date.parse`: 1–12 landed in the twelve months of
 * 2001, 13–31 were UNPARSEABLE and silently dropped (19 residues gone from the
 * picture), 32–68 became 2032–2068, 69–99 became 1969–1999 and 100–241 became
 * the years 0100–0241 — four blocks in the wrong order, so residue 107 was
 * drawn to the LEFT of residue 99. The line a reader was reading was not the
 * data's shape at all.
 *
 * Its three rules, each of them a test. THE BOUNDS ARE THE AXIS'S, NOT THE
 * MARKS': a numeric drag emits the span the pointer COVERED — the scale's
 * inverse of each end (`pointerValue`: the axis's own end where the pointer was
 * held at the plot's edge), never snapped to a mark and never rounded. The date arm
 * snaps because its rail is STRINGS (an invented ISO string can be a format
 * the column never uses, and lexicographic order then disagrees with
 * chronology); numbers have no such hazard — the interval predicate compares
 * numerically — and a declared `bounds` lets a reader drag where no mark sits,
 * where snapping would move the clause to a distant mark, or collapse both
 * ends onto ONE mark: a clause the reader did not make. ORDER IS THE AXIS'S:
 * the bounds come back ascending whichever way the pointer went. EMPTY IS AN
 * ANSWER: a span that covers no data value emits NOTHING and says so
 * (`valuesCovered` + `noValuesCoveredNote`, the band arm's own shape, its own
 * words). A TAP clears, exactly as on a run of dates — the brush primitive's
 * default arm, untouched: a band's tap selects a SLOT because a slot is a
 * tiled target a drag alone could barely reach, and a run has no tiles, so the
 * nearest-mark guess would be the very clause the bounds rule refuses.
 *
 * AND IT ROUND-TRIPS: the numeric interval comes back through the read door
 * and this chart outlines the points inside it (`selfSelectedInterval`, the
 * one owner — the histogram's own law for the same clause).
 *
 * BRUSH → EMISSION on a run of DATES (design call): dates are ISO-8601 STRINGS and the brush
 * emits `{ rawValue: [startISO, endISO], encoding: { kind: 'interval', field } }`
 * with bounds SNAPPED to the data's own date values (nearest distinct date per
 * endpoint) — the emitted strings are actual column values, so the string
 * interval predicate (src/data, lexicographic == chronological for ISO-8601)
 * compares formats that always agree. A sub-4px drag clears (null interval),
 * matching {@link VizScatter}. `src/selection/emission.ts`'s `ChartEmission` types the
 * interval tuple numerically (it predates date intervals); the ISO pair rides
 * the same rail via one documented cast — the src/data seam (`IntervalClause`)
 * types and evaluates `[string, string]` correctly.
 *
 * A ZERO GUIDE ON THE VALUE AXIS (`ChartDomain.zeroGuide.y`, law 12), when the
 * chart is told to draw one: a difference, a log ratio or a z-score over time
 * crosses zero and the SIGN is the reading. Its x takes none — a run of dates
 * has no zero a sign is read from and a band of categories has none at all —
 * which is the same channel the logarithm is honoured on here, for the same
 * reason.
 *
 * Axis labels open the {@link EncodingPicker}: x offers DATE-capable columns
 * AND category columns (a string or a boolean — the band arm below), y only
 * numeric ones — disabled-with-reason via {@link lineCompat}.
 *
 * A LINE ON A BAND (the same component, a second arm of {@link LinePoint}):
 * band versus run is a property of the x COLUMN, not of the mark. A point may
 * carry a `category` instead of a `date`, and when the chart is handed a band
 * order (`domain.categories`, the frame's fold) or its points carry categories,
 * its x IS a band: each point sits at its slot's CENTRE in the band's order
 * (`bandOrder` — a category the order did not name is appended, never
 * dropped), the segments between are connectors drawn in slot order, and they
 * claim nothing between slots, because on a band there is no between — a slot
 * with no point is a GAP, and the segments on either side stop at their own
 * points (a line does not invent a value for an empty slot). The axis is the
 * band's labels, fitted the way a bar chart fits its own (`namesMargin`). Ticks,
 * padding and the logarithm are y's business only; a band has none of them.
 * The navigate window is a run's: a band has no between to window.
 *
 * A BAND IS A RANGE TOO (law 13) — the BAND BRUSH. Dragging across slots is a
 * meaningful gesture and this chart draws it, on a band exactly as on a run;
 * only the CLAUSE differs, because an interval has no meaning on a band (the
 * string interval predicate compares lexicographically, not in slot order). A
 * drag selects THE SLOTS WHOSE POINTS IT CROSSES — `slotsCovered`
 * (`../primitives/scales.ts`, the one owner of that question, which reads the
 * same `bandCentre` the points are drawn at) — and lands them as the MATCH a
 * band already speaks (`matchEmission`), which is the very clause `VizBar`'s
 * own drag over one band lands, so two charts over one band cannot mean two
 * different things. The order is the BAND'S (`bandOrder`), so a right-to-left
 * drag and a left-to-right one over the same slots are one selection. A drag
 * that crosses no point selects nothing and SAYS SO (`noSlotsCoveredNote`,
 * announced) rather than emitting an empty keep-list.
 *
 * A MARK A READER IS MEANT TO PRESS MUST BE REACHABLE — the sub-4px release (the
 * brush's TAP arm) SELECTS THE SLOT UNDER THE POINTER on a band (`tapSlot`),
 * landing the clause `VizBar`'s own click lands (`clickEmission` against this
 * view's live set). It used to release the match, which left a 5px slot
 * reachable by nothing but a drag; the release now lives where every other
 * chart puts it — click the selected slot AGAIN and it clears. No geometry
 * moved for it: a band line's hit surface is the svg-level brush, whose slots
 * TILE the plot, so the slot IS the target and two targets can never overlap.
 * What a narrow slot cannot promise is WHICH slot a press lands in, and that
 * the chart says out loud (`crowdedMarksNote`) instead of pretending.
 *
 * ITS POINTS ARE THREE DRAWINGS (`./markLayers`): all the points (each
 * series' path and its dots), memoised on the data, the encoding and the
 * plot's size; the view's own selection laid on the dots, decided again only
 * when the selection changes; and the hover laid on the dots and on each
 * series' path from an index of row ids. Past `WHOLE_DRAW_MARKS` points the
 * first drawing is done in slices through the frame scheduler, series by
 * series: each slice adds its dots and the stretch of path that reaches them,
 * and the chart says how far it has come until its last point is in.
 */
import { LINE_PAD as PAD } from './chartPads.js';
export type { DatedLinePoint, BandLinePoint, NumericLinePoint, LinePoint, VizLineProps } from './VizLine/types.js';
export { VizLine } from './VizLine/chart.js';

export { runPositionOf } from './line/geometry.js';
export { lineCompat } from './lineCompat.js';

/**
 * THE MARGIN BOX this chart draws inside — and its ONE owner. EXPORTED so a
 * frame can put this chart's plot box exactly where every other layer's is
 * (`VizFrame`): the frame offsets each layer by its own pad, so an alignment
 * computed there can never drift from the box drawn here.
 */
export { PAD };
