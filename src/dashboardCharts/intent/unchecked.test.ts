/** An answer names the checks it could not make. The law is tried over every way to leave counts out. */
import { expect, it } from 'vitest';
import type { FitColumn } from '../../encoding/whatFits.js';
import { recommendChart, type ChartRequest } from './recommend.js';

type Counts = Required<Pick<FitColumn, 'rows' | 'nonMissing' | 'cardinality'>>;
type Table = readonly Counts[];
const NAMES = ['first', 'second', 'third'];

/** Every column of this many rows: complete or with one gap, holding one value, two, or all different. */
function columnsOf(rows: number): Counts[] {
  return [rows, rows - 1].flatMap(nonMissing =>
    [...new Set([1, 2, nonMissing].map(n => Math.min(n, nonMissing)))].map(cardinality => ({ rows, nonMissing, cardinality })));
}
const distinct = (column: Counts) => column.cardinality === column.nonMissing;
const measured = (rows: number, keys: readonly Table[]) => keys.flatMap(key => columnsOf(rows).map(value => [...key, value]));

/** The tables each goal can meet. The host's own declarations are true of them: a grain names one row, a map lists its regions. */
const goals: Record<string, { sizes: readonly number[]; types: readonly string[]; more?: Partial<ChartRequest>; tables: (rows: number) => Table[] }> = {
  compare: {
    sizes: [1, 2, 3, 24, 25], types: ['string', 'number'], more: { grain: { keys: ['first'], unit: 'books' } },
    tables: rows => measured(rows, columnsOf(rows).filter(distinct).map(key => [key])),
  },
  trend: {
    sizes: [1, 2, 3, 24], types: ['date', 'number'], more: { grain: { keys: ['first'], unit: 'books' } },
    tables: rows => measured(rows, columnsOf(rows).filter(distinct).map(key => [key])),
  },
  matrix: {
    sizes: [1, 2, 3], types: ['string', 'string', 'number'], more: { grain: { keys: ['first', 'second'], unit: 'books' } },
    tables: rows => measured(rows, columnsOf(rows).flatMap(x => columnsOf(rows).map(y => [x, y]))
      .filter(([x, y]) => x!.cardinality * y!.cardinality >= x!.nonMissing + y!.nonMissing - rows)),
  },
  relationship: { sizes: [1, 2, 3, 24], types: ['number', 'number'], tables: rows => measured(rows, columnsOf(rows).map(x => [x])) },
  distribution: { sizes: [1, 2, 3, 24], types: ['number'], tables: rows => measured(rows, [[]]) },
  geography: {
    // Two rows of two listed regions are complete without a count. The answer still asks for it.
    sizes: [3, 12], types: ['string'],
    more: { region: 'first', geometry: { field: 'first', values: ['North', 'South'], featureKeys: ['North', 'South'] } },
    tables: rows => columnsOf(rows).filter(column => column.cardinality === 2).map(column => [column]),
  },
};

it.each(['compare', 'trend', 'matrix', 'relationship', 'distribution', 'geography'] as const)('%s: silent exactly when no count left out could refuse the chart', intent => {
  const { sizes, types, more, tables } = goals[intent]!;
  const ask = (counts: readonly Partial<Counts>[]) => recommendChart({
    intent, ...more, columns: types.map((type, i) => ({ name: NAMES[i]!, type, ...counts[i] })),
  } as ChartRequest);
  // A table can hold one row more than the counts show.
  const refused = [...new Set(sizes.flatMap(rows => [rows, rows + 1]))].flatMap(tables).filter(table => !ask(table).ok);
  expect(refused.length).toBeGreaterThan(0);
  const wrong = new Set<string>();
  const seen = new Set<string>();
  let silent = 0;
  for (const table of sizes.flatMap(tables)) {
    for (let mask = 0; mask < 8 ** types.length; mask++) {
      const known = table.map(({ rows, nonMissing, cardinality }, i): Partial<Counts> => {
        const shown = mask >> (3 * i);
        return { ...(shown & 1 && { rows }), ...(shown & 2 && { nonMissing }), ...(shown & 4 && { cardinality }) };
      });
      const text = JSON.stringify(known);
      if (seen.has(text)) continue;
      seen.add(text);
      const answer = ask(known);
      if (!answer.ok) continue;
      if (!('unchecked' in answer)) silent++;
      const possible = refused.some(full => full.every((column, i) =>
        (Object.keys(known[i]!) as (keyof Counts)[]).every(key => known[i]![key] === column[key])));
      if (possible !== !!answer.unchecked?.length) wrong.add(`${text} ${answer.unchecked}`);
    }
  }
  expect([...wrong]).toEqual([]);
  expect(silent).toBeGreaterThan(0);
});

it('names the counts to supply, and falls silent once they are there', () => {
  const grain = { keys: ['desk'], unit: 'min' };
  const wait = { name: 'wait', type: 'number', unit: 'min' } as const;
  const uncounted = recommendChart({ intent: 'compare', grain, columns: [{ name: 'desk', type: 'string' }, wait] });
  expect(uncounted).toMatchObject({ ok: true, chartKind: 'bar', unchecked: [
    'Could not check that "desk" has at most 24 categories. Supply its distinct count.',
    'Could not check for missing values. Supply the row and non-missing counts for "desk", "wait".',
  ] });
  const day = { name: 'day', type: 'date' } as const;
  expect(recommendChart({ intent: 'trend', grain: { ...grain, keys: ['day'] }, columns: [day, wait] })).toMatchObject({
    ok: true, unchecked: ['Could not check that "day" has at least two dates. Supply its distinct count.', expect.stringMatching(/missing/)],
  });
  expect(recommendChart({ intent: 'distribution', columns: [wait] })).toMatchObject({
    ok: true, unchecked: ['Could not check for at least two different values. Supply the distinct count for "wait".', expect.stringMatching(/missing/)],
  });
  const counts = { rows: 24, nonMissing: 24, cardinality: 24 };
  const counted = recommendChart({ intent: 'compare', grain, columns: [{ name: 'desk', type: 'string', ...counts }, { ...wait, ...counts }] });
  expect(counted.ok).toBe(true);
  expect(counted).not.toHaveProperty('unchecked');
});

it('asks for no count that is already there or that the others settle', () => {
  const grain = { keys: ['desk'], unit: 'min' };
  const only = (missing: string) => ({ ok: true, unchecked: [`Could not check for missing values. Supply the row and non-missing counts for ${missing}.`] });
  const compare = (desk: object, wait: object) => recommendChart({
    intent: 'compare', grain, columns: [{ name: 'desk', type: 'string', ...desk }, { name: 'wait', type: 'number', ...wait }],
  });
  for (const count of [{ cardinality: 3 }, { nonMissing: 3 }, { rows: 3 }]) expect(compare(count, {})).toMatchObject(only('"desk", "wait"'));
  expect(compare({}, { rows: 3, nonMissing: 3 })).toMatchObject(only('"desk"'));
  expect(recommendChart({ intent: 'distribution', columns: [{ name: 'wait', type: 'number', cardinality: 1 }] })).toMatchObject(only('"wait"'));
});
