import { noteProblems, type NoteDecl, type NoteValue } from 'vizfootprint/def';
import type { MarkDraw } from '../../markDraw.js';
import type { LayeredLayerSpec } from '../spec.js';
import type { LayerAdapter, LayerFacts } from '../types.js';
import { drawNotes } from './draw.js';
import { noteAxis } from './place.js';
import { describeNotes } from './words.js';

/** What the notes layer draws from: the view's declared notes, checked. */
export interface NotesSpec {
  readonly notes: readonly NoteDecl[];
}

/** The kind the notes layer answers to. No definition layer names it: the frame adds the layer itself. */
export const NOTES_KIND = 'notes';

const NO_PAD = Object.freeze({ l: 0, r: 0, t: 0, b: 0 });
const NONE: readonly never[] = Object.freeze([]);

/** Every value a note places on one axis: a text's place, an arrow's two ends, a region's range. */
function valuesOn(notes: readonly NoteDecl[], axis: 'x' | 'y'): readonly NoteValue[] {
  return notes.flatMap((note): readonly (NoteValue | undefined)[] => {
    if (note.kind === 'text') return [note.at[axis]];
    if (note.kind === 'arrow') return [note.from[axis], note.to[axis]];
    return note[axis] ?? [];
  }).filter((value): value is NoteValue => value !== undefined);
}

/**
 * THE NOTES LAYER, a first-party adapter on the layer port, framework-free: it
 * draws a view's declared notes (`ViewEncodingDecl.notes`) into the `<g>` the
 * frame gives it, above every data layer, on the frame's own axes.
 *
 * - It binds no channel, takes no selection, claims no capability and emits
 *   nothing; it never records, and hover does not apply to it.
 * - LAW 4: its facts declare every coordinate it places (`extent`), so a shared
 *   number or date axis with no declared bounds widens to hold it.
 * - LAW 2: a note an axis cannot place is not drawn, and is said through
 *   `context.report`, naming the note.
 * - LAW 3: `describe` lists every note in words.
 * - `check` runs the definition door's own rule (`noteProblems`) on what it was
 *   handed, so a note that skipped the door is refused in the door's words.
 */
export const notesLayer: LayerAdapter<NotesSpec> = {
  kind: NOTES_KIND,
  check(spec: LayeredLayerSpec) {
    const notes = (spec as { readonly notes?: unknown }).notes;
    if (!Array.isArray(notes)) return { refused: 'notes must be a list of notes.' };
    const problems = notes.flatMap((note: unknown, i) => noteProblems(note, `notes[${String(i)}]`));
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
    extent: { x: valuesOn(spec.notes, 'x'), y: valuesOn(spec.notes, 'y') },
  }),
  describe: (spec) => describeNotes(spec.notes),
  mount(g, draw, spec, context) {
    const paint = (next: MarkDraw): void => {
      const { drawn, warnings } = drawNotes(g.ownerDocument, spec.notes, noteAxis(next, 'x'), noteAxis(next, 'y'), next);
      g.replaceChildren(...drawn);
      context.report(warnings);
    };
    paint(draw);
    return { update: paint, unmount: () => g.replaceChildren() };
  },
};
