import { expect, it, vi } from 'vitest';
import { buildDashboard, buildDashboardAsync } from '../../../def/index.js';
import { makeDashboardDef } from '../../dashboard.fixture.js';

const choose = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal',
  cause: { requestedBy: 'user', computedBy: 'user' } } as const;

it('offers data-free invalidation after publication and isolates readers, sessions and disposed callbacks', async () => {
  const dashboard = buildDashboard(makeDashboardDef());
  const session = dashboard.createSession();
  const sibling = dashboard.createSession();
  const bad = vi.fn(() => { throw new Error('broken observer'); });
  const good = vi.fn(() => session.cursor());
  const separate = vi.fn();
  const cancel = session.onSessionChange!(bad);
  const off = session.onSessionChange!(good);
  const stop = sibling.onSessionChange!(separate);
  expect((await session.dispatch(choose)).ok).toBe(true);
  expect(good).toHaveBeenCalledExactlyOnceWith();
  expect(good).toHaveReturnedWith(session.head);
  expect(bad).toHaveBeenCalledOnce();
  expect(separate).not.toHaveBeenCalled();
  cancel();

  // The cursor need not move. A bookmark and selection both belong to the dashboard.
  expect(session.bookmark('before')).toMatchObject({ ok: true });
  expect(session.saveSelection('kept', { live: 'all' })).toMatchObject({ ok: true });
  expect(good).toHaveBeenCalledOnce();
  off();
  await Promise.resolve();
  expect(good).toHaveBeenCalledOnce();
  expect(bad).toHaveBeenCalledOnce();
  expect(separate).toHaveBeenCalledOnce();
  expect(sibling.bookmarks()[0]?.name).toBe('before');
  expect(sibling.saved()[0]?.name).toBe('kept');
  await dashboard.refresh();
  expect(separate).toHaveBeenCalledTimes(2);
  stop();
});

it('notifies after replay restores its head, including all records, without recording the notification', async () => {
  const dashboard = buildDashboard(makeDashboardDef());
  const writer = dashboard.createSession();
  await writer.dispatch(choose);
  await writer.dispatch({ ...choose, value: 'Casual' });
  const replay = dashboard.createSession();
  const observations: unknown[] = [];
  const off = replay.onSessionChange!(() => observations.push([replay.commits('anywhere').length, replay.cursor() === replay.head]));
  await replay.replay(writer.commits('anywhere'));
  await replay.overview();
  expect(observations).toEqual([[2, true]]);
  expect(await replay.replay([])).toMatchObject({ ok: false });
  expect(off.ready?.()).toBe(true);
  expect(replay.gaps()).toHaveLength(1);
  expect(observations).toEqual([[2, true], [2, true]]);
  off();
});

it('observes a restored dashboard batch and its asynchronous refresh without listening to unrelated dashboards', async () => {
  const source = buildDashboard(makeDashboardDef()).createSession();
  await source.dispatch(choose);
  source.saveSelection('formal', { live: 'all' });
  source.bookmark('start');
  const target = await buildDashboardAsync(makeDashboardDef());
  const viewer = target.createSession();
  const read = vi.fn();
  const off = viewer.onSessionChange!(read);
  expect(target.restoreSaved(source.saved()).restored).toEqual(['formal']);
  expect(target.restoreBookmarks(source.bookmarks()).restored).toEqual(['start']);
  await Promise.resolve();
  expect(read).toHaveBeenCalledOnce();
  source.forgetBookmark('start');
  source.forgetSaved('formal');
  await Promise.resolve();
  expect(read).toHaveBeenCalledOnce();
  await target.refresh();
  expect(read).toHaveBeenCalledTimes(2);
  off();
  await target.close();
});
