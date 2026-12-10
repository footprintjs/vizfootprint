/**
 * STEP MARKERS BECOME REFS (`noteFromMarkers`).
 *
 * | case                                             | text                               | refs (words cited → step)                  | unlinked              |
 * |--------------------------------------------------|------------------------------------|--------------------------------------------|-----------------------|
 * | one marker per sentence, before the full stop    | markers out, full stops kept       | each sentence, with its full stop          | —                     |
 * | two steps in one run (`[3][4]`, `[3] [4]`, `[3], [4]`) | the run out                  | the same sentence, once per step           | —                     |
 * | a marker after the full stop (`fell.[2]`, `fell. [2]`) | the run out                  | the sentence before it                     | —                     |
 * | a marker in the middle of a sentence             | the run out, the words joined      | the words before it; the next run cites the words after it | — |
 * | a run with no new words since the last (`fell [2]. [3]`) | the run out                | the same words as the run before it        | —                     |
 * | a step the map does not hold                     | the marker out                     | left out                                   | `no-commit`, where it stood |
 * | a run at the start of the words or of a line     | the run out, no space left behind  | none                                       | `no-words`            |
 * | brackets that are not markers (`x[2]`, `a[1][2]`, `\[2]`, `[2]nd`, `[2](#s1)`, `[a]`, `[1, 2]`, `[ 2 ]`, `[0]`, `[07]`) | as written | none | — |
 * | markers glued to a word, then a run (`a[1][2] [3]`) | `a[1][2]` stays                 | the run after the space                    | —                     |
 * | a run whose last marker opens a link (`[2], [3](#s1)`) | `[3](#s1)` stays              | the markers before it                      | —                     |
 * | the same commit twice for one span               |                                    | one ref                                    | —                     |
 * | the map as a `Map` or as a plain object; an entry that is not text, or a getter | | only own text entries are commits | `no-commit` |
 *
 * And a GENERATED test over marker layouts (several per sentence, missing steps, markers mid-text, text with
 * brackets that are not markers, runs at a line start), its oracle built with the answer: the generator knows each
 * clause it wrote and where each run stands, and says what the words and spans must be without scanning them.
 */
import { describe, expect, it } from 'vitest';
import { noteFromMarkers, type StepCommits } from './markers.js';

const STEPS = new Map([[2, 's2'], [3, 's3'], [4, 's4']]);
/** Each ref as the words it cites and its commit, for reading a case at a glance. */
const cited = (answer: string, steps: StepCommits = STEPS) => {
  const note = noteFromMarkers(answer, steps);
  return { text: note.text, refs: note.refs.map((r) => [note.text.slice(r.span[0], r.span[1]), r.commit]), unlinked: note.unlinked };
};

