/**
 * NOTES ON A CHART — words placed on a view's own axes, declared as data:
 * a label at a place, an arrow from a label to a place, a shaded region over a
 * range of one axis.
 *
 * A note is part of the definition, like every other part: it is covered by
 * the revision, and no act writes it. Its coordinates are DATA values on the
 * frame's own axes, the Vega-Lite `datum` rule: a number on a number axis, a
 * category on a band, a date written as the axis reads dates (an ISO string).
 * Which of those an axis can place is data, not declaration (a category may not
 * be on the band yet), so this door judges the SHAPE only, and the frame says a
 * note it cannot place as a warning, naming the note
 * (`../../ui/src/contract/layers/notes/README.md`).
 *
 * ONE OWNER: {@link noteProblems} is the rule for one note. The def door runs it
 * on `encodings[i].notes[j]`, and the frame's notes layer runs it again on the
 * notes it was handed (JavaScript that crossed a boundary), so the two say the
 * same sentence with their own path. The words of a note must hold a character
 * a reader can see (`../name/visible.ts`, the rule a picture's `alt` keeps).
 *
 * ```ts
 * encodings: [{ viewId: 'sales', chartKind: 'line', channels: ['x', 'y'], layers: [...], notes: [
 *   { kind: 'text', at: { x: '2026-03-01', y: 420 }, text: 'Launch' },
 *   { kind: 'arrow', from: { x: '2026-05-01', y: 300 }, to: { x: '2026-04-12', y: 180 }, text: 'Outage' },
 *   { kind: 'region', x: ['2026-06-01', '2026-08-31'], label: 'Summer' },
 * ] }],
 * ```
 */
import { quote } from '../name/quote.js';
import { visible } from '../name/visible.js';

/** A place on one axis: a number, a category, or a date as the axis reads dates. */
export type NoteValue = number | string;

/** A place on the plot: both axes. */
export interface NotePoint {
  readonly x: NoteValue;
  readonly y: NoteValue;
}

/** A label at a place. With one axis only, it stands at that value along the plot's edge (x along the top, y along the left). */
export interface TextNote {
  readonly kind: 'text';
  readonly at: { readonly x?: NoteValue; readonly y?: NoteValue };
  readonly text: string;
}

/** An arrow from its words (at `from`) to the place it points at (`to`). */
export interface ArrowNote {
  readonly kind: 'arrow';
  readonly from: NotePoint;
  readonly to: NotePoint;
  readonly text: string;
}

/** A shaded range of ONE axis, across the whole plot, with its label: `x` (a band from one value to another) or `y`. */
export type RegionNote =
  | { readonly kind: 'region'; readonly x: readonly [NoteValue, NoteValue]; readonly y?: undefined; readonly label: string }
  | { readonly kind: 'region'; readonly y: readonly [NoteValue, NoteValue]; readonly x?: undefined; readonly label: string };

/** One note on a chart. */
export type NoteDecl = TextNote | ArrowNote | RegionNote;

/** The kinds a note may be. */
export const NOTE_KINDS = ['text', 'arrow', 'region'] as const;

const NOTE_KEYS: Readonly<Record<NoteDecl['kind'], readonly string[]>> = Object.freeze({
  text: ['kind', 'at', 'text'],
  arrow: ['kind', 'from', 'to', 'text'],
  region: ['kind', 'x', 'y', 'label'],
});

const NOTE_SHAPE = '{ kind: "text", at, text }, { kind: "arrow", from, to, text } or { kind: "region", x or y, label }';
const VALUE = 'a number or a non-empty string (a category, or a date as the axis reads dates)';

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** A value an axis may be asked to place: a finite number, or a string with something in it. */
const isValue = (v: unknown): v is NoteValue => (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length > 0);

/** The words a note is read by: a text note's and an arrow's `text`, a region's `label`. */
export function noteWords(note: NoteDecl): string {
  return note.kind === 'region' ? note.label : note.text;
}

/** One place, judged: an object with the axes `need` names (all of them), or `some` of them when `need` is empty. */
function placeProblems(raw: unknown, where: string, need: readonly ('x' | 'y')[]): string[] {
  const shape = need.length === 2 ? '{ x, y }' : '{ x?, y? }';
  const say = need.length === 2 ? 'must name both x and y' : 'must name x, y or both';
  if (!isObject(raw)) return [`${where} ${say}: ${shape}`];
  const problems = Object.keys(raw).filter((key) => key !== 'x' && key !== 'y').map((key) => `${where}: ${quote(key)} is not an axis of a note — name x or y`);
  const named = (['x', 'y'] as const).filter((axis) => raw[axis] !== undefined);
  if (named.length < Math.max(1, need.length)) problems.push(`${where} ${say}: ${shape}`);
  for (const axis of named) if (!isValue(raw[axis])) problems.push(`${where}.${axis} must be ${VALUE}`);
  return problems;
}

