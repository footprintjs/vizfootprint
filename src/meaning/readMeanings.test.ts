/**
 * The meaning table's laws, one case per refusal (the sentence is asserted)
 * and one test per served law.
 *
 * | law | what is pinned |
 * |-----|----------------|
 * | M1  | every refusal names its row, all problems come back at once, nothing is served |
 * | M2  | the bounds of `means` and `phrases`, at and past each edge |
 * | M4  | an empty table is valid; a kind with no row is `declared: false`; unknown views answer nothing |
 * | M5  | every served row carries `from: 'app'`; `meaningWords` is the label |
 * | M6  | the order is the views' and their kinds', never the rows' |
 * | M3  | the served copy is frozen and apart from the caller's (hostile inputs: `./hostile.test.ts`) |
 */
import { describe, expect, it } from 'vitest';
import {
  DECLARED_BY_THE_APP,
  HINTED_ROWS,
  MEANINGS_MAX_PROBLEMS,
  MEANING_MAX_CHARACTERS,
  MEANINGS_MAX_ROWS,
  PHRASE_MAX_CHARACTERS,
  PHRASES_MAX,
  meaningWords,
  readMeanings,
  type DeclaredMeaning,
  type Meanings,
  type MeaningsResult,
  type ViewActs,
} from './index.js';

const VIEWS: readonly ViewActs[] = [
  { viewId: 'genres', label: 'Films by genre', selectionKinds: ['point', 'match'], canProbe: true },
  { viewId: 'years', label: 'Films by year', selectionKinds: ['interval'], canProbe: true },
  { viewId: 'poster', label: 'Poster', selectionKinds: [], canProbe: false },
  { viewId: 'ratings', selectionKinds: ['cell'] },
  { viewId: 'notes', selectionKinds: [], canProbe: true },
];
const GENRE = { viewId: 'genres', kind: 'point', means: 'Keeps only the films of that genre.' };
const DECADE = { viewId: 'years', kind: 'interval', means: 'Keeps only the films released in that span of years.' };

const problemsOf = (result: MeaningsResult): readonly string[] => (result.ok ? [] : result.problems);
const served = (table: unknown, views: readonly ViewActs[] = VIEWS): Meanings => {
  const result = readMeanings(table, views);
  if (!result.ok) throw new Error(result.problems.join('\n'));
  return result.meanings;
};

class Rows extends Array<unknown> {}
const symbolKeyed = <T extends object>(value: T): T => Object.assign(value, { [Symbol('note')]: 1 });

