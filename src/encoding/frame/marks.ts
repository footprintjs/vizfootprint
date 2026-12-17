import { MAGNITUDE_CHANNELS } from '../types.js';

// ── the defaults, spelled once ────────────────────────────────────────────────

/**
 * THE MARKS WHOSE MAGNITUDE IS READ FROM ZERO. A bar's, a histogram bin's and
 * a box's extent ARE the quantity — cut the baseline and the picture overstates
 * a difference by however much was cut. A line or a point encodes POSITION, and
 * an honest line chart may zoom.
 */
export const ZERO_ANCHORED_KINDS: readonly string[] = Object.freeze(['bar', 'histogram', 'boxplot']);

/**
 * Of those marks, the ones whose extent is read on a channel a layer BINDS —
 * and so the only ones a FOLD can anchor. A bar's and a box's extent is the
 * column on its magnitude channel (x on a horizontal bar, y on a vertical one:
 * which is which is decided by the COLUMN, never declared, and a category axis
 * has no zero to reach for anyway).
 *
 * A HISTOGRAM is the one that is not: its extent is the COUNT axis, which is
 * counted from the rows and is never a bound column. The channel a histogram
 * layer does bind is the axis its BINS sit on, and that is a POSITION —
 * anchoring it would stretch an axis of ages from 30 down to 0 and leave a
 * third of the plot empty. The count baseline stays at zero in the CHART
 * (`VizHistogram`, which draws it), which is where that law can see what it is
 * about. Kept as its own list rather than as a `!== 'histogram'`, and pinned to
 * be a subset of {@link ZERO_ANCHORED_KINDS} so the two cannot drift.
 */
const EXTENT_ON_A_BOUND_CHANNEL: readonly string[] = Object.freeze(['bar', 'boxplot']);

/**
 * IS A MARK'S EXTENT READ ON THIS CHANNEL? The one owner of that question, so
 * the def door's law 9 and this fold can never disagree about which channel the
 * marks decide — the def refuses `zero: false` exactly where this says yes.
 *
 * Only a magnitude channel can carry an extent ({@link MAGNITUDE_CHANNELS}): a
 * colour ramp, a shape or a label is not a length, so there is no baseline to
 * cut and nothing for a zero to make honest.
 */
export function zeroAnchorsChannel(chartKind: string | undefined, channel: string): boolean {
  return chartKind !== undefined && EXTENT_ON_A_BOUND_CHANNEL.includes(chartKind) && MAGNITUDE_CHANNELS.has(channel);
}

/**
 * THE MARKS THAT MAY TAKE A SCALE OF THEIR OWN ON A FRAME — and only the FIRST
 * one. A bar of a count on the LEFT with a line of a rate on the right is the
 * commonest two-scale figure there is, and it is honest in that one
 * arrangement: the left axis is where a reader reads an extent from a
 * baseline. A bar on the RIGHT, read against a second baseline behind a line,
 * is exactly the overstatement law 9 exists to prevent — so the right edge
 * stays a position mark's (a line, a point).
 *
 * WHY only a bar, when three kinds are zero-anchored ({@link
 * ZERO_ANCHORED_KINDS}): a box plot and a histogram summarise a DISTRIBUTION
 * on an axis of their own — neither reads as "this much, from zero" beside a
 * second scale — and neither draws a y axis on a frame's edge in this version,
 * so a def that declared one would be refused by the frame that has to draw
 * it. Their half of law 9 is untouched, in the words it always said. Kept as
 * its own list rather than as a `=== 'bar'` for the reason {@link
 * EXTENT_ON_A_BOUND_CHANNEL} is: the two lists differ, and a reader has to be
 * able to see which marks each one names.
 */
const MAY_TAKE_THE_FIRST_SCALE: readonly string[] = Object.freeze(['bar']);

/**
 * The channel a frame's two edges ARE: its y. Left and right are y edges
 * (`AxisSide`, `ui/src/primitives/scales.ts`), so a bar's own scale
 * on any OTHER magnitude channel — a `size` legend, an independent x — is no
 * edge of anything and keeps law 9's original refusal.
 */
const FIRST_SCALE_CHANNEL = 'y';

