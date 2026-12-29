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
import type { ColumnsOutput } from '../analysis/index.js';
import { allCalculations, defineAnalysis, type DataRow } from '../calculations/index.js';
import { flowChart } from 'footprintjs';
import { makeRng } from '../fdr/rng.js';
import { analysisActOf } from './namespaces.js';
import { noSqlConnection } from './dashboard.fixture.js';
import type { InteractionSession } from './index.js';
import { refusalNow } from './refusalNow.js';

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
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
    // computed over fields: p3 → 9/1, p1 → 8/2, p2 → 7/3 — and plots holds p1, p2, p3 in that order
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', 4], ['p2', 7 / 3], ['p3', 9]]);
    expect(made.materialized).toEqual(['ratio']);
    expect(made.gap).toBeUndefined();
    expect(made.placement).toEqual({ computedOver: 'fields', landsOn: 'plots', keys: { computedOver: 'id', landsOn: 'id' }, rows: 3, placed: 3, missing: 0, unplaced: 0 });
  });

  it('the record says which table the values were computed over, and which they landed on', async () => {
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
    expect(made.commit?.value).toEqual({ id: 'ratio', table: 'fields', landsOn: 'plots', missing: 0, unplaced: 0, def: { builtin: 'formula', expression: 'yield / area', name: 'ratio', table: 'plots', id: 'ratio' } });
    expect(analysisActOf(made.commit?.value)).toMatchObject({ table: 'fields', landsOn: 'plots', missing: 0, unplaced: 0 });
  });

  it('the act reader keeps `landsOn` only when it names a table, and its counts only beside it and only as whole numbers', () => {
    expect(analysisActOf({ id: 'ratio', table: 'fields', landsOn: 'plots', missing: 0, unplaced: 2 })).toEqual({ id: 'ratio', table: 'fields', landsOn: 'plots', missing: 0, unplaced: 2 });
    for (const landsOn of ['', 3, null, ['plots']]) expect(analysisActOf({ id: 'ratio', table: 'fields', landsOn, missing: 1, unplaced: 1 })).toEqual({ id: 'ratio', table: 'fields' });
    for (const count of [-1, 1.5, '1', null, Number.NaN]) expect(analysisActOf({ id: 'ratio', table: 'fields', landsOn: 'plots', missing: count, unplaced: count })).toEqual({ id: 'ratio', table: 'fields', landsOn: 'plots' });
  });

  it('the act reader keeps `declares` only where it is `false`', () => {
    expect(analysisActOf({ id: 'ratio', table: 'fields', declares: false })).toEqual({ id: 'ratio', table: 'fields', declares: false });
    for (const declares of [true, null, 0, 'false']) expect(analysisActOf({ id: 'ratio', table: 'fields', declares })).toEqual({ id: 'ratio', table: 'fields' });
  });

  it('a target row no computed row names gets no value, said as missing; a computed row the target lacks is not written, and is counted', async () => {
    // fields holds p1, p2, p9: p3 on plots is computed by nobody, and p9 has nowhere to go
    const fields: DataRow[] = [
      { id: 'p9', area: 1, yield: 1 },
      { id: 'p2', area: 2, yield: 8 },
      { id: 'p1', area: 4, yield: 4 },
    ];
    const s = buildDashboard(defOf({ fields }), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', 1], ['p2', 4], ['p3', null]]);
    expect(made.placement).toMatchObject({ rows: 3, placed: 2, missing: 1, unplaced: 1 });
    // …and the record carries the counts beside the table, so a reader of the log sees them
    expect(made.commit?.value).toMatchObject({ table: 'fields', landsOn: 'plots', missing: 1, unplaced: 1 });
  });

  it('a subset: the run read fewer rows than the target holds', async () => {
    const s = buildDashboard(defOf({ fields: [{ id: 'p2', area: 2, yield: 6 }] }), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', null], ['p2', 3], ['p3', null]]);
    expect(made.placement).toMatchObject({ rows: 3, placed: 1, missing: 2, unplaced: 0 });
  });

  it('a superset: the run read more rows than the target holds', async () => {
    const fields: DataRow[] = [...FIELDS, { id: 'p4', area: 1, yield: 100 }, { id: 'p5', area: 1, yield: 200 }];
    const s = buildDashboard(defOf({ fields }), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', 4], ['p2', 7 / 3], ['p3', 9]]);
    expect(made.placement).toMatchObject({ rows: 3, placed: 3, missing: 0, unplaced: 2 });
  });

  it('a replay places the values the way the act did', async () => {
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    await s.declareAnalysis('ratio', { table: 'fields', cause });
    const fresh = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    expect(await fresh.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true, reran: 1, filed: 0 });
    expect(await column(fresh, 'plots', 'ratio')).toEqual([['p1', 4], ['p2', 7 / 3], ['p3', 9]]);
  });

  it('an agent\'s act over the default table lands under the same law (the agent rule still decides which tables it may read)', async () => {
    const s = buildDashboard(defOf({ defaultTable: 'fields' }), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('ratio', { as: 'agent' });
    expect(made.commit).toBeDefined();
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', 4], ['p2', 7 / 3], ['p3', 9]]);
    // a table the record does not fix, and that is not the default, is still refused by the agent rule — before any of this
    const other = buildDashboard(defOf({ defaultTable: 'plots' }), { analyses: allCalculations }).createSession();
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
    const s = buildDashboard(defOf(tables), { analyses: allCalculations }).createSession();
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
      const s = buildDashboard(defOf(tables), { analyses: allCalculations }).createSession();
      const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
      expect(made.commit).toBeUndefined();
      expect(made.gap?.detail).toContain(`table "${side}" holds the key "p1" (column "id") on 2 rows; a key that names two rows names neither`);
      expect(made.gap?.detail).toContain(`Make "id" unique on "${side}"`);
    }
  });

  it('rows of the table it lands on that cannot be read are an unavailable act, and nothing lands', async () => {
    const s = buildDashboard(defOf({ plotsEngine: 'wasm' }), { analyses: allCalculations, ...noSqlConnection }).createSession();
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
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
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
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
    const fresh = buildDashboard(defOf(tables), { analyses: allCalculations, ...noSqlConnection }).createSession();
    await fresh.replay(JSON.stringify(s.log.records));
    const gap = fresh.gaps().find((g) => g.op === 'replay');
    expect(gap).toMatchObject({ code: 'guard-failed', target: 'ratio' });
    expect(gap?.detail).toContain(`commit ${made.commit!.id} ran analysis "ratio", but its values could not be placed again:`);
    expect(gap?.detail).toContain(words);
  });
});