describe('the case table', () => {
  it('one marker per sentence cites that sentence, with its full stop', () => {
    expect(cited('Sales fell in March [2]. Returns rose [3].')).toEqual({
      text: 'Sales fell in March. Returns rose.', refs: [['Sales fell in March.', 's2'], ['Returns rose.', 's3']], unlinked: [],
    });
  });

  it.each(['[3][4]', '[3] [4]', '[3], [4]', '[3],[4]'])('two steps in one run (%s) cite the same sentence', (run) => {
    expect(cited(`Returns rose ${run}.`)).toEqual({ text: 'Returns rose.', refs: [['Returns rose.', 's3'], ['Returns rose.', 's4']], unlinked: [] });
  });

  it.each(['Sales fell.[2] Returns rose.', 'Sales fell. [2] Returns rose.'])('a marker after the full stop cites the sentence before it: %s', (answer) => {
    expect(cited(answer)).toEqual({ text: 'Sales fell. Returns rose.', refs: [['Sales fell.', 's2']], unlinked: [] });
  });

  it('a marker in the middle of a sentence cites the words before it, and lends its step to none after it', () => {
    expect(cited('Sales fell [2] while returns rose [3].')).toEqual({
      text: 'Sales fell while returns rose.', refs: [['Sales fell', 's2'], ['while returns rose.', 's3']], unlinked: [],
    });
    expect(cited('Sales fell [2], and returns rose [3]; prices held [4].').refs).toEqual([['Sales fell', 's2'], ['and returns rose', 's3'], ['prices held.', 's4']]);
  });

  it('a run with no new words since the run before it cites the same words', () => {
    expect(cited('Sales fell [2]. [3]')).toEqual({ text: 'Sales fell.', refs: [['Sales fell.', 's2'], ['Sales fell.', 's3']], unlinked: [] });
  });

  it('a step the map does not hold is left out of the refs and reported where it stood', () => {
    expect(cited('Sales fell [2][9]. Returns rose [8].')).toEqual({
      text: 'Sales fell. Returns rose.', refs: [['Sales fell.', 's2']],
      unlinked: [{ step: 9, at: 10, reason: 'no-commit' }, { step: 8, at: 24, reason: 'no-commit' }],
    });
  });

  it('a run at the start of the words or of a line closes no words, and leaves no space behind', () => {
    expect(cited('[2] Sales fell.')).toEqual({ text: 'Sales fell.', refs: [], unlinked: [{ step: 2, at: 0, reason: 'no-words' }] });
    expect(cited('Sources:\n[3] Returns rose.\n  [4]  Prices held.')).toEqual({
      text: 'Sources:\nReturns rose.\nPrices held.', refs: [],
      unlinked: [{ step: 3, at: 9, reason: 'no-words' }, { step: 4, at: 23, reason: 'no-words' }],
    });
  });

  it('a run before a symbol keeps the spaces around it, and cites the words before it', () => {
    expect(cited('Up [2] $5 more.')).toEqual({ text: 'Up $5 more.', refs: [['Up', 's2']], unlinked: [] });
    expect(cited('Up [2]$5 more.')).toEqual({ text: 'Up $5 more.', refs: [['Up', 's2']], unlinked: [] });
  });

  it.each(['\u0085', '\u2028', '\u2029'])('a line or paragraph separator (%s) starts a line, like a line break', (separator) => {
    const sep = JSON.parse(`"${separator}"`) as string;
    expect(cited(`Sales fell.${sep} [2] Returns rose [3].`)).toEqual({
      text: `Sales fell.${sep}Returns rose.`, refs: [['Returns rose.', 's3']], unlinked: [{ step: 2, at: 12, reason: 'no-words' }],
    });
  });

  it.each(['x[2]', 'a[1][2]', '\\[2]', '[2]nd', '[2](#s1)', '[a]', '[1, 2]', '[ 2 ]', '[0]', '[07]', '[1234567]', '[2]_'])('%s is not a marker', (words) => {
    const answer = `Sales fell ${words} today.`;
    expect(cited(answer)).toEqual({ text: answer, refs: [], unlinked: [] });
  });

  it('markers glued to a word are its index, and a marker past a space after them is a citation again', () => {
    expect(cited('Read a[1][2] [3].')).toEqual({ text: 'Read a[1][2].', refs: [['Read a[1][2].', 's3']], unlinked: [] });
  });

  it('a run whose last marker opens a typed link is the markers before it', () => {
    expect(cited('Sales fell [2], [3](#s1) too.')).toEqual({ text: 'Sales fell, [3](#s1) too.', refs: [['Sales fell', 's2']], unlinked: [] });
  });

  it('the same commit twice for one span is one ref', () => {
    expect(cited('Sales fell [2][2].').refs).toEqual([['Sales fell.', 's2']]);
    expect(cited('Sales fell [2][5].', new Map([[2, 's2'], [5, 's2']])).refs).toEqual([['Sales fell.', 's2']]);
  });

  it('the map may be a Map or a plain object; only an own entry of text names a commit, and a getter is never run', () => {
    let ran = 0;
    const steps = Object.create({ 4: 's4' }) as Record<number, unknown>;
    Object.assign(steps, { 2: 's2', 3: 7, 5: '' });
    Object.defineProperty(steps, 6, { get: () => { ran++; return 's6'; }, enumerable: true });
    expect(cited('A [2]. B [3]. C [4]. D [5]. E [6].', steps as StepCommits)).toEqual({
      text: 'A. B. C. D. E.', refs: [['A.', 's2']],
      unlinked: [3, 4, 5, 6].map((step, i) => ({ step, at: 4 + 3 * i, reason: 'no-commit' })),
    });
    expect(ran).toBe(0);
    expect(cited('A [2].', new Map([[2, 's2']])).refs).toEqual([['A.', 's2']]);
  });

  it('spans count UTF-16 code units, as the prose door does', () => {
    const note = noteFromMarkers('Ventes 🎉 en hausse [2].', STEPS);
    expect(note.refs).toEqual([{ span: [0, 'Ventes 🎉 en hausse.'.length], commit: 's2' }]);
  });

  it('an answer with no marker is handed back as it is, with nothing cited', () => {
    expect(noteFromMarkers('No steps here.', STEPS)).toEqual({ text: 'No steps here.', refs: [], unlinked: [] });
  });
});

// ── the generated test ─────────────────────────────────────────────────────────

