import type { NetworkNode, NetworkEdge, NetworkWalk, NetworkWalkQuestion } from './types.js';
import { type ChartDomain, domainOr, extent, linearScale } from '../../primitives/scales.js';
import type { RenderSelection } from '../../contract/types.js';
import { isWalk, type SelfSelectedNeighbourhood } from '../../contract/selection.js';
import type { WalkAsk } from 'vizfootprint/data';

/** The whole frame is padding: a node-link has no axis to leave room for. */
export const PAD = { l: 16, r: 16, t: 16, b: 16 };
const NODE_R = 5;

export function radiusOf(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) && value >= 1 && value <= 16 ? value : NODE_R;
}

/** Keep captions facing into the frame; this does not attempt collision layout. */
export function captionAnchor(x: number, width: number): 'start' | 'middle' | 'end' {
  return x < width / 3 ? 'start' : x > (width * 2) / 3 ? 'end' : 'middle';
}

export function captionY(y: number, above: number, below: number, height: number): number {
  return y - above >= PAD.t ? y - above : Math.min(height - PAD.b, y + below);
}

interface FramePoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Every point the frame must hold: each node's position AND both endpoints of
 * every edge. WHY the union and not just the nodes: an edge may name a node
 * this frame does not carry (a filtered-away endpoint), and a link running off
 * the plot is a lie about where its far end is.
 */
function framePoints(nodes: readonly NetworkNode[], edges: readonly NetworkEdge[]): FramePoint[] {
  const points: FramePoint[] = nodes.map((n) => ({ x: n.x, y: n.y }));
  for (const e of edges) points.push({ x: e.sx, y: e.sy }, { x: e.tx, y: e.ty });
  return points;
}

/** The two scales every mark of both groups is placed by. */
export interface Frame {
  readonly x: (value: number) => number;
  readonly y: (value: number) => number;
}

/**
 * The frame: ONE px-per-unit for both axes, and the slack centred.
 *
 * WHY one unit and not two: a node-link's x and y are not two quantities, they
 * are one spatial substrate. The positions come from the stress layout, whose
 * whole promise is |p_i − p_j| ≈ the graph distance — so stretching the axes
 * independently would render equal graph distances at different pixel
 * distances depending on their orientation, and turn a ring into an ellipse.
 * `extent` never returns lo === hi, so `k` is always finite.
 */
export function frameOf(nodes: readonly NetworkNode[], edges: readonly NetworkEdge[], width: number, height: number, domain?: ChartDomain): Frame {
  const points = framePoints(nodes, edges);
  // a FRAME's domain when one was folded for the whole stack, this chart's own union otherwise.
  // `domainOr` widens a flat domain exactly as `extent` does, because `k` below divides by the span.
  const [xlo, xhi] = domainOr(domain?.x, extent(points, (p) => p.x));
  const [ylo, yhi] = domainOr(domain?.y, extent(points, (p) => p.y));
  const availW = width - PAD.l - PAD.r;
  const availH = height - PAD.t - PAD.b;
  const k = Math.min(availW / (xhi - xlo), availH / (yhi - ylo));
  const spanX = (xhi - xlo) * k;
  const spanY = (yhi - ylo) * k;
  const x0 = PAD.l + (availW - spanX) / 2;
  const y0 = PAD.t + (availH - spanY) / 2;
  return { x: linearScale(xlo, xhi, x0, x0 + spanX), y: linearScale(ylo, yhi, y0 + spanY, y0) };
}

/**
 * The ids that stay bright while `hovered` is under the pointer: the node
 * itself and the far end of every edge touching it. `null` when nothing is
 * hovered — and null means nothing dims, never "dim everything".
 *
 * The same SHAPE as the walk's ego set and a different THING: this one is
 * local, unrecorded and gone when the pointer leaves, while a `neighbourhood`
 * selection is a commit. The hover is the promise; the walk is the act — which
 * is exactly why the alt-click needs no preview of its own.
 */
export function nearOf(hovered: string | null, edges: readonly NetworkEdge[]): ReadonlySet<string> | null {
  if (hovered === null) return null;
  const near = new Set<string>([hovered]);
  for (const e of edges) {
    if (e.source === hovered) near.add(e.target);
    if (e.target === hovered) near.add(e.source);
  }
  return near;
}

/**
 * The fold as the NODE rows can honestly be judged by: every clause but the
 * walk — the one made on the edges AND the `match` on the key it travels into
 * (`isWalk`, the contract's one reader); the nodes READ that set (`ego`), and
 * reading it and judging it would be one answer twice. Returns the SAME
 * object when there is nothing to drop, so the frame's memos do not churn on
 * the common case.
 */
