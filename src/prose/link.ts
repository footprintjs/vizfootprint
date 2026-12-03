/**
 * TYPED LINKS — how a person ties their own words to a point in the record.
 *
 * A person types `[words](target)`, where the target is one mention the
 * mention grammar already reads (`#s12`, `@[Formal wear]`, `@coastal`:
 * `./mentions.ts`). The notation is INPUT only: on save the words stay in the
 * text and the brackets and the target leave it, and one ref spans the words
 * with that target, exactly the shape an agent stores. A bare mention keeps
 * working as before and still spans itself.
 *
 * The grammar, small and closed:
 *   - words: one or more characters, no line break, no unescaped `[` or `]`;
 *     inside them a backslash before `[`, `]`, `\`, `#` or `@` stands for
 *     that character;
 *   - outside a link, a backslash escapes only the three characters that can
 *     start something: `[`, `#` and `@` (`\#1` is the words `#1`, never a
 *     link). A run of backslashes before one of them is halved (`\\[` is one
 *     backslash before a bracket that may open a link), the CommonMark reading
 *     of a backslash, kept to the characters the notation needs; a backslash
 *     anywhere else is itself;
 *   - anything that does not match the whole form stays as typed, and a
 *     mention inside it is still a mention, as before.
 *
 * {@link unparseLinks} writes a stored record back as typed text so a person
 * can edit it. Its law: whatever it writes, {@link readLinks} reads back as the
 * same text and the same spans, and a target the same mention names. It
 * checks that by reading what it wrote. Words the record leaves unlinked stay
 * unlinked: a mention-shaped word that names something here is written
 * escaped, so a save never links it by itself; one that names nothing is
 * written as it is, and the save refuses it with the resolver's sentence, as
 * it always did. Where the notation cannot say a record (overlapping refs, a
 * target no typed name reaches, words across a line) it refuses in one
 * sentence and writes nothing. Spans count UTF-16 code units, as the prose
 * door does.
 */
import { quoted } from '../agent/quoted.js';
import { mentionAt, resolveMention } from './mentions.js';
import type { MentionWorld } from './mentions.js';
import type { ProseRef } from './types.js';

/** One link as typed text holds it: the span in the TEXT it stands for, how it was written, and the target as written. */
export interface TypedPiece {
  /** `[start, end)` in the text the typed words become. */
  readonly span: readonly [number, number];
  /** `link`: `[words](target)`; `mention`: a bare mention, which spans itself. */
  readonly form: 'link' | 'mention';
  /** The target as typed: the whole mention (`#s12`, `@[Formal wear]`). */
  readonly mention: string;
  /** Where the target starts in the typed text, for a refusal that points at it. */
  readonly at: number;
}

/** What typed text reads as, before any target is looked up. */
export interface TypedText {
  readonly text: string;
  readonly pieces: readonly TypedPiece[];
}

/** One link of typed text, its target looked up: a ref, or the resolver's sentence when it names nothing. */
export interface TypedLink {
  readonly form: TypedPiece['form'];
  /** The words the link spans in the text. */
  readonly words: string;
  readonly ref?: ProseRef;
  readonly sentence?: string;
}

export interface ParsedLinks {
  readonly text: string;
  readonly links: readonly TypedLink[];
}

const LINE_BREAK = /[\n\r]/;

/** The characters a backslash escapes inside a link's words. */
const WORD_ESCAPES: ReadonlySet<string | undefined> = new Set(['[', ']', '\\', '#', '@']);

/** A link `[words](target)` that opens at `start`, or undefined when the whole form is not there. */
function linkAt(typed: string, start: number): { readonly words: string; readonly mention: RegExpExecArray; readonly end: number } | undefined {
  let words = '';
  let at = start + 1;
  for (; at < typed.length && typed[at] !== ']'; at++) {
    const ch = typed[at]!;
    const next = typed[at + 1];
    if (ch === '\\' && WORD_ESCAPES.has(next)) {
      words += next;
      at++;
    } else if (ch === '[' || LINE_BREAK.test(ch)) return undefined;
    else words += ch;
  }
  if (at >= typed.length || words.length === 0 || typed[at + 1] !== '(') return undefined;
  const mention = mentionAt(typed, at + 2);
  if (mention === undefined || typed[at + 2 + mention[0].length] !== ')') return undefined;
  return { words, mention, end: at + 3 + mention[0].length };
}

