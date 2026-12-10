/**
 * THE NOTES ALONG ONE LINEAGE — every note a path holds at its tip, whatever
 * step is in view.
 *
 * `overview.notes` is the session's answer AT THE CURSOR: seek back to the step
 * a note cites and every note written after that step leaves it. A notebook,
 * and a story, need the other answer — every note the lineage holds at its tip,
 * each with the commit that wrote its words. That answer is the library's own
 * fold of the log (`vizfootprint/branches` · `foldStateAt`, last wins per slot,
 * `null` takes a slot away), read here and never re-implemented: a note is the
 * `prose:note:<id>` keys that fold leaves standing.
 *
 * What it does not do: judge. The words are the records as stored — staleness
 * and a ref's check are reads AT THE CURSOR, and words written after the step
 * in view have nothing there to be judged against.
 */
import { PROSE_VIEW_PREFIX, foldStateAt } from 'vizfootprint/branches';
import type { FoldEntry } from 'vizfootprint/branches';
import type { CommitRecord } from 'vizfootprint/log';
import { AUTHOR_KINDS, NOTE_PROSE_PREFIX, isNoteSubject } from 'vizfootprint/prose';
import { mapProseRefs } from './proseRefs.js';
import { pathToRoot } from './stepNav.js';
import type { CommitView, NotebookNote, NoteWordsView } from './types.js';

/** Where a note's commits land: `prose:note:<id>`. */
const NOTE_LANE = `${PROSE_VIEW_PREFIX}${NOTE_PROSE_PREFIX}`;

/** The slots a note carries (the session refuses any other on a note), in the order a note shows them. */
export const NOTE_SLOTS: readonly NoteWordsView['slot'][] = ['title', 'caption'];

/** What the fold reads of a commit — every field it touches, all of them on a `CommitView`. */
export type FoldedCommit = Pick<CommitView, 'id' | 'parent' | 'viewId' | 'kind' | 'field' | 'value' | 'fields' | 'clears'>;

/** One note at a lineage's tip: its words and the commit that wrote them. */
export interface LineageNote {
  readonly id: string;
  readonly words: readonly NoteWordsView[];
  /** The later of its slots' commits on the lineage. */
  readonly at: string;
}

/** The record's author as stored, or undefined when it is not an author's shape (such words are not read as a note's: the door refuses them). */
function authorOf(raw: unknown): NoteWordsView['author'] | undefined {
  const a = raw as { kind?: unknown; by?: unknown; model?: unknown; at?: unknown } | null | undefined;
  const kind = AUTHOR_KINDS.find((k) => k === a?.kind);
  if (kind === undefined) return undefined;
  return { kind, ...(typeof a!.by === 'string' ? { by: a!.by } : {}), ...(typeof a!.model === 'string' ? { model: a!.model } : {}), ...(typeof a!.at === 'string' ? { at: a!.at } : {}) };
}

/** One folded slot as a note's words, or undefined when its record holds no text or no author. */
function wordsOf(entry: Extract<FoldEntry, { kind: 'prose' }>): NoteWordsView | undefined {
  const record = entry.record as { text?: unknown; author?: unknown; refs?: unknown };
  const author = authorOf(record.author);
  if (typeof record.text !== 'string' || author === undefined) return undefined;
  const refs = mapProseRefs(record.refs);
  return { slot: entry.slot as NoteWordsView['slot'], text: record.text, author, ...(refs.length > 0 ? { refs } : {}), commitId: entry.commitId };
}

/**
 * Every note the lineage ending at `tip` holds there, each slot as stored,
 * oldest first: in the order the lineage first wrote each note, the order the
 * session lists `notes` in.
 */
export function notesAt(records: readonly FoldedCommit[], tip: string | null): readonly LineageNote[] {
  // the fold reads id, parent, viewId, kind, field, value, fields and clears — all here; the rest of a stored record it never touches
  const fold = foldStateAt(records as unknown as readonly CommitRecord[], tip);
  const lineage = pathToRoot(records, tip);
  const position = new Map(lineage.map((c, i) => [c.id, i] as const));
  // each note's place in the list: the first commit on the lineage that wrote it, whatever was written after
  const first = new Map<string, number>();
  lineage.forEach((c, i) => {
    if (c.viewId.startsWith(NOTE_LANE) && !first.has(c.viewId)) first.set(c.viewId, i);
  });
  const slots = new Map<string, Map<string, NoteWordsView>>();
  for (const entry of fold.values()) {
    if (entry.kind !== 'prose' || !isNoteSubject(entry.viewId) || !(NOTE_SLOTS as readonly string[]).includes(entry.slot)) continue;
    const words = wordsOf(entry);
    if (words === undefined) continue;
    const id = entry.viewId.slice(NOTE_PROSE_PREFIX.length);
    const note = slots.get(id) ?? new Map<string, NoteWordsView>();
    note.set(words.slot, words);
    slots.set(id, note);
  }
  const order = (id: string): number => first.get(NOTE_LANE + id)!;
  return [...slots].sort(([a], [b]) => order(a) - order(b)).map(([id, note]) => {
    const words = NOTE_SLOTS.flatMap((slot) => (note.has(slot) ? [note.get(slot)!] : []));
    const at = words.reduce((last, w) => (position.get(w.commitId)! > position.get(last)! ? w.commitId : last), words[0]!.commitId);
    return { id, words, at };
  });
}

/** The notebook: every note on the head's lineage, each marked when the step in view (the cursor) does not hold the words listed. */
export function notebookOf(records: readonly FoldedCommit[], head: string | null, cursor: string | null): readonly NotebookNote[] {
  const notes = notesAt(records, head);
  if (notes.length === 0) return [];
  const inView = new Set(pathToRoot(records, cursor).map((c) => c.id));
  return notes.map((n) => ({ ...n, afterCursor: !inView.has(n.at) }));
}
