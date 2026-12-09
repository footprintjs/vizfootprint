/**
 * M3 — the table is read as data, once. Hostile inputs make a sentence, never
 * an exception, and no getter of the caller's runs.
 *
 * | input                              | answer                                              |
 * |------------------------------------|-----------------------------------------------------|
 * | a getter as a row                  | refused, getter never called                        |
 * | a getter as a row's field          | refused, getter never called                        |
 * | a Proxy whose every trap throws    | refused in a sentence, for the table, a row, phrases |
 * | a revoked Proxy                    | refused in a sentence                               |
 * | a Proxy that lists a key it lacks  | the key is absent                                   |
 * | a frozen table                     | served                                              |
 * | a sparse table                     | each hole named                                     |
 * | a table with extra properties      | each named                                          |
 * | a `__proto__` key (as JSON makes)  | refused as an unknown key; nothing is polluted      |
 * | a null-prototype row               | served                                              |
 * | 10,000 rows                        | refused by the row bound, no row read               |
 */
import { describe, expect, it } from 'vitest';
import { MEANINGS_MAX_ROWS, readMeanings, type MeaningsResult, type ViewActs } from './index.js';

const VIEWS: readonly ViewActs[] = [
  { viewId: 'genres', selectionKinds: ['point', 'match'] },
  { viewId: 'years', selectionKinds: ['interval'] },
];
const GENRE = { viewId: 'genres', kind: 'point', means: 'Keeps only the films of that genre.' };

const problemsOf = (result: MeaningsResult): readonly string[] => (result.ok ? [] : result.problems);

/** A Proxy whose every trap throws, counting how often it was asked. */
function throwing(target: object): { readonly proxy: object; readonly calls: () => number } {
  let calls = 0;
  const trap = (): never => {
    calls++;
    throw new Error('the trap refuses');
  };
  const handler: ProxyHandler<object> = { getPrototypeOf: trap, ownKeys: trap, getOwnPropertyDescriptor: trap, get: trap, has: trap };
  return { proxy: new Proxy(target, handler), calls: () => calls };
}

