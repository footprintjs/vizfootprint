/** AN EMPTY CELL IS NOT A ZERO: a row that has no number in it changes no line, no correlation, no bin and no mean. */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../../def/index.js';
import { clusteringAnalysis, correlationAnalysis, groupByAnalysis, regressionAnalysis, allCalculations, type DataRow } from '../index.js';
import { binsOf, numberPairs } from './present.js';

/** A small seeded chance, so that a failure can be run again. */
function chance(seed: number): () => number {
  let at = seed;
  return () => { at = (at * 1103515245 + 12345) % 2147483648; return at / 2147483648; };
}
const EMPTY = [null, undefined, '', '  ', 'n/a'] as const;
const mix = (random: () => number, whole: readonly DataRow[], empty: () => Record<string, unknown>): { readonly rows: DataRow[]; readonly added: number } => {
  const rows: DataRow[] = [];
  let added = 0;
  for (const row of whole) {
    while (random() < 0.4) { rows.push(empty() as DataRow); added += 1; }
    rows.push(row);
  }
  return { rows, added };
};

describe('rows with an empty cell, put anywhere among the others', () => {
  it.each(Array.from({ length: 25 }, (_, seed) => seed + 1))('leave each answer as it was, seed %i', async (seed) => {
    const random = chance(seed);
    const pick = <T>(of: readonly T[]): T => of[Math.floor(random() * of.length)]!;
    const whole: DataRow[] = Array.from({ length: 12 + Math.floor(random() * 8) }, () => ({ x: Math.floor(random() * 50), y: Math.floor(random() * 50), g: pick(['a', 'b']) }));
    const one = mix(random, whole, () => (random() < 0.5 ? { x: pick(EMPTY), y: 40, g: 'a' } : { x: 40, y: pick(EMPTY), g: 'b' }));
    for (const made of [correlationAnalysis({ x: 'x', y: 'y' }), regressionAnalysis({ x: 'x', y: 'y' })]) {
      const [plain, mixed] = [await made.run(whole), await made.run(one.rows)];
      expect(mixed.result).toEqual(plain.result);
      expect(mixed.hypothesis?.pValue).toBe(plain.hypothesis?.pValue);
      expect([plain, mixed].map((run) => run.snapshot!.sharedState['leftOut'])).toEqual([0, one.added]);
    }
    const bins = await clusteringAnalysis({ column: 'x', k: 3 }).run(whole), binned = await clusteringAnalysis({ column: 'x', k: 3 }).run(one.rows);
    const held = one.rows.flatMap((row, at) => (typeof row['x'] === 'number' ? [at] : []));
    const ids = binned.snapshot!.sharedState['cluster_id'] as (number | null)[];
    expect(ids.filter((_, at) => !held.includes(at)).every((id) => id === null)).toBe(true);
    if (held.length === whole.length) expect(held.map((at) => ids[at])).toEqual(bins.snapshot!.sharedState['cluster_id']);

    const grouped = mix(random, whole, () => (random() < 0.5 ? { g: pick([null, undefined]), y: 40 } : { g: 'a', y: pick(EMPTY) }));
    const means = async (rows: readonly DataRow[]): Promise<unknown> => {
      const { result } = await groupByAnalysis({ by: 'g', measure: 'y' }).run(rows);
      return result.ok ? result.output.rows.filter((row) => row['y_mean'] !== null).map((row) => [row['g'], row['y_mean']]) : result;
    };
    expect(await means(grouped.rows)).toEqual(await means(whole));
  });
});

describe('what is left when little or nothing is there', () => {
  const empties = Array.from({ length: 12 }, () => ({ x: null, y: 1, g: null }) as unknown as DataRow);

  it('no fit, no correlation, no group, and a bin for nobody', async () => {
    const none = { ok: false, reason: 'degenerate-fit', n: 0, fitDegenerate: true };
    expect((await regressionAnalysis({ x: 'x', y: 'y' }).run(empties)).result).toEqual(none);
    expect((await correlationAnalysis({ x: 'x', y: 'y' }).run(empties)).result).toEqual({ ...none, missing: 'fit' });
    expect((await groupByAnalysis({ by: 'g', measure: 'y' }).run(empties)).result).toMatchObject({ ok: true, output: { rows: [] } });
    expect((await clusteringAnalysis({ column: 'x', k: 2 }).run(empties)).snapshot!.sharedState['cluster_id']).toEqual(empties.map(() => null));
  });

  it('the floor of a line counts the rows that are points, and not the others', async () => {
    const points = Array.from({ length: 9 }, (_, at) => ({ x: at, y: at }));
    expect((await regressionAnalysis({ x: 'x', y: 'y' }).run([...points, ...empties])).result).toEqual({ ok: false, reason: 'degenerate-fit', n: 9, fitDegenerate: true });
    expect((await regressionAnalysis({ x: 'x', y: 'y' }).run([...points, ...empties, { x: 9, y: 9 }])).result).toMatchObject({ ok: true });
  });

  it('points that all stand at one x have no line, and the answer says so', async () => {
    const wall = Array.from({ length: 10 }, (_, at) => ({ x: 7, y: at }));
    expect((await regressionAnalysis({ x: 'x', y: 'y' }).run(wall)).result).toEqual({ ok: false, reason: 'degenerate-fit', n: 10, fitDegenerate: true, missing: 'fit' });
  });

  it('a group whose cells are all empty keeps its rows and has no mean', async () => {
    const { result } = await groupByAnalysis({ by: 'g', measure: 'y' }).run([{ g: 'a', y: '' }, { g: 'a', y: 4 }, { g: 'b', y: '' }]);
    expect(result.ok && result.output.rows).toEqual([{ g: 'a', count: 2, y_mean: 4 }, { g: 'b', count: 1, y_mean: null }]);
  });

  it('a true zero stays a number, and so do true, a text of digits and a date', () => {
    const rows = [{ x: 0, y: 0 }, { x: true, y: '12' }, { x: new Date(5), y: -1 }, { x: Number.POSITIVE_INFINITY, y: 1 }];
    expect(numberPairs(rows, 'x', 'y')).toEqual({ xs: [0, 1, 5], ys: [0, 12, -1], leftOut: 1 });
    expect(binsOf([3, Number.NaN, 0, 9], 3)).toEqual([1, null, 0, 2]);
  });
});

it('through a session: the bin of a row without a number is empty, and never the lowest one', async () => {
  const rows = [{ id: 1, price: 40 }, { id: 2, price: null }, { id: 3, price: 10 }, { id: 4 }, { id: 5, price: 90 }];
  const session = buildDashboard({ data: { shoes: { rows, key: 'id' } }, defaultTable: 'shoes', actors: { bar: { actor: 'user' } } }, { analyses: allCalculations }).createSession();
  const landed = await session.declareAnalysis('bins', { def: { builtin: 'clustering', column: 'price', k: 3 }, cause: { requestedBy: 'user', computedBy: 'user' } });
  expect(landed.materialized).toEqual(['cluster_id']);
  const read = await session.viewQuery({ table: 'shoes', columns: ['id', 'cluster_id'] });
  expect(read.ok && read.rows.map((row) => row['cluster_id'])).toEqual([1, null, 0, null, 2]);
});