describe('M1 · M2 — every refusal is a sentence that names its row', () => {
  it.each<[string, unknown, readonly string[]]>([
    ['an object is not a list', {}, ['the table is not a list (it is an object)']],
    ['null is not a list', null, ['the table is not a list (it is null)']],
    ['nothing is not a list', undefined, ['the table is not a list (it is undefined)']],
    ['text is not a list', 'genres', ['the table is not a list (it is text)']],
    ['a subclass of Array is not a plain list', Rows.from([GENRE]), ['the table is not a plain list (its prototype is not Array.prototype)']],
    [
      'a table past the row bound, refused before any row is read',
      Array.from({ length: MEANINGS_MAX_ROWS + 1 }, () => GENRE),
      [`the table holds ${String(MEANINGS_MAX_ROWS + 1)} rows — at most ${String(MEANINGS_MAX_ROWS)}`],
    ],
    ['a key on the table that is not a row', Object.assign([GENRE], { note: 'x' }), ['the table holds "note", which is not a row — it holds rows only']],
    ['two keys on the table', Object.assign([GENRE], { a: 1, b: 2 }), ['the table holds "a" and "b", which are not rows — it holds rows only']],
    ['a symbol key on the table', symbolKeyed([GENRE]), ['the table holds a symbol key, which is not a row — it holds rows only']],
    ['a hole in the table', [GENRE, , DECADE], ['table[1] is missing (the list has a hole there)']],
    ['a row that is text', ['genres'], ['table[0] is not a plain object (it is text)']],
    ['a row that is null', [null], ['table[0] is not a plain object (it is null)']],
    ['a row that is a list', [[GENRE]], ['table[0] is not a plain object (it is a list)']],
    ['a row that is a class instance', [new Map([['viewId', 'genres']])], ['table[0] is not a plain object (its prototype is not Object.prototype)']],
    [
      'an unknown key on a row',
      [{ ...GENRE, why: 'people like genres' }],
      ['table[0] holds a key a row does not have: "why" — a row has viewId, kind, means and phrases'],
    ],
    [
      'seven unknown keys: five named, the rest counted',
      [{ ...GENRE, a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7 }],
      ['table[0] holds keys a row does not have: "a", "b", "c", "d", "e" and 2 more — a row has viewId, kind, means and phrases'],
    ],
    ['a symbol key on a row', [symbolKeyed({ ...GENRE })], ['table[0] holds a key a row does not have: a symbol key — a row has viewId, kind, means and phrases']],
    ['a row with no viewId', [{ kind: 'point', means: 'Keeps a genre.' }], ['table[0].viewId is missing — a row names the view it is about']],
    ['a viewId that is a number', [{ ...GENRE, viewId: 7 }], ['table[0].viewId is not text (it is a number)']],
    ['a row with no kind', [{ viewId: 'genres', means: 'Keeps a genre.' }], ['table[0].kind is missing — a row names the kind of act it gives a meaning']],
    ['a kind that is a boolean', [{ ...GENRE, kind: true }], ['table[0].kind is not text (it is a boolean)']],
    ['a viewId that is a bigint', [{ ...GENRE, viewId: 1994n }], ['table[0].viewId is not text (it is a bigint)']],
    ['a kind that is a symbol', [{ ...GENRE, kind: Symbol('point') }], ['table[0].kind is not text (it is a symbol)']],
    ['a means that is a function', [{ ...GENRE, means: () => 'Keeps a genre.' }], ['table[0].means is not text (it is a function)']],
    ['a table that is a function', () => [GENRE], ['the table is not a list (it is a function)']],
    ['a row with no means', [{ viewId: 'genres', kind: 'point' }], ['table[0].means is missing — a row says what the act does to the data']],
    ['a means that is a list', [{ ...GENRE, means: ['Keeps a genre.'] }], ['table[0].means is not text (it is an object)']],
    [
      'a view no view has, with the nearest named',
      [{ ...GENRE, viewId: 'Genre' }],
      ['table[0] names the view "Genre", which the dashboard does not have — nearest: "genres"'],
    ],
    [
      'a view no view has and none is close to',
      [{ ...GENRE, viewId: 'directors' }],
      ['table[0] names the view "directors", which the dashboard does not have — no view id is close to it'],
    ],
    [
      'a view id quoted with its control character escaped',
      [{ ...GENRE, viewId: 'gen\u0000res' }],
      ['table[0] names the view "gen\\u0000res", which the dashboard does not have — nearest: "genres"'],
    ],
    [
      'a view that cannot be acted on',
      [{ viewId: 'poster', kind: 'point', means: 'Opens the film page.' }],
      ['table[0] is about the view "poster", which cannot be acted on (canProbe is false) — no act on it has a meaning to declare'],
    ],
    [
      'a kind the view does not declare',
      [{ ...GENRE, kind: 'interval' }],
      ['table[0] gives "interval" a meaning on "genres", which declares only "point" and "match"'],
    ],
    [
      'a kind on a view that declares none',
      [{ viewId: 'notes', kind: 'point', means: 'Keeps a note.' }],
      ['table[0] gives "point" a meaning on "notes", which declares no kind of act'],
    ],
    [
      'two rows for one view and kind',
      [GENRE, { ...GENRE, means: 'Keeps the films of that genre and no other.' }],
      ['table[1] repeats "point" on "genres", which table[0] already gives a meaning — one row per view and kind'],
    ],
    [
      'a repeat of a row that has a problem of its own is still a repeat',
      [{ ...GENRE, means: ' ' }, GENRE],
      ['table[0].means is blank', 'table[1] repeats "point" on "genres", which table[0] already gives a meaning — one row per view and kind'],
    ],
    ['a blank means', [{ ...GENRE, means: '   ' }], ['table[0].means is blank']],
    ['an empty means', [{ ...GENRE, means: '' }], ['table[0].means is blank']],
    ['a means of only a combining mark', [{ ...GENRE, means: '́' }], ['table[0].means is blank']],
    [
      'a means over two lines',
      [{ ...GENRE, means: 'Keeps a genre.\nAnd its films.' }],
      ['table[0].means holds the character U+000A, which breaks a line or which a reader cannot see — it is one paragraph of plain words'],
    ],
    [
      'a means ending in a line break is still refused',
      [{ ...GENRE, means: 'Keeps a genre.\r\n' }],
      ['table[0].means holds the character U+000D, which breaks a line or which a reader cannot see — it is one paragraph of plain words'],
    ],
    [
      'a means with a zero-width space',
      [{ ...GENRE, means: 'Keeps a​genre.' }],
      ['table[0].means holds the character U+200B, which breaks a line or which a reader cannot see — it is one paragraph of plain words'],
    ],
    [
      'a means with a paragraph separator',
      [{ ...GENRE, means: 'Keeps a genre. ' }],
      ['table[0].means holds the character U+2029, which breaks a line or which a reader cannot see — it is one paragraph of plain words'],
    ],
    [
      'a means one character past the bound',
      [{ ...GENRE, means: 'x'.repeat(MEANING_MAX_CHARACTERS + 1) }],
      [`table[0].means is ${String(MEANING_MAX_CHARACTERS + 1)} characters long — at most ${String(MEANING_MAX_CHARACTERS)}`],
    ],
    ['phrases that are text', [{ ...GENRE, phrases: 'by genre' }], ['table[0].phrases is not a list (it is text)']],
    [
      'phrases past the bound',
      [{ ...GENRE, phrases: Array.from({ length: PHRASES_MAX + 1 }, (_, i) => `genre ${String(i)}`) }],
      [`table[0].phrases holds ${String(PHRASES_MAX + 1)} phrases — at most ${String(PHRASES_MAX)}`],
    ],
    ['a phrase that is a number', [{ ...GENRE, phrases: ['by genre', 1994] }], ['table[0].phrases[1] is not text (it is a number)']],
    ['a blank phrase', [{ ...GENRE, phrases: [' '] }], ['table[0].phrases[0] is blank']],
    [
      'a phrase with a tab',
      [{ ...GENRE, phrases: ['only\tdramas'] }],
      ['table[0].phrases[0] holds the character U+0009, which breaks a line or which a reader cannot see — it is one paragraph of plain words'],
    ],
    [
      'a phrase one character past the bound',
      [{ ...GENRE, phrases: ['y'.repeat(PHRASE_MAX_CHARACTERS + 1)] }],
      [`table[0].phrases[0] is ${String(PHRASE_MAX_CHARACTERS + 1)} characters long — at most ${String(PHRASE_MAX_CHARACTERS)}`],
    ],
    [
      'the same phrase twice, once with spaces around it',
      [{ ...GENRE, phrases: ['only dramas', '  only dramas '] }],
      ['table[0].phrases[1] repeats table[0].phrases[0] — each phrase is written once'],
    ],
    ['a hole in the phrases', [{ ...GENRE, phrases: ['only dramas', , 'just dramas'] }], ['table[0].phrases[1] is missing (the list has a hole there)']],
    [
      'a key on the phrases that is not a phrase',
      [{ ...GENRE, phrases: Object.assign(['only dramas'], { lang: 'en' }) }],
      ['table[0].phrases holds "lang", which is not a phrase — it holds phrases only'],
    ],
  ])('refuses %s', (_what, table, expected) => {
    const result = readMeanings(table, VIEWS);
    expect(result.ok).toBe(false);
    expect(problemsOf(result)).toEqual(expected);
    expect(result).not.toHaveProperty('meanings');
  });

  it.each<[string, unknown, readonly string[]]>([
    ['no views at all', undefined, ['views is not a list (it is undefined)']],
    ['views that are null', null, ['views is not a list (it is null)']],
    ['a view that is null', [null], ['views[0] is not a plain object (it is null)']],
    ['a view that is a class instance', [new Map()], ['views[0] is not a plain object (its prototype is not Object.prototype)']],
    ['a view id named twice', [...VIEWS, { viewId: 'genres', selectionKinds: ['interval'] }], ['views[5] repeats the view id "genres" — each view is named once']],
    ['a view with no id', [{ selectionKinds: ['point'] }], ['views[0].viewId is missing — a view names its id']],
    ['a view id that is a number', [{ viewId: 7, selectionKinds: ['point'] }], ['views[0].viewId is not text (it is a number)']],
    ['a view with no kinds', [{ viewId: 'genres' }], ['views[0].selectionKinds is missing — a view lists the kinds of act it can make']],
    ['kinds that are text', [{ viewId: 'genres', selectionKinds: 'point' }], ['views[0].selectionKinds is not a list (it is text)']],
    [
      'kinds that are not text',
      [{ viewId: 'genres', selectionKinds: ['point', 3, null] }],
      ['views[0].selectionKinds[1] is not text (it is a number)', 'views[0].selectionKinds[2] is not text (it is null)'],
    ],
    ['a kind written twice', [{ viewId: 'genres', selectionKinds: ['point', 'match', 'point'] }], ['views[0].selectionKinds[2] repeats views[0].selectionKinds[0] — each kind is written once']],
    ['canProbe that is text', [{ viewId: 'genres', selectionKinds: ['point'], canProbe: 'yes' }], ['views[0].canProbe is not true or false (it is text)']],
  ])('refuses %s, naming the view by its place', (_what, views, expected) => {
    expect(problemsOf(readMeanings([], views as readonly ViewActs[]))).toEqual(expected);
  });

  it('a row about a view with a problem of its own is not judged against it: the view’s problem is named once', () => {
    const views = [{ viewId: 'genres', selectionKinds: ['point', 'point'] }];
    expect(problemsOf(readMeanings([{ ...GENRE, kind: 'interval' }], views))).toEqual(['views[0].selectionKinds[1] repeats views[0].selectionKinds[0] — each kind is written once']);
  });

  it('a view’s other keys are never asked for, so a ViewInfo with many keys (or a getter on one) is read as it is', () => {
    let calls = 0;
    const view = Object.defineProperty({ viewId: 'genres', actor: 'user', mounted: true, selectionKinds: ['point'], canProbe: true }, 'rowCount', {
      get: () => ++calls,
      enumerable: true,
    });
    const result = readMeanings([GENRE], [view]);
    expect(result.ok && result.meanings.all()).toEqual([{ ...GENRE, from: 'app' }]);
    expect(calls).toBe(0);
  });

  it('a getter on a field the check reads is refused and never called; a throwing Proxy view is a sentence', () => {
    let calls = 0;
    const view = Object.defineProperty({ viewId: 'genres', selectionKinds: ['point'] }, 'canProbe', { get: () => (calls++, true), enumerable: true });
    const kinds = Object.defineProperty({ viewId: 'years' }, 'selectionKinds', { get: () => (calls++, ['interval']), enumerable: true });
    const thrower = new Proxy({}, { getPrototypeOf: () => { throw new Error('no'); } });
    expect(problemsOf(readMeanings([], [view, kinds, thrower] as unknown as readonly ViewActs[]))).toEqual([
      'views[0].canProbe is a getter, not a value — it is read as data',
      'views[1].selectionKinds is a getter, not a value — it is read as data',
      'views[2] could not be read: reading it threw',
    ]);
    expect(calls).toBe(0);
  });

  it('a refusal names at most five of the kinds a view declares, and counts the rest', () => {
    const kinds = Array.from({ length: 100_000 }, (_, i) => `kind-${String(i)}`);
    expect(problemsOf(readMeanings([{ ...GENRE, kind: 'zoom' }], [{ viewId: 'genres', selectionKinds: kinds }]))).toEqual([
      'table[0] gives "zoom" a meaning on "genres", which declares only "kind-0", "kind-1", "kind-2", "kind-3", "kind-4" and 99995 more',
    ]);
  });

  it(`works out the nearest ids for the first ${String(HINTED_ROWS)} unknown-view rows only`, () => {
    const table = Array.from({ length: HINTED_ROWS + 2 }, (_, i) => ({ ...GENRE, kind: `k${String(i)}`, viewId: 'Genres' }));
    const problems = problemsOf(readMeanings(table, VIEWS));
    expect(problems).toHaveLength(HINTED_ROWS + 2);
    expect(problems[HINTED_ROWS - 1]).toBe(`table[${String(HINTED_ROWS - 1)}] names the view "Genres", which the dashboard does not have — nearest: "genres"`);
    expect(problems[HINTED_ROWS]).toBe(`table[${String(HINTED_ROWS)}] names the view "Genres", which the dashboard does not have`);
  });

  it(`lists at most ${String(MEANINGS_MAX_PROBLEMS)} problems, then one sentence that counts them all`, () => {
    const table = Array.from({ length: MEANINGS_MAX_ROWS }, (_, i) => ({ viewId: 'genres', kind: `kind-${String(i)}`, means: '' }));
    const problems = problemsOf(readMeanings(table, VIEWS));
    expect(problems).toHaveLength(MEANINGS_MAX_PROBLEMS + 1);
    expect(problems[0]).toBe('table[0].means is blank');
    expect(problems.at(-1)).toBe(`and ${String(2 * MEANINGS_MAX_ROWS - MEANINGS_MAX_PROBLEMS)} more problems, not listed (${String(2 * MEANINGS_MAX_ROWS)} in all)`);
    const exactly = Array.from({ length: MEANINGS_MAX_PROBLEMS }, (_, i) => ({ ...GENRE, viewId: `film-${String(i)}` }));
    expect(problemsOf(readMeanings(exactly, VIEWS))).toHaveLength(MEANINGS_MAX_PROBLEMS);
  });

  it('names every problem at once, row by row, in the order of the rows', () => {
    const table = [
      { ...GENRE, viewId: 'genre', means: '' },
      DECADE,
      { viewId: 'years', kind: 'interval', means: 'Keeps the span.', phrases: ['a', 'a'], extra: true },
      7,
    ];
    expect(problemsOf(readMeanings(table, VIEWS))).toEqual([
      'table[0].means is blank',
      'table[0] names the view "genre", which the dashboard does not have — nearest: "genres"',
      'table[2] holds a key a row does not have: "extra" — a row has viewId, kind, means and phrases',
      'table[2].phrases[1] repeats table[2].phrases[0] — each phrase is written once',
      'table[2] repeats "interval" on "years", which table[1] already gives a meaning — one row per view and kind',
      'table[3] is not a plain object (it is a number)',
    ]);
  });

  it('serves words exactly at each bound, counted in characters, not code units', () => {
    const means = '𝄞'.repeat(MEANING_MAX_CHARACTERS);
    const phrase = 'é'.repeat(PHRASE_MAX_CHARACTERS);
    const phrases = Array.from({ length: PHRASES_MAX }, (_, i) => `${phrase.slice(0, 10)} ${String(i)}`);
    const meanings = served([
      { ...GENRE, means: `  ${means}  ` },
      { viewId: 'genres', kind: 'match', means: 'Keeps the films whose genre is one of those named.', phrases: [` ${phrase} `] },
      { ...DECADE, phrases },
    ]);
    expect(meanings.of('genres', 'point')?.means).toBe(means);
    expect(meanings.of('genres', 'match')?.phrases).toEqual([phrase]);
    expect(meanings.of('years', 'interval')?.phrases).toEqual(phrases);
  });
});

