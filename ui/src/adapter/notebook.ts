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
export const NOTE_LANE = `${PROSE_VIEW_PREFIX}${NOTE_PROSE_PREFIX}`;

/** The slots a note carries (the session refuses any other on a note), in the order a note shows them. */
export const NOTE_SLOTS: readonly NoteWordsView['slot'][] = ['title', 'caption'];

/** What the fold reads of a commit — every field it touches, all of them on a `CommitView`. */
export type FoldedCommit = Pick<CommitView, 'id' | 'parent' | 'viewId' | 'kind' | 'field' | 'value' | 'fields' | 'clears'>;

/** One note at a lineage's tip: its words and the commit that wrote them. */
export interface LineageNote {
  readonly id: string;
  readonly words: readonly NoteWordsView[];
  /**
   * The last commit on the lineage that wrote one of its slots — a slot taken
   * away (`null`) included, because that changed what the note says.
   */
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
  // each note's place in the list: the first commit on the lineage that wrote it, whatever was written after;
  // and the last commit that wrote one of its slots, a slot taken away included
  const first = new Map<string, number>();
  const last = new Map<string, string>();
  lineage.forEach((c, i) => {
    if (!c.viewId.startsWith(NOTE_LANE)) return;
    if (!first.has(c.viewId)) first.set(c.viewId, i);
    if ((NOTE_SLOTS as readonly string[]).includes(c.field)) last.set(c.viewId, c.id);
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
    return { id, words, at: last.get(NOTE_LANE + id)! };
  });
}

/** The notebook: every note on the head's lineage, each marked when the step in view (the cursor) does not hold the words listed. */
export function notebookOf(records: readonly FoldedCommit[], head: string | null, cursor: string | null): readonly NotebookNote[] {
  return marked(notesAt(records, head), records, cursor);
}

function marked(notes: readonly LineageNote[], records: readonly FoldedCommit[], cursor: string | null): readonly NotebookNote[] {
  if (notes.length === 0) return [];
  const inView = new Set(pathToRoot(records, cursor).map((c) => c.id));
  return notes.map((n) => ({ ...n, afterCursor: !inView.has(n.at) }));
}

/** A notebook reader: `notebookOf`'s answer for a log, a head and a cursor. */
export type NotebookReader = (records: readonly FoldedCommit[], head: string | null, cursor: string | null) => readonly NotebookNote[];

/**
 * THE NOTEBOOK, REMEMBERED — `notebookOf` for ONE source's state builds, folded
 * again only when what it reads changed.
 *
 * A view builds its state on every poll and every act, and the whole log rides
 * each build; the notes change far less often. What the answer reads: the
 * lineage (every commit's `id` and `parent`), which commits are a note's
 * (`viewId`), and a note commit's slot, kind and record — the fold keys a note's
 * words by its own lane alone — then the head, and the cursor for `afterCursor`.
 * When those are equal the fold is not run: same head and cursor answer the
 * same array; another cursor only re-marks the notes. A comparison is one pass
 * over the log's ids with no fold, and a note record is compared as JSON (a
 * record is plain data).
 */
export function rememberedNotebook(fold: (records: readonly FoldedCommit[], tip: string | null) => readonly LineageNote[] = notesAt): NotebookReader {
  let seen: { readonly records: readonly FoldedCommit[]; readonly notes: readonly string[]; readonly head: string | null } | undefined;
  let told: readonly LineageNote[] = [];
  let markedAt: { readonly cursor: string | null } | undefined;
  let book: readonly NotebookNote[] = [];
  return (records, head, cursor) => {
    const notes = noteRecords(records);
    if (seen === undefined || seen.head !== head || !sameLog(seen, records, notes)) {
      told = fold(records, head);
      markedAt = undefined;
    }
    seen = { records, notes, head };
    if (markedAt === undefined || markedAt.cursor !== cursor) {
      book = marked(told, records, cursor);
      markedAt = { cursor };
    }
    return book;
  };
}

/** A note commit's slot, kind and record, as JSON — what the fold reads of it — in log order. */
function noteRecords(records: readonly FoldedCommit[]): string[] {
  return records.flatMap((c) => (c.viewId.startsWith(NOTE_LANE) ? [JSON.stringify([c.field, c.kind, c.value ?? null, c.fields ?? null])] : []));
}

function sameLog(seen: { readonly records: readonly FoldedCommit[]; readonly notes: readonly string[] }, records: readonly FoldedCommit[], notes: readonly string[]): boolean {
  if (seen.records.length !== records.length || seen.notes.length !== notes.length) return false;
  for (let i = 0; i < records.length; i++) {
    const a = seen.records[i]!;
    const b = records[i]!;
    if (a.id !== b.id || a.parent !== b.parent || a.viewId !== b.viewId) return false;
  }
  return notes.every((n, i) => n === seen.notes[i]);
}
