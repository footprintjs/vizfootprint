import { noteWords, type NoteDecl, type NoteValue } from 'vizfootprint/def';
import { placeOn, type NoteAxis, type Placed } from './place.js';
import { notDrawn } from './words.js';

const SVG = 'http://www.w3.org/2000/svg';
/** The ink of a note: the theme's text colour, or the colour around it. */
const INK = 'var(--vzf-ink, currentColor)';
/** The halo behind a note's words, so they stay readable over a mark (Observable Plot's text `stroke`). */
const HALO = 'var(--vzf-surface)';
/** A note never takes the pointer: hover and selection belong to the marks beneath it. */
const QUIET = 'pointer-events: none';
const ROOM = 4;
const HEAD = 7;

type Box = { readonly width: number; readonly height: number };
type Placement = { readonly start: number; readonly centre: number; readonly end: number };

/** Pixels rounded to a hundredth, so the markup does not carry floating-point noise. */
const px = (v: number): string => String(Math.round(v * 100) / 100);

function element(doc: Document, name: string, attributes: Readonly<Record<string, string>>): SVGElement {
  const node = doc.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  node.setAttribute('style', QUIET);
  return node;
}

function words(doc: Document, text: string, x: number, y: number, anchor: string, baseline: string): SVGElement {
  const node = element(doc, 'text', {
    class: 'vzf-note-words', x: px(x), y: px(y), 'text-anchor': anchor, 'dominant-baseline': baseline,
    'font-size': '11', fill: INK, stroke: HALO, 'stroke-width': '3', 'paint-order': 'stroke',
  });
  node.textContent = text;
  return node;
}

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

/** The elements of one note, or why it is not drawn. */
function noteElements(doc: Document, note: NoteDecl, x: NoteAxis, y: NoteAxis, box: Box): readonly SVGElement[] | { readonly refused: string } {
  const text = noteWords(note);
  if (note.kind === 'text') {
    const asks = [...(note.at.x === undefined ? [] : [[x, note.at.x] as const]), ...(note.at.y === undefined ? [] : [[y, note.at.y] as const])];
    const placed = placeAll(asks);
    if ('refused' in placed) return placed;
    // with one axis only, the words stand at that value along the plot's edge: x along the top, y along the left
    if (note.at.y === undefined) return [words(doc, text, placed[0]!.centre, 0, 'middle', 'hanging')];
    if (note.at.x === undefined) return [words(doc, text, ROOM, placed[0]!.centre, 'start', 'middle')];
    return [words(doc, text, placed[0]!.centre, placed[1]!.centre, 'middle', 'middle')];
  }
  if (note.kind === 'arrow') {
    const placed = placeAll([[x, note.from.x], [y, note.from.y], [x, note.to.x], [y, note.to.y]]);
    if ('refused' in placed) return placed;
    const [fx, fy, tx, ty] = placed.map((p) => p.centre) as [number, number, number, number];
    const angle = Math.atan2(ty - fy, tx - fx);
    const [back, side] = [[Math.cos(angle) * HEAD, Math.sin(angle) * HEAD], [-Math.sin(angle) * HEAD / 2, Math.cos(angle) * HEAD / 2]] as const;
    const head = `M${px(tx)},${px(ty)}L${px(tx - back[0] + side[0])},${px(ty - back[1] + side[1])}L${px(tx - back[0] - side[0])},${px(ty - back[1] - side[1])}Z`;
    // the words are centred on the arrow's tail, above it, or below it when the arrow points up
    const upward = ty < fy;
    return [
      element(doc, 'line', { class: 'vzf-note-line', x1: px(fx), y1: px(fy), x2: px(tx), y2: px(ty), stroke: INK, 'stroke-width': '1' }),
      element(doc, 'path', { class: 'vzf-note-head', d: head, fill: INK }),
      words(doc, text, fx, upward ? fy + ROOM : fy - ROOM, 'middle', upward ? 'hanging' : 'auto'),
    ];
  }
  const [axis, range] = note.x === undefined ? ([y, note.y] as const) : ([x, note.x] as const);
  const placed = placeAll([[axis, range[0]], [axis, range[1]]]);
  if ('refused' in placed) return placed;
  // a range covers both ends whole: on a band, from the first slot's start to the last slot's end
  const [lo, hi] = [Math.min(placed[0]!.start, placed[1]!.start), Math.max(placed[0]!.end, placed[1]!.end)];
  const across = note.x === undefined
    ? { x: '0', y: px(lo), width: px(box.width), height: px(hi - lo) }
    : { x: px(lo), y: '0', width: px(hi - lo), height: px(box.height) };
  const [lx, ly] = note.x === undefined ? [ROOM, lo + ROOM] : [lo + ROOM, ROOM];
  return [
    element(doc, 'rect', { class: 'vzf-note-band', ...across, fill: INK, 'fill-opacity': '0.08', stroke: INK, 'stroke-opacity': '0.3' }),
    words(doc, text, lx, ly, 'start', 'hanging'),
  ];
}

/**
 * EVERY NOTE ON THE PLOT, in declaration order (a later note paints over an
 * earlier one), each a `<g class="vzf-note vzf-note-<kind>">` — and the
 * warnings for the notes the axes cannot place, which are not drawn.
 */
export function drawNotes(doc: Document, notes: readonly NoteDecl[], x: NoteAxis, y: NoteAxis, box: Box): { readonly drawn: readonly SVGElement[]; readonly warnings: readonly string[] } {
  const drawn: SVGElement[] = [];
  const warnings: string[] = [];
  notes.forEach((note, index) => {
    const parts = noteElements(doc, note, x, y, box);
    if ('refused' in parts) {
      warnings.push(notDrawn(note, index, parts.refused));
      return;
    }
    const group = element(doc, 'g', { class: `vzf-note vzf-note-${note.kind}`, 'data-note': String(index) });
    group.append(...parts);
    drawn.push(group);
  });
  return { drawn, warnings };
}