describe('M3 — hostile tables', () => {
  it('a getter as a row is refused and never called', () => {
    let calls = 0;
    const table = Object.defineProperty([], '0', {
      get: () => {
        calls++;
        return GENRE;
      },
      enumerable: true,
      configurable: true,
    });
    expect(problemsOf(readMeanings(table, VIEWS))).toEqual(['table[0] is a getter, not a value — the table is read as data']);
    expect(calls).toBe(0);
  });

  it('a getter as a row’s field is refused and never called', () => {
    let calls = 0;
    const row = Object.defineProperty({ viewId: 'genres', kind: 'point' }, 'means', {
      get: () => {
        calls++;
        return 'Keeps a genre.';
      },
      enumerable: true,
    });
    expect(problemsOf(readMeanings([row], VIEWS))).toEqual(['table[0].means is a getter, not a value — the table is read as data']);
    const phrases = Object.defineProperty({ ...GENRE }, 'phrases', { get: () => (calls++, ['only dramas']), enumerable: true });
    expect(problemsOf(readMeanings([phrases], VIEWS))).toEqual(['table[0].phrases is a getter, not a value — the table is read as data']);
    expect(calls).toBe(0);
  });

  it('a Proxy that throws, as the table, as a row and as the phrases, is a sentence and is asked once', () => {
    const table = throwing([GENRE]);
    expect(problemsOf(readMeanings(table.proxy, VIEWS))).toEqual(['the table could not be read: reading it threw']);
    expect(table.calls()).toBe(1);

    const row = throwing({ ...GENRE });
    expect(problemsOf(readMeanings([row.proxy], VIEWS))).toEqual(['table[0] could not be read: reading it threw']);
    expect(row.calls()).toBe(1);

    const phrases = throwing(['only dramas']);
    expect(problemsOf(readMeanings([{ ...GENRE, phrases: phrases.proxy }], VIEWS))).toEqual(['table[0].phrases could not be read: reading it threw']);
    expect(phrases.calls()).toBe(1);
  });

  it('a revoked Proxy is a sentence', () => {
    const { proxy, revoke } = Proxy.revocable([GENRE], {});
    revoke();
    expect(problemsOf(readMeanings(proxy, VIEWS))).toEqual(['the table could not be read: reading it threw']);
  });

  it('a Proxy that lists a key and then reports nothing under it: the key is absent', () => {
    const row = new Proxy(
      { ...GENRE },
      {
        ownKeys: () => ['viewId', 'kind', 'means', 'phrases'],
        getOwnPropertyDescriptor: (target, key) => Reflect.getOwnPropertyDescriptor(target, key),
      },
    );
    const result = readMeanings([row], VIEWS);
    expect(result.ok && result.meanings.of('genres', 'point')).toEqual({ ...GENRE, from: 'app' });
  });

  it('a plain Proxy over a plain row is read like the row, each property asked once', () => {
    const asked: (string | symbol)[] = [];
    const row = new Proxy(
      { ...GENRE },
      {
        getOwnPropertyDescriptor: (target, key) => {
          asked.push(key);
          return Reflect.getOwnPropertyDescriptor(target, key);
        },
      },
    );
    const result = readMeanings([row], VIEWS);
    expect(result.ok).toBe(true);
    expect(asked).toEqual(['viewId', 'kind', 'means']);
  });

  it('a frozen table, frozen rows and frozen phrases are served', () => {
    const table = Object.freeze([Object.freeze({ ...GENRE, phrases: Object.freeze(['only dramas']) })]);
    const result = readMeanings(table, VIEWS);
    expect(result.ok && result.meanings.all()).toEqual([{ ...GENRE, phrases: ['only dramas'], from: 'app' }]);
  });

  it('a sparse table names each hole', () => {
    const table: unknown[] = [];
    table[2] = GENRE;
    table[4] = { ...GENRE, kind: 'match' };
    expect(problemsOf(readMeanings(table, VIEWS))).toEqual([
      'table[0] is missing (the list has a hole there)',
      'table[1] is missing (the list has a hole there)',
      'table[3] is missing (the list has a hole there)',
    ]);
  });

  it('a table with extra properties names them, five by name', () => {
    const table = Object.assign([GENRE], { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, '-1': 7, '01': 8 });
    expect(problemsOf(readMeanings(table, VIEWS))).toEqual(['the table holds "a", "b", "c", "d", "e" and 3 more, which are not rows — it holds rows only']);
  });

  it('a __proto__ key, as JSON.parse makes it, is an unknown key and pollutes nothing', () => {
    const table: unknown = JSON.parse('[{"viewId":"genres","kind":"point","means":"Keeps a genre.","__proto__":{"from":"person"}}]');
    expect(problemsOf(readMeanings(table, VIEWS))).toEqual([
      'table[0] holds a key a row does not have: "__proto__" — a row has viewId, kind, means and phrases',
    ]);
    expect(({} as { from?: unknown }).from).toBeUndefined();
  });

  it('a row with no prototype is a plain row', () => {
    const row = Object.assign(Object.create(null) as object, GENRE);
    const result = readMeanings([row], VIEWS);
    expect(result.ok && result.meanings.of('genres', 'point')).toEqual({ ...GENRE, from: 'app' });
  });

  it('a view named __proto__ or constructor is an ordinary view', () => {
    const views: ViewActs[] = [
      { viewId: '__proto__', selectionKinds: ['point'] },
      { viewId: 'constructor', selectionKinds: ['toString'] },
    ];
    const result = readMeanings(
      [
        { viewId: '__proto__', kind: 'point', means: 'Keeps one film.' },
        { viewId: 'constructor', kind: 'toString', means: 'Keeps one year.' },
      ],
      views,
    );
    expect(result.ok && result.meanings.all().map((row) => row.viewId)).toEqual(['__proto__', 'constructor']);
    expect(result.ok && result.meanings.of('genres', 'constructor')).toBeUndefined();
  });

  it('10,000 rows are refused by the row bound before any row is read', () => {
    let reads = 0;
    const table = Array.from({ length: 10_000 }, () => GENRE);
    const watched = new Proxy(table, {
      getOwnPropertyDescriptor: (target, key) => {
        if (key !== 'length') reads++;
        return Reflect.getOwnPropertyDescriptor(target, key);
      },
    });
    expect(problemsOf(readMeanings(watched, VIEWS))).toEqual([`the table holds 10000 rows — at most ${String(MEANINGS_MAX_ROWS)}`]);
    expect(reads).toBe(0);
  });

  it('a table at the row bound, every row a problem, is read once through and names each row', () => {
    const table = Array.from({ length: MEANINGS_MAX_ROWS }, (_, i) => ({ viewId: `film-${String(i)}`, kind: 'point', means: 'Keeps one film.' }));
    const problems = problemsOf(readMeanings(table, VIEWS));
    expect(problems).toHaveLength(MEANINGS_MAX_ROWS);
    expect(problems[MEANINGS_MAX_ROWS - 1]).toBe(`table[${String(MEANINGS_MAX_ROWS - 1)}] names the view "film-${String(MEANINGS_MAX_ROWS - 1)}", which the dashboard does not have — no view id is close to it`);
  });
});
