import { isObject } from '../record.js';
import { type FrameBinder, mayBind } from './binders.js';
import type { MintedTable } from '../builtinAnalyses.js';
import {
  MAGNITUDE_CHANNELS,
  needsANumberRefusal,
  boundsFitACount,
  COUNT_MARKS,
  countBoundsRefusal,
  POSITIONAL_CHANNELS,
  drawsZeroGuide,
  zeroGuideKindRefusal,
  ZERO_ANCHORED_KINDS,
  zeroAnchorsChannel,
  mayTakeFirstScale,
  firstScaleTakenRefusal,
  noZeroOnALogAxis,
  logOnExtentRefusal,
  histogramCountLogRefusal,
} from '../../encoding/index.js';
import { LOG, isBoundsPair } from './resolution.js';
import { targetProblem } from '../yTarget.js';
import { judgeNumberColumns, judgeSharedColumns, declaredFacet } from './columns.js';

/** The Wickham default, stated where the validator needs it — the FOLD's copy is `zeroPolicyFor`/`resolutionFor` (`../../encoding/frame.ts`), which is the one that produces numbers. */
const SHARED_BY_DEFAULT = { mode: 'shared' } as const;

/**
 * The resolution a channel is judged under: the declared one, the Wickham
 * default where none was declared, or `undefined` for one already refused as
 * malformed. On a LAYERLESS view every entry is read as shared — the mode was
 * refused by name, and judging its channel laws twice for one mistake would
 * say the same thing in two sentences.
 */
export function resolutionOf(raw: Record<string, unknown>, channel: string, layerless: boolean): Record<string, unknown> | undefined {
  const decl = raw[channel];
  if (decl === undefined) return SHARED_BY_DEFAULT as unknown as Record<string, unknown>;
  if (!isObject(decl)) return undefined;
  if (layerless) return { ...decl, mode: 'shared' };
  if (decl.mode !== 'shared' && decl.mode !== 'independent') return undefined;
  return decl;
}

/** Laws 8–12 for one channel: who may take a scale of their own, who keeps one zero, which columns may share, what a logarithm may be asked to place, and who may be told to draw its zero. */
export function judgeChannelLaws(at: string, channel: string, resolution: Record<string, unknown>, binders: readonly FrameBinder[], data: unknown, minted: ReadonlyMap<string, MintedTable>, problems: string[]): void {
  if (MAGNITUDE_CHANNELS.has(channel)) judgeZeroAnchoredMarks(at, channel, resolution, binders, problems);
  if (resolution.transform === LOG) judgeLogarithm(at, channel, resolution, binders, data, minted, problems);
  if (resolution.target !== undefined) {
    const problem = targetProblem(resolution.target, channel, resolution.mode === 'independent', binders);
    if (problem !== undefined) problems.push(`${at}.target: ${problem}`);
    else judgeNumberColumns('target', at, channel, binders, data, minted, problems, (resolution.target as { layerId?: string }).layerId);
  }
  if (resolution.zeroGuide === true) judgeZeroGuide(at, channel, binders, problems);
  if (isBoundsPair(resolution.bounds)) judgeBounds(at, channel, resolution.bounds, resolution.transform, binders, data, minted, problems);
  if (typeof resolution.zero === 'boolean') judgeNumberColumns('zero', at, channel, binders, data, minted, problems);
  if (resolution.mode === 'shared') judgeSharedColumns(at, channel, binders, data, minted, problems);
}

/**
 * LAW 14: WHAT THE QUANTITY CAN BE — the two facts about a declared extent
 * that the door can only learn from the COLUMNS and the CURVE. The shape is
 * already known good ({@link isBoundsPair}, asked by the caller), so a
 * malformed pair is refused once and never judged again through its laws — the
 * arrangement every other law here keeps.
 *
 *   a. A NUMBER AXIS. Bounds ARE numbers, so the column has to be one: on a
 *      date or a category they would be read as nothing at all, and a declared
 *      fact that reaches no picture is the defect this law exists to close.
 *   b. A LOGARITHM CANNOT BE READ FROM A NON-POSITIVE BOUND. The chart's
 *      `scaleFor` lifts such a bound to keep its scale finite (`logDomain`, its
 *      one owner), so a declared `[0, 100]` on a log axis would draw an axis
 *      nobody asked for — refused here instead. Only the LOW bound can be the
 *      offender, because the shape already put the low one first.
 */