describe('M4 — missing is shown as missing', () => {
  it('an empty table is valid, and every act the dashboard offers is undeclared, in view order then kind order', () => {
    const meanings = served([]);
    expect(meanings.all()).toEqual([]);
    expect(meanings.undeclared()).toEqual([
      { viewId: 'genres', kind: 'point' },
      { viewId: 'genres', kind: 'match' },
      { viewId: 'years', kind: 'interval' },
      { viewId: 'ratings', kind: 'cell' },
    ]);
  });

  it('forView lists every kind the view declares, a kind with no row marked not declared', () => {
    const meanings = served([GENRE]);
    expect(meanings.forView('genres')).toEqual([
      { kind: 'point', declared: true, meaning: { ...GENRE, from: 'app' } },
      { kind: 'match', declared: false },
    ]);
    expect(meanings.forView('years')).toEqual([{ kind: 'interval', declared: false }]);
    expect(meanings.undeclared()).toEqual([
      { viewId: 'genres', kind: 'match' },
      { viewId: 'years', kind: 'interval' },
      { viewId: 'ratings', kind: 'cell' },
    ]);
  });

  it('an unknown view, and a view that cannot be acted on, answer nothing and throw nothing', () => {
    const meanings = served([GENRE]);
    expect(meanings.of('directors', 'point')).toBeUndefined();
    expect(meanings.of('genres', 'interval')).toBeUndefined();
    expect(meanings.forView('directors')).toEqual([]);
    expect(meanings.forView('poster')).toEqual([]);
    expect(meanings.of('poster', 'point')).toBeUndefined();
    // A JavaScript caller may hand anything; nothing throws.
    expect((meanings.of as (...args: unknown[]) => unknown)(undefined, null)).toBeUndefined();
    expect((meanings.forView as (...args: unknown[]) => unknown)(42)).toEqual([]);
  });

});

