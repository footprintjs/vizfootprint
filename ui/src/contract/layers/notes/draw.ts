import { noteWords, type NoteDecl, type NoteValue } from 'vizfootprint/def';
import { placeOn, type LayerAxis } from '../axisPlacement.js';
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
/** The size a note's words are drawn at, in pixels: one em. */
const FONT = 11;
/**
 * The height of one line of words where there is no layout to measure: 1.4
 * em, past the line box of any font at this size, so the estimate can only
 * over-count.
 */
const LINE_PX = 16;

type Box = { readonly width: number; readonly height: number };
type Placement = { readonly start: number; readonly centre: number; readonly end: number };
/** Which edge of the words stands at the point along x — a PHYSICAL side, turned into a `text-anchor` by the words' own direction ({@link anchorOf}). */
type Side = 'left' | 'centre' | 'right';
/** Where words stand along x: the point and which edge of the words is at it. */
type Along = { readonly at: number; readonly side: Side };
/** Where words stand down y: the point and which line of the words sits on it. */
type Down = { readonly at: number; readonly baseline: 'hanging' | 'middle' | 'auto' };
/** The words' box, in the plot's pixels. */
type Rect = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
/** Which way a note's words are cut at the plot's edge, when no placement holds them. */
export type Cut = 'wider' | 'taller';
/** The way a run of words is read. */
export type Direction = 'ltr' | 'rtl';

/** Pixels rounded to a hundredth, so the markup does not carry floating-point noise. */
const px = (v: number): string => String(Math.round(v * 100) / 100);

/** The scripts written right to left (Unicode's strong right-to-left letters). */
const RIGHT_TO_LEFT = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}\p{Script=Samaritan}\p{Script=Mandaic}]/u;
const LETTER = /\p{L}/u;

/**
 * THE WAY A NOTE'S WORDS ARE READ — the one owner, set on every note as its
 * `direction`, so the words read their own way whatever the page around them
 * declares (`dir="rtl"` on a host's page must not turn a start anchor round):
 * the direction of the first strong letter, as the Unicode bidirectional
 * algorithm finds a paragraph's (rule P2). Words with no letter read left to right.
 */
export function wordsDirection(text: string): Direction {
  for (const char of text) {
    if (RIGHT_TO_LEFT.test(char)) return 'rtl';
    if (LETTER.test(char)) return 'ltr';
  }
  return 'ltr';
}

/** The `text-anchor` that puts this edge of the words at the point, in their direction: a start anchor is the left edge left to right, the right edge right to left. */
function anchorOf(side: Side, direction: Direction): 'start' | 'middle' | 'end' {
  if (side === 'centre') return 'middle';
  return (side === 'left') === (direction === 'ltr') ? 'start' : 'end';
}

/**
 * THE WORDS' BOX WHERE THERE IS NO LAYOUT (static HTML, a document that draws
 * nothing): one em a character and {@link LINE_PX} a line. A character of a
 * text face is at most an em wide (a CJK ideograph is one em, a Latin `W`
 * a little less), so the estimate over-counts, and a cut is said rather than
 * hidden; where there is layout, the real box decides.
 */
function estimated(text: string, along: Along, down: Down): Rect {
  const width = [...text].length * FONT;
  const x = along.side === 'left' ? along.at : along.side === 'right' ? along.at - width : along.at - width / 2;
  const y = down.baseline === 'hanging' ? down.at : down.baseline === 'auto' ? down.at - LINE_PX : down.at - LINE_PX / 2;
  return { x, y, width, height: LINE_PX };
}

/** The words' REAL box, as the browser laid them out — every glyph's width, the direction they run — or nothing where there is no layout (no `getBBox`, a throw, an empty box). */
function measured(node: SVGElement): Rect | undefined {
  try {
    const box = (node as unknown as { getBBox?: () => Rect }).getBBox?.();
    return box !== undefined && box.width > 0 && box.height > 0 ? box : undefined;
  } catch {
    return undefined;
  }
}