function judgeBounds(at: string, channel: string, bounds: readonly [number, number], transform: unknown, binders: readonly FrameBinder[], data: unknown, minted: ReadonlyMap<string, MintedTable>, problems: string[]): void {
  if (transform === LOG && bounds[0] <= 0) {
    problems.push(`${at}.bounds: a logarithmic axis cannot be read from ${bounds[0]}, so [${bounds[0]}, ${bounds[1]}] is not an extent it can draw — declare bounds a logarithm can take, or drop transform "log"`);
  }
  for (const binder of binders.filter((b) => b.channels.includes(channel))) {
    const field = binder.initial?.[channel];
    if (field === undefined) continue;
    const type = declaredFacet(data, binder.table, field, minted).type;
    if (type !== 'unknown' && type !== 'number') problems.push(`${at}.${needsANumberRefusal('bounds', binder.subject, channel, field, `a ${type}`)}`);
  }
  // c. A COUNT IS DRAWN FROM ZERO. Bounds that do not start at zero (or end below one) on the y a bar or a
  //    histogram binds would be drawn from zero anyway, the declared low end dropped: refused in the
  //    renderer's own sentence (`countBoundsRefusal`, one owner), so the two doors agree. Judged by what
  //    the mark MAY bind (`mayBind`): a plain view can be re-encoded onto y after the build. Beside a line
  //    or a point on the same y the sentence says whose y it is, as the renderer's does.
  if (channel !== 'y' || boundsFitACount(bounds)) return;
  const position = binders.find((b) => !COUNT_MARKS.includes(b.chartKind) && mayBind(b, 'y'));
  for (const binder of binders.filter((b) => COUNT_MARKS.includes(b.chartKind) && mayBind(b, 'y'))) {
    problems.push(`${at}.bounds: ${countBoundsRefusal(binder.subject, binder.chartKind, bounds, position?.subject)}`);
  }
}

/**
 * LAW 12: ZERO IS A PLACE ON THE AXIS, AND A CHART MAY BE TOLD TO DRAW IT —
 * what the door can judge about that telling, which is everything except the
 * numbers.
 *
 *   a. THE CHANNEL IS AN AXIS. A guide is a line drawn across a plot, so it
 *      needs an edge to be perpendicular to ({@link POSITIONAL_CHANNELS}). A
 *      `size` or a `color` carries a magnitude with no axis to cross, and a
 *      zero on a category list is nothing at all.
 *   b. THE MARK DRAWS ONE, on this channel. `drawsZeroGuide` is the one owner
 *      of that pair (a point on x and y, a line on y), and
 *      {@link zeroGuideKindRefusal} the one owner of the words — the frame that
 *      has to draw it refuses a hand-folded `RenderState.frame` in the SAME
 *      sentence, so a def the door accepts is never a frame the renderer
 *      refuses (the law 9 precedent).
 *
 * The one thing NOT judged here is whether zero lies inside the domain: no
 * domain is typed by hand, so at declaration time the door is ignorant of it,
 * and `refuse on evidence, never on ignorance` sends that refusal to the CHART,
 * which holds the numbers it drew on. The logarithm's arm is law 11a's, said in
 * the logarithm's own words ({@link noZeroOnALogAxis}).
 */
function judgeZeroGuide(at: string, channel: string, binders: readonly FrameBinder[], problems: string[]): void {
  if (!POSITIONAL_CHANNELS.has(channel)) {
    problems.push(`${at}: a zero guide is a line drawn across a plot, and "${channel}" is not a positional channel — declare it on x or y`);
    return; // a channel that is no axis has no mark to ask about: one mistake, one sentence
  }
  for (const binder of binders.filter((b) => b.channels.includes(channel) && !drawsZeroGuide(b.chartKind, channel))) {
    problems.push(`${at}: ${zeroGuideKindRefusal(binder.subject, binder.chartKind, channel)}`);
  }
}

