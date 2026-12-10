/**
 * STEP MARKERS BECOME REFS — one pure door, `noteFromMarkers(answer, steps)`.
 *
 * An agent's answer often cites the steps it rests on with markers: "Sales fell
 * in March [2]. Returns rose [3][4]." A host knows which commit each step
 * landed. This door turns the two into note words and refs, the shape the
 * `note` tool takes as `{ text, refs }` (and a `describe` record holds).
 *
 * THE MARKER. `[n]`, a whole number from 1 with no leading zero (at most six
 * digits). Markers one after another, or apart only by spaces and one comma
 * (`[2][3]`, `[2] [3]`, `[2], [3]`), are one run. A run is a citation unless
 * it is something else, and then it stays in the words as written and each
 * of its markers is REPORTED in `unlinked` with why — never dropped silently:
 *   - `escaped`: a backslash before it (`\[2]`);
 *   - `link`: it opens a link (`[2](#s1)`), or is the label of a Markdown
 *     reference link, right after a `]` (`[the report][2]`);
 *   - `code`: it stands in a code span or a fenced block (between backticks);
 *   - `in-word`: a letter, a digit or `_` right after it (`[2]nd`, `x[2]y`), or
 *     a word right before it and code after it (`arr[2].length`).
 * A run glued to the word before it is one unit, a citation only when
 * punctuation, a line break or the end follows it (`in March[1].`, `rose[3]!`,
 * `下降[2]。`, `下降[2]，`). A space and more words after it read as code or an
 * index (`Use arr[2] here.`, `a[1][2] = 3.`, `fell[2],[3] then`: `in-word`), and
 * so does an ASCII mark, then an ASCII letter (`arr[2].length`). The limit:
 * code that ends in punctuation reads as a citation (`x = arr[2];`).
 * A marker read as text is one unit in the words too: a span that would start
 * inside it (`fell.[2]Returns`, where the Unicode rule starts a sentence at
 * `2]`) starts after it.
 * Other brackets are no markers at all: `[a]`, `[1, 2]`, `[ 2 ]`, `[0]`.
 *
 * THE WORDS. Each run is taken out, with the spaces before it when nothing but
 * punctuation, white space or the end follows it ("fell [2]." reads "fell.").
 *
 * THE SPAN — the words the run closes, never more. The words are cut into
 * sentences by the Unicode rule (`Intl.Segmenter`, granularity `sentence`:
 * UAX #29, the rule browsers use). A run belongs to the sentence it closes:
 * the one it stands in, or the one just before when it stands at a sentence's
 * very start ("Sales fell. [2] Returns rose." cites "Sales fell."). Its span
 * runs from the start of that sentence, or from just after the previous run
 * in it (past the spaces and the `,` `;` `:` or dash that closed that part),
 * to the run; when only closing punctuation follows the run in its sentence,
 * the span takes that punctuation too. So "Sales fell [2] while returns rose
 * [3]." cites "Sales fell" with step 2 and "while returns rose." with step 3:
 * a marker in the middle of a sentence does not lend its step to the words
 * after it. Two steps in one run cite the same span, and so does a run with no
 * new words since the run before it in its sentence ("fell [2]. [3]"). A run at
 * the start of the words or of a line closes no words, and so does one after
 * punctuation alone (`. [2]`). A list item's or a quote's marker at the start
 * of a line (`- `, `* `, `+ `, `• `, `> `, `1. `) is not in the span.
 *
 * NOTHING IS INVENTED, NOTHING IS SILENT. A step the map holds no commit for
 * is left out of the refs and reported in `unlinked` (`no-commit`), with where
 * it stood in the words. A run that closes no words (one at the start of the
 * words or of a line, as in a list of sources) cites nothing and is reported
 * (`no-words`). A marker read as text is reported with its reason (above).
 *
 * END MARKS by the Unicode property `Terminal_Punctuation`, so `。` `？` `؟`
 * `۔` `।` close a span as `.` does.
 * The same commit cited twice for one span is one ref.
 *
 * Spans count UTF-16 code units, as the prose door does.
 */
import type { ProseRef } from '../../prose/index.js';

/** A step marker that became no ref, and why. */
export interface UnlinkedMarker {
  /** The step the marker names. */
  readonly step: number;
  /** Where the marker stood in the words handed back (`text`), in UTF-16 code units. */
  readonly at: number;
  /**
   * - `no-commit`: the host's map holds no commit for its step;
   * - `no-words`: it closes no words (at the start of the words or of a line, or after punctuation only);
   * - `escaped`: a backslash before it (`\[2]`);
   * - `in-word`: glued to a word after it (`[2]nd`, `x[2]y`), or to one before it with words or code after
   *   (`Use arr[2] here.`, `arr[2].length`);
   * - `link`: the text or label of a link (`[2](#s1)`, `[the report][2]`);
   * - `code`: inside a code span or a fenced block (between backticks).
   *
   * Every reason but the first two is text: the marker stays in the words as written.
   */
  readonly reason: 'no-commit' | 'no-words' | TextReason;
}

