// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools } from 'vizfootprint';
import { clusteringAnalysis } from 'vizfootprint/calculations';
import { createSessionView, sessionSource } from '../sessionView.js';

function fixture(automatic = true) {
  const dashboard = buildDashboard({
    data: { sales: { rows: [{ drink: 'Tea', amount: 4 }, { drink: 'Coffee', amount: 6 }] } },
    defaultTable: 'sales',
    actors: { drinks: { actor: 'user', label: 'Drinks' } },
    encodings: [{ viewId: 'drinks', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'drink', y: 'amount' } }],
  });
  const session = dashboard.createSession();
  const view = createSessionView(sessionSource(session), { refreshOnAction: automatic });
  const tools = vizAsTools(session, { as: 'agent' });
  const select = (value: string) => tools.call('viz.dispatch', { verb: 'select', viewId: 'drinks', field: 'drink', value, intent: 'Inspect ' + value });
  return { view, session, select, dashboard };
}

function hold<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

const nextTurn = () => new Promise<void>(resolve => setTimeout(resolve, 0));

it('never publishes a new agent commit with the preceding head, cursor or selection', async () => {
  // Cross the read at several boundaries, including after append but before the
  // async dispatch finishes publishing. Use real tools and the native overview.
  for (let delay = 0; delay < 16; delay++) {
    const { view, select } = fixture();
    await view.refresh();
    const snapshots: ReturnType<typeof view.getState>[] = [];
    view.subscribe(() => snapshots.push(view.getState()));
    await select('Tea');
    for (let turn = 0; turn < delay; turn++) await Promise.resolve();
    await select('Coffee');
    await view.refresh();
    view.dispose();
    expect(snapshots.at(-1)?.selections[0]?.value).toBe('Coffee');
    for (const snapshot of snapshots) {
      const latest = snapshot.commits.at(-1)!;
      expect(snapshot.head, `delay ${delay}`).toBe(latest.id);
      expect(snapshot.cursor).toBe(latest.id);
      expect(snapshot.selections[0]?.value).toBe(latest.value);
    }
  }
});

it('publishes a newly mounted adapter without adding a commit', async () => {
  const { session, view } = fixture();
  await view.refresh();
  expect(view.getState().views[0]?.mounted).toBe(false);
  expect(session.mountView('drinks', { capabilities: { canProbe: true } })).toEqual({ ok: true });
  await nextTurn();
  expect(view.getState().views[0]?.mounted).toBe(true);
  expect(view.getState().commits).toHaveLength(0);
  view.dispose();
});

it('opens a view during replay without publishing the temporary analysis cursor', async () => {
  const started = hold<void>();
  const gate = hold<void>();
  const cluster = clusteringAnalysis({ column: 'price', k: 2 });
  const def = {
    data: { data: { rows: Array.from({ length: 16 }, (_, i) => ({ price: i })) } },
    defaultTable: 'data',
    actors: { bar: { actor: 'user' as const } },
  };
  const writer = buildDashboard({ ...def, analyses: { cluster } }).createSession();
  await writer.declareAnalysis('cluster');
  await writer.dispatch({ verb: 'select', viewId: 'bar', field: 'price', value: 4,
    cause: { requestedBy: 'user', computedBy: 'user' } });
  const delayed: typeof cluster = { ...cluster, async run(input, opts) {
    started.resolve();
    await gate.promise;
    return cluster.run(input, opts);
  } };
  const session = buildDashboard({ ...def, analyses: { cluster: delayed } }).createSession();
  const view = createSessionView(sessionSource(session));
  const seen: (string | null)[] = [];
  view.subscribe(() => seen.push(view.getState().cursor));
  const replay = session.replay(writer.commits('anywhere'));
  await started.promise;
  await nextTurn();
  expect(session.cursor()).not.toBe(session.head);
  gate.resolve();
  expect((await replay).ok).toBe(true);
  await nextTurn();
  expect(seen).toEqual([writer.head]);
  expect(view.getState().selections[0]?.value).toBe(4);
  view.dispose();
});

