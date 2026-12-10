/**
 * THE WORDS OF A NOTE AND THEIR REFS, as a call states them — one of two ways:
 *
 * - **Typed links** (no `refs`): the words are read as a note's typed words are
 *   (`../../prose/link.ts` · `readLinks`): `[words](target)` ties the words to
 *   the target, and a bare `#id` or `@name` spans itself; a backslash keeps one
 *   as words. A commit target is handed on by its id, unlooked-up, so whether
 *   it is held is said by the session's prose door, in the door's own words. A
 *   bookmark or a saved selection is typed by its NAME, which is looked up here
 *   (`resolveMention`, the one resolver) and stored by its id; a name that
 *   reaches nothing is refused in the resolver's sentence, because there is no
 *   id to hand on.
 * - **Spans and targets** (`refs`): the words are stored exactly as sent, and
 *   nothing in them is read as a link. Each ref is `{ span, commit | bookmark |
 *   saved }`, read as plain data (a getter is refused, never run); the session's
 *   prose door judges the span, the one target and whether it is held.
 *
 * Nothing here reads the session but the names of its bookmarks and saved
 * selections, handed in as a {@link MentionWorld}.
 */
import { mentionAt, readLinks, resolveMention, type MentionWorld, type ProseRef } from '../../prose/index.js';

/** The most refs one call may send. */
export const NOTE_REFS_LIMIT = 200;

/** What a ref sent as data may name. */
const REF_KEYS: ReadonlySet<string> = new Set(['span', 'commit', 'bookmark', 'saved']);
const TARGETS = ['commit', 'bookmark', 'saved'] as const;

/** The words as they will be stored and their refs, or the sentence that says why the call cannot be read. */
export type NoteWords = { readonly text: string; readonly refs: readonly ProseRef[] } | { readonly refused: string };

/** An own data value of `of`, `undefined` when it has none; `'getter'` when the name holds a getter, which is never run. */
function own(of: object, key: string): unknown {
  const property = Object.getOwnPropertyDescriptor(of, key);
  if (property === undefined) return undefined;
  return 'value' in property ? property.value : GETTER;
}
const GETTER = Symbol('getter');

/** One ref sent as data, read into a new plain object, or the sentence that says what is wrong with it. */
function readRef(sent: unknown, index: number): ProseRef | string {
  const where = `refs[${String(index)}]`;
  if (sent === null || typeof sent !== 'object' || Array.isArray(sent)) return `${where} must be an object { span: [start, end], and one of commit, bookmark, saved }`;
  const names = Object.keys(sent);
  const unknown = names.filter((name) => !REF_KEYS.has(name));
  if (unknown.length > 0) return `${where} names ${unknown.map((n) => JSON.stringify(n)).join(', ')} — a ref takes span and one of commit, bookmark, saved`;
  const span = own(sent, 'span');
  const ends = Array.isArray(span) && span.length === 2 ? [own(span, '0'), own(span, '1')] : undefined;
  if (ends === undefined || !ends.every((n) => Number.isInteger(n))) return `${where}.span must be [start, end], two whole numbers`;
  const ref: Record<string, unknown> = { span: [ends[0], ends[1]] };
  for (const target of TARGETS) {
    const value = own(sent, target);
    if (value === undefined) continue;
    if (typeof value !== 'string') return `${where}.${target} must be an id, as text`;
    ref[target] = value;
  }
  return ref as unknown as ProseRef;
}

/** The refs a call sent as data, each read on its own, at most {@link NOTE_REFS_LIMIT}. */
function readRefs(sent: unknown): readonly ProseRef[] | string {
  if (!Array.isArray(sent)) return 'refs must be a list of { span, commit | bookmark | saved }';
  const length = sent.length;
  if (length > NOTE_REFS_LIMIT) return `refs lists ${String(length)} refs — a note takes at most ${String(NOTE_REFS_LIMIT)}`;
  const refs: ProseRef[] = [];
  for (let i = 0; i < length; i++) {
    const ref = readRef(own(sent, String(i)), i);
    if (typeof ref === 'string') return ref;
    refs.push(ref);
  }
  return refs;
}

/** The words typed with their links, each link's target looked up as a note's are (a commit by its id, unlooked-up). */
function typedWords(typed: string, world: MentionWorld): NoteWords {
  const { text, pieces } = readLinks(typed);
  const refs: ProseRef[] = [];
  const problems: string[] = [];
  for (const piece of pieces) {
    // the target is one whole mention by construction, so the anchored grammar reads it again in place
    const m = mentionAt(piece.mention, 0)!;
    if (m[1] !== undefined) {
      refs.push({ span: piece.span, commit: m[1] });
      continue;
    }
    const resolved = resolveMention(m, world);
    if ('target' in resolved) refs.push({ span: piece.span, ...resolved.target });
    else problems.push(piece.form === 'mention' ? `${resolved.sentence} — to keep it as plain words, write \\${piece.mention}` : resolved.sentence);
  }
  if (problems.length > 0) return { refused: problems.join('; ') };
  if (refs.length > NOTE_REFS_LIMIT) return { refused: `the words link ${String(refs.length)} times — a note takes at most ${String(NOTE_REFS_LIMIT)} refs` };
  return { text, refs };
}

/**
 * Read a call's words and refs: `text` (required, words a reader can be handed: a string with something in it) and
 * `refs` (optional). With `refs` the text is stored as sent; without, its typed links are read.
 */
export function noteWords(args: Readonly<Record<string, unknown>>, world: MentionWorld): NoteWords {
  const text = args['text'];
  if (typeof text !== 'string' || text.trim().length === 0) return { refused: 'note requires its words as text, with something in it' };
  const refs = args['refs'];
  if (refs === undefined) return typedWords(text, world);
  const read = readRefs(refs);
  return typeof read === 'string' ? { refused: read } : { text, refs: read };
}
