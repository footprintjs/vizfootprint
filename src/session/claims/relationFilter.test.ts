/**
 * A COUNT IS SERVED ONLY WHEN IT IS THE CHART'S COUNT. A filter that reaches a
 * table only across a declared relation is applied by a chart on that table
 * (the clause travels, `session.ts` · `travelOf`) and not by the claim
 * reader's count, so there the check is `not-checked` / `relation-filter` and
 * carries no number (`./relationFilter.ts` · `filterTravelsTo`).
 *
 * Three tables: `data` (the fixture's 40 dresses, key `id`), `stock` (12 rows,
 * `ref` → `data.id`, a declared relation) and `shop` (no relation, no column
 * shared with either). Charts: views `scatter`, `bar`, `display` on `data`;
 * layers `bar~sl` and `scatter~s2` on `stock`; layer `scatter~sh` on `shop`.
 *
 * | filter in force at the cited commit                 | claim on `stock`                                   | chart on `stock` |
 * |-----------------------------------------------------|----------------------------------------------------|------------------|
 * | price on `scatter` (a `data` column; travels)       | before: `holds` 12; after: `not-checked`, `relation-filter`, no `recorded` | 8 |
 * | qty on `bar~sl` (the claimed table's own column)     | `holds`, the chart's count                          | the same         |
 * | size on `scatter~sh` (unrelated `shop`, no relation) | `holds` 12, not affected                            | 12               |
 * | seeded walk: price, category, qty, size, clears, seeks — claims on `data` and `stock` at the cursor | whenever `holds` or `differs`, `recorded` = a never-filtered chart's count on that table (`display`, `scatter~s2`) | — |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../../def/index.js';
import type { DashboardDef } from '../../def/index.js';
import { mulberry32 } from '../../fdr/index.js';
import { CATEGORIES, makeDashboardDef } from '../dashboard.fixture.js';
import type { Cause } from '../../cause/index.js';
import type { InteractionSession } from '../index.js';
import type { ClaimCheck } from '../../prose/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user' };
const STOCK = Array.from({ length: 12 }, (_, i) => ({ sku: `k${i}`, qty: i % 4, ref: `d${i * 3}` }));
const SHOP = Array.from({ length: 5 }, (_, i) => ({ shop: `s${i}`, size: i }));

function related(): DashboardDef {
  const base = makeDashboardDef();
  const data = { ...(base.data as Record<string, object>)['data'], key: 'id' };
  return {
    ...base,
    data: { ...base.data, data, stock: { rows: STOCK, key: 'sku' }, shop: { rows: SHOP, key: 'shop' } },
    encodings: [
      {
        viewId: 'scatter', chartKind: 'point', channels: ['x', 'y', 'color'], initial: { x: 'price', y: 'rating' },
        layers: [
          { layerId: 's2', table: 'stock', chartKind: 'bar', channels: ['x'], initial: { x: 'qty' } },
          { layerId: 'sh', table: 'shop', chartKind: 'bar', channels: ['x'], initial: { x: 'size' } },
        ],
      },
      { viewId: 'bar', chartKind: 'bar', channels: ['x', 'color'], initial: { x: 'category' }, layers: [{ layerId: 'sl', table: 'stock', chartKind: 'bar', channels: ['x'], initial: { x: 'qty' } }] },
    ],
    relations: [{ from: { table: 'stock', column: 'ref' }, to: { table: 'data', column: 'id' } }],
  } as unknown as DashboardDef;
}

async function act(s: InteractionSession, action: Parameters<InteractionSession['dispatch']>[0]): Promise<string> {
  const r = await s.dispatch(action);
  if (!r.ok || r.commit === undefined) throw new Error(`act refused: ${JSON.stringify(r)}`);
  return r.commit.id;
}

/** How many rows the chart at `viewId` shows at the cursor: its window's honest count. */
async function chartCount(s: InteractionSession, viewId: string): Promise<number> {
  const w = await s.viewQuery({ viewId });
  if (!w.ok) throw new Error(`window refused: ${w.rejected}`);
  return w.count;
}

/** Claim `value` rows of `table` at `at`, in note `note`; the check the describe reply serves. */
async function claim(s: InteractionSession, at: string, table: string, value: number, note = 'n1'): Promise<ClaimCheck | undefined> {
  const text = `${value} rows`;
  const r = await s.dispatch({ verb: 'describe', viewId: `note:${note}`, slot: 'caption', cause, record: { text, author: { kind: 'human' }, refs: [{ span: [0, String(value).length], commit: at, claim: { measure: 'rows', value, table } }] } });
  if (!r.ok) throw new Error(`describe refused: ${r.rejection.detail}`);
  return r.described?.refs[0]!.check;
}