/**
 * MAY THIS MARK TAKE A SCALE OF ITS OWN HERE, as the FIRST one? The one owner
 * of that question, asked by BOTH twins of law 9 — the def door
 * (`../../def/layers.ts` · `judgeChannelLaws`) and the frame that draws it
 * (`ui/src/contract/renderers.tsx` · `twoScalesRefusal`) — so a def
 * the door accepts is never a frame the renderer refuses.
 *
 * The kind is not optional here, where {@link zeroAnchorsChannel}'s is: that
 * one is asked by the FOLD, over layers a host may hand in with no mark named
 * at all; this one is asked by the two doors, and a layer that named no mark
 * was refused for that on its own line.
 *
 * It answers about the MARK and the CHANNEL only. WHICH layer is first is the
 * DECLARATION's answer, and each twin reads it where it stands: the door off
 * the declared channel list, the frame off what a layer bound (the frame hands
 * its sides out in declaration order, so both are the same order).
 */
export function mayTakeFirstScale(chartKind: string, channel: string): boolean {
  return MAY_TAKE_THE_FIRST_SCALE.includes(chartKind) && channel === FIRST_SCALE_CHANNEL;
}

/**
 * THE WORDS FOR A BAR THAT WOULD TAKE THE SECOND SCALE — one sentence, one
 * owner, said by the def door with its address in front of it and by the frame
 * exactly as it stands (the two twins of law 9 say the same thing, so a reader
 * who fixes the def and a reader who fixes a hand-folded `RenderState.frame`
 * read one sentence, not two spellings of it).
 *
 * `subject` and `holder` arrive already named the way each twin names a layer
 * (`layer "counts"`), and the refusal ends in the two ways out: declare the bar
 * first, or leave the second scale to the line.
 */
export function firstScaleTakenRefusal(subject: string, chartKind: string, holder: string): string {
  return `${subject} is a ${chartKind} with a y of its own, but ${holder} already takes the first scale — a ${chartKind} reads its extent from the LEFT baseline, so declare it first, or give the line the independent y`;
}

// ── zero is a place on the axis (law 12) ──────────────────────────────────────

/**
 * WHICH MARKS DRAW A ZERO GUIDE, AND ON WHICH CHANNELS — the one owner of that
 * question, asked by the def door (`../../def/layers.ts` · `judgeZeroGuide`) and
 * by the frame that has to draw it (`ui/src/contract/renderers.tsx` ·
 * `zeroGuideRefusal`), so a def the door accepts is never a frame the renderer
 * refuses.
 *
 * A POINT (a scatter, under both its names) draws one on either axis: φ against
 * ψ is the figure that asked for this, and both angles are signed. A LINE draws
 * one on y alone — its x is a run of dates or a band of categories, and neither
 * has a zero (a date's epoch zero is 1970, which is an accident of the encoding
 * and not a place a reader reads a sign from).
 *
 * Nobody else, and each for its own reason. A BAR, a HISTOGRAM's count and a
 * BOXPLOT read their extent from a baseline that IS zero
 * ({@link ZERO_ANCHORED_KINDS}) — a second line drawn over that baseline is
 * furniture on top of furniture, saying nothing the axis does not already say.
 * A HEATMAP's channels are two category lists and a ramp; a MAP has regions; a
 * TABLE has rows; a NETWORK's x and y are one spatial substrate with one
 * px-per-unit, where a line at zero marks nothing a reader can read.
 *
 * A Map rather than a record, so a `chartKind` of `"__proto__"` off a hand-
 * written def answers no instead of reaching Object.prototype.
 */
const ZERO_GUIDE_CHANNELS: ReadonlyMap<string, readonly string[]> = new Map([
  ['scatter', ['x', 'y']],
  ['point', ['x', 'y']],
  ['line', ['y']],
]);

/** DOES THIS MARK DRAW A ZERO GUIDE ON THIS CHANNEL? The predicate both twins of law 12 ask — see {@link ZERO_GUIDE_CHANNELS} for the list and the reasons. */
export function drawsZeroGuide(chartKind: string, channel: string): boolean {
  return (ZERO_GUIDE_CHANNELS.get(chartKind) ?? []).includes(channel);
}
