/**
 * ONE LAW FOR THE CLAUSES OF A TABLE. A count at a recorded commit applies
 * the clauses then in force exactly as the live count applies the clauses in
 * force now: a clause naming a column the table does not have is dropped, by
 * the one function both call (`session.ts` · `judgeableOn`). Before, the
 * claim reader sent every view clause, the engine refused the count, and a
 * claim on a second table was `not-checked` / `unreadable` on every read
 * while any view filter was on.
 *
 * Two tables: `data` (the fixture's 40 dresses: category, price, rating) and
 * `stock` (sku, qty, category — no price).
 *
 * | filters in force                         | claim on `data`        | claim on `stock`                          |
 * |------------------------------------------|------------------------|-------------------------------------------|
 * | none                                     | holds, 40              | holds, 6                                  |
 * | bar: category = Formal                   | holds, 8               | holds, 2 (stock has category)             |
 * | + scatter: price in a range              | holds, the recount     | holds, 2 (price dropped: stock has none)  |
 * | seeded walk (select, filter, clear, step back): at each cursor | equals `selectedRows('data').length` | equals `selectedRows('stock').length` |
 * | a relation stock → data, scatter: price in a range | —                 | holds, 12: the whole-dashboard count (`selectedRows`) does not apply a filter that only travels a relation; the stock layer's window, which the relation reaches, does (8) |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../../def/index.js';
import type { DashboardDef } from '../../def/index.js';
import { CATEGORIES, makeDashboardDef, SAMPLE_ROWS } from '../dashboard.fixture.js';
import type { Cause } from '../../cause/index.js';
import type { InteractionSession } from '../index.js';
import type { ProseRef } from '../../prose/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user' };
const STOCK = [
  { sku: 'a', qty: 1, category: 'Formal' },
  { sku: 'b', qty: 2, category: 'Party' },
  { sku: 'c', qty: 3, category: 'Formal' },
  { sku: 'd', qty: 4, category: 'Work' },
  { sku: 'e', qty: 5, category: 'Casual' },
  { sku: 'f', qty: 6, category: 'Summer' },
];
function twoTables(): DashboardDef {
  const base = makeDashboardDef();
  return { ...base, data: { ...base.data, stock: { rows: STOCK } } };
}
async function act(s: InteractionSession, action: Parameters<InteractionSession['dispatch']>[0]): Promise<string> {
  const r = await s.dispatch(action);
  if (!r.ok || r.commit === undefined) throw new Error(`act refused: ${JSON.stringify(r)}`);
  return r.commit.id;
}

/** Claim, at `at`, the given count on each table, in one note; read the checks back. */
async function claimBoth(s: InteractionSession, at: string, counts: { readonly data: number; readonly stock: number }, note = 'n1') {
  const first = `${counts.data} dresses, `;
  const text = `${first}${counts.stock} skus`;
  const second = first.length;
  const refs: ProseRef[] = [
    { span: [0, String(counts.data).length], commit: at, claim: { measure: 'rows', value: counts.data, table: 'data' } },
    { span: [second, second + String(counts.stock).length], commit: at, claim: { measure: 'rows', value: counts.stock, table: 'stock' } },
  ];
  const r = await s.dispatch({ verb: 'describe', viewId: `note:${note}`, slot: 'caption', record: { text, author: { kind: 'human' }, refs }, cause });
  if (!r.ok) throw new Error(`describe refused: ${r.rejection.detail}`);
  return (await s.overview()).notes.find((n) => n.id === note)!.prose[0]!.refs.map((ref) => ref.check);
}

