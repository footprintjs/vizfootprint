/**
 * A COLUMNS ANALYSIS RUN OVER ANOTHER TABLE — its values land by row identity,
 * never by position (`./rowPlacement.ts`, `./README.md`).
 *
 * The fault this pins: a formula declared on one table and run over another
 * wrote row 3 of its answer onto row 3 of the declared table, whatever row that
 * was. Every table below has the same length as the other and different rows,
 * so a positional write is visible in every assertion.
 */

import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import type { DashboardDef } from '../def/index.js';
import type { Cause } from '../cause/index.js';
import type { ColumnsOutput, DataRow } from '../analysis/index.js';
import { defineAnalysis } from '../analysis/index.js';
import { flowChart } from 'footprintjs';
import { makeRng } from '../fdr/rng.js';
import { analysisActOf } from './namespaces.js';
import { noSqlConnection } from './dashboard.fixture.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };

/** The table the formula is declared on. */
const PLOTS: DataRow[] = [
  { id: 'p1', area: 10, yield: 20 },
  { id: 'p2', area: 4, yield: 40 },
  { id: 'p3', area: 5, yield: 5 },
];
/** Another table of the same length: the same ids, in another order, with other numbers. */
const FIELDS: DataRow[] = [
  { id: 'p3', area: 1, yield: 9 },
  { id: 'p1', area: 2, yield: 8 },
  { id: 'p2', area: 3, yield: 7 },
];

interface Tables {
  readonly plots?: readonly DataRow[];
  readonly fields?: readonly DataRow[];
  readonly plotsKey?: string | null;
  readonly fieldsKey?: string | null;
  readonly plotsEngine?: 'wasm';
  readonly defaultTable?: 'plots' | 'fields';
}

function defOf(t: Tables = {}): DashboardDef {
  const keyed = (key: string | null | undefined) => (key === null ? {} : { key: key ?? 'id' });
  return {
    data: {
      plots: { rows: [...(t.plots ?? PLOTS)], ...keyed(t.plotsKey), ...(t.plotsEngine !== undefined ? { engine: t.plotsEngine } : {}) },
      fields: { rows: [...(t.fields ?? FIELDS)], ...keyed(t.fieldsKey) },
    },
    actors: { grid: { actor: 'user', label: 'The grid' } },
    analyses: { ratio: { builtin: 'formula', expression: 'yield / area', name: 'ratio', table: 'plots' } },
    defaultTable: t.defaultTable ?? 'plots',
  };
}

type Session = ReturnType<ReturnType<typeof buildDashboard>['createSession']>;

/** A column of `table` at the cursor, by row id, in the table's own order. */
async function column(s: Session, table: string, name: string): Promise<readonly (readonly [unknown, unknown])[]> {
  const res = await s.viewQuery({ table, columns: ['id', name], limit: 400 });
  if (!res.ok) throw new Error(res.rejected);
  return res.rows.map((r) => [r['id'], r[name]] as const);
}

