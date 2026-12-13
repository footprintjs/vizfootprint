import { firstScaleTakenRefusal, type ResolvedChannel } from 'vizfootprint/def';
import { sharedOn } from '../sharedChannel.js';
import type { FramedLayer } from './framed.js';
import { axisChannels, frameGuide } from './channels.js';

/**
 * TWO SCALES ON ONE FRAME ARE TWO CLAIMS, and the frame has two sides to make
 * them on — the laws of the two-axis figure, in words, for a per-layer guide
 * on two or more layers (`frameGuide`, the ONE place that decides merged vs
 * per-layer; a single layer draws its own pair and needs none of this).
 *
 *   law 1 — ONE FRAME HAS ONE X: it is the frame's, drawn once; an x left to
 *     the layers is refused by name (the band/run law already says a frame's x
 *     is one). And TWO SIDES, so at most two own y scales: a third is refused
 *     naming every layer that would draw one — there is no third edge.
 *   law 2 — A BAR MAY TAKE THE FIRST SCALE, AND ONLY THE FIRST: bars of a
 *     count on the LEFT with a line of a rate on the right is the commonest
 *     two-scale figure there is, and the left edge is where a reader reads an
 *     extent from a baseline. A bar SECOND — read against a second baseline
 *     behind a line — is the overstatement this law exists to prevent, and a
 *     histogram or a box plot takes NEITHER edge: each summarises a
 *     distribution on an axis of its own, and neither draws one on a frame's
 *     edge in this version. Which marks may do which is one predicate both
 *     twins ask (`mayTakeFirstScale`, `src/encoding/frame.ts`), and the second
 *     scale's refusal is one sentence both twins say
 *     (`firstScaleTakenRefusal`). The def door refuses the same shapes —
 *     `independent`, and `shared` drawn `per-layer` beside a second layer
 *     (`validateFrame`, law 9, the SAME reason in both branches) — so a def
 *     built through `buildDashboard` never reaches these refusals (packet W
 *     review, finding 1: it once did, through `shared + per-layer`, before the
 *     door's law 9 grew that second branch). They stay as the frame's OWN
 *     defense: `RenderState.frame` is a public shape a host may fold BY HAND,
 *     skipping `validateFrame` entirely, and the frame must refuse what it is
 *     handed on its own terms — it does not trust that everything upstream
 *     went through the door.
 *
 * The third law — the frame SAYS the scales are unrelated — is not a refusal
 * but a sentence, {@link twoScalesSentence}, rendered by the frame. Nor is the
 * fourth: the ink MATCHES the scale, one hue per edge, handed out by `VizFrame`
 * wherever that sentence is said and drawn by the layer (`scaleHue`).
 */
export function twoScalesRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): string | null {
  if (framed.length < 2 || frameGuide(frame) !== 'per-layer') return null;
  if (!mergedX(framed, frame)) {
    return `x is per-layer on layers ${nameList(framed)} — one frame has one x, drawn once by the frame. Declare guide: 'merged' on x, or draw one layer.`;
  }
  const own = framed.filter((f) => ownY(f, frame));
  if (own.length > 2) {
    return `layers ${nameList(own)} each draw a y of their own — a frame has two sides, left and right, and no third. Draw two of them here, and the rest on a frame of their own.`;
  }
  // WHO MAY DRAW A Y OF ITS OWN, and WHERE (law 2), in the order the frame hands its edges out: a position
  // mark on either edge, a BAR on the first — the left — alone, and nothing else at all. Both halves of
  // the bar's answer are the DEF DOOR's own (`mayTakeFirstScale` for which marks, `firstScaleTakenRefusal`
  // for the words), so the two twins of law 9 cannot drift; `own` holds at most two here (a third
  // returned above), which is why the second one's index is all "would take the second scale" needs.
  for (const [index, f] of own.entries()) {
    if (f.facts.ySide === 'either') continue;
    if (f.facts.ySide === 'none') {
      return `layer "${f.layer.layerId}" is a ${f.kind} with a y of its own — a ${f.kind}'s extent is read against one baseline, so it takes neither side of a two-scale frame. Declare guide: 'merged' on y, or draw it on a frame of its own.`;
    }
    if (index > 0) return firstScaleTakenRefusal(`layer "${f.layer.layerId}"`, f.kind, `layer "${own[0]!.layer.layerId}"`);
  }
  return null;
}