describe('a claim on a second table is read under the clauses that table can judge', () => {
  it('filters on, both tables claimed: each holds at its own count, read again on every later read', async () => {
    const s = buildDashboard(twoTables()).createSession();
    const formal = await act(s, { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
    const priced = await act(s, { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 160], cause });
    const recount = SAMPLE_ROWS.filter((r) => r.category === 'Formal' && (r.price as number) >= 60 && (r.price as number) <= 160).length;
    expect(await claimBoth(s, formal, { data: 8, stock: 2 }, 'formal')).toEqual([{ status: 'holds', recorded: 8, at: formal }, { status: 'holds', recorded: 2, at: formal }]);
    expect(await claimBoth(s, priced, { data: recount, stock: 2 }, 'priced')).toEqual([{ status: 'holds', recorded: recount, at: priced }, { status: 'holds', recorded: 2, at: priced }]);
  });
});

/** mulberry32: a small seeded generator, so a failing seed can be run again by its number. */
function seeded(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

describe('PROPERTY: the count the claim reader gets at the cursor equals the live count, for each table', () => {
  it.each(Array.from({ length: 30 }, (_, i) => i + 1))('seed %i', async (seed) => {
    const pick = seeded(seed);
    const s = buildDashboard(twoTables()).createSession();
    const acts: string[] = [];
    for (let step = 0; step < 8; step++) {
      const move = pick(5);
      if (move === 0 && acts.length > 0) {
        s.seek(acts[pick(acts.length)]!); // the next act branches off here
        continue;
      }
      const id = move <= 2
        ? await act(s, { verb: 'select', viewId: 'bar', field: 'category', value: pick(5) === 0 ? null : CATEGORIES[pick(CATEGORIES.length)]!, cause })
        : await act(s, { verb: 'filter', viewId: 'scatter', field: 'price', range: pick(5) === 0 ? null : [50 + pick(80), 140 + pick(80)], cause });
      acts.push(id);
    }
    const at = s.cursor();
    if (at === null || !acts.includes(at)) return; // the cursor stands on no act of this walk
    const live = { data: (await s.selectedRows('data')).length, stock: (await s.selectedRows('stock')).length };
    expect(await claimBoth(s, at, live)).toEqual([{ status: 'holds', recorded: live.data, at }, { status: 'holds', recorded: live.stock, at }]);
  });
});

describe('a filter that reaches the table only across a relation: the whole-dashboard count, not one chart\'s', () => {
  it('the claim counts what selectedRows counts (12) and the stock layer\'s window, reached by the relation, keeps 8 — the words say exactly this', async () => {
    const base = makeDashboardDef();
    const stock = Array.from({ length: 12 }, (_, i) => ({ sku: `k${i}`, qty: i % 4, ref: `d${i * 3}` }));
    const def = {
      ...base,
      data: { ...base.data, data: { ...(base.data as Record<string, object>)['data'], key: 'id' }, stock: { rows: stock, key: 'sku' } },
      encodings: [
        { viewId: 'scatter', chartKind: 'point', channels: ['x', 'y', 'color'], initial: { x: 'price', y: 'rating' } },
        { viewId: 'bar', chartKind: 'bar', channels: ['x', 'color'], initial: { x: 'category' }, layers: [{ layerId: 'sl', table: 'stock', chartKind: 'bar', channels: ['x'], initial: { x: 'qty' } }] },
      ],
      relations: [{ from: { table: 'stock', column: 'ref' }, to: { table: 'data', column: 'id' } }],
    } as unknown as DashboardDef;
    const s = buildDashboard(def).createSession();
    const unfiltered = await s.viewQuery({ viewId: 'bar~sl' });
    expect(unfiltered.ok && unfiltered.rows.length).toBe(12); // the window is not cut short: all 12 before the filter
    const priced = await act(s, { verb: 'filter', viewId: 'scatter', field: 'price', range: [50, 100], cause });
    const window = await s.viewQuery({ viewId: 'bar~sl' });
    expect(window.ok && window.rows.length).toBe(8); // the chart applies the travelled filter
    expect(s.clausesFor('bar~sl')[0]!.via).toBeDefined(); // …because it travelled the relation
    expect((await s.selectedRows('stock')).length).toBe(12); // the whole-dashboard count does not
    const r = await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', cause, record: { text: '12 skus', author: { kind: 'human' }, refs: [{ span: [0, 2], commit: priced, claim: { measure: 'rows', value: 12, table: 'stock' } }] } });
    expect(r.ok && r.described?.refs[0]!.check).toEqual({ status: 'holds', recorded: 12, at: priced });
  });
});