describe('M5 — the label', () => {
  it('every served row carries from: app, and meaningWords is its one wording', () => {
    const meanings = served([GENRE, { ...DECADE, phrases: ['films from the nineties'] }]);
    for (const meaning of meanings.all()) expect(meaning.from).toBe('app');
    expect(meaningWords(meanings.of('genres', 'point')!)).toBe('Declared by the app: Keeps only the films of that genre.');
    expect(meaningWords(meanings.of('years', 'interval')!).startsWith(`${DECLARED_BY_THE_APP} `)).toBe(true);
  });

  it('serves a row with its words trimmed, its phrases as written, and no phrases key when none were given', () => {
    const meanings = served([
      { ...GENRE, means: '  Keeps only the films of that genre.  ', phrases: ['  only dramas ', 'just comedies'] },
      { ...DECADE, phrases: [] },
      { viewId: 'ratings', kind: 'cell', means: 'Keeps the films with that rating in that year.' },
    ]);
    expect(meanings.of('genres', 'point')).toEqual({ ...GENRE, phrases: ['only dramas', 'just comedies'], from: 'app' });
    expect(meanings.of('years', 'interval')).toEqual({ ...DECADE, phrases: [], from: 'app' });
    expect(meanings.of('ratings', 'cell')).not.toHaveProperty('phrases');
    expect(Object.keys(meanings.of('genres', 'point')!)).toEqual(['viewId', 'kind', 'means', 'phrases', 'from']);
  });
});

