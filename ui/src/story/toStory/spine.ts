import { PROSE_VIEW_PREFIX } from 'vizfootprint/branches';
import { DASHBOARD_PROSE_ID, type ProseSlot, PROSE_SLOTS } from 'vizfootprint/prose';
import type { ProseRefView, BookmarkView, NoteWordsView, SessionViewState, CommitView } from '../../adapter/types.js';
import type { StoryWords, StoryRefAt, StoryNote } from './types.js';
import { type LineageNote, NOTE_SLOTS } from '../../adapter/notebook.js';
import { sameAuthor, slotsByline, noteByline, type NoteAuthor } from '../../notes/byline.js';
import { landAll } from './references.js';
import { mapProseRefs } from '../../adapter/proseRefs.js';

const DASHBOARD_PROSE_VIEW = `${PROSE_VIEW_PREFIX}${DASHBOARD_PROSE_ID}`;

/** The refs the fold carries per slot — the ones declared by the record that set those words. */
export type SlotRefs = Readonly<Partial<Record<ProseSlot, readonly ProseRefView[]>>>;

/** The dashboard's prose at one position: the words, and the refs the records that set them carried. */
export interface FoldedProse {
  readonly words: StoryWords;
  readonly refs: SlotRefs;
}

/** Everything a ref is landed against — the story's own spine, and what the session still holds. */
export interface Spine {
  /** A commit id → the section (and step) that tells it: every commit of a section's stretch, the act of naming each bookmark and of writing each told note. The rest of the tail past the last beat is told by no section, so it is absent. */
  readonly spot: ReadonlyMap<string, StoryRefAt>;
  /** Every commit id on the lineage told, the tail past the last bookmark included. */
  readonly lineage: ReadonlySet<string>;
  /** Every commit id the session holds, on any path. */
  readonly held: ReadonlySet<string>;
  /** The session's bookmarks, for the one ref→record lookup (`bookmarkByRef`). */
  readonly bookmarks: readonly BookmarkView[];
  /** The bookmark records on this spine → the section key each became. */
  readonly section: ReadonlyMap<BookmarkView, string>;
  /** The ids of the saved pictures the session still holds. */
  readonly saved: ReadonlySet<string>;
}

/** A note as the story can tell it: a blank title is no title, and a note with no words left is not told. */
export function tellable(note: LineageNote): LineageNote[] {
  const words = note.words.filter((w) => !(w.slot === 'title' && w.text.trim() === ''));
  return words.length === 0 ? [] : [words.length === note.words.length ? note : { ...note, words }];
}

/** One note as the story tells it: its words, its author in words, and its refs landed on the spine by the shared rule. */
export function storyNote(note: LineageNote, spine: Spine): StoryNote {
  const words: Partial<Record<ProseSlot, string>> = {};
  const refs: Partial<Record<ProseSlot, readonly ProseRefView[]>> = {};
  for (const w of note.words) {
    words[w.slot] = w.text;
    if (w.refs !== undefined) refs[w.slot] = w.refs;
  }
  const author = authorOf(note);
  // a title someone else wrote is credited to them: each slot's author said, never the words' author for both
  const title = note.words.find((w) => w.slot === 'title');
  const titleAuthor = title === undefined || words.caption === undefined ? undefined : authorFields(title.author);
  const split = titleAuthor !== undefined && !sameAuthor(titleAuthor, author);
  return {
    id: note.id,
    words,
    author,
    ...(split ? { titleAuthor } : {}),
    byline: split ? slotsByline(titleAuthor, author) : noteByline(author),
    written: note.at,
    ...landAll(refs, NOTE_SLOTS, spine),
  };
}

/** Who wrote a note: the caption's author, else the first slot's — the record's own fields, nothing added. */
export function authorOf(note: LineageNote): NoteAuthor {
  return authorFields((note.words.find((w) => w.slot === 'caption') ?? note.words[0]!).author);
}

/** The author fields a byline reads, nothing added. */
function authorFields(by: NoteWordsView['author']): NoteAuthor {
  return { kind: by.kind, ...(by.by !== undefined ? { by: by.by } : {}), ...(by.model !== undefined ? { model: by.model } : {}) };
}

/** The tip of the lineage told: a named path's, else the head's. */
export function spineTip(state: SessionViewState, path: string | undefined): string | null {
  if (path === undefined) return state.head;
  const all = [...state.paths.list, ...state.paths.archivedList];
  const named = all.find((p) => p.name === path);
  if (named === undefined) throw new TypeError(`toStory: no path named "${path}" — the paths are ${all.map((p) => `"${p.name}"`).join(', ') || 'none'}`);
  return named.tip;
}

/**
 * The dashboard's prose after folding a span of `describe` commits on the
 * dashboard subject onto `before`: last wins per slot, null = back to the
 * declared words. The refs move with the words they belong to — a record that
 * sets words sets its refs too (none, when it declared none), and a fold back to
 * the declaration carries none at all, because the declaration stands at no
 * commit and so cites nothing.
 */
export function foldProse(before: FoldedProse, span: readonly CommitView[], declared: StoryWords): FoldedProse {
  const words: Partial<Record<ProseSlot, string>> = { ...before.words };
  const refs: Partial<Record<ProseSlot, readonly ProseRefView[]>> = { ...before.refs };
  for (const c of span) {
    if (c.viewId !== DASHBOARD_PROSE_VIEW || !(PROSE_SLOTS as readonly string[]).includes(c.field)) continue; // a proposal-lane field is not a slot
    const slot = c.field as ProseSlot;
    const text = typeof c.value === 'object' && c.value !== null && typeof (c.value as { text?: unknown }).text === 'string' ? (c.value as { text: string }).text : undefined;
    if (c.value === null) {
      if (declared[slot] !== undefined) words[slot] = declared[slot];
      else delete words[slot];
      delete refs[slot];
    } else if (text !== undefined) {
      words[slot] = text;
      const carried = mapProseRefs((c.value as { refs?: unknown }).refs);
      if (carried.length > 0) refs[slot] = carried;
      else delete refs[slot];
    }
  }
  return { words, refs };
}