describe('a formula declared on one table and run over another', () => {
  it('writes each value on the row it was computed from, never on the row at the same position', async () => {
    const s = buildDashboard(defOf()).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
    // computed over fields: p3 → 9/1, p1 → 8/2, p2 → 7/3 — and plots holds p1, p2, p3 in that order
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', 4], ['p2', 7 / 3], ['p3', 9]]);
    expect(made.materialized).toEqual(['ratio']);
    expect(made.gap).toBeUndefined();
    expect(made.placement).toEqual({ computedOver: 'fields', landsOn: 'plots', keys: { computedOver: 'id', landsOn: 'id' }, rows: 3, placed: 3, missing: 0, unplaced: 0 });
  });

  it('the record says which table the values were computed over, and which they landed on', async () => {
    const s = buildDashboard(defOf()).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
    expect(made.commit?.value).toEqual({ id: 'ratio', table: 'fields', landsOn: 'plots', def: { builtin: 'formula', expression: 'yield / area', name: 'ratio', table: 'plots', id: 'ratio' } });
    expect(analysisActOf(made.commit?.value)).toMatchObject({ table: 'fields', landsOn: 'plots' });
  });

  it('the act reader keeps `landsOn` only when it names a table', () => {
    expect(analysisActOf({ id: 'ratio', table: 'fields', landsOn: 'plots' })).toEqual({ id: 'ratio', table: 'fields', landsOn: 'plots' });
    for (const landsOn of ['', 3, null, ['plots']]) expect(analysisActOf({ id: 'ratio', table: 'fields', landsOn })).toEqual({ id: 'ratio', table: 'fields' });
  });

  it('a target row no computed row names gets no value, said as missing; a computed row the target lacks is not written, and is counted', async () => {
    // fields holds p1, p2, p9: p3 on plots is computed by nobody, and p9 has nowhere to go
    const fields: DataRow[] = [
      { id: 'p9', area: 1, yield: 1 },
      { id: 'p2', area: 2, yield: 8 },
      { id: 'p1', area: 4, yield: 4 },
    ];
    const s = buildDashboard(defOf({ fields })).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', 1], ['p2', 4], ['p3', null]]);
    expect(made.placement).toMatchObject({ rows: 3, placed: 2, missing: 1, unplaced: 1 });
  });

  it('a subset: the run read fewer rows than the target holds', async () => {
    const s = buildDashboard(defOf({ fields: [{ id: 'p2', area: 2, yield: 6 }] })).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', null], ['p2', 3], ['p3', null]]);
    expect(made.placement).toMatchObject({ rows: 3, placed: 1, missing: 2, unplaced: 0 });
  });

  it('a superset: the run read more rows than the target holds', async () => {
    const fields: DataRow[] = [...FIELDS, { id: 'p4', area: 1, yield: 100 }, { id: 'p5', area: 1, yield: 200 }];
    const s = buildDashboard(defOf({ fields })).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', 4], ['p2', 7 / 3], ['p3', 9]]);
    expect(made.placement).toMatchObject({ rows: 3, placed: 3, missing: 0, unplaced: 2 });
  });

  it('a replay places the values the way the act did', async () => {
    const s = buildDashboard(defOf()).createSession();
    await s.declareAnalysis('ratio', { table: 'fields', cause });
    const fresh = buildDashboard(defOf()).createSession();
    expect(await fresh.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true, reran: 1, filed: 0 });
    expect(await column(fresh, 'plots', 'ratio')).toEqual([['p1', 4], ['p2', 7 / 3], ['p3', 9]]);
  });

  it('an agent\'s act over the default table lands under the same law (the agent rule still decides which tables it may read)', async () => {
    const s = buildDashboard(defOf({ defaultTable: 'fields' })).createSession();
    const made = await s.declareAnalysis('ratio', { as: 'agent' });
    expect(made.commit).toBeDefined();
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', 4], ['p2', 7 / 3], ['p3', 9]]);
    // a table the record does not fix, and that is not the default, is still refused by the agent rule — before any of this
    const other = buildDashboard(defOf({ defaultTable: 'plots' })).createSession();
    const refused = await other.declareAnalysis('ratio', { as: 'agent', table: 'fields' });
    expect(refused.commit).toBeUndefined();
    expect(refused.placement).toBeUndefined();
  });
});

describe('no key to join by — refused in words, before anything lands', () => {
  it.each([
    ['the table it ran over', { fieldsKey: null }, 'table "fields" declares no key', 'Declare data.fields.key'],
    ['the table it lands on', { plotsKey: null }, 'table "plots" declares no key', 'Declare data.plots.key'],
    ['both', { fieldsKey: null, plotsKey: null }, 'neither "fields" nor "plots" declares a key', 'Declare data.fields.key and data.plots.key'],
  ] as const)('%s', async (_, tables, why, fix) => {
    const s = buildDashboard(defOf(tables)).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
    expect(made.commit).toBeUndefined();
    expect(s.log.records).toHaveLength(0);
    expect(made.materialized).toBeUndefined();
    expect(made.gap).toMatchObject({ code: 'guard-failed', op: 'declareAnalysis', target: 'ratio' });
    const words = made.gap!.detail;
    expect(words).toContain('analysis "ratio" was run over table "fields" and lands its columns on table "plots"');
    expect(words).toContain('placed only on the row it was computed from, by that row\'s key');
    expect(words).toContain(why);
    expect(words).toContain('nothing was written by position and nothing landed');
    expect(words).toContain(fix);
    expect(words).toContain('or run "ratio" over "plots"');
    expect(await column(s, 'plots', 'id')).toEqual([['p1', 'p1'], ['p2', 'p2'], ['p3', 'p3']]);
  });

  it('a key that names two rows names neither, on either side', async () => {
    const twice: DataRow[] = [{ id: 'p1', area: 1, yield: 1 }, { id: 'p1', area: 2, yield: 2 }, { id: 'p3', area: 3, yield: 3 }];
    for (const [tables, side] of [[{ fields: twice }, 'fields'], [{ plots: twice }, 'plots']] as const) {
      const s = buildDashboard(defOf(tables)).createSession();
      const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
      expect(made.commit).toBeUndefined();
      expect(made.gap?.detail).toContain(`table "${side}" holds the key "p1" (column "id") on 2 rows; a key that names two rows names neither`);
      expect(made.gap?.detail).toContain(`Make "id" unique on "${side}"`);
    }
  });

  it('rows of the table it lands on that cannot be read are an unavailable act, and nothing lands', async () => {
    const s = buildDashboard(defOf({ plotsEngine: 'wasm' }), noSqlConnection).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
    expect(made.commit).toBeUndefined();
    expect(made.result).toMatchObject({ ok: false, reason: 'unavailable' });
    expect(made.gap?.detail).toContain('analysis "ratio" lands its columns on table "plots", whose rows could not be read to place them');
  });

  it('an analysis handed rows of a table that is not a table here has no key either', async () => {
    const module = defineAnalysis<readonly DataRow[], ColumnsOutput>({
      id: 'tag',
      kind: 'transform',
      produces: 'columns',
      inputs: [],
      build: () => flowChart<Record<string, unknown>>('tag', (scope) => scope.$setValue('tag', [1, 2, 3]), 'tag').build(),
      toRunInput: () => ({}),
      readOutput: () => ({ ok: true, output: { as: 'columns', table: 'plots', columns: { tag: { type: 'int' } } } }),
    });
    const s = buildDashboard(defOf()).createSession();
    const made = await s.declareAnalysis('tag', { def: module, table: 'elsewhere', input: FIELDS, cause });
    expect(made.commit).toBeUndefined();
    expect(made.gap?.detail).toContain('table "elsewhere" declares no key');
  });
});