describe('run over the table it was declared on — nothing changes', () => {
  it('lands in row order, with no placement and the act\'s bytes as they always were', async () => {
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('ratio', { table: 'plots', cause });
    expect(made.placement).toBeUndefined();
    expect(made.commit?.value).toEqual({ id: 'ratio', table: 'plots', def: { builtin: 'formula', expression: 'yield / area', name: 'ratio', table: 'plots', id: 'ratio' } });
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', 2], ['p2', 10], ['p3', 1]]);
  });

  it('a table with no key needs none when the run reads the table it lands on', async () => {
    const s = buildDashboard(defOf({ plotsKey: null }), { analyses: allCalculations }).createSession();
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
      const s = buildDashboard(defOf({ plots, fields }), { analyses: allCalculations }).createSession();
      const made = await s.declareAnalysis('ratio', { table: 'fields', cause });
      const landed = await column(s, 'plots', 'ratio');
      expect(landed.map(([id]) => id), `seed ${String(seed)}`).toEqual(plotIds);
      for (const [id, value] of landed) expect(value, `seed ${String(seed)}, row ${String(id)}`).toBe(expected.get(id) ?? null);
      const placed = landed.filter(([id]) => expected.has(id)).length;
      expect(made.placement, `seed ${String(seed)}`).toMatchObject({ rows: plots.length, placed, missing: plots.length - placed, unplaced: fields.length - placed });
    }
  });
});

