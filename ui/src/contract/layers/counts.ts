import { boundsFitACount, countBoundsRefusal as countBoundsSentence, countOffAxisRefusal as countOffAxisSentence, type ResolvedChannel } from 'vizfootprint/def';
import { sharedOn } from '../sharedChannel.js';
import type { FramedLayer } from './framed.js';
import { countSpan } from '../../primitives/scales.js';
import { withYTarget } from '../../primitives/yTarget.js';
import { kindOf, spanOf, frameGuide } from './channels.js';
import { nameList } from './twoScales.js';

/**
 * A COUNT THAT BINDS NO y, BESIDE A LAYER THAT DOES. A bar or a histogram
 * that binds no `y` is scaled by its own ceiling and draws no axis in a stack.
 * A layer that binds `y` has one drawn for it (the frame's merged guide, or
 * its own on an edge). So the plot holds ONE y axis and the count is not on
 * it: a bar of 100 stands full height beside an axis that reads 40…100, and
 * every length is read against numbers that are not its own. Nothing in the
 * picture says so, so it is refused.
 *
 * The way out is the one that makes the picture true: bind the count's `y` to
 * its count field, and the layers share one scale ({@link sharedYSpan}) or take
 * two said in words.
 *
 * ONLY WHERE A y AXIS IS DRAWN. That is when the frame holds an entry for `y`
 * (merged: the frame draws it; otherwise the layer draws its own on an edge),
 * or when the guide is per-layer, which gives a layer that binds `y` its own
 * axis. A stack in which no layer binds `y`, or whose merged guide was folded
 * with no `y`, draws no y axis at all, so no length is read against a wrong
 * one and it is not judged.
 *
 * FOLLOWED, the way out draws, or the stack is told its next step in words: a
 * bar declared second on a y of its own is told to be declared first, and a
 * shared y that reaches below zero or declares bounds a count cannot stand on
 * gets {@link countMixRefusal}'s sentence.
 *
 * THE DEFINITION DOOR REFUSES THE SAME STACK, in the same sentence
 * (`countOffAxisRefusal` in `vizfootprint/def`, its one owner; the door judges
 * what each layer binds at the start). This is the second fence, for a frame
 * and layers a host builds by hand.
 */
export function countOffAxisRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): string | null {
  const count = framed.find((f) => f.facts.countY && f.layer.encodings['y'] === undefined);
  const reader = framed.find((f) => f.layer.encodings['y'] !== undefined);
  if (count === undefined || reader === undefined) return null;
  if (frame?.['y'] === undefined && frameGuide(frame) === 'merged') return null;
  return countOffAxisSentence(`layer "${count.layer.layerId}"`, count.kind, `layer "${reader.layer.layerId}"`);
}

/**
 * DOES A COUNT READ THIS STACK'S SHARED, NUMERIC y, and which layer reads it as
 * a position? A COUNT is a bar or a histogram bin, a length from zero; a
 * POSITION is a line, a point, a box. Every mark's y channel is the one name
 * `y` (`LayerFacts.channels`), so there is one shared y to ask about. Nothing where
 * it is not shared or is not a number. (A count on a logarithmic y never gets
 * here: {@link logExtentRefusal} refuses it first.)
 */
export function sharedYReaders(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): { readonly count?: FramedLayer; readonly position?: FramedLayer } {
  const shared = sharedOn(frame, 'y');
  if (shared === undefined || kindOf(shared) !== 'quantitative') return {};
  const readers = framed.filter((f) => f.layer.encodings['y'] !== undefined);
  const [count, position] = [readers.find((f) => f.facts.countY), readers.find((f) => !f.facts.countY)];
  return { ...(count === undefined ? {} : { count }), ...(position === undefined ? {} : { position }) };
}

/**
 * THE SPAN EVERY LAYER ON A SHARED y DRAWS ON: ONE span.
 *
 * A count is read from zero, so a bar scales by `countSpan` whatever span it
 * is handed (zero up to the ceiling, never a ceiling below one), and the
 * merged guide ticks that span (`VizFrame.tsx · drawnSpan`). A line handed the
 * same folded pair used to scale by the pair itself. On a y folded as 40…100
 * the bar stood on 0…100 and the line on 40…100, in one plot, under one axis:
 * the line was mislabelled. So where a count reads the shared y, EVERY reader
 * takes the count's span. Widening is the only honest direction: a bar cut
 * off at 40 would lie about its length, and a line drawn from zero only loses
 * height.
 *
 * Only a span FOLDED FROM THE ROWS is ever widened. A stack whose declared
 * bounds are not the count's span, or whose fold reaches below zero, never
 * gets here ({@link countMixRefusal}).
 */