/**
 * The mention typed at `at`, as the reader takes it. A bare `@name` may hold a
 * backslash, but not one that escapes the character after it: there the run
 * of backslashes belongs to the escape (`@coastal\[` is the mention
 * `@coastal` and a literal bracket), and a name left empty is no mention.
 */
function bareMentionAt(typed: string, at: number): string | undefined {
  const m = mentionAt(typed, at);
  if (m === undefined || m[3] === undefined || !ESCAPES.has(typed[at + m[0].length])) return m?.[0];
  const kept = m[0].replace(/\\+$/, '');
  return kept.length > 1 ? kept : undefined;
}

/** The characters a backslash escapes outside a link: each can start a link or a mention. */
const ESCAPES: ReadonlySet<string | undefined> = new Set(['[', '#', '@']);

/** THE READER of typed text: the text it becomes and each link in it, nothing looked up. */
export function readLinks(typed: string): TypedText {
  let text = '';
  const pieces: TypedPiece[] = [];
  let at = 0;
  while (at < typed.length) {
    const ch = typed[at]!;
    if (ch === '\\') {
      let run = 0;
      while (typed[at + run] === '\\') run++;
      const next = at + run;
      if (!ESCAPES.has(typed[next])) {
        text += typed.slice(at, next);
        at = next;
        continue;
      }
      // a run before what it escapes is halved; an odd run ends in an escape, and the character after it is itself
      text += '\\'.repeat(run >> 1);
      at = next;
      if (run % 2 === 1) {
        text += typed[next];
        at++;
      }
      continue;
    }
    if (ch === '[') {
      const link = linkAt(typed, at);
      if (link === undefined) {
        text += '[';
        at++;
        continue;
      }
      pieces.push({ span: [text.length, text.length + link.words.length], form: 'link', mention: link.mention[0], at: link.mention.index });
      text += link.words;
      at = link.end;
      continue;
    }
    const mention = bareMentionAt(typed, at);
    if (mention !== undefined) {
      pieces.push({ span: [text.length, text.length + mention.length], form: 'mention', mention, at });
      text += mention;
      at += mention.length;
      continue;
    }
    text += ch;
    at++;
  }
  return { text, pieces };
}

/** Typed text as it will be stored: the text, and each link with its target looked up in this world. */
export function parseLinks(typed: string, world: MentionWorld): ParsedLinks {
  return resolveLinks(readLinks(typed), world);
}

/** What {@link readLinks} read, each link's target looked up in this world: an editor that has the reading already asks this, so a draft is read once per change. */
export function resolveLinks({ text, pieces }: TypedText, world: MentionWorld): ParsedLinks {
  const links = pieces.map((piece): TypedLink => {
    const words = text.slice(piece.span[0], piece.span[1]);
    // the target is one whole mention by construction, so the anchored grammar reads it again in place
    const resolved = resolveMention(mentionAt(piece.mention, 0)!, world);
    if ('target' in resolved) return { form: piece.form, words, ref: { span: piece.span, ...resolved.target } };
    // a bare mention that names nothing can stay plain words: the escape says so, and the person can type it
    return { form: piece.form, words, sentence: piece.form === 'mention' ? `${resolved.sentence} — to keep it as plain words, type \\${piece.mention}` : resolved.sentence };
  });
  return { text, links };
}

/** What {@link unparseLinks} answers: the typed text and the refs in the order it wrote them, or why it cannot. */
export type Unparsed = { readonly ok: true; readonly typed: string; readonly refs: readonly ProseRef[] } | { readonly ok: false; readonly sentence: string };

/** Does this ref point at the same record as that target? */
const sameTarget = (ref: ProseRef, target: Omit<ProseRef, 'span'>): boolean => ref.commit === target.commit && ref.bookmark === target.bookmark && ref.saved === target.saved;