/**
 * LAW 9, on a magnitude channel: the marks whose extent IS the quantity — read
 * against a second axis, or off a cut baseline, a bar overstates by whatever
 * was cut. Each of them gets at most ONE sentence here, which is why the arms
 * are a chain: the next thing a reader has to fix is the next thing they see.
 *
 * A BAR MAY TAKE THE FIRST SCALE ({@link mayTakeFirstScale}, the predicate
 * both twins of this law ask): bars of a count on the LEFT with a line of a
 * rate on the right is the figure, and the left edge is where an extent is
 * read from a baseline. Who is FIRST is the DECLARATION's answer, read here
 * off the declared channel list — the same list this law has always filtered
 * on, because a layer's BINDINGS may still be the host's to make and a layer
 * that says it draws a y will. The frame reads the same order off what each
 * layer bound, which is what it has to draw (`twoScalesRefusal` · `ownY`).
 *
 * The ZERO half stands whichever scale a bar takes: its own axis is anchored
 * at zero even where the line's on the right is not.
 */
function judgeZeroAnchoredMarks(at: string, channel: string, resolution: Record<string, unknown>, binders: readonly FrameBinder[], problems: string[]): void {
  const owners = binders.filter((b) => b.channels.includes(channel));
  const shape = ownScaleShapeOf(resolution, binders.length);
  for (const binder of owners.filter((b) => ZERO_ANCHORED_KINDS.includes(b.chartKind))) {
    const refusal = shape === undefined ? undefined : refuseOwnScale(at, channel, binder, owners, shape);
    if (refusal !== undefined) problems.push(refusal);
    // …and the ZERO half only where the extent is read on a channel the layer BINDS: a histogram's bound
    // channel is the axis its bins sit on, and its count axis is counted, never bound (`zeroAnchorsChannel`,
    // the one owner — it is what the FOLD asks too, so a refusal here and a domain there cannot disagree)
    else if (resolution.zero === false && zeroAnchorsChannel(binder.chartKind, channel)) problems.push(`${at}.zero is false but ${binder.subject} is a ${binder.chartKind} — its ${channel} is read from zero`);
  }
}

/**
 * THE TWO SHAPES THAT GIVE A BINDING LAYER A SCALE OF ITS OWN on this channel,
 * or nothing where the frame keeps one merged scale for the stack — named by
 * the word each one's refusal uses.
 *
 * `independent` is one per layer by definition. `shared` with a `per-layer`
 * GUIDE is the same picture declared the other way round (`VizFrame`'s own
 * refusal, `contract/renderers.tsx` · `twoScalesRefusal`, law 2), and it is
 * gated on a SECOND layer: a lone bar under `guide: 'per-layer'` draws its own
 * ordinary axes (`VizFrame` · `layerGuides` special-cases a single layer), so
 * there is no second axis to refuse.
 */
function ownScaleShapeOf(resolution: Record<string, unknown>, layers: number): 'independent' | 'per-layer' | undefined {
  if (resolution.mode === 'independent') return 'independent';
  return resolution.mode === 'shared' && resolution.guide === 'per-layer' && layers > 1 ? 'per-layer' : undefined;
}

/**
 * What a zero-anchored layer is told when the frame would hand it a scale of
 * its own — or NOTHING where the law lets it keep one (a bar, first, on the
 * frame's y). Two refusals: the mark that takes NEITHER edge, in the words it
 * has always been told them in, and the bar that would take the SECOND one,
 * in the sentence both twins of this law say ({@link firstScaleTakenRefusal}).
 */
