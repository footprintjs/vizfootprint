/**
 * A view's sort through the adapter, on a REAL session: `setSort` lands one sort commit in the session's words,
 * the view row carries the order back, nothing is filtered, a step back restores the order before it, and
 * clearing it shows the table's own order again.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource } from './index.js';

const ROWS = [
  { id: 'r0', name: 'Lamp', kind: 'a', price: 40 },
  { id: 'r1', name: 'Desk', kind: 'b', price: 120 },
  { id: 'r2', name: 'Mug', kind: 'a', price: null },
];

async function fixture() {
  const dashboard = buildDashboard({
    meta: { title: 'sort fixture' },
    data: { data: { rows: ROWS } },
    actors: { table: { actor: 'user', label: 'Items' }, bar: { actor: 'user', label: 'Kinds' } },
    encodings: [{ viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'kind' } }],
    defaultTable: 'data',
  });
  const session = dashboard.createSession({ as: 'user' });
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  return { view, session };
}

const table = (view: Awaited<ReturnType<typeof fixture>>['view']) => view.getState().views.find((v) => v.viewId === 'table')!;

describe('a sort through the adapter', () => {
  it('lands one commit in the session’s words, comes back on the view, filters nothing, and clears', async () => {
    const { view, session } = await fixture();
    const selections = JSON.stringify(view.getState().selections);
    expect(table(view).sort).toBeUndefined();

    expect((await view.setSort('table', [{ field: 'price', dir: 'desc' }, { field: 'name', dir: 'asc', absent: 'first' }])).ok).toBe(true);
    expect(table(view).sort).toEqual([
      { field: 'price', dir: 'desc', absent: 'last' },
      { field: 'name', dir: 'asc', absent: 'first' },
    ]);
    expect(session.log.records).toHaveLength(1);
    expect(session.log.records[0]!.cause.intent).toBe('sorted "Items" by price, highest first, missing last, then by name, lowest first, missing first');
    expect(JSON.stringify(view.getState().selections)).toBe(selections);

    expect((await view.setSort('table', [], 'show the table as it came')).ok).toBe(true);
    expect(session.log.records[1]!.cause.intent).toBe('show the table as it came');
    expect(table(view).sort).toBeUndefined();
  });

  it('the default words for a clear name the view by its label, in the session’s full sentence', async () => {
    const { view, session } = await fixture();
    await view.setSort('table', [{ field: 'price', dir: 'asc' }]);
    await view.setSort('table', []);
    expect(session.log.records[1]!.cause.intent).toBe('cleared the sort on "Items": its rows in the table\'s own order');
  });

  it('setSort’s default words isolate a right-to-left label and column name once each', async () => {
    const PRICE = '\u05de\u05d7\u05d9\u05e8';
    const LABEL = '\u05de\u05d5\u05e6\u05e8\u05d9\u05dd';
    const session = buildDashboard({
      meta: { title: 'rtl sort fixture' },
      data: { data: { rows: ROWS.map((r) => ({ id: r.id, [PRICE]: r.price })) } },
      actors: { table: { actor: 'user', label: LABEL } },
      defaultTable: 'data',
    }).createSession({ as: 'user' });
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    expect((await view.setSort('table', [{ field: PRICE, dir: 'desc' }])).ok).toBe(true);
    expect(session.log.records[0]!.cause.intent).toBe(`sorted "\u2068${LABEL}\u2069" by \u2068${PRICE}\u2069, highest first, missing last`);
  });

  it('a sort on a chart that does not order its rows is refused in words, and lands nothing', async () => {
    const { view, session } = await fixture();
    const outcome = await view.setSort('bar', [{ field: 'price', dir: 'desc' }]);
    expect(outcome).toEqual({ ok: false, sentence: 'view "bar" is drawn as a "bar" chart, which does not order its rows; a sort is recorded on a view of a kind that does ("table") or on one that declares no encoding' });
    expect(session.log.records).toHaveLength(0);
  });

  it('a view the adapter has no row for is named by its id, and the session refuses it', async () => {
    const { view, session } = await fixture();
    expect((await view.setSort('ghost', [{ field: 'price', dir: 'asc' }])).ok).toBe(false);
    expect(session.log.records).toHaveLength(0);
  });

  it('a step back restores the order before it', async () => {
    const { view, session } = await fixture();
    await view.setSort('table', [{ field: 'price', dir: 'asc' }]);
    await view.setSort('table', [{ field: 'name', dir: 'desc' }]);
    await view.seek(session.log.records[0]!.id);
    expect(table(view).sort).toEqual([{ field: 'price', dir: 'asc', absent: 'last' }]);
  });

  it('a sort the session refuses lands nothing and files the sentence', async () => {
    const { view, session } = await fixture();
    const outcome = await view.setSort('table', [{ field: 'weight', dir: 'asc' }]);
    expect(outcome).toEqual({ ok: false, sentence: 'view "table" has no column "weight" to sort by' });
    expect(session.log.records).toHaveLength(0);
    expect(table(view).sort).toBeUndefined();
  });
});