/** TWO OR MORE layer ids as a sentence lists them: `"a", "b" and "c"` — both refusals that call it name at least two (a stack of two, or a third own y), so there is no one-name arm. */
export function nameList(framed: readonly FramedLayer[]): string {
  const ids = framed.map((f) => `"${f.layer.layerId}"`);
  return `${ids.slice(0, -1).join(', ')} and ${ids[ids.length - 1]!}`;
}

/** Is the stack's x the FRAME's to draw once — every channel it is bound on folded shared, with a merged guide? */
function mergedX(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): boolean {
  return axisChannels(framed, 'x').every((channel) => sharedOn(frame, channel)?.guide === 'merged');
}

/**
 * Does this layer draw a y of its OWN — it binds its y channel, and the
 * frame's fold of that channel is not the merged one (independent, shared
 * with a per-layer guide, or never folded at all)? A layer that binds no y
 * has none to draw: on a frame the axes are the frame's, which is the same
 * law that gives a y-unbound bar no merged axis of its own (`layerDomain`).
 */
export function ownY(f: FramedLayer, frame: Readonly<Record<string, ResolvedChannel>> | undefined): boolean {
  const channel = f.facts.channels.y;
  if (f.layer.encodings[channel] === undefined) return false;
  return sharedOn(frame, channel)?.guide !== 'merged';
}

/**
 * THE FRAME'S OWN WORDS FOR TWO SCALES (law 3) — the ONE owner of the sentence,
 * exported so a host drawing its own surface over a two-axis frame can quote
 * it. Said only when the two y axes are two SCALES: an independent y, or one
 * the frame never folded. A shared y drawn on both edges is one scale twice,
 * and heights across it ARE comparable — so it says nothing, rather than
 * something false.
 */
export function twoScalesSentence(left: string, right: string): string {
  return `two scales — left is ${left}, right is ${right}; heights are not comparable across them`;
}

/**
 * The sentence a stack earns, or nothing: exactly two own-y layers on two
 * scales — `twoScalesSentence` over their y fields, left then right.
 *
 * TWO FIELDS OF ONE NAME ON TWO TABLES ("left is value, right is value") is
 * true and useless — a reader still cannot tell which edge is which, which is
 * the one thing this sentence exists to fix. Named only where they collide (a
 * shared field name draws the same bare label at both edges too, so naming it
 * everywhere a def happens to pick two well-named fields would say the layer
 * id where nobody needed it) — the layer id beside the field, the same way
 * {@link nameList} already quotes a layer id to tell two "the same" things
 * apart.
 */
export function frameWords(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): string | undefined {
  if (framed.length < 2 || frameGuide(frame) !== 'per-layer') return undefined;
  const own = framed.filter((f) => ownY(f, frame));
  if (own.length !== 2 || sharedOn(frame, 'y') !== undefined) return undefined;
  // both bind their y (that is what `ownY` asked first), so each has a field to name
  const fieldOf = (f: FramedLayer): string => f.layer.encodings[f.facts.channels.y]!;
  const [left, right] = [own[0]!, own[1]!];
  const [leftField, rightField] = [fieldOf(left), fieldOf(right)];
  const collide = leftField === rightField;
  const label = (f: FramedLayer, field: string): string => (collide ? `"${field}" on layer "${f.layer.layerId}"` : field);
  return twoScalesSentence(label(left, leftField), label(right, rightField));
}