describe('rows a caller HANDS the act are placed by identity too', () => {
  /** A copy of rows, so nothing handed is the provider's own object. */
  const copies = (rows: readonly DataRow[]): DataRow[] => rows.map((r) => ({ ...r }));

  it('on a keyed table, another table\'s rows are joined by key — never written by position', async () => {
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('ratio', { input: copies(FIELDS), table: 'plots', cause });
    // computed on the handed rows: p3 → 9, p1 → 4, p2 → 7/3; p1 used to get p3's value
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', 4], ['p2', 7 / 3], ['p3', 9]]);
    // computed over rows HANDED in, not read from a table: the placement names no table they were read from
    expect(made.placement).toEqual({ handed: true, landsOn: 'plots', keys: { computedOver: 'id', landsOn: 'id' }, rows: 3, placed: 3, missing: 0, unplaced: 0 });
    // the same table: the record says no table beside it, and that these rows are not the ones it holds
    expect(made.commit?.value).toEqual({ id: 'ratio', table: 'plots', rows: 'given', def: { builtin: 'formula', expression: 'yield / area', name: 'ratio', table: 'plots', id: 'ratio' } });
  });

  it('rows handed in for another table are said as handed too', async () => {
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('ratio', { input: copies(FIELDS), table: 'fields', cause });
    expect(made.placement).toMatchObject({ handed: true, landsOn: 'plots' });
    expect(made.placement).not.toHaveProperty('computedOver');
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', 4], ['p2', 7 / 3], ['p3', 9]]);
  });

  it('a key that names two of the handed rows is said of the handed rows, never of a table', async () => {
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('ratio', { input: [...copies(FIELDS), { id: 'p1', area: 1, yield: 1 }], cause });
    expect(made.commit).toBeUndefined();
    expect(made.gap?.detail).toBe(
      'analysis "ratio" was handed 4 rows for table "plots" and lands its columns on table "plots", so each value can be placed only on the row it was computed from, by that row\'s key — and the rows handed to it hold the key "p1" (column "id") on 2 rows; a key that names two rows names neither, so nothing was written and nothing landed. Make "id" unique in the rows handed in, or hand no rows so it reads table "plots" itself.',
    );
  });

  it('rows handed in for a table with no key, landing on another, are refused as handed', async () => {
    const s = buildDashboard(defOf({ fieldsKey: null }), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('ratio', { input: copies(FIELDS.slice(0, 1)), table: 'fields', cause });
    expect(made.commit).toBeUndefined();
    expect(made.gap?.detail).toContain('analysis "ratio" was handed 1 row for table "fields" and lands its columns on table "plots"');
    expect(made.gap?.detail).toContain('table "fields" declares no key');
  });

  it('…and a session that only judges says it in the same words, and has nothing to say where both tables have a key', async () => {
    const [judged, called, keyed] = [defOf({ fieldsKey: null }), defOf({ fieldsKey: null }), defOf()].map((def) => buildDashboard(def, { analyses: allCalculations }).createSession()) as [Session, Session, Session];
    const act = { input: copies(FIELDS), table: 'fields', cause };
    const asks = async (on: InteractionSession) => { const { gap } = await on.declareAnalysis('ratio', act); return gap === undefined ? {} : { ok: false, gap }; };
    const refusal = await refusalNow(judged, asks) as Awaited<ReturnType<Session['declareAnalysis']>> | undefined;
    expect(refusal?.gap?.detail).toBe((await called.declareAnalysis('ratio', act)).gap!.detail);
    expect([await refusalNow(keyed, asks), keyed.gaps(), keyed.log.records]).toEqual([undefined, [], []]);
  });

  it('on a keyed table, its own rows shuffled land each value on its own row', async () => {
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    await s.declareAnalysis('ratio', { input: copies([PLOTS[2]!, PLOTS[0]!, PLOTS[1]!]), cause });
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', 2], ['p2', 10], ['p3', 1]]);
  });

  it('on a keyed table, its own rows in its order land byte-identically to a run that was handed nothing', async () => {
    const handed = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    const plain = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    const a = await handed.declareAnalysis('ratio', { input: copies(PLOTS), cause });
    const b = await plain.declareAnalysis('ratio', { cause });
    expect(JSON.stringify(a.commit)).toBe(JSON.stringify(b.commit));
    expect(await column(handed, 'plots', 'ratio')).toEqual(await column(plain, 'plots', 'ratio'));
    expect(a.placement).toMatchObject({ placed: 3, missing: 0, unplaced: 0 });
  });

  it('on a keyless table, its own rows in its order land as they always did', async () => {
    const s = buildDashboard(defOf({ plotsKey: null }), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('ratio', { input: copies(PLOTS), cause });
    expect(made.materialized).toEqual(['ratio']);
    expect(made.placement).toBeUndefined();
    expect(await column(s, 'plots', 'ratio')).toEqual([['p1', 2], ['p2', 10], ['p3', 1]]);
  });

  it.each([
    ['another table\'s rows', () => copies(FIELDS), 3],
    ['its own rows shuffled', () => copies([PLOTS[1]!, PLOTS[0]!, PLOTS[2]!]), 3],
    ['fewer rows than it holds', () => copies(PLOTS.slice(0, 2)), 2],
    ['its own rows with a cell changed', () => [...copies(PLOTS.slice(0, 2)), { ...PLOTS[2]!, area: 6 }], 3],
    ['its own rows with a cell added', () => [...copies(PLOTS.slice(0, 2)), { ...PLOTS[2]!, note: 'x' }], 3],
  ] as const)('on a keyless table, %s are refused in words before anything lands', async (_, rows, count) => {
    const s = buildDashboard(defOf({ plotsKey: null }), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('ratio', { input: rows(), cause });
    expect(made.commit).toBeUndefined();
    expect(s.log.records).toHaveLength(0);
    expect(made.gap).toMatchObject({ code: 'guard-failed', op: 'declareAnalysis', target: 'ratio' });
    expect(made.gap?.detail).toBe(
      `analysis "ratio" was handed ${String(count)} rows to run over and lands its columns on table "plots", so each value can be placed only on the row it was computed from — and table "plots" declares no key, and the rows handed over are not its own rows in its order, so nothing was written by position and nothing landed. Declare data.plots.key, or hand it the table's own rows in their order.`,
    );
  });

  it('rows of the table it lands on that cannot be read leave handed rows unplaced, and nothing lands', async () => {
    // a module that judges nothing, so the first read of `plots` is the one that places the handed rows
    const tag = defineAnalysis<readonly DataRow[], ColumnsOutput>({
      id: 'tag',
      kind: 'transform',
      produces: 'columns',
      inputs: [],
      build: () => flowChart<Record<string, unknown>>('tag', (scope) => scope.$setValue('tag', [1, 2, 3]), 'tag').build(),
      toRunInput: () => ({}),
      readOutput: () => ({ ok: true, output: { as: 'columns', table: 'plots', columns: { tag: { type: 'int' } } } }),
    });
    const s = buildDashboard(defOf({ plotsEngine: 'wasm' }), { analyses: allCalculations, ...noSqlConnection }).createSession();
    const made = await s.declareAnalysis('tag', { def: tag, input: copies(PLOTS), cause });
    expect(made.commit).toBeUndefined();
    expect(made.result).toMatchObject({ ok: false, reason: 'unavailable' });
    expect(made.gap?.detail).toContain('analysis "tag" lands its columns on table "plots", whose rows could not be read to place them');
  });
});

describe('a replay checks the record\'s placement, and says what it cannot match', () => {
  type LogRecord = Session['log']['records'][number];
  /** The log of a session that ran `ratio` once, with its analysis commit's value replaced. */
  async function logWith(table: 'plots' | 'fields', value: (v: Record<string, unknown>) => Record<string, unknown>): Promise<LogRecord[]> {
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    await s.declareAnalysis('ratio', { table, cause });
    return s.log.records.map((r) => (r.viewId === 'analysis:ratio' ? { ...r, value: value(r.value as Record<string, unknown>) } : r));
  }
  const without = (v: Record<string, unknown>, ...names: string[]) => Object.fromEntries(Object.entries(v).filter(([k]) => !names.includes(k)));

  it('a record that agrees replays with nothing filed, and with the same counts', async () => {
    const fields: DataRow[] = [{ id: 'p9', area: 1, yield: 1 }, { id: 'p2', area: 2, yield: 8 }, { id: 'p1', area: 4, yield: 4 }];
    const s = buildDashboard(defOf({ fields }), { analyses: allCalculations }).createSession();
    await s.declareAnalysis('ratio', { table: 'fields', cause });
    const fresh = buildDashboard(defOf({ fields }), { analyses: allCalculations }).createSession();
    expect(await fresh.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true, reran: 1, filed: 0, placements: { rewritten: [] } });
    expect(await column(fresh, 'plots', 'ratio')).toEqual([['p1', 1], ['p2', 4], ['p3', null]]);
  });

  it('a `landsOn` naming the very table the act read is a record no act writes: a gap that says so, and nothing written', async () => {
    const log = await logWith('plots', (v) => ({ ...v, landsOn: 'plots', missing: 0, unplaced: 0 }));
    const fresh = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    expect(await fresh.replay(JSON.stringify(log))).toMatchObject({ ok: true, filed: 1, placements: { rewritten: [] } });
    expect(fresh.gaps().find((g) => g.op === 'replay')?.detail).toBe(
      `commit ${log.at(-1)!.id} ran analysis "ratio" over table "plots", and its record says its values landed on "plots", the table it read — no act records \`landsOn\` for the table it read, so this record was not written by this library as it stands, and nothing was written for this act`,
    );
    await expect(column(fresh, 'plots', 'ratio')).rejects.toThrow('no column "ratio"');
  });

  it('a `landsOn` on an act that landed on the table it read: a gap, and nothing written', async () => {
    const log = await logWith('plots', (v) => ({ ...v, landsOn: 'fields', missing: 0, unplaced: 0 }));
    const fresh = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    expect(await fresh.replay(JSON.stringify(log))).toMatchObject({ ok: true, filed: 1 });
    const gap = fresh.gaps().find((g) => g.op === 'replay');
    expect(gap).toMatchObject({ code: 'guard-failed', target: 'ratio' });
    expect(gap?.detail).toBe(`commit ${log.at(-1)!.id} ran analysis "ratio" over table "plots", and its record says its values landed on table "fields"; re-running it lands them on the table it read, "plots" — the record and the replay disagree, so nothing was written for this act`);
    await expect(column(fresh, 'plots', 'ratio')).rejects.toThrow('no column "ratio"');
  });

  it('a `landsOn` naming another table than the one the replay lands on: a gap, and nothing written', async () => {
    const log = await logWith('fields', (v) => ({ ...v, landsOn: 'elsewhere' }));
    const fresh = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    expect(await fresh.replay(JSON.stringify(log))).toMatchObject({ ok: true, filed: 1 });
    expect(fresh.gaps().find((g) => g.op === 'replay')?.detail).toContain('its record says its values landed on table "elsewhere"; re-running it lands them on table "plots" — the record and the replay disagree');
    await expect(column(fresh, 'plots', 'ratio')).rejects.toThrow('no column "ratio"');
  });

  it('a log saved before records named the table (no `landsOn`, run over another table) is placed by key now, and says so', async () => {
    // the shape the act's commit had on the build before this one: `{ id, table, def }`, nothing else
    const log = await logWith('fields', (v) => without(v, 'landsOn', 'missing', 'unplaced'));
    expect(log.at(-1)!.value).toEqual({ id: 'ratio', table: 'fields', def: { builtin: 'formula', expression: 'yield / area', name: 'ratio', table: 'plots', id: 'ratio' } });
    const fresh = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    // the values LANDED, so this is no gap (a gap is a refusal): it is reported beside the answer
    const res = await fresh.replay(JSON.stringify(log));
    expect(res).toMatchObject({ ok: true, reran: 1, filed: 0 });
    expect(fresh.gaps()).toEqual([]);
    expect(res.ok && res.placements.rewritten).toEqual([
      {
        commitId: log.at(-1)!.id,
        analysisId: 'ratio',
        reason: 'recorded-by-position',
        placement: { computedOver: 'fields', landsOn: 'plots', keys: { computedOver: 'id', landsOn: 'id' }, rows: 3, placed: 3, missing: 0, unplaced: 0 },
        words: `commit ${log.at(-1)!.id} ran analysis "ratio" over table "fields" and wrote its values onto table "plots" by row position when it was recorded (its record names no table they landed on); they are placed by row key now, so they may differ from the recorded run — 0 rows got no value and 0 computed values were not written`,
      },
    ]);
    expect(await column(fresh, 'plots', 'ratio')).toEqual([['p1', 4], ['p2', 7 / 3], ['p3', 9]]);
  });

  it('counts that moved since the act are said, and the values still land', async () => {
    const log = await logWith('fields', (v) => ({ ...v, missing: 1, unplaced: 2 }));
    const fresh = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    const res = await fresh.replay(JSON.stringify(log));
    expect(res).toMatchObject({ ok: true, reran: 1, filed: 0 });
    expect(fresh.gaps()).toEqual([]);
    expect(res.ok && res.placements.rewritten).toEqual([
      {
        commitId: log.at(-1)!.id,
        analysisId: 'ratio',
        reason: 'counts-differ',
        recorded: { missing: 1, unplaced: 2 },
        placement: { computedOver: 'fields', landsOn: 'plots', keys: { computedOver: 'id', landsOn: 'id' }, rows: 3, placed: 3, missing: 0, unplaced: 0 },
        words: `commit ${log.at(-1)!.id} ran analysis "ratio" over table "fields" and its record says that on table "plots" 1 row got no value and 2 computed values were not written; re-running it, 0 rows got no value and 0 computed values were not written — the rows it was placed on are not the ones it met`,
      },
    ]);
    expect(await column(fresh, 'plots', 'ratio')).toEqual([['p1', 4], ['p2', 7 / 3], ['p3', 9]]);
  });

  it.each([
    ['a log saved before records named the table', (v: Record<string, unknown>) => without(v, 'landsOn', 'missing', 'unplaced')],
    ['counts that moved since the act', (v: Record<string, unknown>) => ({ ...v, missing: 1, unplaced: 2 })],
  ] as const)('%s, whose write is refused, is a gap only — never on `rewritten`, since nothing landed', async (_, value) => {
    const log = await logWith('fields', value);
    // the replaying dashboard declares a source column called `ratio`: the write is refused by the landing door
    const fresh = buildDashboard(defOf({ plots: PLOTS.map((r) => ({ ...r, ratio: 0 })) }), { analyses: allCalculations }).createSession();
    const res = await fresh.replay(JSON.stringify(log));
    expect(res).toMatchObject({ ok: true, filed: 1, placements: { rewritten: [] } });
    expect(fresh.gaps()).toEqual([expect.objectContaining({ code: 'guard-failed', op: 'replay', target: 'ratio' })]);
    expect(await column(fresh, 'plots', 'ratio')).toEqual([['p1', 0], ['p2', 0], ['p3', 0]]);
  });

  it('a `landsOn` with no counts beside it has nothing to compare, and replays quietly', async () => {
    const log = await logWith('fields', (v) => without(v, 'missing', 'unplaced'));
    const fresh = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    expect(await fresh.replay(JSON.stringify(log))).toMatchObject({ ok: true, reran: 1, filed: 0, placements: { rewritten: [] } });
  });
});

describe('an act over the table it lands on is not moved by a single tick', () => {
  it('commits and settles at the microtask it did before per-row values were placed by identity', async () => {
    // measured on the base build (2b773a1) with this exact fixture: committed at tick 21, settled at tick 31
    for (const plotsKey of [undefined, null] as const) {
      const s = buildDashboard(defOf({ plotsKey }), { analyses: allCalculations }).createSession();
      let settled = false;
      let committedAt = -1;
      let tick = 0;
      void s.declareAnalysis('ratio', { cause }).then(() => {
        settled = true;
      });
      while (!settled) {
        await Promise.resolve();
        tick += 1;
        if (committedAt < 0 && s.log.records.length > 0) committedAt = tick;
      }
      expect({ committedAt, settledAt: tick }).toEqual({ committedAt: 21, settledAt: 31 });
    }
  });
});