function refuseOwnScale(at: string, channel: string, binder: FrameBinder, owners: readonly FrameBinder[], shape: 'independent' | 'per-layer'): string | undefined {
  if (!mayTakeFirstScale(binder.chartKind, channel)) {
    return shape === 'independent'
      ? `${at}: ${binder.subject} is a ${binder.chartKind} — a ${binder.chartKind} cannot take an independent ${channel}, its extent is read against one baseline`
      : `${at}: ${binder.subject} is a ${binder.chartKind} — a ${binder.chartKind} cannot take a per-layer ${channel} on a frame of more than one layer either, its extent is read against one baseline`;
  }
  // `owners` holds this binder, so it holds a first one; `subject` is how each twin names a layer, and
  // the only binder that can be first here is a layer (a LAYERLESS view is one binder, and one binder is
  // never handed a scale of its own — `ownScaleShapeOf` answers nothing for it)
  const holder = owners[0]!;
  return holder === binder ? undefined : `${at}: ${firstScaleTakenRefusal(binder.subject, binder.chartKind, holder.subject)}`;
}

/**
 * LAW 11: WHAT A LOGARITHM MAY BE ASKED TO PLACE. Three refusals, all about
 * meaning rather than data — the CELLS a logarithm cannot place are data, and
 * the fold excludes and counts those (`../../encoding/frame.ts`).
 *
 *   a. `zero: true` — a logarithmic axis has no zero to reach for — and
 *      `zeroGuide: true` for the same reason, in the SAME words
 *      (`noZeroOnALogAxis`, the one owner): a log axis has no zero at all, so
 *      that is the answer there rather than a new sentence about a domain.
 *   b. a bound column that is not a number — a logarithm of a date or a
 *      category is nothing at all. Judged only where the def DECLARES the
 *      column's type (the `unit` precedent: refused on evidence, never on
 *      ignorance).
 *   c. the MAGNITUDE channel of a bar, a histogram or a box — the interesting
 *      one: a bar's length IS its quantity. Read through `zeroAnchorsChannel`,
 *      the one owner of "is this mark's extent read on this channel", so this
 *      law and the zero law cannot drift — and so a histogram's BIN axis, which
 *      is a position and not an extent, stays legitimately logarithmic.
 */
function judgeLogarithm(at: string, channel: string, resolution: Record<string, unknown>, binders: readonly FrameBinder[], data: unknown, minted: ReadonlyMap<string, MintedTable>, problems: string[]): void {
  // ONE VOCABULARY FOR BOTH ZERO KEYS: `zero` asks a domain to REACH zero and `zeroGuide` asks for a line
  // where the axis crosses it, and a logarithmic axis has neither — the sentence is the logarithm's own
  // (`noZeroOnALogAxis`, its one owner, which the CHART says too), with the key each author has to drop
  if (resolution.zero === true) problems.push(`${at}: ${noZeroOnALogAxis('zero')}`);
  if (resolution.zeroGuide === true) problems.push(`${at}: ${noZeroOnALogAxis('zeroGuide')}`);
  for (const binder of binders.filter((b) => b.channels.includes(channel))) {
    if (zeroAnchorsChannel(binder.chartKind, channel)) {
      problems.push(`${at}: ${logOnExtentRefusal(binder.subject, binder.chartKind, channel)}`);
    }
    // d. A HISTOGRAM'S COUNT. Its bin axis (x) is a position and may be logarithmic (c above leaves it
    //    open); its y, where it binds one, is its count, which every chart draws as a linear length. The
    //    renderer refuses it, so this door does too, in the same sentence (`histogramCountLogRefusal`)
    //    Judged by what the mark MAY bind (`mayBind`): a plain view can be re-encoded onto y after the build.
    if (binder.chartKind === 'histogram' && channel === 'y' && mayBind(binder, 'y')) problems.push(`${at}: ${histogramCountLogRefusal(binder.subject)}`);
    const field = binder.initial?.[channel];
    if (field === undefined) continue;
    const type = declaredFacet(data, binder.table, field, minted).type;
    if (type !== 'unknown' && type !== 'number') problems.push(`${at}: ${needsANumberRefusal('transform "log"', binder.subject, channel, field, `a ${type}`)}`);
  }
}