/** The words set at this placement, and the box they then take: measured, or estimated where nothing is laid out. */
function boxAt(node: SVGElement, text: string, direction: Direction, along: Along, down: Down): Rect {
  node.setAttribute('x', px(along.at));
  node.setAttribute('text-anchor', anchorOf(along.side, direction));
  node.setAttribute('y', px(down.at));
  node.setAttribute('dominant-baseline', down.baseline);
  return measured(node) ?? estimated(text, along, down);
}

const holds = (start: number, size: number, room: number): boolean => start >= 0 && start + size <= room;
/** How far a run must move to stand inside the room, as far as it can. */
const intoRoom = (start: number, size: number, room: number): number => Math.min(Math.max(start, 0), Math.max(0, room - size)) - start;

/**
 * THE WORDS KEPT INSIDE THE PLOT, decided from their REAL extent — the
 * frame-anchor practice of d3-annotation and Observable Plot (`frameAnchor`,
 * `textAnchor`): each placement is set and MEASURED (`getBBox`, which sees the
 * real glyph widths and the direction they run), and the first that holds the
 * words is kept — at an edge, the words are anchored at their other end, or set
 * on their other side. When none holds them they are moved inside; when they
 * are wider or taller than the plot itself they are cut at its edge, and that
 * is returned to be said. Where nothing is laid out, the box is an estimate
 * that can only over-count ({@link estimated}).
 */
function fitWords(node: SVGElement, text: string, alongs: readonly Along[], downs: readonly Down[], box: Box): Cut | undefined {
  const direction = wordsDirection(text);
  node.setAttribute('direction', direction);
  const along = alongs.find((a) => { const r = boxAt(node, text, direction, a, downs[0]!); return holds(r.x, r.width, box.width); }) ?? alongs[0]!;
  const down = downs.find((d) => { const r = boxAt(node, text, direction, along, d); return holds(r.y, r.height, box.height); }) ?? downs[0]!;
  const settled = boxAt(node, text, direction, along, down);
  const [dx, dy] = [intoRoom(settled.x, settled.width, box.width), intoRoom(settled.y, settled.height, box.height)];
  if (dx !== 0 || dy !== 0) boxAt(node, text, direction, { ...along, at: along.at + dx }, { ...down, at: down.at + dy });
  return settled.width > box.width ? 'wider' : settled.height > box.height ? 'taller' : undefined;
}

function element(doc: Document, name: string, attributes: Readonly<Record<string, string>>): SVGElement {
  const node = doc.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  node.setAttribute('style', QUIET);
  return node;
}

/** Words centred on a point along x, its left or right edge there when the middle would run past an edge of the plot. */
const centredOn = (at: number): readonly Along[] => [{ at, side: 'centre' }, { at, side: 'left' }, { at, side: 'right' }];
/** Words centred on a point down y, hung below or set above it when the middle would run past an edge. */
const middleOn = (at: number): readonly Down[] => [{ at, baseline: 'middle' }, { at, baseline: 'hanging' }, { at, baseline: 'auto' }];

/**
 * Each value placed, or EVERY reason one cannot be — each said once — so a
 * note that fails on two axes names both (an arrow at x 500 off the span and
 * y 0 on a logarithm says the two).
 */
function placeAll(asks: readonly (readonly [LayerAxis, NoteValue])[]): readonly Placement[] | { readonly refused: string } {
  const placed: Placement[] = [];
  const refused: string[] = [];
  for (const [axis, value] of asks) {
    const one = placeOn(axis, value);
    if ('refused' in one) {
      if (!refused.includes(one.refused)) refused.push(one.refused);
    } else placed.push(one);
  }
  return refused.length > 0 ? { refused: refused.join('; ') } : placed;
}

/** What one note draws: its shapes, and its words with the placements they may take — or why it is not drawn. */
type NoteParts =
  | { readonly shapes: readonly SVGElement[]; readonly text: string; readonly along: readonly Along[]; readonly down: readonly Down[] }
  | { readonly refused: string };

