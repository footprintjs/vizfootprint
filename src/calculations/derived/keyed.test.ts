/**
 * A KEYED COLUMN — the pairs judged as data, the join counted, and the cost linear.
 *
 * The case table holds the judge to one sentence per problem; the generated
 * test holds the join to an independent oracle (a `Map` of rows, keyed by the
 * row's position); the measurement holds the cost to linear in the rows,
 * where the one keyed `case` a host had to write before grew with the square
 * of them.
 */
import { describe, expect, it } from 'vitest';
import { joinByKey, keyedColumnAnalysis, noKeyRefusal, UNMATCHED_NAMED } from './keyed.js';
import { judgeKeyedValues, type KeyedPair } from '../../derive/keyedValues.js';
import type { DataRow } from '../statistics/index.js';

const JUDGE_CASES: ReadonlyArray<{ readonly name: string; readonly values: unknown; readonly problem: string | undefined }> = [
  { name: 'numbers by text key', values: [['a', 1], ['b', 2.5]], problem: undefined },
  { name: 'text by number key', values: [[1, 'north'], [2, 'south']], problem: undefined },
  { name: 'true/false values', values: [['a', true], ['b', false]], problem: undefined },
  { name: 'keys named like Object.prototype members', values: [['__proto__', 1], ['constructor', 2], ['toString', 3], ['valueOf', 4]], problem: undefined },
  { name: 'the key 1 and the key "1" are two keys', values: [[1, 1], ['1', 2]], problem: undefined },
  { name: 'not a list', values: { a: 1 }, problem: 'must be a non-empty list of [key, value] pairs' },
  { name: 'an empty list lands nothing', values: [], problem: 'must be a non-empty list of [key, value] pairs' },
  { name: 'a pair of three', values: [['a', 1, 2]], problem: '[0] must be a [key, value] pair' },
  { name: 'a pair that is an object', values: [{ key: 'a', value: 1 }], problem: '[0] must be a [key, value] pair' },
  { name: 'a key that is null', values: [['a', 1], [null, 2]], problem: '[1] has a key that is neither text nor a finite number' },
  { name: 'a key that is NaN', values: [[Number.NaN, 2]], problem: '[0] has a key that is neither text nor a finite number' },
  { name: 'a repeated key', values: [['a', 1], ['b', 2], ['a', 3]], problem: '[2] repeats the key "a" — one key has one value' },
  { name: 'a repeated number key', values: [[7, 1], [7, 2]], problem: '[1] repeats the key 7 — one key has one value' },
  { name: 'a null value', values: [['a', null]], problem: '[0] has a value that is not a finite number, text or true/false — leave a key out to leave its cell missing' },
  { name: 'an infinite value', values: [['a', Number.POSITIVE_INFINITY]], problem: '[0] has a value that is not a finite number, text or true/false — leave a key out to leave its cell missing' },
  { name: 'an object value', values: [['a', { score: 1 }]], problem: '[0] has a value that is not a finite number, text or true/false — leave a key out to leave its cell missing' },
  { name: 'two kinds of value', values: [['a', 1], ['b', 'high']], problem: '[1] holds text, and the values before it hold a number — one column holds one kind of value' },
  { name: 'true/false after numbers', values: [['a', 1], ['b', true]], problem: '[1] holds true or false, and the values before it hold a number — one column holds one kind of value' },
];

describe('judgeKeyedValues — the pairs, as data', () => {
  it.each(JUDGE_CASES)('$name', ({ values, problem }) => {
    expect(judgeKeyedValues(values)).toBe(problem);
  });
});

describe('joinByKey — one walk, counted', () => {
  it('a row whose key has no pair is a missing cell, counted; a pair whose key no row holds is counted and named', () => {
    const { cells, join } = joinByKey(['a', 'b', 'c', null, 'a'], [['a', 1], ['c', 3], ['z', 26], ['y', 25]]);
    expect(cells).toEqual([1, null, 3, null, 1]);
    expect(join).toEqual({ rows: 5, matched: 3, missing: 2, values: 4, unmatched: 2, unmatchedKeys: ['z', 'y'] });
  });

  it('keys match by value AND kind — 1 is not "1", and nothing is coerced', () => {
    const { cells, join } = joinByKey([1, '1', 2], [['1', 'text one'], [2, 'two']]);
    expect(cells).toEqual([null, 'text one', 'two']);
    expect(join).toMatchObject({ matched: 2, missing: 1, unmatched: 0 });
  });

  it('a key spelled like an Object.prototype member is a key like any other', () => {
    const { cells, join } = joinByKey(['__proto__', 'constructor', 'toString', 'plain'], [['__proto__', 1], ['constructor', 2], ['toString', 3]]);
    expect(cells).toEqual([1, 2, 3, null]);
    expect(join.unmatched).toBe(0);
  });

  it(`names the first ${String(UNMATCHED_NAMED)} unmatched keys and counts all of them`, () => {
    const values: KeyedPair[] = Array.from({ length: 50 }, (_, at) => [`k${String(at)}`, at]);
    const { join } = joinByKey(['k0'], values);
    expect(join.unmatched).toBe(49);
    expect(join.unmatchedKeys).toEqual(values.slice(1, 1 + UNMATCHED_NAMED).map(([key]) => key));
  });

  it('matches an independent oracle on generated tables', () => {
    let state = 7;
    const next = () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let round = 0; round < 300; round += 1) {
      const pool = ['a', 'b', 'c', '__proto__', 'constructor', 1, 2, 3, '1', null];
      const keys = Array.from({ length: Math.floor(next() * 30) }, () => pool[Math.floor(next() * pool.length)]);
      const distinct = [...new Set(pool.filter((k) => k !== null && next() < 0.5))] as (string | number)[];
      const values: KeyedPair[] = distinct.map((key) => [key, Math.floor(next() * 100)]);
      // the oracle: for each row, search the list of pairs by strict equality
      const expected = keys.map((key) => values.find(([k]) => k === key)?.[1] ?? null);
      const unmatched = values.filter(([k]) => !keys.includes(k)).map(([k]) => k);
      const { cells, join } = joinByKey(keys, values);
      expect({ round, cells }).toEqual({ round, cells: expected });
      expect(join).toEqual({
        rows: keys.length,
        matched: expected.filter((v) => v !== null).length,
        missing: expected.filter((v) => v === null).length,
        values: values.length,
        unmatched: unmatched.length,
        unmatchedKeys: unmatched.slice(0, UNMATCHED_NAMED),
      });
    }
  });
});

