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
 * | brackets that are no markers (`[a]`, `[1, 2]`, `[ 2 ]`, `[0]`, `[07]`) | as written | none | — |
 * | a marker read as text: `\[2]`, `[2]nd`, `x[2]y`, `a[1][2]b`, `arr[2].length`, `[2](#s1)`, `[the report][2]`, `` `arr [2]` ``, a fenced block | as written | none | `escaped`, `in-word`, `link`, `code` |
 * | a run glued to a word, then punctuation, a line break or the end (`March[1].`, `rose[3]!`, `2024[2]`, `下降[2]。`, `下降[2]，`, `中[2]`, `𠀀[2]`) | the run out | the sentence | — |
 * | a run glued to a word, then a space and words (`Use arr[2] here.`, `a[1][2] = 3.`, `fell[2],[3] then`) | as written | none | `in-word`, each marker |
 * | a sentence the Unicode rule starts inside a marker read as text (`fell.[2]Returns rose[3].`) | the run out | the words after the marker | `in-word` |
 * | an end mark of any script (`؟`, `۔`, `।`, `。`) | the run out | the sentence, with its end mark | — |
 * | a run after punctuation alone (`. [2]`, `— [2]`) | the run out | none | `no-words` |
 * | a list item or a quote (`- `, `* `, `+ `, `• `, `> `) | the run out | the words, not the item's marker | — |
 * | a run whose last marker opens a link (`[2], [3](#s1)`) | `[3](#s1)` stays | the markers before it | `link` for the last |
 * | the same commit twice for one span               |                                    | one ref                                    | —                     |
 * | the map as a `Map` or as a plain object; an entry that is not text, or a getter | | only own text entries are commits | `no-commit` |
 *
 * And a GENERATED test over marker layouts (several per sentence, missing steps, markers mid-text, runs glued to
 * the word before them, words holding a marker read as text, brackets that are no markers, runs at a line start,
 * answers in Chinese and Japanese), its oracle built with the answer: the generator knows each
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

  it.each(['[a]', '[1, 2]', '[ 2 ]', '[0]', '[07]', '[1234567]'])('%s is not a marker: kept as written, nothing reported', (words) => {
    const answer = `Sales fell ${words} today.`;
    expect(cited(answer)).toEqual({ text: answer, refs: [], unlinked: [] });
  });

  it.each([
    ['an escape', '\\[2]', 'escaped'],
    ['an index in a word', 'x[2]y', 'in-word'],
    ['markers glued to a word on both sides', 'a[1][2]b', 'in-word'],
    ['a marker before a letter', '[2]nd', 'in-word'],
    ['a marker before `_`', '[2]_', 'in-word'],
    ['a typed link', '[2](#s1)', 'link'],
    ['an index followed by a link', 'a[2](#s1)', 'link'],
    ['a Markdown reference link', '[the report][2]', 'link'],
    ['an index into code', 'arr[2].length', 'in-word'],
    ['a code span', '`arr [2]`', 'code'],
  ])('%s (%s) is read as text, kept as written, and reported with its reason', (_what, words, reason) => {
    const answer = `Sales fell ${words} today.`;
    const steps = [...words.matchAll(/\[(\d+)\]/g)].map((m) => ({ step: Number(m[1]), at: 11 + m.index, reason }));
    expect(cited(answer)).toEqual({ text: answer, refs: [], unlinked: steps });
  });

  it('a code block between backtick fences is text: its markers are reported, not cited', () => {
    const answer = 'Sales fell [2].\n```\nrows [3]\n```\nReturns rose [3].';
    expect(cited(answer)).toEqual({
      text: 'Sales fell.\n```\nrows [3]\n```\nReturns rose.',
      refs: [['Sales fell.', 's2'], ['Returns rose.', 's3']],
      unlinked: [{ step: 3, at: 21, reason: 'code' }],
    });
  });

  it.each([
    ['a Latin word', 'Sales fell in March[1].', 'Sales fell in March.', 1],
    ['a number', 'Sales fell in 2024[2].', 'Sales fell in 2024.', 2],
    ['a word, mid-sentence', 'Sales fell[2], then held.', 'Sales fell, then held.', 2],
    ['a word, then the end', 'Sales fell[2]', 'Sales fell', 2],
    ['an index-shaped run, then a space', 'Read a[1][2] [3].', 'Read a.', 1],
    ['a Han character', '中[2]', '中', 2],
    ['a character past the Basic Plane', '𠀀[2]', '𠀀', 2],
  ])('a run glued to %s is a citation when only punctuation, white space or the end follows it', (_what, answer, text, first) => {
    const note = noteFromMarkers(answer, new Map([[1, 's1'], [2, 's2'], [3, 's3']]));
    expect(note.text).toBe(text);
    expect(note.unlinked).toEqual([]);
    expect(note.refs[0]).toMatchObject({ commit: `s${String(first)}` });
  });

  it('Chinese and Japanese: a run glued to the words before the full stop cites the sentence it ends', () => {
    expect(cited('销售在三月下降[2]。退货上升[3]。')).toEqual({ text: '销售在三月下降。退货上升。', refs: [['销售在三月下降。', 's2'], ['退货上升。', 's3']], unlinked: [] });
    expect(cited('売上が減少しました[2]。')).toEqual({ text: '売上が減少しました。', refs: [['売上が減少しました。', 's2']], unlinked: [] });
  });

  it.each([
    ['an Arabic question mark', 'انخفضت المبيعات [2]؟', 'انخفضت المبيعات؟'],
    ['an Urdu full stop', 'فروخت کم ہوئی [2]۔', 'فروخت کم ہوئی۔'],
    ['a Devanagari danda', 'बिक्री घटी [2]।', 'बिक्री घटी।'],
    ['an ideographic full stop after a space', '销售下降 [2]。', '销售下降。'],
  ])('the span takes the sentence\'s end mark, by the Unicode property: %s', (_what, answer, text) => {
    expect(cited(answer)).toEqual({ text, refs: [[text, 's2']], unlinked: [] });
  });

  it('a run that closes only punctuation closes no words', () => {
    expect(cited('. [2]')).toEqual({ text: '.', refs: [], unlinked: [{ step: 2, at: 1, reason: 'no-words' }] });
    expect(cited('Sales fell.\n— [2]')).toEqual({ text: 'Sales fell.\n—', refs: [], unlinked: [{ step: 2, at: 13, reason: 'no-words' }] });
  });

  it.each(['- ', '* ', '+ ', '• ', '> ', '1. ', '2) '])('a list item or a quote (%s) cites its words, not its marker', (lead) => {
    expect(cited(`Found:\n${lead}sales fell [2]\n${lead}returns rose [3].`).refs).toEqual([['sales fell', 's2'], ['returns rose.', 's3']]);
  });

  it('a run whose last marker opens a typed link is the markers before it; the link\'s marker is reported', () => {
    expect(cited('Sales fell [2], [3](#s1) too.')).toEqual({ text: 'Sales fell, [3](#s1) too.', refs: [['Sales fell', 's2']], unlinked: [{ step: 3, at: 12, reason: 'link' }] });
  });

  it('a marker read as text is one unit: a span that would start inside it starts after it', () => {
    expect(cited('Sales fell.[2]Returns rose[3].')).toEqual({
      text: 'Sales fell.[2]Returns rose.', refs: [['Returns rose.', 's3']], unlinked: [{ step: 2, at: 11, reason: 'in-word' }],
    });
  });

  it.each([
    ['an index in prose', 'Use arr[2] here.', [[2, 7]]],
    ['an assignment', 'a[1][2] = 3.', [[1, 1], [2, 4]]],
    ['a run of two, glued, then words', 'Sales fell[2],[3] then rose.', [[2, 10], [3, 14]]],
  ])('a run glued to a word, then a space and more words, is read as text (%s)', (_what, answer, steps) => {
    expect(cited(answer)).toEqual({ text: answer, refs: [], unlinked: steps.map(([step, at]) => ({ step, at, reason: 'in-word' })) });
  });

  it.each([
    ['a full stop', 'Sales fell in March[1].', 'Sales fell in March.'],
    ['an exclamation mark', 'Returns rose[3]!', 'Returns rose!'],
    ['a line break', 'Returns rose[3]\nPrices held.', 'Returns rose\nPrices held.'],
    ['an ideographic full stop', '销售下降[2]。', '销售下降。'],
    ['a full-width comma', '销售下降[2]，退货上升。', '销售下降，退货上升。'],
  ])('a run glued to a word, then %s, is a citation', (_what, answer, text) => {
    const note = noteFromMarkers(answer, new Map([[1, 's1'], [2, 's2'], [3, 's3']]));
    expect([note.text, note.refs.length, note.unlinked]).toEqual([text, 1, []]);
  });

  it('a marker right before a link\'s marker is a citation; the link\'s is reported', () => {
    expect(cited('Sales fell [2][3](#s1).')).toEqual({ text: 'Sales fell[3](#s1).', refs: [['Sales fell', 's2']], unlinked: [{ step: 3, at: 10, reason: 'link' }] });
  });

  it('a backtick with no partner opens no code span', () => {
    expect(cited('Sales `fell [2].')).toEqual({ text: 'Sales `fell.', refs: [['Sales `fell.', 's2']], unlinked: [] });
  });

  it('a run glued to Chinese words, then a full-width comma and a digit, is a citation', () => {
    expect(cited('销售下降[2]，2024年回升[3]。').refs).toEqual([['销售下降', 's2'], ['2024年回升。', 's3']]);
  });

  it('an escaped marker before a run: the escape is reported, the run after the space is cited', () => {
    expect(cited('Sales fell \\[2] [3].')).toEqual({ text: 'Sales fell \\[2].', refs: [['Sales fell \\[2].', 's3']], unlinked: [{ step: 2, at: 12, reason: 'escaped' }] });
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
const WORDS = ['fell', 'rose', 'held', 'in', 'March', '2024', '12.5%', '[a]', '[1, 2]', '[ 3 ]', '[0]', '🎉', 'été'];
/** Words that hold a marker read as text: where it stands in the word, and why. */
const TEXT_MARKERS: readonly { readonly word: string; readonly step: number; readonly offset: number; readonly reason: string }[] = [
  { word: '\\[2]', step: 2, offset: 1, reason: 'escaped' },
  { word: '[2]nd', step: 2, offset: 0, reason: 'in-word' },
  { word: 'x[3]y', step: 3, offset: 1, reason: 'in-word' },
  { word: 'arr[4].length', step: 4, offset: 3, reason: 'in-word' },
  { word: '[2](#s1)', step: 2, offset: 0, reason: 'link' },
  { word: '[the report][3]', step: 3, offset: 12, reason: 'link' },
  { word: '`arr [2]`', step: 2, offset: 5, reason: 'code' },
];
/** Words that may open a clause after the first: no punctuation a span start skips. */
const CLAUSE_OPENERS = ['while', 'and', 'but', '[a]', 'prices'];
const ENDS = ['.', '!', '?'];
/** The same layouts in Chinese and Japanese: no space between words or sentences, full-width marks. */
const CJK_OPENERS = ['销售', '退货', '売上', '価格'];
const CJK_WORDS = ['在', '三月', '下降', '上升', '減少', '2024'];
const CJK_ENDS = ['。', '！', '？'];
const SEPARATORS = ['', ' ', ', '];

interface Expected { text: string; refs: [string, string][]; unlinked: { step: number; at: number; reason: string }[] }

/** One answer and what the door must make of it, built together. */
function draw(pick: (n: number) => number): { answer: string; steps: Map<number, string>; expected: Expected } {
  const steps = new Map<number, string>();
  for (let step = 1; step <= 9; step++) if (pick(4) > 0) steps.set(step, `s${String(pick(3) + 1)}`);
  const cjk = pick(4) === 0;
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
  /** Words both the answer and the text hold as written. */
  const write = (words: string): void => {
    answer += words;
    text += words;
  };
  /**
   * Before a run: a space, or none (glued) after a letter or a digit, where gluing makes no link and no escape —
   * and only where punctuation follows the run (a glued run before a space and words is text, by the rule).
   */
  const before = (punctuationAfter: boolean): string => (cjk || (punctuationAfter && /[\p{L}\p{N}]$/u.test(text) && pick(2) === 0) ? '' : ' ');
  const sentences = 1 + pick(4);
  for (let s = 0; s < sentences; s++) {
    if (s > 0) write(pick(4) === 0 ? '\n' : cjk ? '' : ' ');
    // a run at the start of a line closes no words
    if ((s === 0 || text.endsWith('\n')) && pick(5) === 0) {
      const lead = run();
      answer += runText(lead) + ' ';
      cite(lead, text.length, undefined);
    }
    const clauses = 1 + pick(3);
    // the separator before each clause after the first, drawn first: a run before it may glue only before a comma
    const seps = Array.from({ length: clauses }, () => (cjk ? '，' : pick(2) === 0 ? ' ' : ', '));
    // where the words the next run cites begin: the sentence's start, or the clause after the last run
    let from = text.length;
    let fromNextClause = false;
    for (let c = 0; c < clauses; c++) {
      const last = c === clauses - 1;
      if (c > 0) write(seps[c]!);
      if (fromNextClause) {
        from = text.length;
        fromNextClause = false;
      }
      write(c === 0 ? (cjk ? CJK_OPENERS : OPENERS)[pick(4)]! : cjk ? CJK_WORDS[pick(CJK_WORDS.length)]! : CLAUSE_OPENERS[pick(CLAUSE_OPENERS.length)]!);
      for (let w = pick(4); w > 0; w--) {
        if (cjk) {
          write(CJK_WORDS[pick(CJK_WORDS.length)]!);
          continue;
        }
        write(' ');
        if (pick(4) > 0) write(WORDS[pick(WORDS.length)]!);
        else {
          const marked = TEXT_MARKERS[pick(TEXT_MARKERS.length)]!;
          unlinked.push({ step: marked.step, at: text.length + marked.offset, reason: marked.reason });
          write(marked.word);
        }
      }
      if (!last) {
        if (pick(2) === 0) {
          const mid = run();
          answer += before(seps[c + 1] !== ' ') + runText(mid);
          cite(mid, text.length, text.slice(from, text.length));
          fromNextClause = true;
        }
        continue;
      }
      const end = (cjk ? CJK_ENDS : ENDS)[pick(3)]!;
      // 0: none, 1: before the end, 2: after it (not in Chinese or Japanese, where the next sentence follows unspaced)
      const place = pick(cjk ? 2 : 3);
      const start = from;
      if (place === 1) {
        const closing = run();
        answer += before(true) + runText(closing) + end;
        const at = text.length;
        text += end;
        cite(closing, at, text.slice(start, text.length));
      } else {
        write(end);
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