it('publishes a consistent first snapshot when two session writes overtake the first overview', async () => {
  const { session, view: initial } = fixture();
  initial.dispose();
  const before = await session.overview();
  const started = hold<void>();
  const gate = hold<typeof before>();
  const read = vi.spyOn(session, 'overview').mockImplementationOnce(() => {
    started.resolve();
    return gate.promise;
  });
  const view = createSessionView(sessionSource(session));
  const firstSnapshot = hold<ReturnType<typeof view.getState>>();
  const seen = vi.fn(() => firstSnapshot.resolve(view.getState()));
  view.subscribe(seen);
  await started.promise;

  const cause = { requestedBy: 'user', computedBy: 'user' } as const;
  await session.dispatch({ verb: 'select', viewId: 'drinks', field: 'drink', value: 'Tea', cause });
  const first = session.head;
  session.bookmark('start');
  await session.dispatch({ verb: 'select', viewId: 'drinks', field: 'drink', value: 'Coffee', cause });
  const last = session.head;
  // The session has committed. The view must never combine that new log with the earlier overview.
  expect(session.commits('anywhere').map(c => c.id)).toEqual([first, last]);
  expect(view.getState().commits).toEqual([]);
  expect(seen).not.toHaveBeenCalled();
  gate.resolve(before);
  expect(await firstSnapshot.promise).toMatchObject({
    head: last, cursor: last,
    commits: [{ id: first, value: 'Tea' }, { id: last, value: 'Coffee', isCursor: true }],
    bookmarks: [{ commitId: first, label: 'start' }],
    selections: [{ field: 'drink', value: 'Coffee' }],
  });
  expect(read).toHaveBeenCalledTimes(2);
  expect(seen).toHaveBeenCalledOnce();
  view.dispose();
});

it('projects agent calls onto both views, keeps history and reconciles user actions exactly once', async () => {
  const { view, session, select } = fixture();
  const peer = createSessionView(sessionSource(session));
  await Promise.all([view.refresh(), peer.refresh()]);
  const read = vi.spyOn(session, 'overview');
  const seen = vi.fn();
  const off = view.subscribe(seen);
  expect(await select('Tea')).toMatchObject({ ok: true });
  await nextTurn();
  expect(seen).toHaveBeenCalledOnce();
  expect(view.getState().selections).toMatchObject([{ field: 'drink', value: 'Tea' }]);
  expect(peer.getState().commits).toMatchObject([{ actor: 'agent' }]);
  const first = session.head!;
  read.mockClear();
  expect(await view.emit('drinks', { rawValue: 'Coffee', encoding: { kind: 'point', field: 'drink' } })).toEqual({ ok: true });
  expect(view.getState().selections[0]?.value).toBe('Coffee');
  await nextTurn();
  expect(peer.getState().selections[0]?.value).toBe('Coffee');
  expect(read).toHaveBeenCalledTimes(2);
  expect(seen).toHaveBeenCalledTimes(2);
  expect(session.seek(first)).toMatchObject({ ok: true });
  await nextTurn();
  expect(view.getState().viewingPast).toBe(true);
  expect(view.getState().selections[0]?.value).toBe('Tea');
  expect(seen).toHaveBeenCalledTimes(3);
  expect(await view.returnToNow()).toEqual({ ok: true });
  expect(view.getState().cursor).toBe(session.head);
  expect(seen).toHaveBeenCalledTimes(4);
  expect(session.newPathAt(first, 'second')).toMatchObject({ ok: true });
  await nextTurn();
  expect(view.getState().paths.current).toBe('second');
  expect(view.getState().selections[0]?.value).toBe('Tea');
  off();
  expect(session.seek('absent')).toMatchObject({ ok: false });
  await nextTurn();
  expect(view.getState().gaps).toHaveLength(1);
  expect(seen).toHaveBeenCalledTimes(5);
  view.dispose();
  peer.dispose();
});

it('updates saved pictures, bookmarks and the data journal without a new commit', async () => {
  const { view, session, select, dashboard } = fixture();
  await select('Tea');
  await nextTurn();
  const seen = vi.fn();
  view.subscribe(seen);
  await view.bookmark('snapshot');
  expect(view.getState().bookmarks[0]?.label).toBe('snapshot');
  expect(seen).toHaveBeenCalledOnce();
  session.renameBookmark('snapshot', 'start');
  session.saveSelection('first', { live: 'all' });
  await nextTurn();
  expect(view.getState().bookmarks[0]?.label).toBe('start');
  expect(view.getState().saved[0]?.name).toBe('first');
  expect(seen).toHaveBeenCalledTimes(2);
  session.renameSaved('first', 'updated');
  await nextTurn();
  expect(view.getState().saved[0]?.name).toBe('updated');
  session.forgetSaved('updated');
  await dashboard.refresh();
  await nextTurn();
  expect(view.getState().saved).toHaveLength(0);
  expect(view.getState().journal).toHaveLength(1);
  expect(view.getState().commits).toHaveLength(1);
  view.dispose();
});

