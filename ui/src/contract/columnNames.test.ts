/**
 * A CHART'S PREPARED ROWS, WHATEVER A COLUMN IS CALLED.
 *
 * Generated tables whose columns are named like the members every plain object inherits
 * (`__proto__`, `constructor`, `toString` …), random cells, read through a session and prepared
 * the way the marks prepare them: a bar's data, a domain fold's cells, a clause judged against a
 * row in the browser. The oracle holds each row as a `Map`, so no object key is involved in the
 * answer it gives.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, type DashboardDef } from 'vizfootprint/def';
import { silenceOfNothing } from 'vizfootprint/data';
import { barData } from './barMark.js';
import { clausePredicate } from './selection.js';
import { cellsFor } from '../adapter/frame.js';

const NAMES = ['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', '__defineGetter__'] as const;
const COLUMNS = ['id', ...NAMES];

function generator(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
}

/** Rows as Maps: an id, then a whole number or nothing under every hostile name (the first row full, so each column reads as numbers). */
function generate(seed: number): readonly ReadonlyMap<string, string | number | null>[] {
  const next = generator(seed);
  return Array.from({ length: 3 + Math.floor(next() * 20) }, (_, i) => new Map<string, string | number | null>([['id', `r${String(i)}`], ...NAMES.map((name) => [name, i > 0 && next() < 0.25 ? null : Math.floor(next() * 9)] as const)]));
}

const csvOf = (rows: readonly ReadonlyMap<string, unknown>[]): string => [COLUMNS.join(','), ...rows.map((row) => COLUMNS.map((c) => (row.get(c) === null ? '' : String(row.get(c)))).join(','))].join('\n');

async function sessionRows(seed: number) {
  const truth = generate(seed);
  const def = { data: { t: { key: 'id', csv: csvOf(truth) } }, defaultTable: 't', actors: { view: { actor: 'user', label: 'A view' } } } as DashboardDef;
  const answer = await buildDashboard(def).createSession().viewQuery({ table: 't', limit: 1000 });
  if (!answer.ok) throw new Error(answer.rejected);
  return { truth, rows: answer.rows };
}

describe('a mark prepares a hostile column from its own cells', () => {
  it.each([1, 2, 3, 4, 5, 6])('seed %i: a bar per row, the domain cells, and a clause judged in the browser', async (seed) => {
    const { truth, rows } = await sessionRows(seed);
    expect(rows.map((row) => row['id'])).toEqual(truth.map((row) => row.get('id')));
    for (const [at, name] of NAMES.entries()) {
      const counted = NAMES[(at + 1) % NAMES.length]!;
      const bars = barData(rows, { category: name }, { countField: counted, rowIdsField: 'id' });
      expect(bars.map((bar) => bar.cell)).toEqual(truth.map((row) => row.get(name)));
      expect(bars.map((bar) => bar.category)).toEqual(truth.map((row) => String(row.get(name))));
      // a cell that is not a number has no drawable count — the mark's own rule, never the inherited member
      expect(bars.map((bar) => bar.count)).toEqual(truth.map((row) => (typeof row.get(counted) === 'number' ? row.get(counted) : Number.NaN)));

      expect(cellsFor(rows, name, silenceOfNothing())).toEqual(truth.map((row) => row.get(name)));

      const keep = clausePredicate('interval', name, [2, 6]);
      const kept = truth.filter((row) => {
        const v = row.get(name);
        return typeof v === 'number' && v >= 2 && v <= 6;
      });
      expect(rows.filter(keep).length, name).toBe(kept.length);
      const point = clausePredicate('point', name, 3);
      expect(rows.filter(point).length, `${name} = 3`).toBe(truth.filter((row) => row.get(name) === 3).length);
    }
  });

  it('a row that lacks a column named like an inherited member reads it as missing in every preparation', () => {
    const rows = [{ id: 'a' }];
    expect(cellsFor(rows, 'constructor', silenceOfNothing())).toEqual([undefined]);
    expect(barData(rows, { category: 'toString' }, {}).map((bar) => bar.cell)).toEqual([undefined]);
    // a row without the column cannot answer a clause on it, so it is kept, as for any other missing column
    expect(rows.filter(clausePredicate('interval', 'constructor', [0, 9]))).toHaveLength(1);
  });
});

/** A host's class row: the cell `x` is a getter on its prototype (a class-instance projection). */
class ClassRow {
  constructor(readonly id: string) {}
  get x(): number {
    return 1;
  }
}

describe('a clause judged in the browser keeps a row that lacks the column, and reads a column a class row carries on its prototype', () => {
  const plain = (): Record<string, unknown> => ({ id: 'a', x: 1 });
  const bare = (): Record<string, unknown> => Object.assign(Object.create(null) as Record<string, unknown>, { id: 'a', x: 1 });
  const classRow = (): Record<string, unknown> => new ClassRow('a') as unknown as Record<string, unknown>;
  // every row of the review's table: a plain row, a row without a prototype, a class row; each clause keeps all three
  const CASES: ReadonlyArray<readonly [string, () => (row: Record<string, unknown>) => boolean]> = [
    ['point constructor = 5 (a missing column)', () => clausePredicate('point', 'constructor', 5)],
    ['interval toString [0, 9] (a missing column)', () => clausePredicate('interval', 'toString', [0, 9])],
    ['point nothere = 5 (a missing column)', () => clausePredicate('point', 'nothere', 5)],
    ['point x = 1 (a present column)', () => clausePredicate('point', 'x', 1)],
  ];
  it.each(CASES)('%s keeps the plain row, the row without a prototype and the class row', (_, make) => {
    const keep = make();
    expect(keep(plain())).toBe(true);
    expect(keep(bare())).toBe(true);
    expect(keep(classRow())).toBe(true);
  });

  it('a present column still judges: point x = 2 drops all three', () => {
    const keep = clausePredicate('point', 'x', 2);
    expect([plain(), bare(), classRow()].map(keep)).toEqual([false, false, false]);
  });

  it('a row that OWNS a column named constructor is judged on it', () => {
    const keep = clausePredicate('point', 'constructor', 5);
    expect(keep({ id: 'a', constructor: 5 })).toBe(true);
    expect(keep({ id: 'a', constructor: 6 })).toBe(false);
  });

  it('a mark reads the class row\'s getter column', () => {
    expect(cellsFor([classRow()], 'x', silenceOfNothing())).toEqual([1]);
    expect(barData([classRow()], { category: 'x' }, {}).map((bar) => bar.cell)).toEqual([1]);
  });
});
