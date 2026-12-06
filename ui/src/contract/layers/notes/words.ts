import { noteWords, quote, type NoteDecl, type NoteValue } from 'vizfootprint/def';
import { countWords } from '../laws.js';
import { valueWords } from '../placeable.js';

/** A note as a sentence names it: its words, and its place in the list, the path the def door names. */
export function noteName(note: NoteDecl, index: number): string {
  return `the note ${quote(noteWords(note))} (notes[${String(index)}])`;
}

/** The warning a note the frame cannot place is said in, in the frame's one warning collection. */
export function notDrawn(note: NoteDecl, index: number, why: string): string {
  return `${noteName(note, index)} is not drawn: ${why}.`;
}

/** The warning a note drawn with its words cut at the plot's edge is said in: words longer than the plot itself, which no anchor holds. */
export function cutAtEdge(note: NoteDecl, index: number, cut: 'wider' | 'taller'): string {
  return `${noteName(note, index)} is cut at the plot's edge: its words are ${cut} than the plot.`;
}

/** A place, in words: the axes it names. */
function placeWords(place: { readonly x?: NoteValue; readonly y?: NoteValue }): string {
  return (['x', 'y'] as const).flatMap((axis) => (place[axis] === undefined ? [] : [`${axis} ${valueWords(place[axis])}`])).join(', ');
}

/** One note in words: its kind, its words and where it stands. */
function oneNote(note: NoteDecl): string {
  if (note.kind === 'text') return `text ${quote(note.text)} at ${placeWords(note.at)}`;
  if (note.kind === 'arrow') return `arrow ${quote(note.text)} from ${placeWords(note.from)} to ${placeWords(note.to)}`;
  const [axis, [from, to]] = note.x === undefined ? (['y', note.y] as const) : (['x', note.x] as const);
  return `region ${quote(note.label)} over ${axis} ${valueWords(from)} to ${valueWords(to)}`;
}

/**
 * THE NOTES IN WORDS (law 3), for a reader who cannot see the chart: the
 * accessible name of the notes layer's mount. Every declared note is listed,
 * drawn or not, because the words are the definition's; a note the frame could
 * not place is also said as a warning ({@link notDrawn}).
 */
export function describeNotes(notes: readonly NoteDecl[]): string {
  const count = countWords(notes.length, 'one note', 'notes');
  return notes.length === 0 ? count : `${count}: ${notes.map(oneNote).join('; ')}`;
}