export function sharedYSpan(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, span: readonly [number, number] | undefined): readonly [number, number] | undefined {
  if (span === undefined) return undefined;
  const count = sharedYReaders(framed, frame).count !== undefined;
  const y = frame?.y;
  const extent = count ? countSpan(span, span) : span;
  return y?.mode === 'shared' && y.bounds === undefined ? withYTarget(extent, y.target, count ? 'count' : y.transform) : extent;
}

/**
 * WOULD "RESOLVE y AS INDEPENDENT" DRAW THIS STACK? Only as the two-axis
 * figure: exactly two layers that bind y (a frame has two sides and no third,
 * `twoScalesRefusal`), the count being a mark that may take an edge of a
 * two-scale frame (`LayerFacts.ySide`; a bar's is the def door's own answer,
 * `mayTakeFirstScale`: a bar, never a histogram). Asked before a refusal names
 * that way out ({@link wayOut}).
 */
function twoScalesOpen(framed: readonly FramedLayer[], count: FramedLayer): boolean {
  return count.facts.ySide !== 'none' && framed.filter((f) => f.layer.encodings['y'] !== undefined).length === 2;
}

/**
 * THE WAY OUT A REFUSED COUNT-AND-POSITION STACK IS TOLD, and it is one that
 * draws when followed once. The two-axis figure where it is open
 * ({@link twoScalesOpen}); otherwise the counts leave for a frame of their
 * own. EVERY count that binds the y is named: with two bars and a line,
 * moving one bar out leaves the other beside the line, refused again.
 */
function wayOut(framed: readonly FramedLayer[], count: FramedLayer): string {
  if (twoScalesOpen(framed, count)) return `Declare the ${count.kind} first and resolve y as independent, so each layer has a y of its own`;
  const counts = framed.filter((f) => f.facts.countY && f.layer.encodings['y'] !== undefined);
  return counts.length === 1 ? `Draw the ${count.kind} on a frame of its own` : `Draw layers ${nameList(counts)} on a frame of their own`;
}

/**
 * A COUNT AND A POSITION THAT BIND ONE SHARED y, where no one span is right
 * for both. Two stacks, each refused in words:
 *
 *   - THE y HAS DECLARED BOUNDS that are not the count's span (they do not
 *     start at zero, or end below one). A declaration is drawn as declared or
 *     refused; a bar cannot be drawn from 40, and the line's "outside its
 *     declared bounds" sentence must quote the pair that was declared.
 *   - THE FOLDED y REACHES BELOW ZERO. A bar is drawn up from the plot's floor,
 *     not from a zero line inside it, so the floor would be labelled below
 *     zero under a bar that starts at zero.
 *
 * THE WAY OUT IS IN THE SENTENCE, and it is one that draws ({@link wayOut}):
 * a bar beside ONE other layer that binds y may take the first of two scales,
 * so it is told to; a histogram takes neither, and a frame has no third side,
 * so there every count is told to stand on a frame of its own.
 *
 * A count that binds NO y beside a layer that does never gets here:
 * {@link countOffAxisRefusal} refuses it first.
 */
export function countMixRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): string | null {
  const { count, position } = sharedYReaders(framed, frame);
  if (count === undefined || position === undefined) return null;
  const shared = sharedOn(frame, 'y')!; // both read it, so it is there
  const [who, apart] = [`layer "${count.layer.layerId}" is a ${count.kind}, read from zero, and the y it shares with layer "${position.layer.layerId}"`, wayOut(framed, count)];
  if (shared.bounds !== undefined) {
    // judged in order (`boundsFitACount`): a pair given backwards is drawn in order by every chart, so it is the same declaration
    if (boundsFitACount(shared.bounds)) return null;
    // the definition door's sentence (one owner), then the way out only this door can judge: two scales
    return `${countBoundsSentence(`layer "${count.layer.layerId}"`, count.kind, shared.bounds, `layer "${position.layer.layerId}"`)} ${apart}.`;
  }
  const span = spanOf(shared)!; // a folded quantitative channel has a span (the stackSpan boundary refuses a missing bound domain)
  const low = Math.min(span[0], span[1]);
  if (!(low < 0)) return null;
  return `${who} reaches below zero (${String(low)}): one scale cannot hold a length from zero and a ${position.kind} under it. ${apart}.`;
}