describe('a filter in force that travels a relation to the claimed table: no count is served', () => {
  it('price on data travels to stock: the chart shows 8 of 12, so the claim is not-checked with relation-filter and no recorded number', async () => {
    const s = buildDashboard(related()).createSession();
    expect(await chartCount(s, 'bar~sl')).toBe(12);
    const priced = await act(s, { verb: 'filter', viewId: 'scatter', field: 'price', range: [50, 100], cause });
    expect(await chartCount(s, 'bar~sl')).toBe(8); // the chart applies the travelled filter…
    expect(s.clausesFor('bar~sl')[0]!.via).toBeDefined(); // …because it travelled the relation
    expect(await claim(s, priced, 'stock', 12)).toEqual({ status: 'not-checked', at: priced, reason: 'relation-filter' });
    expect(await claim(s, priced, 'stock', 8, 'n2')).toEqual({ status: 'not-checked', at: priced, reason: 'relation-filter' });
  });

  it('a filter on the claimed table itself is checked, and the count equals the chart\'s', async () => {
    const s = buildDashboard(related()).createSession();
    const qty = await act(s, { verb: 'filter', viewId: 'bar~sl', field: 'qty', range: [1, 2], cause });
    const shown = await chartCount(s, 'scatter~s2');
    expect(shown).toBe(STOCK.filter((r) => r.qty >= 1 && r.qty <= 2).length);
    expect(await claim(s, qty, 'stock', shown)).toEqual({ status: 'holds', recorded: shown, at: qty });
  });

  it('a filter on an unrelated table, joined to it by no relation, is checked and changes nothing', async () => {
    const s = buildDashboard(related()).createSession();
    const size = await act(s, { verb: 'filter', viewId: 'scatter~sh', field: 'size', range: [0, 1], cause });
    expect(await chartCount(s, 'scatter~s2')).toBe(12);
    expect(await claim(s, size, 'stock', 12)).toEqual({ status: 'holds', recorded: 12, at: size });
  });
});

/** The chart on each table that never filters itself, so every clause that reaches it shapes its rows. */
const WATCHER = { data: 'display', stock: 'scatter~s2' } as const;
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

describe('PROPERTY: a served count is the count a chart on that table shows at that position', () => {
  const seen = { counted: 0, relation: 0 };
  it.each(SEEDS)('seed %i', async (seed) => {
    const rng = mulberry32(seed);
    const pick = (n: number): number => Math.floor(rng() * n);
    const s = buildDashboard(related()).createSession();
    const acts: string[] = [];
    for (let step = 0; step < 6; step++) {
      const move = pick(6);
      if (move === 0 && acts.length > 0) {
        s.seek(acts[pick(acts.length)]!); // the next act branches off here
        continue;
      }
      const clear = pick(3) === 0;
      const action =
        move === 1 ? { verb: 'select', viewId: 'bar', field: 'category', value: clear ? null : CATEGORIES[pick(CATEGORIES.length)]!, cause }
        : move === 2 ? { verb: 'filter', viewId: 'scatter', field: 'price', range: clear ? null : [50 + pick(60), 120 + pick(80)], cause }
        : move === 3 || move === 0 ? { verb: 'filter', viewId: 'bar~sl', field: 'qty', range: clear ? null : [pick(2), 1 + pick(3)], cause }
        : { verb: 'filter', viewId: 'scatter~sh', field: 'size', range: clear ? null : [pick(2), 2 + pick(3)], cause };
      acts.push(await act(s, action as Parameters<InteractionSession['dispatch']>[0]));
    }
    const at = s.cursor()!;
    for (const table of ['data', 'stock'] as const) {
      const shown = await chartCount(s, WATCHER[table]);
      const value = pick(2) === 0 ? shown : shown + 1; // a true claim or one off by one: `differs` must carry the chart's count too
      const check = await claim(s, at, table, value, `${table}-${seed}`);
      if (check?.status === 'holds' || check?.status === 'differs') {
        seen.counted++;
        expect(check).toEqual({ status: value === shown ? 'holds' : 'differs', recorded: shown, at });
      } else {
        seen.relation++;
        expect(check).toEqual({ status: 'not-checked', at, reason: 'relation-filter' });
      }
    }
  });
  it('the walk reached both answers (the property is not vacuous)', () => {
    expect(seen.counted).toBeGreaterThan(10);
    expect(seen.relation).toBeGreaterThan(10);
  });
});

