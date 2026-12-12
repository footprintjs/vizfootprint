import { expect, it } from 'vitest';
import { serializeLog } from '../log/index.js';
import { userCause, windowSession } from '../session/viewWindow.fixture.js';
import { dashboardChartTools, type ChartSnapshot } from './index.js';

const id = 'price-rating';

/** Single viewer, fixed grants. Refresh on every position change, including both legs of a seek away and back. */
function shelf(session: ReturnType<typeof windowSession>) {
  let generation = 0;
  let snapshot: ChartSnapshot | undefined;
  let asOf: string;
  let cursor: string | null;
  const current = () => session.cursor() === cursor ? snapshot : undefined;
  async function refresh() {
    snapshot = undefined;
    const epoch = ++generation;
    const at = session.cursor();
    const overview = await session.overview();
    const page = await session.viewQuery({ columns: ['price', 'rating'] });
    if (!page.ok || page.start !== 0 || page.rows.length !== page.count || page.notJudged?.length ||
        page.cursor !== at || at !== session.cursor() || epoch !== generation) throw Error('Incomplete or stale chart input.');
    // There is no in-memory id-to-panels cache. Even a fresh mount reads the layout from the session.
    const order = overview.layouts.extras?.order;
    cursor = at;
    asOf = overview.asOf;
    snapshot = {
      revision: JSON.stringify([epoch, session.revision, asOf, page.version]),
      visible: order === undefined ? [] : JSON.parse(order),
      rowsFor: requested => requested === id ? page.rows : undefined,
    };
    return order;
  }
  const port = dashboardChartTools({
    recipes: [{ id, title: 'Price and rating', goal: 'correlation', fields: [{ field: 'price' }, { field: 'rating' }] }],
    current,
    async commit(change) {
      if (change.revision !== current()?.revision) return false;
      const receipt = await session.dispatch({
        verb: 'navigate', viewId: 'layout:extras', field: 'order', value: JSON.stringify(change.after), asOf,
        cause: { requestedBy: 'agent', computedBy: 'agent', intent: change.action + ' chart' },
      }, { as: 'agent', agentCall: { toolCallId: change.action + '-1' }, approval: { by: 'user', asOf } });
      if (!receipt.ok || !receipt.commit) return false;
      expect(receipt.commit.id).toBe(session.cursor());
      await refresh();
      return true;
    },
  });
  function request(action: 'add' | 'remove') {
    const pending = port.prepare('viz.' + action + '_chart', action === 'add' ? { id, goal: 'correlation' } : { id });
    if (pending.status !== 'ready') throw Error(pending.reason);
    return pending;
  }
  return { refresh, request, panels: port.panels };
}

it('reopens approved chart layout commits with the exact selected rows and no other stored panel state', async () => {
  const live = windowSession();
  const selected = await live.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Casual', cause: userCause() });
  if (!selected.ok || !selected.commit) throw Error('No selection.');
  const filters = (await live.overview()).filters;
  expect(filters).toMatchObject({ bar: { value: 'Casual' } });
  const first = shelf(live);
  expect(await first.refresh()).toBeUndefined();
  const add = first.request('add');
  expect(first.panels()).toEqual([]);
  expect((await add.approve()).status).toBe('applied');
  const added = live.cursor()!;
  const cards = first.panels();
  expect((await live.overview()).layouts.extras?.order).toBe('["price-rating"]');
  expect(cards).toHaveLength(1);
  const data = cards[0]!.data;
  if (data?.goal !== 'correlation') throw Error('No matrix.');
  // One of the three categories, not an unrelated or unfiltered 30-row sample.
  expect(data.rows).toBe(10);
  expect(data.cells[1]).toMatchObject({ x: 1, y: 0, n: 10, omitted: 0 });
  expect(data.cells[1]!.r).toBeCloseTo(1, 12);
  expect((await first.request('remove').approve()).status).toBe('applied');
  const removed = live.cursor()!;
  expect(first.panels()).toEqual([]);
  expect((await live.overview()).layouts.extras?.order).toBe('[]');
  expect((await live.overview()).filters).toEqual(filters);

  const wire = serializeLog(live.log.records);
  const cold = windowSession();
  expect((await cold.replay(wire)).ok).toBe(true);
  const reopenedWire = serializeLog(cold.log.records);
  // Replaying a commit sets exactly one additional piece of provenance.
  expect(JSON.parse(reopenedWire)).toStrictEqual(JSON.parse(wire).map((entry: Record<string, unknown> & { cause: object }) => ({
    ...entry, cause: { ...entry.cause, replayed: true },
  })));
  expect(cold.log.records.slice(1)).toMatchObject(['add', 'remove'].map(action => ({
    viewId: 'layout:extras', field: 'order', approval: { by: 'user' }, agentCall: { toolCallId: action + '-1' },
  })));
  const reopened = shelf(cold);
  expect(cold.cursor()).toBe(removed);
  expect(await reopened.refresh()).toBe('[]');
  expect(reopened.panels()).toEqual([]);
  const old = reopened.request('add');
  expect(cold.seek(added).ok).toBe(true);
  expect(await reopened.refresh()).toBe('["price-rating"]');
  expect(reopened.panels()).toEqual(cards);
  expect((await cold.overview()).filters).toEqual(filters);
  expect(cold.seek(selected.commit.id).ok).toBe(true);
  expect(await reopened.refresh()).toBeUndefined();
  expect(reopened.panels()).toEqual([]);
  expect(cold.seek(removed).ok).toBe(true);
  expect(await reopened.refresh()).toBe('[]');
  expect((await old.approve()).status).toBe('refused');
  expect((await cold.overview()).filters).toEqual(filters);
  expect(serializeLog(cold.log.records)).toBe(reopenedWire);
});