/** What a mention names, or undefined when it names nothing here. A commit is named by its id whether or not this world holds it. */
const namedBy = (m: RegExpExecArray, world: MentionWorld): Omit<ProseRef, 'span'> | undefined => {
  if (m[1] !== undefined) return { commit: m[1] };
  const resolved = resolveMention(m, world);
  return 'target' in resolved ? resolved.target : undefined;
};

/** Is the whole of `words` one mention? */
const isMention = (words: string): RegExpExecArray | undefined => {
  const m = mentionAt(words, 0);
  return m !== undefined && m[0].length === words.length ? m : undefined;
};

/** Can `@[name]` carry this name back out unchanged? The bracketed mention stops at the first `]` or line break and trims the name. The one rule, asked here and by the ui's picker. */
export const bracketSafe = (name: string): boolean => name.length > 0 && name === name.trim() && !/[\]\n]/.test(name);

/** The mention a typed link names this ref's target by, or undefined when no typed name reaches it here. */
export function targetMention(ref: ProseRef, world: MentionWorld): string | undefined {
  if (ref.commit !== undefined) return /^[A-Za-z0-9_-]+$/.test(ref.commit) ? `#${ref.commit}` : undefined;
  // a name reaches a bookmark only when no saved selection shares it: the saved selection wins that name
  const names = ref.saved !== undefined ? [...world.saved].filter(([, id]) => id === ref.saved) : [...world.bookmarks].filter(([name, id]) => id === ref.bookmark && !world.saved.has(name));
  const name = names.map(([n]) => n).find(bracketSafe);
  return name !== undefined ? `@[${name}]` : undefined;
}

/** What a ref's target is, for a sentence: its kind and id. */
const targetWords = (ref: ProseRef): string => (ref.commit !== undefined ? `commit ${quoted(ref.commit)}` : ref.bookmark !== undefined ? `bookmark ${quoted(ref.bookmark)}` : `saved selection ${quoted(ref.saved)}`);

const CANNOT = 'this note cannot open as typed words';
const STAYS = 'it stays as it is (Remove takes it off the dashboard, if it should be written again)';

/**
 * Plain text from `text[from, to)`, written so the reader gives it back: each
 * `[` escaped, each `#`/`@` at a position in `escapes` escaped, and a run of
 * backslashes the reader would halve (before a `[`, `#` or `@`, and at the end
 * when a link or a mention follows) doubled.
 */
function plain(text: string, from: number, to: number, escapes: ReadonlySet<number>, beforePiece: boolean): string {
  let out = '';
  let run = 0;
  for (let i = from; i < to; i++) {
    const ch = text[i]!;
    if (ch === '\\') {
      run++;
      out += ch;
      continue;
    }
    if (ESCAPES.has(ch)) out += '\\'.repeat(run) + (ch === '[' || escapes.has(i) ? '\\' : '');
    out += ch;
    run = 0;
  }
  return beforePiece ? out + '\\'.repeat(run) : out;
}
/** A link's words, written so the reader gives them back: a `#` or `@` needs no escape there, since no mention is read inside words. */
const linkWords = (words: string): string => words.replace(/[[\]\\]/g, '\\$&');

/**
 * THE WRITER: a stored record as typed text a person can edit, or the one
 * sentence that says why it cannot be. A ref whose words are themselves a
 * mention of its target is written bare; a mention that now names nothing is
 * written bare too, as it always was, and the save then says why (the
 * resolver's sentence). Every other ref is written `[words](target)`.
 */
