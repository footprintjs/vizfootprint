/**
 * WHO WROTE A NOTE, read from the record at the cursor — never stored.
 *
 * A note's words are the newest `describe` commit of each of its two slots
 * (`title`, `caption`) on the path to the cursor (`session.commits('path')`,
 * the commits the note's words were folded from). The note is held when one of
 * them holds words. The tool writes the caption only, so the writer that
 * matters is the caption's: the actor that REQUESTED its newest commit
 * (`cause.requestedBy`: a person, an agent, the system), while it holds words.
 * The title is left as it is, whoever wrote it. An actor is the library's word
 * for who acts, so two agents on two ports are one actor: the record names no
 * finer one.
 *
 * A fresh note's id is the first `n<k>` no commit in the whole log has named,
 * on any path: a note taken off the dashboard keeps its commits, and seeking
 * back shows it again, so its id is never handed to new words.
 */
import type { Actor } from '../../cause/index.js';
import { PROSE_VIEW_PREFIX } from '../../branches/index.js';
import { NOTE_PROSE_PREFIX } from '../../prose/index.js';
import type { CommitRecord } from '../../log/index.js';
import type { InteractionSession } from '../../session/index.js';

/** The lane a note's words are committed under: `prose:note:<id>`. */
export const noteLane = (id: string): string => `${PROSE_VIEW_PREFIX}${NOTE_PROSE_PREFIX}${id}`;

/** What the record at the cursor says of one note: whether it is held, and who wrote its caption's words, if it holds any. */
export interface NoteAtCursor {
  readonly held: boolean;
  readonly captionBy: Actor | undefined;
}

/** Every note the path to the cursor names, each with whether it is held there and who wrote its caption. */
export function notesAt(session: InteractionSession): ReadonlyMap<string, NoteAtCursor> {
  const prefix = noteLane('');
  // the newest commit of each slot of each note, in path order
  const newest = new Map<string, Map<string, CommitRecord>>();
  for (const commit of session.commits('path')) {
    if (!commit.viewId.startsWith(prefix) || (commit.field !== 'title' && commit.field !== 'caption')) continue;
    const id = commit.viewId.slice(prefix.length);
    const slots = newest.get(id) ?? new Map<string, CommitRecord>();
    slots.set(commit.field, commit);
    newest.set(id, slots);
  }
  const out = new Map<string, NoteAtCursor>();
  for (const [id, slots] of newest) {
    const caption = slots.get('caption');
    out.set(id, {
      held: [...slots.values()].some((commit) => commit.value !== null),
      captionBy: caption !== undefined && caption.value !== null ? caption.cause.requestedBy : undefined,
    });
  }
  return out;
}

/** The note `id` at the cursor. */
export const noteAt = (session: InteractionSession, id: string): NoteAtCursor => notesAt(session).get(id) ?? { held: false, captionBy: undefined };

/** The ids of the notes held at the cursor, in the order the path first names them. */
export const heldNotes = (session: InteractionSession): readonly string[] => [...notesAt(session)].filter(([, note]) => note.held).map(([id]) => id);

/** Is `id` named by any commit of the log, on any path? */
export function noteIdUsed(session: InteractionSession, id: string): boolean {
  const lane = noteLane(id);
  return session.commits('anywhere').some((commit) => commit.viewId === lane);
}

/** The first `n<k>` (k from 1) no commit of the log has named. */
export function freshNoteId(session: InteractionSession): string {
  const used = new Set<string>();
  const prefix = noteLane('');
  for (const commit of session.commits('anywhere')) if (commit.viewId.startsWith(prefix)) used.add(commit.viewId.slice(prefix.length));
  let k = 1;
  while (used.has(`n${String(k)}`)) k++;
  return `n${String(k)}`;
}