/** Note words and refs made from an answer's step markers, and every marker that became no ref. */
export interface MarkedNote {
  /** The answer with its markers taken out. */
  readonly text: string;
  /** One ref per (span, commit), in the order the markers stand. */
  readonly refs: readonly ProseRef[];
  readonly unlinked: readonly UnlinkedMarker[];
}

/** The host's map from step number to the id of the commit that step landed. */
export type StepCommits = ReadonlyMap<number, string> | Readonly<Record<number, string>>;

/** One run of markers, `[2][3]`, as the scan finds it: where it starts and ends in the answer, and its steps. */
interface Run {
  readonly start: number;
  readonly end: number;
  readonly steps: readonly number[];
}

/** A marker read as text, where it stands in the answer, and why. */
interface Declined {
  readonly step: number;
  readonly start: number;
  readonly reason: TextReason;
}

/** Why a bracketed step is text and not a citation. */
type TextReason = 'escaped' | 'in-word' | 'link' | 'code';

interface Marker {
  readonly step: number;
  readonly start: number;
  readonly end: number;
}

const MARKER = String.raw`\[[1-9]\d{0,5}\]`;
/** A run: markers one after another, or apart by spaces and at most one comma (`[2][3]`, `[2] [3]`, `[2], [3]`). */
const RUN = new RegExp(`${MARKER}(?:[^\\S\\r\\n]*,?[^\\S\\r\\n]*${MARKER})*`, 'gu');
const STEP = /\[(\d+)\]/g;
/** A letter, a digit or `_`, ending the text before a run (a whole code point, so a character past the Basic Plane counts). */
const WORD_BEFORE = /[\p{L}\p{N}_]$/u;
/** A letter, a digit or `_`, starting the text after a run. */
const WORD_AFTER = /^[\p{L}\p{N}_]/u;
/** Punctuation that may follow a run glued to a word: any but the brackets that open a link or another bracket. */
const PROSE_MARK = /[\p{P}]/u;
/** What reads as code after a glued run and its punctuation (`arr[2].length`): an ASCII letter, digit or `_`. */
const CODE_AFTER = /[A-Za-z0-9_]/;
/** White space that breaks no line: what is taken out with a run. */
const SPACE = /[^\S\r\n\u0085\u2028\u2029]/u;
/** What may follow a run for the spaces before it to go too: punctuation, white space, nothing. */
const CLOSING_OR_SPACE = /^(?:[\s\p{P}]|$)/u;
/**
 * The rest of a sentence that is only closing punctuation and white space: the span takes the punctuation. End
 * marks by the Unicode property `Terminal_Punctuation` (`.` `!` `?` `,` `;` `:`, `。` `！` `？`, `؟` `۔` `।` …),
 * closing brackets and quotes, and the ellipsis.
 */
const ONLY_CLOSING = /^[\s\p{Terminal_Punctuation}\p{Pe}\p{Pf}"'\u2026]*$/u;
/** What closed the part before a run (white space, end marks, dashes, closing brackets and quotes), skipped at the start of the next. */
const PART_CLOSER = /[\s\p{Terminal_Punctuation}\p{Pd}\p{Pe}\p{Pf}]/u;
/** A line or paragraph break (the Unicode rule's `Sep`): a run after one stands at the start of a line. */
const LINE_BREAK = /[\r\n\u0085\u2028\u2029]/;
/** A list item's or a quote's marker at the start of a line: not words a run cites. */
const LINE_LEAD = /^[ \t]*(?:[-*+>\u2022]|\d{1,9}[.)])[ \t]+/;
/** Words a span must hold: a letter or a digit. */
const HAS_WORDS = /[\p{L}\p{N}]/u;

