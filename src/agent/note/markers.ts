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
 * (`[2][3]`, `[2] [3]`, `[2], [3]`), are one run. A run is a citation only
 * where it cannot be something else:
 *   - not right after a letter, a digit, `_` or a backslash (`x[2]`, `a[1][2]`
 *     and `\[2]` are text: an index, a list, an escape);
 *   - not right before a letter, a digit, `_` or `(` (`[2]nd` is text, and
 *     `[2](#s1)` is the typed-link notation, not a citation).
 * Every other bracket stays in the words as written: `[a]`, `[1, 2]`, `[ 2 ]`.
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
 * the start of the words or of a line closes no words.
 *
 * NOTHING IS INVENTED. A step the map holds no commit for is left out of the
 * refs and reported in `unlinked` (`no-commit`), with where it stood in the
 * words. A run that closes no words (one at the start of the words or of a
 * line, as in a list of sources) cites nothing and is reported (`no-words`).
 * The same commit cited twice for one span is one ref.
 *
 * Spans count UTF-16 code units, as the prose door does.
 */
import type { ProseRef } from '../../prose/index.js';

/** A step marker that became no ref, and why: the map holds no commit for its step, or it closes no words. */
export interface UnlinkedMarker {
  /** The step the marker names. */
  readonly step: number;
  /** Where the marker stood in the words handed back (`text`), in UTF-16 code units. */
  readonly at: number;
  readonly reason: 'no-commit' | 'no-words';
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

const MARKER = String.raw`\[[1-9]\d{0,5}\]`;
/** A run: markers one after another, or apart by spaces and at most one comma (`[2][3]`, `[2] [3]`, `[2], [3]`). */
const RUN = new RegExp(`${MARKER}(?:[^\\S\\r\\n]*,?[^\\S\\r\\n]*${MARKER})*`, 'gu');
const STEP = /\[(\d+)\]/g;
/** What may not stand right before a run: a word character or a backslash. */
const BEFORE = /[\p{L}\p{N}_\\]/u;
/** What may not stand right after a run: a word character or the `(` of a typed link. */
const AFTER = /[\p{L}\p{N}_(]/u;
/** White space that breaks no line: what is taken out with a run. */
const SPACE = /[^\S\r\n\u0085\u2028\u2029]/u;
/** What may follow a run for the spaces before it to go too: punctuation, white space, nothing. */
const CLOSING_OR_SPACE = /^(?:[\s\p{P}]|$)/u;
/** The rest of a sentence that is only closing punctuation and white space: the span takes the punctuation. */
const ONLY_CLOSING = /^[\s.!?\u2026\u3002\uff01\uff1f,;:)\]}"'\u201d\u2019\u00bb]*$/u;
/** What closed the part before a run (white space, `,;:.!?`, dashes, closing brackets and quotes), skipped at the start of the next. */
const PART_CLOSER = /[\s,;:.!?\p{Pd}\p{Pe}\p{Pf}]/u;
/** A line or paragraph break (the Unicode rule's `Sep`): a run after one stands at the start of a line. */
const LINE_BREAK = /[\r\n\u0085\u2028\u2029]/;

/** Every run of markers in the answer that is a citation and not text. */
function runsIn(answer: string): Run[] {
  const runs: Run[] = [];
  for (const m of answer.matchAll(RUN)) {
    const markers = [...m[0].matchAll(STEP)].map((s) => ({ step: Number(s[1]), start: m.index + s.index, end: m.index + s.index + s[0].length }));
    // markers glued to a word before them are its index (`a[1][2]`); a marker past a space or a comma starts a run again
    if (m.index > 0 && BEFORE.test(answer[m.index - 1]!)) {
      let glued = markers.shift()!;
      while (markers.length > 0 && markers[0]!.start === glued.end) glued = markers.shift()!;
    }
    // a run whose last marker opens a typed link (`[2], [3](#s1)`) is the markers before it
    while (markers.length > 0 && markers.at(-1)!.end < answer.length && AFTER.test(answer[markers.at(-1)!.end]!)) markers.pop();
    if (markers.length > 0) runs.push({ start: markers[0]!.start, end: markers.at(-1)!.end, steps: markers.map((marker) => marker.step) });
  }
  return runs;
}

/**
 * The answer with each run taken out, and where each run stood in what is left. The spaces before a run go with
 * it when only punctuation, white space or the end follows it; a run at the start of the words or of a line takes
 * the spaces after it instead, so no line begins with a space it did not have.
 */
function withoutRuns(answer: string, runs: readonly Run[]): { readonly text: string; readonly at: readonly number[] } {
  let text = '';
  let from = 0;
  const at: number[] = [];
  for (const run of runs) {
    let kept = answer.slice(from, run.start);
    if (CLOSING_OR_SPACE.test(answer.slice(run.end, run.end + 1))) {
      let cut = kept.length;
      while (cut > 0 && SPACE.test(kept[cut - 1]!)) cut--;
      kept = kept.slice(0, cut);
    }
    text += kept;
    at.push(text.length);
    from = run.end;
    if (text.length === 0 || LINE_BREAK.test(text[text.length - 1]!)) while (from < answer.length && SPACE.test(answer[from]!)) from++;
  }
  return { text: text + answer.slice(from), at };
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
function spanAt(text: string, parts: readonly (readonly [number, number])[], p: number, previous: Closed | undefined): Closed | undefined {
  // a run at the start of the words or of a line closes nothing
  if (p === 0 || LINE_BREAK.test(text[p - 1]!)) return undefined;
  // the sentence the run closes: start < p <= end, so at a sentence's very start it closes the one before
  const sentence = parts.findIndex(([start, end]) => start < p && p <= end);
  const [start, end] = parts[sentence]!;
  const after = previous !== undefined && previous.sentence === sentence ? previous : undefined;
  let from = after !== undefined ? after.at : start;
  if (after !== undefined) while (from < p && PART_CLOSER.test(text[from]!)) from++;
  let to = ONLY_CLOSING.test(text.slice(p, end)) ? end : p;
  while (to > from && /\s/u.test(text[to - 1]!)) to--;
  if (from < to) return { sentence, at: p, span: [from, to] };
  // no new words since the run before it in this sentence: it cites what that run cites ("fell [2]. [3]")
  /* v8 ignore next -- the first run of a sentence always has words: a sentence begins with no white space but at
     the start of the words or of a line, and a run there closes nothing (above) */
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
  const runs = runsIn(answer);
  const { text, at } = withoutRuns(answer, runs);
  const parts = sentences(text);
  const refs: ProseRef[] = [];
  const unlinked: UnlinkedMarker[] = [];
  const seen = new Set<string>();
  let previous: Closed | undefined;
  runs.forEach((run, r) => {
    const p = at[r]!;
    const closed = spanAt(text, parts, p, previous);
    if (closed !== undefined) previous = closed;
    const span = closed?.span;
    for (const step of run.steps) {
      const commit = span === undefined ? undefined : commitOf(steps, step);
      if (span === undefined || commit === undefined) {
        unlinked.push({ step, at: p, reason: span === undefined ? 'no-words' : 'no-commit' });
        continue;
      }
      const key = `${String(span[0])}:${String(span[1])}:${commit}`;
      if (seen.has(key)) continue;
      seen.add(key);
      refs.push({ span, commit });
    }
  });
  return { text, refs, unlinked };
}
