import { noteWords, type NoteDecl, type NoteValue } from 'vizfootprint/def';
import { placeOn, type NoteAxis, type Placed } from './place.js';
import { cutAtEdge, notDrawn } from './words.js';

const SVG = 'http://www.w3.org/2000/svg';
/** The ink of a note: the theme's text colour, or the colour around it. */
const INK = 'var(--vzf-ink, currentColor)';
/** The halo behind a note's words, so they stay readable over a mark (Observable Plot's text `stroke`). */
const HALO = 'var(--vzf-surface)';
/** A note never takes the pointer: hover and selection belong to the marks beneath it. */
const QUIET = 'pointer-events: none';
const ROOM = 4;
const HEAD = 7;
/** The size a note's words are drawn at, in pixels. */
const FONT = 11;
/**
 * The width one character of a note's words takes: an ESTIMATE, used only to
 * keep the words inside the plot — the tick labels' own rule (`TICK_CHAR_PX`,
 * 6 at 10px) scaled to 11px and rounded up, so the estimate errs toward room.
 */
const CHAR_PX = 7;
/** The height of one line of a note's words. */
const LINE_PX = 13;

type Box = { readonly width: number; readonly height: number };
type Placement = { readonly start: number; readonly centre: number; readonly end: number };
/** Where words stand along x: the point and which end of the words is anchored at it. */
type Along = { readonly at: number; readonly anchor: 'start' | 'middle' | 'end' };
/** Where words stand down y: the point and which line of the words sits on it. */
type Down = { readonly at: number; readonly baseline: 'hanging' | 'middle' | 'auto' };
/** Which way a note's words are cut at the plot's edge, when no placement holds them. */
export type Cut = 'wider' | 'taller';

/** Pixels rounded to a hundredth, so the markup does not carry floating-point noise. */
const px = (v: number): string => String(Math.round(v * 100) / 100);

const leftOf = (along: Along, width: number): number => (along.anchor === 'start' ? along.at : along.anchor === 'end' ? along.at - width : along.at - width / 2);
const topOf = (down: Down, height: number): number => (down.baseline === 'hanging' ? down.at : down.baseline === 'auto' ? down.at - height : down.at - height / 2);

/**
 * THE FIRST PLACEMENT THAT KEEPS THE WORDS INSIDE THE PLOT — the frame-anchor
 * practice of d3-annotation and Observable Plot (`frameAnchor`, `textAnchor`):
 * words that would run past an edge are anchored at their other end, or on
 * their other side. When none holds them, the first is moved inside, and when
 * the words are longer than the plot itself they are cut, and said to be.
 */
function fit<T extends { readonly at: number }>(candidates: readonly T[], size: number, room: number, startOf: (candidate: T, size: number) => number): { readonly placed: T; readonly cut: boolean } {
  const holds = candidates.find((candidate) => startOf(candidate, size) >= 0 && startOf(candidate, size) + size <= room);
  if (holds !== undefined) return { placed: holds, cut: false };
  const first = candidates[0]!;
  const start = startOf(first, size);
  const moved = Math.min(Math.max(start, 0), Math.max(0, room - size));
  return { placed: { ...first, at: first.at + moved - start }, cut: size > room };
}

function element(doc: Document, name: string, attributes: Readonly<Record<string, string>>): SVGElement {
  const node = doc.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  node.setAttribute('style', QUIET);
  return node;
}

/** A note's words, kept inside the plot by {@link fit} on both axes, and which way they are cut when they cannot be. */
function words(doc: Document, text: string, along: readonly Along[], down: readonly Down[], box: Box): { readonly node: SVGElement; readonly cut?: Cut } {
  const x = fit(along, [...text].length * CHAR_PX, box.width, leftOf);
  const y = fit(down, LINE_PX, box.height, topOf);
  const node = element(doc, 'text', {
    class: 'vzf-chart-note-words', x: px(x.placed.at), y: px(y.placed.at), 'text-anchor': x.placed.anchor, 'dominant-baseline': y.placed.baseline,
    'font-size': String(FONT), fill: INK, stroke: HALO, 'stroke-width': '3', 'paint-order': 'stroke',
  });
  node.textContent = text;
  return x.cut ? { node, cut: 'wider' } : y.cut ? { node, cut: 'taller' } : { node };
}

/** Words centred on a point along x, anchored at an end when the middle would run past an edge. */
const centredOn = (at: number): readonly Along[] => [{ at, anchor: 'middle' }, { at, anchor: 'start' }, { at, anchor: 'end' }];
/** Words centred on a point down y, hung below or set above it when the middle would run past an edge. */
const middleOn = (at: number): readonly Down[] => [{ at, baseline: 'middle' }, { at, baseline: 'hanging' }, { at, baseline: 'auto' }];

/** Each value placed, or the first that cannot be. */
function placeAll(asks: readonly (readonly [NoteAxis, NoteValue])[]): readonly Placement[] | { readonly refused: string } {
  const placed: Placement[] = [];
  for (const [axis, value] of asks) {
    const one: Placed = placeOn(axis, value);
    if ('refused' in one) return one;
    placed.push(one);
  }
  return placed;
}

/** The elements of one note — and which way its words are cut, when they are — or why it is not drawn. */
type NoteParts = { readonly parts: readonly SVGElement[]; readonly cut?: Cut } | { readonly refused: string };

