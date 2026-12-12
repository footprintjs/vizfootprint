import { expect, it, vi } from 'vitest';
import { serializeLog } from 'vizfootprint/log';
import { vizAsTools } from 'vizfootprint/agent';
import { timeTravelOf } from 'vizfootprint-ui';
import type { ChartChange } from 'vizfootprint/dashboard-charts';
import { openLibrary } from '../desk/desk.fixture.js';
import { createDashboardChartHistory } from './index.js';

const recipe = { id: 'pages', title: 'Pages per shelf', goal: 'compare', aggregate: 'sum',
  category: { field: 'shelf' }, measure: { field: 'pages' } } as const;
const add: ChartChange = { revision: 'v1', action: 'add', id: recipe.id, before: [], after: [recipe.id] };
const remove: ChartChange = { ...add, action: 'remove', before: add.after, after: [] };

it('makes each approved chart and cited note a real step and reopens them from the serialized log', async () => {
  const { session, view } = openLibrary();
  await view.refresh();
  const chart = createDashboardChartHistory(view, [recipe]);
  expect(chart.visible()).toEqual([]);
  expect(await chart.commit(add)).toBe(true);
  const step = () => timeTravelOf(view.getState()).explore;
  expect(step().at).toBe(1);
  expect(step().bars[0]).toMatchObject({ actor: 'user', intent: 'Added chart “Pages per shelf”' });
  await view.emit('shelves', { rawValue: 'poetry', encoding: { kind: 'point', field: 'shelf' } });
  const selected = view.getState().cursor!;
  expect(step().at).toBe(2);
  const port = vizAsTools(session, { notes: { model: 'example-model' } });
  const receipt = await port.call('viz.note', {
    text: 'Poetry is selected.', refs: [{ span: [0, 6], commit: selected }],
  });
  expect(receipt).toMatchObject({ ok: true });
  await view.refresh();
  const noted = view.getState().cursor!;
  expect(step().at).toBe(3);
  expect(step().bars[2]!.actor).toBe('agent');
  expect(await chart.commit(remove)).toBe(true);
  expect(step().at).toBe(4);
  const removed = view.getState().cursor!;
  expect(chart.visible()).toEqual([]);
  const cold = openLibrary();
  expect((await cold.session.replay(serializeLog(session.log.records))).ok).toBe(true);
  await cold.view.refresh();
  const replay = createDashboardChartHistory(cold.view, [recipe]);
  expect(replay.visible()).toEqual([]);
  expect(replay.visibleAt(selected)).toEqual(['pages']);
  expect(replay.visibleAt(noted)).toEqual(['pages']);
  expect(replay.visibleAt(removed)).toEqual([]);
  expect(replay.visibleAt('missing')).toBeUndefined();
  expect(cold.view.getState().cursor).toBe(removed);
  await cold.view.seek(noted);
  expect(replay.visible()).toEqual(['pages']);
  expect(cold.view.getState().notes).toHaveLength(1);
  expect(cold.view.getState().selections).toMatchObject([{ field: 'shelf', value: 'poetry' }]);
  expect(timeTravelOf(cold.view.getState()).explore).toMatchObject({ at: 3, coverage: { shown: 4 } });
  await cold.view.seek(selected);
  expect(cold.view.getState().notes ?? []).toHaveLength(0);
  expect(replay.visible()).toEqual(['pages']);
  await cold.view.seek(removed);
  expect(replay.visible()).toEqual([]);
  expect(cold.view.getState().commits).toHaveLength(4);
});

it('rejects missing, conflicting, replayed and concurrent changes, and never rebinds a changed recipe', async () => {
  const { view } = openLibrary();
  await view.refresh();
  expect(() => createDashboardChartHistory(view, [recipe, recipe])).toThrow(/unique/);
  const chart = createDashboardChartHistory(view, [recipe]);
  expect(await chart.commit(remove)).toBe(false);
  expect(await chart.commit({ ...add, id: 'unknown' })).toBe(false);
  expect(await chart.commit({ ...add, action: 'remove' })).toBe(false);
  expect(await chart.commit({ ...add, after: ['other'] })).toBe(false);
  expect(await Promise.all([chart.commit(add), chart.commit(add)])).toEqual([true, false]);
  expect(await chart.commit(add)).toBe(false);
  const changed = createDashboardChartHistory(view, [{ ...recipe, aggregate: 'mean' }]);
  expect(changed.visible()).toBeUndefined();
  expect(await changed.commit(remove)).toBe(false);
  expect(view.getState().commits).toHaveLength(1);
});

it('treats refusal and an unconfirmed write differently, and releases the write lock on either', async () => {
  const { view } = openLibrary();
  await view.refresh();
  const chart = createDashboardChartHistory(view, [recipe]);
  vi.spyOn(view, 'setLayoutNote').mockResolvedValueOnce({ ok: false, sentence: 'Denied' })
    .mockResolvedValueOnce({ ok: true });
  expect(await chart.commit(add)).toBe(false);
  await expect(chart.commit(add)).rejects.toThrow(/verify/);
  expect(await chart.commit(add)).toBe(true);
});

it('rejects malformed orders and a seventh chart without creating a misleading step', async () => {
  const { view } = openLibrary();
  await view.refresh();
  const recipes = Array.from({ length: 7 }, (_, i) => ({ ...recipe, id: 'x'.repeat(63) + i }));
  const chart = createDashboardChartHistory(view, recipes);
  for (const { id } of recipes) {
    const before = chart.visible()!;
    expect(await chart.commit({ ...add, before, id, after: [...before, id] })).toBe(before.length < 6);
  }
  expect(chart.visible()).toHaveLength(6);
  const names = view.getState().layouts!['dashboard-charts']!.order!.split(',');
  for (const value of ['a,b,c,d,e,f,g', ',,', names[0] + ',' + names[0]]) {
    await view.setLayoutNote({ scope: 'dashboard-charts', prop: 'order', value, words: 'Invalid layout' });
    expect(chart.visible()).toBeUndefined();
  }
});

it('ignores a different branch, refuses a malformed read and never moves the cursor to inspect a layout', async () => {
  const { view } = openLibrary();
  await view.refresh();
  const chart = createDashboardChartHistory(view, [recipe]);
  await view.setLayoutNote({ scope: 'dashboard-charts', prop: 'other', value: 'future', words: 'Another property' });
  const origin = view.getState().cursor!;
  expect(chart.visibleAt(origin)).toEqual([]);
  expect(await chart.commit(add)).toBe(true);
  const old = view.getState().cursor!;
  await view.seek(origin);
  await view.setLayoutNote({ scope: 'other', prop: 'order', value: 'x', words: 'Fork' });
  expect(chart.visibleAt(old)).toBeUndefined();
  const state = view.getState();
  expect(chart.visibleAt(state.cursor!)).toEqual([]);
  vi.spyOn(view, 'getState').mockReturnValueOnce({ ...state, commits: state.commits.map(c =>
    c.id === origin ? { ...c, field: 'order', value: 4 } : c) });
  expect(chart.visibleAt(origin)).toBeUndefined();
});

it('rejects the stale grant at the native session when a concurrent action has not yet refreshed the view', async () => {
  const { view } = openLibrary();
  await view.refresh();
  const chart = createDashboardChartHistory(view, [recipe]);
  const earlier = view.setLayoutNote({ scope: 'other', prop: 'order', value: 'a', words: 'Another action' });
  expect(await chart.commit(add)).toBe(false);
  await earlier;
  expect(chart.visible()).toEqual([]);
  expect(view.getState().commits).toHaveLength(1);
});