/** Where the answer's code spans stand, `[start, end)`: a run of backticks to the next run of as many (a fenced block too). */
function codeSpans(answer: string): readonly (readonly [number, number])[] {
  const ticks = [...answer.matchAll(/`+/g)];
  const out: [number, number][] = [];
  for (let i = 0; i < ticks.length; i++) {
    const open = ticks[i]!;
    const close = ticks.findIndex((tick, k) => k > i && tick[0].length === open[0].length);
    if (close === -1) continue;
    out.push([open.index, ticks[close]!.index + ticks[close]![0].length]);
    i = close;
  }
  return out;
}

/**
 * Does a run glued to the word before it (`March[2]`) close words? Only when punctuation, a line break or the end
 * follows it: `March[2].`, `rose[3]!`, `下降[2]。退货` and `下降[2]，2024` cite. A space and more words after it read
 * as code or an index (`Use arr[2] here.`, `a[1][2] = 3.`), and so does an ASCII mark, then an ASCII letter
 * (`arr[2].length`).
 */
function closesGlued(answer: string, end: number): boolean {
  if (end === answer.length || LINE_BREAK.test(answer[end]!)) return true;
  let j = end;
  while (j < answer.length && PROSE_MARK.test(answer[j]!)) j++;
  if (j === end) return false;
  if (j === answer.length || /\s/u.test(answer[j]!)) return true;
  return /[^\x00-\x7f]/.test(answer.slice(end, j)) || !CODE_AFTER.test(answer[j]!);
}

/** Markers one right after another (`[2][3]`), apart from the next group by a space or a comma. */
function groupsOf(markers: readonly Marker[]): Marker[][] {
  const groups: Marker[][] = [];
  for (const marker of markers) {
    const last = groups.at(-1);
    if (last !== undefined && last.at(-1)!.end === marker.start) last.push(marker);
    else groups.push([marker]);
  }
  return groups;
}

/** Every run of markers in the answer that is a citation, and every bracketed step read as text, with why. */
function scan(answer: string): { readonly runs: readonly Run[]; readonly declined: readonly Declined[] } {
  const runs: Run[] = [];
  const declined: Declined[] = [];
  const code = codeSpans(answer);
  const decline = (group: readonly Marker[], reason: TextReason): void => {
    for (const marker of group) declined.push({ step: marker.step, start: marker.start, reason });
  };
  for (const m of answer.matchAll(RUN)) {
    const markers = [...m[0].matchAll(STEP)].map((s) => ({ step: Number(s[1]), start: m.index + s.index, end: m.index + s.index + s[0].length }));
    if (code.some(([start, end]) => start < m.index && m.index < end)) {
      decline(markers, 'code');
      continue;
    }
    const groups = groupsOf(markers);
    // the end: a marker that opens a link (`[3](#s1)`) is the link's; markers glued to a word after them are in it
    const last = groups.at(-1)!;
    const after = answer.slice(last.at(-1)!.end, last.at(-1)!.end + 2);
    if (after.startsWith('(')) {
      decline([last.pop()!], 'link');
      if (last.length === 0) groups.pop();
    } else if (WORD_AFTER.test(after)) decline(groups.pop()!, 'in-word');
    // the start: an escape, the label of a reference link (`[the report][2]`), or a word the markers are glued to
    const first = groups[0];
    if (first !== undefined) {
      const before = answer.slice(Math.max(0, first[0]!.start - 2), first[0]!.start);
      if (before.endsWith('\\')) decline(groups.shift()!, 'escaped');
      else if (before.endsWith(']')) decline(groups.shift()!, 'link');
      // glued: the run is one unit, judged by what follows its last marker (`fell[2],[3] then` is text)
      else if (WORD_BEFORE.test(before) && !closesGlued(answer, groups.at(-1)!.at(-1)!.end)) decline(groups.splice(0).flat(), 'in-word');
    }
    const kept = groups.flat();
    if (kept.length > 0) runs.push({ start: kept[0]!.start, end: kept.at(-1)!.end, steps: kept.map((marker) => marker.step) });
  }
  declined.sort((a, b) => a.start - b.start);
  return { runs, declined };
}

/**
 * The answer with each run taken out, where each run stood in what is left, and where any other place of the answer
 * stands in it. The spaces before a run go with it when only punctuation, white space or the end follows it; a run
 * at the start of the words or of a line takes the spaces after it instead, so no line begins with a space it did
 * not have.
 */
function withoutRuns(answer: string, runs: readonly Run[]): { readonly text: string; readonly at: readonly number[]; readonly place: (i: number) => number } {
  let text = '';
  let from = 0;
  const at: number[] = [];
  // each stretch of the answer kept, as [answer start, text start]
  const kept: [number, number][] = [];
  for (const run of runs) {
    let piece = answer.slice(from, run.start);
    if (CLOSING_OR_SPACE.test(answer.slice(run.end, run.end + 1))) {
      let cut = piece.length;
      while (cut > 0 && SPACE.test(piece[cut - 1]!)) cut--;
      piece = piece.slice(0, cut);
    }
    kept.push([from, text.length]);
    text += piece;
    at.push(text.length);
    from = run.end;
    if (text.length === 0 || LINE_BREAK.test(text[text.length - 1]!)) while (from < answer.length && SPACE.test(answer[from]!)) from++;
  }
  kept.push([from, text.length]);
  // a place in a kept stretch: the stretch's start in the text, and how far into it
  const place = (i: number): number => {
    let k = kept.length - 1;
    while (kept[k]![0] > i) k--;
    const [start, inText] = kept[k]!;
    return inText + i - start;
  };
  return { text: text + answer.slice(from), at, place };
}

/** The sentences of the words, as `[start, end)` with their trailing white space, by the Unicode rule. */
function sentences(text: string): readonly (readonly [number, number])[] {
  const out: [number, number][] = [];
  for (const s of new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)) out.push([s.index, s.index + s.segment.length]);
  return out;
}

/** The commit a step landed, as the host's map holds it, or `undefined`: only an own text that is not empty. */
function commitOf(steps: StepCommits, step: number): string | undefined {
  let id: unknown;
  if (steps instanceof Map) id = steps.get(step);
  else {
    const property = Object.getOwnPropertyDescriptor(steps, String(step));
    id = property !== undefined && 'value' in property ? property.value : undefined;
  }
  return typeof id === 'string' && id.length > 0 ? id : undefined;
}

/** The words a run at `p` closes, or `undefined` when it closes none; `previous` is the last run in the same sentence. */
function spanAt(text: string, parts: readonly (readonly [number, number])[], units: readonly (readonly [number, number])[], p: number, previous: Closed | undefined): Closed | undefined {
  // a run at the start of the words or of a line closes nothing
  if (p === 0 || LINE_BREAK.test(text[p - 1]!)) return undefined;
  // the sentence the run closes: start < p <= end, so at a sentence's very start it closes the one before
  const sentence = parts.findIndex(([start, end]) => start < p && p <= end);
  const [start, end] = parts[sentence]!;
  const after = previous !== undefined && previous.sentence === sentence ? previous : undefined;
  let from = after !== undefined ? after.at : start;
  if (after !== undefined) while (from < p && PART_CLOSER.test(text[from]!)) from++;
  // a list item's or a quote's marker at the start of a line is not words the run cites
  else if (from === 0 || LINE_BREAK.test(text[from - 1]!)) from += LINE_LEAD.exec(text.slice(from, p))?.[0].length ?? 0;
  let to = ONLY_CLOSING.test(text.slice(p, end)) ? end : p;
  // a marker read as text is one unit: a span that would start inside it starts after it (`fell.[2]Returns`: the
  // Unicode rule starts the sentence at `2]`). Its end never falls inside one: it is a run, or a sentence's end when
  // only closing marks follow the run, and a marker opens with `[`, which closes nothing
  for (const [a, b] of units) if (a < from && from < b) from = b;
  while (to > from && /\s/u.test(text[to - 1]!)) to--;
  if (HAS_WORDS.test(text.slice(from, to))) return { sentence, at: p, span: [from, to] };
  // no new words since the run before it in this sentence: it cites what that run cites ("fell [2]. [3]"); with no
  // run before it, only punctuation (". [2]"): it closes nothing
  return after === undefined ? undefined : { sentence, at: p, span: after.span };
}

/** What one run closed: its sentence, where it stood, and the words it cites. */
interface Closed {
  readonly sentence: number;
  readonly at: number;
  readonly span: readonly [number, number];
}

/** Turn an answer's step markers and the host's map from step to commit into note words and refs. Pure: reads nothing else. */
export function noteFromMarkers(answer: string, steps: StepCommits): MarkedNote {
  const { runs, declined } = scan(answer);
  const { text, at, place } = withoutRuns(answer, runs);
  const parts = sentences(text);
  // each marker read as text, where it stands in the words: one unit a span never cuts
  const units = declined.map((d) => [place(d.start), place(d.start) + String(d.step).length + 2] as const);
  const refs: ProseRef[] = [];
  // each report with the place in the answer it stood at, to hand them back in the answer's order
  const reports: { readonly from: number; readonly marker: UnlinkedMarker }[] = declined.map((d) => ({ from: d.start, marker: { step: d.step, at: place(d.start), reason: d.reason } }));
  const seen = new Set<string>();
  let previous: Closed | undefined;
  runs.forEach((run, r) => {
    const p = at[r]!;
    const closed = spanAt(text, parts, units, p, previous);
    if (closed !== undefined) previous = closed;
    const span = closed?.span;
    for (const step of run.steps) {
      const commit = span === undefined ? undefined : commitOf(steps, step);
      if (span === undefined || commit === undefined) {
        reports.push({ from: run.start, marker: { step, at: p, reason: span === undefined ? 'no-words' : 'no-commit' } });
        continue;
      }
      const key = `${String(span[0])}:${String(span[1])}:${commit}`;
      if (seen.has(key)) continue;
      seen.add(key);
      refs.push({ span, commit });
    }
  });
  // a stable sort: the steps of one run keep their order
  reports.sort((a, b) => a.from - b.from);
  return { text, refs, unlinked: reports.map((report) => report.marker) };
}
