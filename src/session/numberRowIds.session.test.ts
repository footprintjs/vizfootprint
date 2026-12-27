/**
 * ROWS NAMED BY NUMBERS, through a real session — the one reading of a row id
 * (`../data/rowId.ts` · `rowIdText`) at every door that names a row, and the
 * record keeping the id as the act was given it.
 *
 * A row id written to the record keeps its type: a select on an integer key
 * records the number, never its text, so a replay over the same table keeps the
 * same row, and a key join over another table keyed by integers lands each value
 * on the row with its key. A key two rows hold as different kinds of cell (the
 * number 1 and the text "1") is refused in words that name both.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import type { DashboardDef } from '../def/index.js';
import type { Cause } from '../cause/index.js';
import type { DataRow } from '../analysis/index.js';
import { rowIdText } from '../data/rowId.js';
import { allCalculations } from '../calculations/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };

/** Orders keyed by an integer order number: negative, zero and minus zero among them. */
const ORDERS: DataRow[] = [
  { id: 101, qty: 2, price: 10 },
  { id: 102, qty: 5, price: 4 },
  { id: -7, qty: 1, price: 9 },
  { id: -0, qty: 3, price: 6 },
];
/** Returns keyed by the same order numbers, in another order, with other numbers. */
const RETURNS: DataRow[] = [
  { id: 0, qty: 1, price: 12 },
  { id: -7, qty: 2, price: 8 },
  { id: 102, qty: 4, price: 2 },
  { id: 101, qty: 5, price: 5 },
];

function defOf(orders: readonly DataRow[] = ORDERS, returns: readonly DataRow[] = RETURNS): DashboardDef {
  return {
    data: { orders: { rows: [...orders], key: 'id' }, returns: { rows: [...returns], key: 'id' } },
    actors: { grid: { actor: 'user', label: 'Orders' } },
    encodings: [{ viewId: 'grid', chartKind: 'bar', channels: ['x'], initial: { x: 'id' } }],
    analyses: { total: { builtin: 'formula', expression: 'qty * price', name: 'total', table: 'orders' } },
    defaultTable: 'orders',
  };
}

type Session = ReturnType<ReturnType<typeof buildDashboard>['createSession']>;

/** `[row id, cell]` of one column of `table`, in the table's order, under every live clause. */
async function column(s: Session, table: string, name: string): Promise<readonly (readonly [string, unknown])[]> {
  const res = await s.viewQuery({ table, columns: ['id', name] });
  if (!res.ok) throw new Error(res.rejected);
  return res.rows.map((r, i) => [res.rowIds[i]!, r[name]] as const);
}