/** mulberry32: a small seeded generator (a failing seed is run again by its number). */
function seeded(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

/** Words that start a sentence (a capital, so the Unicode rule breaks before it). */
const OPENERS = ['Sales', 'Returns', 'Prices', 'Orders', 'Ventes', 'Formal'];
/** Words inside a clause, brackets that are not markers among them. */
const WORDS = ['fell', 'rose', 'held', 'in', 'March', '12.5%', '[a]', 'x[2]', 'a[1][2]', '[1, 2]', '[ 3 ]', '[0]', '[2]nd', '[2](#s1)', '\\[2]', '🎉', 'été'];
/** Words that may open a clause after the first: no punctuation a span start skips. */
const CLAUSE_OPENERS = ['while', 'and', 'but', 'x[2]', '[a]', 'prices'];
const ENDS = ['.', '!', '?'];
const SEPARATORS = ['', ' ', ', '];

interface Expected { text: string; refs: [string, string][]; unlinked: { step: number; at: number; reason: string }[] }

/** One answer and what the door must make of it, built together. */
function draw(pick: (n: number) => number): { answer: string; steps: Map<number, string>; expected: Expected } {
  const steps = new Map<number, string>();
  for (let step = 1; step <= 9; step++) if (pick(4) > 0) steps.set(step, `s${String(pick(3) + 1)}`);
  const run = (): number[] => Array.from({ length: 1 + pick(3) }, () => 1 + pick(9));
  const runText = (stepsOf: number[]): string => stepsOf.map((s) => `[${String(s)}]`).join(SEPARATORS[pick(SEPARATORS.length)]!);
  let answer = '';
  let text = '';
  const refs: [string, string][] = [];
  const unlinked: Expected['unlinked'] = [];
  const seen = new Set<string>();
  const cite = (stepsOf: number[], at: number, words: string | undefined): void => {
    for (const step of stepsOf) {
      const commit = steps.get(step);
      if (words === undefined || commit === undefined) unlinked.push({ step, at, reason: words === undefined ? 'no-words' : 'no-commit' });
      else if (!seen.has(`${String(at)}:${words}:${commit}`)) {
        seen.add(`${String(at)}:${words}:${commit}`);
        refs.push([words, commit]);
      }
    }
  };
  const sentences = 1 + pick(4);
  for (let s = 0; s < sentences; s++) {
    if (s > 0) {
      const gap = pick(4) === 0 ? '\n' : ' ';
      answer += gap;
      text += gap;
    }
    // a run at the start of a line closes no words
    if ((s === 0 || text.endsWith('\n')) && pick(5) === 0) {
      const lead = run();
      answer += runText(lead) + ' ';
      cite(lead, text.length, undefined);
    }
    const clauses = 1 + pick(3);
    // where the words the next run cites begin: the sentence's start, or the clause after the last run
    let from = text.length;
    let fromNextClause = false;
    for (let c = 0; c < clauses; c++) {
      const last = c === clauses - 1;
      const first = c === 0 ? OPENERS[pick(OPENERS.length)]! : CLAUSE_OPENERS[pick(CLAUSE_OPENERS.length)]!;
      const words = [first, ...Array.from({ length: pick(4) }, () => WORDS[pick(WORDS.length)]!)].join(' ');
      if (c > 0) {
        const sep = pick(2) === 0 ? ' ' : ', ';
        answer += sep;
        text += sep;
      }
      if (fromNextClause) {
        from = text.length;
        fromNextClause = false;
      }
      answer += words;
      text += words;
      if (!last) {
        if (pick(2) === 0) {
          const mid = run();
          answer += ' ' + runText(mid);
          cite(mid, text.length, text.slice(from, text.length));
          fromNextClause = true;
        }
        continue;
      }
      const end = ENDS[pick(ENDS.length)]!;
      const place = pick(3); // 0: none, 1: before the end, 2: after it
      const start = from;
      if (place === 1) {
        const closing = run();
        answer += ' ' + runText(closing) + end;
        const at = text.length;
        text += end;
        cite(closing, at, text.slice(start, text.length));
      } else {
        answer += end;
        text += end;
        if (place === 2) {
          const closing = run();
          answer += (pick(2) === 0 ? ' ' : '') + runText(closing);
          cite(closing, text.length, text.slice(start, text.length));
        }
      }
    }
  }
  return { answer, steps, expected: { text, refs, unlinked } };
}

describe('generated: marker layouts, against an oracle built with the answer', () => {
  it.each(Array.from({ length: 400 }, (_, seed) => seed))('seed %i', (seed) => {
    const { answer, steps, expected } = draw(seeded(seed));
    const note = noteFromMarkers(answer, steps);
    expect({ text: note.text, refs: note.refs.map((r) => [note.text.slice(r.span[0], r.span[1]), r.commit]), unlinked: note.unlinked }, answer).toEqual(expected);
    // every ref the door hands back is one the prose door can take: a span inside the words, one commit
    for (const ref of note.refs) expect(0 <= ref.span[0] && ref.span[0] < ref.span[1] && ref.span[1] <= note.text.length).toBe(true);
  });
});
