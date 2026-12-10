import { noteListProblems, type NoteDecl } from 'vizfootprint/def';
import type { MarkDraw } from '../../markDraw.js';
import type { LayeredLayerSpec } from '../spec.js';
import type { ExtentMark, LayerAdapter, LayerFacts } from '../types.js';
import { drawNotes } from './draw.js';
import { layerAxis } from '../axisPlacement.js';
import { describeNotes } from './words.js';

/** What the notes layer draws from: the view's declared notes, checked. */
export interface NotesSpec {
  readonly notes: readonly NoteDecl[];
}

/** The kind the notes layer answers to. No definition layer names it: the frame adds the layer itself. */
export const NOTES_KIND = 'notes';

const NO_PAD = Object.freeze({ l: 0, r: 0, t: 0, b: 0 });
const NONE: readonly never[] = Object.freeze([]);

/** What one note places, as law 4 reads it: a text's place, an arrow's two ends, a region's range — drawn whole or not at all. */
function markOf(note: NoteDecl): ExtentMark {
  if (note.kind === 'text') return { ...(note.at.x === undefined ? {} : { x: [note.at.x] }), ...(note.at.y === undefined ? {} : { y: [note.at.y] }) };
  if (note.kind === 'arrow') return { x: [note.from.x, note.to.x], y: [note.from.y, note.to.y] };
  return note.x === undefined ? { y: note.y } : { x: note.x };
}

/**
 * THE NOTES LAYER, a first-party adapter on the layer port, framework-free: it
 * draws a view's declared notes (`ViewEncodingDecl.notes`) into the `<g>` the
 * frame gives it, above every data layer, on the frame's own axes.
 *
 * - It binds no channel, takes no selection, claims no capability and emits
 *   nothing; it never records, and hover does not apply to it.
 * - LAW 4: its facts declare each note's coordinates as one mark (`extent`),
 *   so a shared number or date axis with no declared bounds widens to hold a
 *   note it can draw — and a note it cannot place moves no axis.
 * - LAW 2: a note an axis cannot place is not drawn, and is said through
 *   `context.report`, naming the note.
 * - LAW 3: `describe` lists every note in words.
 * - `check` runs the definition door's own rule (`noteListProblems`: a list of
 *   at most `MAX_NOTES`, each note's shape) on what it was handed, so notes
 *   that skipped the door are refused in the door's words.
 */
export const notesLayer: LayerAdapter<NotesSpec> = {
  kind: NOTES_KIND,
  check(spec: LayeredLayerSpec) {
    const notes = (spec as { readonly notes?: unknown }).notes;
    const problems = noteListProblems(notes, 'notes');
    return problems.length > 0 ? { refused: `${problems.join('; ')}.` } : { spec: { notes: notes as readonly NoteDecl[] } };
  },
  facts: (spec): LayerFacts => ({
    channels: { x: 'x', y: 'y' },
    x: 'column',
    countY: false,
    pad: NO_PAD,
    brush: false,
    point: false,
    highlight: false,
    emissionKinds: NONE,
    ySide: 'none',
    brushScales: NONE,
    zeroGuideChannels: NONE,
    legendInBox: false,
    dateText: false,
    refusals: {},
    extent: spec.notes.map(markOf),
  }),
  describe: (spec) => describeNotes(spec.notes),
  mount(g, draw, spec, context) {
    const paint = (next: MarkDraw): void => {
      // drawn into the <g> itself, so each note is in the document when its words are measured
      context.report(drawNotes(g, spec.notes, layerAxis(next, 'x'), layerAxis(next, 'y'), next));
    };
    paint(draw);
    return { update: paint, unmount: () => g.replaceChildren() };
  },
};