describe('a row named by an integer, through a session', () => {
  it('a window names each row by the plain decimal of its key, as a chart hovers it: 101, -7, and 0 for minus zero', async () => {
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    const res = await s.viewQuery({ table: 'orders', columns: ['id'] });
    if (!res.ok) throw new Error(res.rejected);
    expect(res.rowIds).toEqual(['101', '102', '-7', '0']);
    expect(res.rowIds).toEqual(ORDERS.map((r) => rowIdText(r['id'])));
    const found = await s.findInView({ table: 'orders', columns: ['id'], text: '102', from: 0, direction: 'forward' });
    expect(found).toMatchObject({ ok: true, rowId: '102' });
  });

  it('a select on an integer key records the number, and a replay of the log keeps the same row', async () => {
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    const made = await s.dispatch({ verb: 'select', viewId: 'grid', field: 'id', value: 102, cause });
    expect(made.ok).toBe(true);
    const recorded = s.log.records.at(-1)!;
    expect(recorded).toMatchObject({ kind: 'point', field: 'id', value: 102 });
    expect(typeof (recorded as { readonly value?: unknown }).value).toBe('number');
    expect(await column(s, 'orders', 'qty')).toEqual([['102', 5]]);
    // the log as bytes, and back: the number is still a number, and it keeps the same row
    const bytes = JSON.stringify(s.log.records);
    expect(bytes).toContain('"value":102');
    const fresh = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    expect(await fresh.replay(bytes)).toMatchObject({ ok: true, filed: 0 });
    expect(typeof (fresh.log.records.at(-1) as { readonly value?: unknown }).value).toBe('number');
    expect(await column(fresh, 'orders', 'qty')).toEqual([['102', 5]]);
  });

  it('a select on a negative integer key and on zero keeps those rows, and minus zero is the row 0', async () => {
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    expect((await s.dispatch({ verb: 'select', viewId: 'grid', field: 'id', value: -7, cause })).ok).toBe(true);
    expect(await column(s, 'orders', 'qty')).toEqual([['-7', 1]]);
    expect((await s.dispatch({ verb: 'select', viewId: 'grid', field: 'id', value: 0, cause })).ok).toBe(true);
    expect(await column(s, 'orders', 'qty')).toEqual([['0', 3]]);
  });

  it('a formula run over another table keyed by integers lands each value on the row with its key, and a replay places them the same way', async () => {
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('total', { table: 'returns', cause });
    expect(made.gap).toBeUndefined();
    expect(made.placement).toMatchObject({ computedOver: 'returns', landsOn: 'orders', rows: 4, placed: 4, missing: 0, unplaced: 0 });
    // returns: 0 → 12, -7 → 16, 102 → 8, 101 → 25; orders hold 101, 102, -7, -0
    const landed = [['101', 25], ['102', 8], ['-7', 16], ['0', 12]];
    expect(await column(s, 'orders', 'total')).toEqual(landed);
    const fresh = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    expect(await fresh.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true, reran: 1, filed: 0 });
    expect(await column(fresh, 'orders', 'total')).toEqual(landed);
  });

  it('the same order numbers held as text on the other table join the same rows', async () => {
    const asText = RETURNS.map((r) => ({ ...r, id: String(r['id']) }));
    const s = buildDashboard(defOf(ORDERS, asText), { analyses: allCalculations }).createSession();
    expect((await s.declareAnalysis('total', { table: 'returns', cause })).gap).toBeUndefined();
    expect(await column(s, 'orders', 'total')).toEqual([['101', 25], ['102', 8], ['-7', 16], ['0', 12]]);
  });

  it('a key held as the number 1 and the text "1" on one table is refused in words naming both, and nothing lands', async () => {
    const returns: DataRow[] = [{ id: 1, qty: 1, price: 1 }, { id: '1', qty: 2, price: 2 }];
    const s = buildDashboard(defOf(ORDERS, returns), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('total', { table: 'returns', cause });
    expect(made.commit).toBeUndefined();
    expect(made.gap?.detail).toContain('table "returns" holds the key "1" (column "id") on 2 rows (held as the number 1 and the text "1", which read as one name: a key is named by its text); a key that names two rows names neither');
  });

  it('a log recorded over small integer keys, replayed over keys past 2^53 - 1, files the act as a gap in the join\'s words and lands nothing', async () => {
    const s = buildDashboard(defOf(), { analyses: allCalculations }).createSession();
    await s.declareAnalysis('total', { table: 'returns', cause });
    const huge = (rows: readonly DataRow[]): DataRow[] => rows.map((r, i) => ({ ...r, id: (i + 1) * 1e21 }));
    const fresh = buildDashboard(defOf(huge(ORDERS), huge(RETURNS)), { analyses: allCalculations }).createSession();
    expect(await fresh.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true, reran: 0, filed: 1 });
    const res = await fresh.viewQuery({ table: 'orders' });
    expect(res.ok && res.columns).not.toContain('total');
    expect(fresh.gaps()).toEqual([
      expect.objectContaining({
        code: 'guard-failed',
        op: 'replay',
        target: 'total',
        detail: expect.stringContaining('its values could not be placed again: analysis "total" was run over table "returns" and lands its columns on table "orders", so each value can be placed only on the row it was computed from, by that row\'s key — and table "returns" holds the key 1e+21 (column "id"), a number past 9007199254740991 from zero') as unknown,
      }),
    ]);
  });

  it('a key past 2^53 - 1 is refused in words before anything lands; the same id written as text is placed', async () => {
    // 9007199254740993 cannot be a number: it arrives as 9007199254740992, which the refusal names
    const big: DataRow[] = [{ id: 9007199254740993, qty: 1, price: 1 }];
    const refused = await buildDashboard(defOf(ORDERS, big), { analyses: allCalculations }).createSession().declareAnalysis('total', { table: 'returns', cause });
    expect(refused.commit).toBeUndefined();
    expect(refused.gap?.detail).toContain('table "returns" holds the key 9007199254740992 (column "id"), a number past 9007199254740991 from zero: a number that large cannot hold every whole number, so two keys may have become one');
    const orders: DataRow[] = [{ id: '9007199254740993', qty: 2, price: 3 }];
    const s = buildDashboard(defOf(orders, [{ id: '9007199254740993', qty: 4, price: 5 }]), { analyses: allCalculations }).createSession();
    expect((await s.declareAnalysis('total', { table: 'returns', cause })).placement).toMatchObject({ placed: 1, missing: 0, unplaced: 0 });
    expect(await column(s, 'orders', 'total')).toEqual([['9007199254740993', 20]]);
  });
});