function withWords(shapes: readonly SVGElement[], said: { readonly node: SVGElement; readonly cut?: Cut }): NoteParts {
  return { parts: [...shapes, said.node], ...(said.cut === undefined ? {} : { cut: said.cut }) };
}

function noteElements(doc: Document, note: NoteDecl, x: NoteAxis, y: NoteAxis, box: Box): NoteParts {
  const text = noteWords(note);
  if (note.kind === 'text') {
    const asks = [...(note.at.x === undefined ? [] : [[x, note.at.x] as const]), ...(note.at.y === undefined ? [] : [[y, note.at.y] as const])];
    const placed = placeAll(asks);
    if ('refused' in placed) return placed;
    // with one axis only, the words stand at that value along the plot's edge: x along the top, y along the left
    if (note.at.y === undefined) return withWords([], words(doc, text, centredOn(placed[0]!.centre), [{ at: 0, baseline: 'hanging' }], box));
    if (note.at.x === undefined) return withWords([], words(doc, text, [{ at: ROOM, anchor: 'start' }], middleOn(placed[0]!.centre), box));
    return withWords([], words(doc, text, centredOn(placed[0]!.centre), middleOn(placed[1]!.centre), box));
  }
  if (note.kind === 'arrow') {
    const placed = placeAll([[x, note.from.x], [y, note.from.y], [x, note.to.x], [y, note.to.y]]);
    if ('refused' in placed) return placed;
    const [fx, fy, tx, ty] = placed.map((p) => p.centre) as [number, number, number, number];
    const angle = Math.atan2(ty - fy, tx - fx);
    const [back, side] = [[Math.cos(angle) * HEAD, Math.sin(angle) * HEAD], [-Math.sin(angle) * HEAD / 2, Math.cos(angle) * HEAD / 2]] as const;
    const head = `M${px(tx)},${px(ty)}L${px(tx - back[0] + side[0])},${px(ty - back[1] + side[1])}L${px(tx - back[0] - side[0])},${px(ty - back[1] - side[1])}Z`;
    // the words are centred on the arrow's tail, above it — below it when the arrow points up — and on the other side at an edge
    const [above, below]: readonly [Down, Down] = [{ at: fy - ROOM, baseline: 'auto' }, { at: fy + ROOM, baseline: 'hanging' }];
    return withWords([
      element(doc, 'line', { class: 'vzf-chart-note-line', x1: px(fx), y1: px(fy), x2: px(tx), y2: px(ty), stroke: INK, 'stroke-width': '1' }),
      element(doc, 'path', { class: 'vzf-chart-note-head', d: head, fill: INK }),
    ], words(doc, text, centredOn(fx), ty < fy ? [below, above] : [above, below], box));
  }
  const [axis, range] = note.x === undefined ? ([y, note.y] as const) : ([x, note.x] as const);
  const placed = placeAll([[axis, range[0]], [axis, range[1]]]);
  if ('refused' in placed) return placed;
  // a range covers both ends whole: on a band, from the first slot's start to the last slot's end
  const [lo, hi] = [Math.min(placed[0]!.start, placed[1]!.start), Math.max(placed[0]!.end, placed[1]!.end)];
  const across = note.x === undefined
    ? { x: '0', y: px(lo), width: px(box.width), height: px(hi - lo) }
    : { x: px(lo), y: '0', width: px(hi - lo), height: px(box.height) };
  // the label stands inside the band at its start, or at its end when the start would run past the plot's edge
  const [along, down]: readonly [readonly Along[], readonly Down[]] = note.x === undefined
    ? [[{ at: ROOM, anchor: 'start' }], [{ at: lo + ROOM, baseline: 'hanging' }, { at: hi - ROOM, baseline: 'auto' }]]
    : [[{ at: lo + ROOM, anchor: 'start' }, { at: hi - ROOM, anchor: 'end' }], [{ at: ROOM, baseline: 'hanging' }]];
  return withWords([
    element(doc, 'rect', { class: 'vzf-chart-note-band', ...across, fill: INK, 'fill-opacity': '0.08', stroke: INK, 'stroke-opacity': '0.3' }),
  ], words(doc, text, along, down, box));
}

/**
 * EVERY NOTE ON THE PLOT, in declaration order (a later note paints over an
 * earlier one), each a `<g class="vzf-chart-note vzf-chart-note-<kind>">` — and
 * the warnings: a note the axes cannot place is not drawn, and a note whose
 * words are longer than the plot is drawn cut at its edge, and said to be.
 * Nothing is clipped silently.
 */
export function drawNotes(doc: Document, notes: readonly NoteDecl[], x: NoteAxis, y: NoteAxis, box: Box): { readonly drawn: readonly SVGElement[]; readonly warnings: readonly string[] } {
  const drawn: SVGElement[] = [];
  const warnings: string[] = [];
  notes.forEach((note, index) => {
    const made = noteElements(doc, note, x, y, box);
    if ('refused' in made) {
      warnings.push(notDrawn(note, index, made.refused));
      return;
    }
    if (made.cut !== undefined) warnings.push(cutAtEdge(note, index, made.cut));
    const group = element(doc, 'g', { class: `vzf-chart-note vzf-chart-note-${note.kind}`, 'data-note': String(index) });
    group.append(...made.parts);
    drawn.push(group);
  });
  return { drawn, warnings };
}