describe('keyedColumnAnalysis — the act', () => {
  const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }] as unknown as DataRow[];

  it('lands one column with its type read off the values, and the join counts on its output', async () => {
    const module = keyedColumnAnalysis({ name: 'score', table: 'cells', key: 'id', values: [['a', 0.9], ['c', 0.1], ['q', 0.5]] });
    expect(module.id).toBe('keyed:cells:score');
    expect(module.def.inputs).toEqual([{ column: 'id', role: 'identifier' }]);
    const run = await module.run(rows);
    expect(run.result).toEqual({
      ok: true,
      output: { as: 'columns', table: 'cells', columns: { score: { type: 'float' } }, join: { key: 'id', rows: 3, matched: 2, missing: 1, values: 3, unmatched: 1, unmatchedKeys: ['q'] } },
    });
    expect(run.snapshot?.sharedState['score']).toEqual([0.9, null, 0.1]);
  });

  it('text and true/false values land as their own types; the default table is data', async () => {
    expect(keyedColumnAnalysis({ name: 'tier', key: 'id', values: [['a', 'top']] }).id).toBe('keyed:data:tier');
    const text = await keyedColumnAnalysis({ name: 'tier', key: 'id', values: [['a', 'top']] }).run(rows);
    expect(text.result.ok && text.result.output.columns['tier']).toEqual({ type: 'string' });
    const flag = await keyedColumnAnalysis({ name: 'flag', key: 'id', values: [['b', true]] }).run(rows);
    expect(flag.result.ok && flag.result.output.columns['flag']).toEqual({ type: 'boolean' });
  });

  it('reads a key named constructor only where a row owns it', async () => {
    const hostile = [{ constructor: 'a' }, {}] as unknown as DataRow[];
    Object.defineProperty(hostile[0], 'constructor', { value: 'a', enumerable: true });
    const run = await keyedColumnAnalysis({ name: 'score', key: 'constructor', values: [['a', 1]] }).run(hostile);
    expect(run.snapshot?.sharedState['score']).toEqual([1, null]);
  });

  it('refuses at the door, in a sentence: no declared key, or a key the table does not have', () => {
    const none = keyedColumnAnalysis({ name: 'score', table: 'cells', values: [['a', 1]] });
    expect(none.def.inputs).toEqual([]);
    expect(none.def.judgeTable!('cells', [{ name: 'id', type: 'string' }])).toEqual([noKeyRefusal('cells')]);
    expect(noKeyRefusal('cells')).toBe('values by key are joined on the table\'s declared key, and table "cells" declares none — declare data.cells.key');
    const gone = keyedColumnAnalysis({ name: 'score', table: 'cells', key: 'id', values: [['a', 1]] });
    expect(gone.def.judgeTable!('cells', [{ name: 'code', type: 'string' }])).toEqual(['values by key are joined on "id", the key table "cells" declares, and the table does not have it — it has code']);
    expect(gone.def.judgeTable!('cells', [{ name: 'id', type: 'string' }])).toEqual([]);
  });

  it('a replay that never judged still refuses a table with no key, rather than joining nothing', async () => {
    await expect(keyedColumnAnalysis({ name: 'score', table: 'cells', values: [['a', 1]] }).run(rows)).rejects.toThrow(noKeyRefusal('cells'));
  });

  it('a module built by hand meets the same judge as a record', () => {
    expect(() => keyedColumnAnalysis({ name: 'score', key: 'id', values: [['a', 1], ['a', 2]] })).toThrow('keyed column "score": values [1] repeats the key "a" — one key has one value');
  });
});

describe('the cost is linear in the rows', () => {
  /** A join over `n` rows with a value for every row, built once. */
  function workOf(n: number): () => void {
    const keys = Array.from({ length: n }, (_, at) => `k${String(at)}`);
    const values: KeyedPair[] = keys.map((key, at) => [key, at]);
    return () => joinByKey(keys, values);
  }
  const timed = (work: () => void): number => {
    const start = performance.now();
    work();
    return performance.now() - start;
  };

  it('eight times the rows costs far less than sixty-four times the time (a square would)', () => {
    const small = workOf(20_000);
    const large = workOf(160_000);
    small(); // warm the JIT before measuring
    // INTERLEAVED, and the fastest of each: a loaded machine slows both sizes alike, and the
    // run it disturbed least is the one that says what the join costs
    let fastSmall = Infinity;
    let fastLarge = Infinity;
    for (let run = 0; run < 11; run += 1) {
      fastSmall = Math.min(fastSmall, timed(small));
      fastLarge = Math.min(fastLarge, timed(large));
    }
    // linear is about 8×; the keyed `case` this replaces is n² (64× here). 40× leaves room for a loaded machine.
    expect(fastLarge / Math.max(fastSmall, 0.05)).toBeLessThan(40);
  });
});