/** A region's range: two values of one kind, a pair an axis can read from one end to the other. */
function rangeProblems(raw: unknown, where: string): string[] {
  if (!Array.isArray(raw) || raw.length !== 2 || !raw.every(isValue)) return [`${where} must be a pair [from, to], each ${VALUE}`];
  return typeof raw[0] === typeof raw[1] ? [] : [`${where} mixes a number and a string — both ends of a range are on one axis, so give two numbers or two strings`];
}

/**
 * What one note says about ITSELF — the one owner of a note's shape. `where` is
 * the path the sentence names (`encodings[0].notes[2]` at the def door,
 * `notes[2]` at the frame). An empty list means the entry is a {@link NoteDecl}.
 */
export function noteProblems(raw: unknown, where: string): string[] {
  if (!isObject(raw)) return [`${where} must be an object: ${NOTE_SHAPE}`];
  if (!(NOTE_KINDS as readonly unknown[]).includes(raw.kind)) return [`${where}.kind must be one of ${NOTE_KINDS.join('|')}`];
  const kind = raw.kind as NoteDecl['kind'];
  const problems = Object.keys(raw).filter((key) => !NOTE_KEYS[kind].includes(key)).map((key) => `${where}: ${quote(key)} is not a key of a ${kind} note`);
  const wordsKey = kind === 'region' ? 'label' : 'text';
  if (!visible(raw[wordsKey])) problems.push(`${where}.${wordsKey} is required: the note's words, with at least one character a reader can see`);
  if (kind === 'text') problems.push(...placeProblems(raw.at, `${where}.at`, []));
  if (kind === 'arrow') problems.push(...placeProblems(raw.from, `${where}.from`, ['x', 'y']), ...placeProblems(raw.to, `${where}.to`, ['x', 'y']));
  if (kind === 'region') {
    const axes = (['x', 'y'] as const).filter((axis) => raw[axis] !== undefined);
    if (axes.length !== 1) problems.push(`${where} must give exactly one of x or y — a region is a range of one axis, across the whole plot`);
    for (const axis of axes) problems.push(...rangeProblems(raw[axis], `${where}.${axis}`));
  }
  return problems;
}

/**
 * THE MOST NOTES ONE VIEW TAKES. Notes are a figure's words for a reader — a
 * label at the peak, an arrow to the outlier, a shaded range — and each is read
 * aloud in the frame's description and drawn as its own group. Fifty is far
 * past what a figure is annotated with (d3-annotation's and the newsrooms'
 * practice is a handful); a longer list is data, and data is drawn as a layer
 * from a table, where it is selectable, filtered and counted. A longer list is
 * refused in words with its count, never cut short: a note dropped silently is
 * a word the author wrote and the reader never sees.
 */
export const MAX_NOTES = 50;

/**
 * What a LIST of notes says about itself — the one owner of the list's shape,
 * run by the def door on `encodings[i].notes` and by the frame's notes layer
 * on what it was handed: a list, of at most {@link MAX_NOTES}, each entry
 * judged by {@link noteProblems}. A list that is too long is refused by its
 * count alone, so its entries are not judged one by one.
 */
export function noteListProblems(raw: unknown, where: string): string[] {
  if (!Array.isArray(raw)) return [`${where} must be a list of notes: ${NOTE_SHAPE}`];
  if (raw.length > MAX_NOTES) {
    return [`${where} holds ${String(raw.length)} notes, and a view takes at most ${String(MAX_NOTES)} — notes are a figure's words for a reader, and a longer list is data: draw it as a layer from a table`];
  }
  return raw.flatMap((entry: unknown, j) => noteProblems(entry, `${where}[${String(j)}]`));
}

/** The view a note list is declared on, as this door reads it: an encoding entry, not yet trusted. */
type NotedView = Readonly<Record<string, unknown>>;

/**
 * THE DEF DOOR for one view's `notes`: the list judged by
 * {@link noteListProblems}, then against the view it is declared on. Notes are
 * drawn by the frame of layers (`layeredRenderer`), above its data layers, so
 * the view must declare layers. A view drawn alone (by a single-mark renderer)
 * takes no notes in this version, and neither does a network, which its own
 * renderer draws: both are refused here rather than accepted and never drawn.
 */
export function validateNotes(view: NotedView, where: string, problems: string[]): void {
  const raw = view.notes;
  if (raw === undefined) return;
  if (Array.isArray(raw)) {
    const id = quote(String(view.viewId));
    if (view.chartKind === 'network') {
      problems.push(`${where}.notes: view ${id} is a network, and a network draws no notes in this version — drop notes from this view`);
    } else if (!Array.isArray(view.layers) || view.layers.length === 0) {
      problems.push(`${where}.notes: notes are drawn on a frame of layers, and view ${id} declares no layers — declare its mark as one layer (layers: [{ layerId, table, chartKind, channels, initial }]) and draw the view with the layered renderer; notes on a view drawn alone are a later step`);
    }
  }
  problems.push(...noteListProblems(raw, `${where}.notes`));
}