describe('M6 — order is stable', () => {
  const RATING = { viewId: 'ratings', kind: 'cell', means: 'Keeps the films with that rating in that year.' };
  const MATCH = { viewId: 'genres', kind: 'match', means: 'Keeps the films whose genre is one of those named.' };

  it('all() is in view order then kind order, whatever the order of the rows', () => {
    const forward = served([RATING, DECADE, MATCH, GENRE]);
    const backward = served([GENRE, MATCH, DECADE, RATING]);
    const order = (m: Meanings): string[] => m.all().map((row: DeclaredMeaning) => `${row.viewId}/${row.kind}`);
    expect(order(forward)).toEqual(['genres/point', 'genres/match', 'years/interval', 'ratings/cell']);
    expect(order(backward)).toEqual(order(forward));
  });

  it('the same table and views give deep-equal answers', () => {
    const a = served([MATCH, DECADE]);
    const b = served([MATCH, DECADE]);
    expect(a.all()).toEqual(b.all());
    expect(a.undeclared()).toEqual(b.undeclared());
    for (const view of VIEWS) expect(a.forView(view.viewId)).toEqual(b.forView(view.viewId));
  });
});

describe('M3 — what is served is a frozen copy', () => {
  it('nothing served can be edited', () => {
    const result = readMeanings([{ ...GENRE, phrases: ['only dramas'] }], VIEWS);
    expect(Object.isFrozen(result)).toBe(true);
    const meanings = served([{ ...GENRE, phrases: ['only dramas'] }]);
    const row = meanings.of('genres', 'point')!;
    for (const value of [meanings, row, row.phrases, meanings.all(), meanings.undeclared(), meanings.undeclared()[0], meanings.forView('genres'), meanings.forView('genres')[0], meanings.forView('directors')]) {
      expect(Object.isFrozen(value)).toBe(true);
    }
    expect(() => {
      (row as { means: string }).means = 'Keeps every film.';
    }).toThrow(TypeError);
    expect(Object.isFrozen(readMeanings({}, VIEWS))).toBe(true);
    expect(Object.isFrozen(problemsOf(readMeanings({}, VIEWS)))).toBe(true);
  });

  it('editing the caller’s table or views afterwards changes nothing served', () => {
    const phrases = ['only dramas'];
    const row = { ...GENRE, phrases };
    const table = [row];
    const views = VIEWS.map((view) => ({ ...view, selectionKinds: [...view.selectionKinds] }));
    const meanings = served(table, views);
    row.means = 'Keeps every film.';
    phrases.push('all films');
    table.push({ ...DECADE, phrases: [] });
    views[0]!.selectionKinds.push('interval');
    expect(meanings.of('genres', 'point')).toEqual({ ...GENRE, phrases: ['only dramas'], from: 'app' });
    expect(meanings.all()).toHaveLength(1);
    expect(meanings.forView('genres').map((entry) => entry.kind)).toEqual(['point', 'match']);
  });
});