function noteParts(doc: Document, note: NoteDecl, x: LayerAxis, y: LayerAxis, box: Box): NoteParts {
  const text = noteWords(note);
  if (note.kind === 'text') {
    const asks = [...(note.at.x === undefined ? [] : [[x, note.at.x] as const]), ...(note.at.y === undefined ? [] : [[y, note.at.y] as const])];
    const placed = placeAll(asks);
    if ('refused' in placed) return placed;
    // with one axis only, the words stand at that value along the plot's edge: x along the top, y along the left
    if (note.at.y === undefined) return { shapes: [], text, along: centredOn(placed[0]!.centre), down: [{ at: 0, baseline: 'hanging' }] };
    if (note.at.x === undefined) return { shapes: [], text, along: [{ at: ROOM, side: 'left' }], down: middleOn(placed[0]!.centre) };
    return { shapes: [], text, along: centredOn(placed[0]!.centre), down: middleOn(placed[1]!.centre) };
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
    return {
      shapes: [
        element(doc, 'line', { class: 'vzf-chart-note-line', x1: px(fx), y1: px(fy), x2: px(tx), y2: px(ty), stroke: INK, 'stroke-width': '1' }),
        element(doc, 'path', { class: 'vzf-chart-note-head', d: head, fill: INK }),
      ],
      text, along: centredOn(fx), down: ty < fy ? [below, above] : [above, below],
    };
  }
  const [axis, range] = note.x === undefined ? ([y, note.y] as const) : ([x, note.x] as const);
  const placed = placeAll([[axis, range[0]], [axis, range[1]]]);
  if ('refused' in placed) return placed;
  // a range covers both ends whole: on a band, from the first slot's start to the last slot's end
  const [lo, hi] = [Math.min(placed[0]!.start, placed[1]!.start), Math.max(placed[0]!.end, placed[1]!.end)];
  const across = note.x === undefined
    ? { x: '0', y: px(lo), width: px(box.width), height: px(hi - lo) }
    : { x: px(lo), y: '0', width: px(hi - lo), height: px(box.height) };
  // the label stands inside the band at its left (or top) edge, or at its far edge when that would run past the plot
  return {
    shapes: [element(doc, 'rect', { class: 'vzf-chart-note-band', ...across, fill: INK, 'fill-opacity': '0.08', stroke: INK, 'stroke-opacity': '0.3' })],
    text,
    along: note.x === undefined ? [{ at: ROOM, side: 'left' }] : [{ at: lo + ROOM, side: 'left' }, { at: hi - ROOM, side: 'right' }],
    down: note.x === undefined ? [{ at: lo + ROOM, baseline: 'hanging' }, { at: hi - ROOM, baseline: 'auto' }] : [{ at: ROOM, baseline: 'hanging' }],
  };
}

/**
 * EVERY NOTE ON THE PLOT, drawn into `g` in declaration order (a later note
 * paints over an earlier one), each a `<g class="vzf-chart-note
 * vzf-chart-note-<kind>">` — and the warnings, in the same order: a note the
 * axes cannot place is not drawn, and a note whose words the plot cannot hold
 * is drawn cut at its edge, and said to be. Each note is in the document before
 * its words are fitted, so the browser can measure them. Nothing is clipped
 * silently.
 */
export function drawNotes(g: SVGGElement, notes: readonly NoteDecl[], x: LayerAxis, y: LayerAxis, box: Box): readonly string[] {
  const doc = g.ownerDocument;
  const warnings: string[] = [];
  g.replaceChildren();
  notes.forEach((note, index) => {
    const made = noteParts(doc, note, x, y, box);
    if ('refused' in made) {
      warnings.push(notDrawn(note, index, made.refused));
      return;
    }
    const words = element(doc, 'text', { class: 'vzf-chart-note-words', 'font-size': String(FONT), fill: INK, stroke: HALO, 'stroke-width': '3', 'paint-order': 'stroke' });
    words.textContent = made.text;
    const group = element(doc, 'g', { class: `vzf-chart-note vzf-chart-note-${note.kind}`, 'data-note': String(index) });
    group.append(...made.shapes, words);
    g.append(group);
    const cut = fitWords(words, made.text, made.along, made.down, box);
    if (cut !== undefined) warnings.push(cutAtEdge(note, index, cut));
  });
  return warnings;
}
