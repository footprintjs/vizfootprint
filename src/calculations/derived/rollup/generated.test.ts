/**
 * THE ROLLUP AGAINST A SLOW, PLAIN SECOND WAY: for every row of mine, walk
 * every row over there and keep the ones whose cell IS my key. Random tables
 * from a fixed seed: each kind of key, blanks on both sides, keys nobody holds,
 * one relation or a choice of two, every reducer, with and without a filter.
 */
import { describe, expect, it } from 'vitest';
import type { DataRow } from '../../index.js';
import type { Row } from '../../../data/index.js';
import { makeRng } from '../../../fdr/index.js';
import type { Expr, Measure } from '../../../derive/types.js';
import { aggregateAnalysis } from '../aggregate.js';
import { rollupAnalysis } from './index.js';

const REDUCERS = ['count', 'countDistinct', 'sum', 'mean', 'min', 'max'] as const;
type Reducer = (typeof REDUCERS)[number];

/** The keys of each kind: `held` are mine to draw from, `others` no row of mine ever holds. */
const KINDS = {
  number: { held: [0, 1, 2, -3, 4.5, 60], others: [7, 8] },
  text: { held: ['a', 'b', '', 'constructor', '1', 'e e'], others: ['x', '__proto__'] },
  boolean: { held: [true, false], others: [] },
  date: { held: ['2024-01-01', '2024-01-02', '2024-02-01'].map((day) => () => new Date(day)), others: [() => new Date('2025-01-01')] },
} as const;

/** What one reducer comes to over plain cells, written out by hand. */
function byHand(op: Reducer, cells: readonly unknown[]): unknown {
  const present = cells.filter((cell) => cell !== null && cell !== undefined);
  if (op === 'count') return present.length;
  if (op === 'countDistinct') return new Set(present).size;
  const numbers = present as number[];
  if (numbers.length === 0) return null;
  const total = numbers.reduce((sum, n) => sum + n, 0);
  if (op === 'sum') return total;
  if (op === 'mean') return total / numbers.length;
  return op === 'min' ? Math.min(...numbers) : Math.max(...numbers);
}

const same = (a: unknown, b: unknown): boolean => (a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b);
const blank = (cell: unknown): boolean => cell === null || cell === undefined;

function world(seed: number, kind: keyof typeof KINDS) {
  const rng = makeRng(seed);
  const pick = <T,>(from: readonly T[]): T => from[Math.floor(rng.next() * from.length)]!;
  const made = (key: unknown): unknown => (typeof key === 'function' ? (key as () => unknown)() : key);
  const { held, others } = KINDS[kind];
  const mine: Record<string, unknown>[] = [];
  for (const key of held) if (rng.next() < 0.75) mine.splice(Math.floor(rng.next() * (mine.length + 1)), 0, { id: made(key) });
  for (let n = Math.floor(rng.next() * 3); n > 0; n -= 1) mine.splice(Math.floor(rng.next() * (mine.length + 1)), 0, rng.next() < 0.5 ? { id: null } : {});
  const end = (): unknown => (rng.next() < 0.2 ? pick([null, undefined]) : made(pick([...held, ...others])));
  const theirs: Row[] = Array.from({ length: Math.floor(rng.next() * 40) }, () => ({
    one: end(),
    two: end(),
    size: rng.next() < 0.2 ? null : Math.floor(rng.next() * 9) - 4,
    open: rng.next() < 0.15 ? null : rng.next() < 0.6,
  }));
  return { mine: mine as unknown as DataRow[], theirs };
}

describe.each(Object.keys(KINDS) as (keyof typeof KINDS)[])('a rollup on %s keys', (kind) => {
  it.each([
    { by: undefined, filtered: false },
    { by: 'two', filtered: false },
    { by: 'one', filtered: true },
  ])('is what walking every pair comes to (by $by, filtered: $filtered)', async ({ by, filtered }) => {
    const column = by ?? 'one';
    const joins = (by === undefined ? ['one'] : ['one', 'two']).map((from) => ({ column: from, key: 'id' }));
    const measures = REDUCERS.map((op): Measure => ({ as: op, expr: { op, args: [{ col: 'size' }] } }));
    const mod = rollupAnalysis({ table: 'mine', from: 'theirs', measures, joins, ...(by === undefined ? {} : { by }), ...(filtered ? { where: { col: 'open' } as Expr } : {}) });
    let tiedAtAll = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const { mine, theirs } = world(seed, kind);
      const run = await mod.run(mine, { related: { theirs } });
      if (!run.result.ok) throw new Error(run.result.reason);
      const state = run.snapshot!.sharedState as Record<string, unknown>;
      const counting = theirs.filter((row) => !filtered || row['open'] === true);
      const pairs = mine.map((row) => counting.filter((other) => !blank(other[column]) && same(other[column], (row as Row)['id'])));
      for (const op of REDUCERS) expect(state[op], `seed ${String(seed)}, ${op}`).toEqual(pairs.map((rows) => byHand(op, rows.map((row) => row['size']))));
      const counted = pairs.reduce((sum, rows) => sum + rows.length, 0);
      expect(run.result.output.tied).toEqual({ total: counting.length, counted, skipped: counting.length - counted });
      tiedAtAll += counted;
    }
    expect(tiedAtAll).toBeGreaterThan(200);
  });
});

it('says what an aggregate by the pointing column says, on every row the aggregate has a group for', async () => {
  const measures = REDUCERS.map((op): Measure => ({ as: op, expr: { op, args: [{ col: 'size' }] } }));
  const rolled = rollupAnalysis({ table: 'mine', from: 'theirs', measures, joins: [{ column: 'one', key: 'id' }] });
  const grouped = aggregateAnalysis({ name: 'groups', table: 'theirs', ops: 1, groupBy: ['one'], measures });
  let compared = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const { mine, theirs } = world(seed, 'text');
    const [roll, group] = [await rolled.run(mine, { related: { theirs } }), await grouped.run(theirs as unknown as DataRow[])];
    if (!group.result.ok) throw new Error(group.result.reason);
    const state = roll.snapshot!.sharedState as Record<string, unknown[]>;
    for (const row of group.result.output.rows as readonly Row[]) {
      const at = mine.findIndex((own) => (own as Row)['id'] === row['one']);
      if (at < 0) continue;
      expect(REDUCERS.map((op) => state[op]![at])).toEqual(REDUCERS.map((op) => row[op]));
      compared += 1;
    }
  }
  expect(compared).toBeGreaterThan(100);
});