export function withoutWalks(selection: RenderSelection | undefined): RenderSelection | undefined {
  if (selection === undefined) return undefined;
  const kept = [...selection.clauses].filter(([, clause]) => !isWalk(clause));
  return kept.length === selection.clauses.size ? selection : { ...selection, clauses: new Map(kept) };
}

/** How many edges touch each node — the number a node's label reports, so the links are readable without a mouse. */
export function degreeOf(edges: readonly NetworkEdge[]): ReadonlyMap<string, number> {
  const degree = new Map<string, number>();
  for (const e of edges) {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  }
  return degree;
}

/** A node's name, its group and its degree — one sentence, spoken by both the label and the tooltip. */
export function nodeLabel(node: NetworkNode, degree: number): string {
  // an empty cell is not a group: `nodesOf` writes `String(row[colorField])`,
  // and a blank cell in the nodes table is '' — a bare separator in a label a
  // screen reader reads out (the `<VizScatter>` guard, by truthiness)
  const group = node.category ? ` · ${node.category}` : '';
  return `${node.id}${group} · ${degree} ${degree === 1 ? 'link' : 'links'}`;
}

/**
 * THE ASK for a question that needs no click to complete it — `undefined` for
 * the DEFAULT one hop of ego, so the emission carries no `walk` key and a 1.3
 * host reads the bytes it always read.
 *
 * A `'path'` also answers `undefined`: its first alt-click lands the seed's own
 * neighbourhood (a path needs a second node, and one node is not a path yet).
 */
export function askOf(question: NetworkWalkQuestion | undefined): WalkAsk | undefined {
  if (question === undefined || question.derivation === 'path') return undefined;
  if (question.derivation !== 'ego') return { derivation: question.derivation };
  return (question.hops ?? 1) === 1 ? undefined : { derivation: 'ego', hops: question.hops };
}

/** The walks that go as far as the edges lead, in the words a person reads: one sentence part each, shared by the asking and the landed words below. */
const FAR_WORDS: ReadonlyMap<string, string> = new Map([
  ['component', 'everything it connects to'],
  ['upstream', 'everything that leads to it'],
  ['downstream', 'everything it leads to'],
]);

/**
 * What an alt-click ASKS FOR, in the words a person reads — used by the node
 * `<title>`s, so a tooltip says which walk this frame is set to.
 *
 * Asked only of the walks ONE click completes (ego at either depth, and the
 * three that go all the way): a PATH takes two clicks and its words say which of them you are
 * about to make, so `walkTitle` writes those itself and never comes here.
 *
 * The default question's words are the ones this chart has always said: a
 * gesture that did not change may not read as though it did.
 */
export function walkWords(question: NetworkWalkQuestion | undefined): string {
  const far = question && FAR_WORDS.get(question.derivation);
  return far ?? ((question?.hops ?? 1) === 1 ? 'its neighbourhood' : 'its neighbourhood two hops out');
}

/**
 * The words for the walk that is IN FORCE — what an alt-click on its seed would
 * clear. Read off the LANDED body and never off the picker: a walk can arrive
 * from a seek, an agent or a saved picture, and the picker can be moved after
 * one landed, so the two disagree often enough that naming the wrong one is a
 * sentence the frame cannot support.
 *
 * A derivation this build does not mint says "this walk" — a body from another
 * build is still cleared by that click, and the words claim nothing about a
 * shape this frame cannot read.
 */
export function landedWords(walked: SelfSelectedNeighbourhood): string {
  if (walked.derivation === 'path') return 'the path';
  if (walked.derivation === 'ego') return walked.hops === 2 ? 'its neighbourhood two hops out' : 'its neighbourhood';
  return FAR_WORDS.get(walked.derivation) ?? 'this walk';
}

/**
 * The same gesture as one sentence on the FRAME (`<desc>`) — where the counts
 * and the name already are, and the only place a screen reader can be told what
 * the modifier does (a node's own `aria-label` wins over its `<title>`).
 */
function descGesture(question: NetworkWalkQuestion | undefined): string {
  const far = question && FAR_WORDS.get(question.derivation);
  if (far !== undefined) return `to select ${far}`;
  if (question?.derivation === 'path') return 'to start a path, then alt-click another node for the path between them';
  return (question?.hops ?? 1) === 1 ? 'to select it and everything it links to' : 'to select it and everything within two hops';
}

/** Every gesture on a node as one sentence, for the `<desc>` of either drawing. The DEFAULT question's words are unchanged, word for word. */
export function gestureDesc(viewId: string, keyField: string, walk: NetworkWalk | undefined): string {
  return `view ${viewId}: click a node to filter ${keyField}; click it again to clear${walk === undefined ? '' : `; alt-click (or alt+Enter) a node ${descGesture(walk.question)}`}`;
}