describe('a replay that cannot place the values again files a gap and writes nothing', () => {
  it.each([
    ['the replaying dashboard declares no key', { fieldsKey: null }, 'table "fields" declares no key'],
    ['its target rows cannot be read', { plotsEngine: 'wasm' }, 'whose rows could not be read to place them'],
  ] as const)('%s', async (_, tables, words) => {
    const s = buildDashboard(defOf()).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
    const fresh = buildDashboard(defOf(tables), noSqlConnection).createSession();
    await fresh.replay(JSON.stringify(s.log.records));
    const gap = fresh.gaps().find((g) => g.op === 'replay');
    expect(gap).toMatchObject({ code: 'guard-failed', target: 'ratio' });
    expect(gap?.detail).toContain(`commit ${made.commit!.id} ran analysis "ratio", but its values could not be placed again:`);
    expect(gap?.detail).toContain(words);
  });
});

describe('run over the table it was declared on — nothing changes', () => {
  it('lands in row order, with no placement and the act\'s bytes as they always were', async () => {
    const s = buildDashboard(defOf()).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'plots', cause });
    expect(made.placement).toBeUndefined();
    expect(made.commit?.value).toEqual({ id: 'ratio', table: 'plots', def: { builtin: 'formula', expression: 'yield / area', name: 'ratio', table: 'plots', id: 'ratio' } });
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', 2], ['p2', 10], ['p3', 1]]);
  });

  it('a table with no key needs none when the run reads the table it lands on', async () => {
    const s = buildDashboard(defOf({ plotsKey: null })).createSession();
    const made = await s.declareAnalysis('ratio', { cause });
    expect(made.materialized).toEqual(['ratio']);
    expect(made.placement).toBeUndefined();
  });
});

describe('property: every written value sits on the row it was computed from', () => {
  /** A seeded shuffle, so a failing seed replays. */
  function shuffled<T>(items: readonly T[], next: () => number): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  }

  it('over random key orders, subsets and supersets (40 seeds)', async () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const { next } = makeRng(seed);
      const ids = Array.from({ length: 1 + Math.floor(next() * 12) }, (_, i) => `k${String(i)}`);
      // each side keeps a random subset of the ids, in its own random order — never none: an empty table has no columns to judge a formula by
      const some = (): string[] => {
        const kept = ids.filter(() => next() < 0.8);
        return shuffled(kept.length > 0 ? kept : [ids[0]!], next);
      };
      const plotIds = some();
      const fieldIds = some();
      const fields: DataRow[] = fieldIds.map((id) => ({ id, area: 1 + Math.floor(next() * 9), yield: Math.floor(next() * 50) }));
      const plots: DataRow[] = plotIds.map((id) => ({ id, area: 1, yield: 1 }));
      // the oracle: the formula over each field row, by its own id
      const expected = new Map<unknown, number>(fields.map((r) => [r['id'], (r['yield'] as number) / (r['area'] as number)]));
      const s = buildDashboard(defOf({ plots, fields })).createSession();
      const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
      const landed = await column(s, 'plots', 'ratio');
      expect(landed.map(([id]) => id), `seed ${String(seed)}`).toEqual(plotIds);
      for (const [id, value] of landed) expect(value, `seed ${String(seed)}, row ${String(id)}`).toBe(expected.get(id) ?? null);
      const placed = landed.filter(([id]) => expected.has(id)).length;
      expect(made.placement, `seed ${String(seed)}`).toMatchObject({ rows: plots.length, placed, missing: plots.length - placed, unplaced: fields.length - placed });
    }
  });
});