export function unparseLinks(text: string, refs: readonly ProseRef[], world: MentionWorld): Unparsed {
  const sorted = [...refs].sort((a, b) => a.span[0] - b.span[0]);
  const forms: ('link' | 'mention')[] = [];
  for (const [index, ref] of sorted.entries()) {
    const words = text.slice(ref.span[0], ref.span[1]);
    const before = sorted[index - 1];
    if (!(ref.span[0] < ref.span[1] && ref.span[1] <= text.length)) {
      return { ok: false, sentence: `${CANNOT}: a link spans characters ${ref.span[0]} to ${ref.span[1]}, and the words have ${text.length}; ${STAYS}` };
    }
    if (before !== undefined && ref.span[0] < before.span[1]) {
      return { ok: false, sentence: `${CANNOT}: the links on ${quoted(text.slice(before.span[0], before.span[1]))} and ${quoted(words)} overlap, and a typed link cannot sit inside another; ${STAYS}` };
    }
    const m = isMention(words);
    const writable = targetMention(ref, world) !== undefined;
    if (m !== undefined) {
      const named = namedBy(m, world);
      if (named !== undefined && sameTarget(ref, named)) forms.push('mention');
      // the name moved (a rename): the link keeps its target, written by the name that reaches it now
      else if (writable) forms.push('link');
      // it names nothing now and no name reaches the target: written as it always was, and the save says why
      else if (named === undefined) forms.push('mention');
      else return { ok: false, sentence: `${CANNOT}: the words ${quoted(words)} now name another record than the ${targetWords(ref)} the note cites, and no typed name reaches that one here; ${STAYS}` };
      continue;
    }
    if (LINE_BREAK.test(words)) return { ok: false, sentence: `${CANNOT}: the link on ${quoted(words)} runs across a line, and a typed link holds one line; ${STAYS}` };
    if (!writable) return { ok: false, sentence: `${CANNOT}: the link on ${quoted(words)} cites ${targetWords(ref)}, and no typed name reaches it here; ${STAYS}` };
    forms.push('link');
  }
  return written(text, sorted, forms, world);
}

/**
 * May a mention the reading finds where the record has no ref stay as it is?
 * Only one that names nothing here and that the stored words read as the same
 * mention at the same place: saved, it is refused with the resolver's
 * sentence, as it always was. Any other is escaped, so it never becomes a
 * link by itself.
 */
function staysPlain(piece: TypedPiece, text: string, world: MentionWorld): boolean {
  return mentionAt(text, piece.span[0])?.[0] === piece.mention && 'sentence' in resolveMention(mentionAt(piece.mention, 0)!, world);
}

/**
 * Write the planned forms, read them back, and mend what does not read back:
 * a bare mention the reading loses is written as a link instead, and a
 * mention it finds where the record has none is escaped (`staysPlain` says
 * which may stay). Every mend is done in the same pass, and each pass adds at
 * least one or ends, so the loop ends; most records take one pass.
 */
function written(text: string, refs: readonly ProseRef[], planned: readonly ('link' | 'mention')[], world: MentionWorld): Unparsed {
  const forms = [...planned];
  const escapes = new Set<number>();
  const starts = new Set(refs.map((ref) => ref.span[0]));
  for (;;) {
    let typed = '';
    let at = 0;
    refs.forEach((ref, index) => {
      typed += plain(text, at, ref.span[0], escapes, true);
      const words = text.slice(ref.span[0], ref.span[1]);
      typed += forms[index] === 'link' ? `[${linkWords(words)}](${targetMention(ref, world)!})` : words;
      at = ref.span[1];
    });
    typed += plain(text, at, text.length, escapes, false);
    const read = readLinks(typed);
    const found = new Map(read.pieces.map((p) => [p.span[0], p]));
    const lost = refs.flatMap((ref, index) => {
      const p = found.get(ref.span[0]);
      return p !== undefined && p.span[1] === ref.span[1] && p.form === forms[index] ? [] : [index];
    });
    const extra = read.pieces.filter((p) => !starts.has(p.span[0]) && !staysPlain(p, text, world));
    if (lost.length === 0 && extra.length === 0 && read.text === text) return { ok: true, typed, refs };
    // a mend counts only when it changes something: an escape already made does not, so a reading that cannot be mended ends here
    const escaped = escapes.size;
    for (const p of extra) escapes.add(p.span[0]);
    let mended = escapes.size > escaped;
    for (const index of lost) {
      if (forms[index] === 'link' || targetMention(refs[index]!, world) === undefined) continue;
      forms[index] = 'link';
      mended = true;
    }
    if (mended) continue;
    // the words of the first link that does not read back, else (no link lost) the whole text
    const [words] = [...lost.map((index) => text.slice(refs[index]!.span[0], refs[index]!.span[1])), text];
    return { ok: false, sentence: `${CANNOT}: the words ${quoted(words)} would not read back as they are; ${STAYS}` };
  }
}
