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
 *     inside them `\[`, `\]` and `\\` stand for `[`, `]` and `\`;
 *   - outside a link, a backslash escapes only a `[`: `\[` is a literal
 *     bracket, and a run of backslashes before a `[` is halved (`\\[` is one
 *     backslash before a bracket that may open a link) — the CommonMark
 *     reading of a backslash, kept to the one character the notation needs;
 *   - anything that does not match the whole form stays as typed, and a
 *     mention inside it is still a mention, as before.
 *
 * {@link unparseLinks} writes a stored record back as typed text so a person
 * can edit it. Its law: whatever it writes, {@link readLinks} reads back as the
 * same text and the same spans, and a target the same mention names. It
 * checks that by reading what it wrote; where the notation cannot say a
 * record (overlapping refs, a target no typed name reaches, words across a
 * line, a mention the record leaves unlinked) it refuses in one sentence and
 * writes nothing. Spans count UTF-16 code units, as the prose door does.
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

/** A link `[words](target)` that opens at `start`, or undefined when the whole form is not there. */
function linkAt(typed: string, start: number): { readonly words: string; readonly mention: RegExpExecArray; readonly end: number } | undefined {
  let words = '';
  let at = start + 1;
  for (; at < typed.length && typed[at] !== ']'; at++) {
    const ch = typed[at]!;
    const next = typed[at + 1];
    if (ch === '\\' && (next === '[' || next === ']' || next === '\\')) {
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
 * backslash, but not one that escapes the bracket after it: there the run of
 * backslashes belongs to the escape (`@coastal\[` is the mention `@coastal`
 * and a literal bracket), and a name left empty is no mention.
 */
function bareMentionAt(typed: string, at: number): string | undefined {
  const m = mentionAt(typed, at);
  if (m === undefined || m[3] === undefined || typed[at + m[0].length] !== '[') return m?.[0];
  const kept = m[0].replace(/\\+$/, '');
  return kept.length > 1 ? kept : undefined;
}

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
      if (typed[at + run] !== '[') {
        text += typed.slice(at, at + run);
        at += run;
        continue;
      }
      // a run before a bracket is halved; an odd run ends in `\[`, a literal bracket
      text += '\\'.repeat(run >> 1);
      at += run;
      if (run % 2 === 1) {
        text += '[';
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
  const { text, pieces } = readLinks(typed);
  const links = pieces.map((piece): TypedLink => {
    const words = text.slice(piece.span[0], piece.span[1]);
    // the target is one whole mention by construction, so the anchored grammar reads it again in place
    const resolved = resolveMention(mentionAt(piece.mention, 0)!, world);
    return 'target' in resolved ? { form: piece.form, words, ref: { span: piece.span, ...resolved.target } } : { form: piece.form, words, sentence: resolved.sentence };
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

/** Plain text, written so the reader gives it back: each `[` escaped, and a run of backslashes before one doubled. */
const plain = (words: string, beforeLink: boolean): string => {
  const out = words.replace(/(\\*)\[/g, (_, run: string) => `${run}${run}\\[`);
  return beforeLink ? out.replace(/(\\+)$/, '$1$1') : out;
};
/** A link's words, written so the reader gives them back. */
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

/** Write the planned forms, read them back, and write a bare mention the reading does not give back as a link instead. */
function written(text: string, refs: readonly ProseRef[], planned: readonly ('link' | 'mention')[], world: MentionWorld): Unparsed {
  const forms = [...planned];
  for (;;) {
    let typed = '';
    let at = 0;
    refs.forEach((ref, index) => {
      typed += plain(text.slice(at, ref.span[0]), forms[index] === 'link');
      const words = text.slice(ref.span[0], ref.span[1]);
      typed += forms[index] === 'link' ? `[${linkWords(words)}](${targetMention(ref, world)!})` : words;
      at = ref.span[1];
    });
    typed += plain(text.slice(at), false);
    const read = readLinks(typed);
    const lost = refs.findIndex((ref, index) => !read.pieces.some((p) => p.span[0] === ref.span[0] && p.span[1] === ref.span[1] && p.form === forms[index]));
    if (lost >= 0) {
      if (forms[lost] === 'mention' && targetMention(refs[lost]!, world) !== undefined) {
        forms[lost] = 'link';
        continue;
      }
      return { ok: false, sentence: `${CANNOT}: the words ${quoted(text.slice(refs[lost]!.span[0], refs[lost]!.span[1]))} would not read back as the link they are; ${STAYS}` };
    }
    const extra = read.pieces.find((p) => !refs.some((ref) => p.span[0] === ref.span[0] && p.span[1] === ref.span[1]));
    if (extra !== undefined) {
      return { ok: false, sentence: `${CANNOT}: the words ${quoted(extra.mention)} would become a link when saved, and in this note they link nothing (typed words cannot keep a mention plain); ${STAYS}` };
    }
    return { ok: true, typed, refs };
  }
}