it.each(['resolve', 'reject'])('discards a stale read (%s) and coalesces a burst while busy', async mode => {
  const { view, session, select } = fixture();
  await view.refresh();
  const first = await session.overview();
  const gate = hold<typeof first>();
  const read = vi.spyOn(session, 'overview').mockImplementationOnce(() => gate.promise);
  const seen: string[] = [];
  view.subscribe(() => seen.push(String(view.getState().selections[0]?.value)));
  await select('Tea');
  await nextTurn();
  await select('Tea');
  await select('Coffee');
  await nextTurn();
  expect(read).toHaveBeenCalledOnce();
  if (mode === 'resolve') gate.resolve(first);
  else gate.reject(new Error('stale read failed'));
  await nextTurn();
  expect(seen).toEqual(['Coffee']);
  expect(read).toHaveBeenCalledTimes(2);
  view.dispose();
});

it('keeps the last good state after a failed read, retries and cancels pending work on dispose', async () => {
  const { view, session, select } = fixture();
  await view.refresh();
  const before = view.getState();
  const read = vi.spyOn(session, 'overview').mockRejectedValueOnce(new Error('unavailable'));
  await select('Tea');
  await nextTurn();
  expect(view.getState()).toBe(before);
  await select('Coffee');
  await nextTurn();
  const good = view.getState();
  expect(good.selections[0]?.value).toBe('Coffee');
  const failure = new Error('unavailable');
  read.mockRejectedValueOnce(failure);
  await expect(view.refresh()).rejects.toBe(failure);
  const last = await session.overview();
  const gate = hold<typeof last>();
  read.mockClear().mockImplementationOnce(() => gate.promise);
  await select('Tea');
  await nextTurn();
  await select('Coffee');
  view.dispose();
  gate.resolve(last);
  await nextTurn();
  await select('Tea');
  await nextTurn();
  expect(view.getState()).toBe(good);
  expect(read).toHaveBeenCalledOnce();
});

it('leaves refreshOnAction false fully manual for both local and external writes', async () => {
  const { view, select } = fixture(false);
  await view.refresh();
  await select('Tea');
  await nextTurn();
  expect(view.getState().commits).toHaveLength(0);
  await view.refresh();
  expect(view.getState().selections[0]?.value).toBe('Tea');
  await view.clear('drinks');
  expect(view.getState().selections[0]?.value).toBe('Tea');
  await view.refresh();
  expect(view.getState().selections).toEqual([]);
  view.dispose();
});

it('recovers from a failed initial projection and ignores a late notification from an unsubscribed source', async () => {
  const { session, view: initial } = fixture();
  initial.dispose();
  const observe = vi.spyOn(session, 'onSessionChange');
  const read = vi.spyOn(session, 'overview').mockRejectedValueOnce(new Error('not ready'));
  const view = createSessionView(sessionSource(session));
  await nextTurn();
  expect(view.getState().views).toHaveLength(0);
  await view.refresh();
  const snapshot = view.getState();
  expect(snapshot.views).toHaveLength(1);
  view.dispose();
  observe.mock.calls[0]![0]();
  await nextTurn();
  expect(read).toHaveBeenCalledTimes(2);
  expect(view.getState()).toBe(snapshot);
});

it('reads a refused write once even when it files a gap inside a publication', async () => {
  const { session, view } = fixture();
  await view.refresh();
  const read = vi.spyOn(session, 'overview');
  const outcome = await view.emit('drinks', { rawValue: 'Tea', encoding: { kind: 'point', field: 'absent' } });
  expect(outcome.ok).toBe(false);
  expect(view.getState().gaps).toHaveLength(1);
  expect(view.getState().commits).toHaveLength(0);
  await nextTurn();
  expect(read).toHaveBeenCalledOnce();
  view.dispose();
});
