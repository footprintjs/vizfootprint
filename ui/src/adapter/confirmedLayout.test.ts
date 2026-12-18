import { expect, it, vi } from 'vitest';
import { networkDashboard } from './network.fixture.js';
import { createSessionView, pollingSource, sessionSource } from './sessionView.js';

const note = { scope: 'desk', prop: 'order', value: 'nodes', words: 'Show the nodes' };

it('lands a confirmed layout on the refreshed user view and reads it back immediately', async () => {
  const session = networkDashboard().createSession();
  const view = createSessionView(sessionSource(session));
  await view.refresh();
  const at = view.getState();
  expect(await view.setLayoutNote(note, { at, as: 'user' })).toEqual({ ok: true });
  expect(view.getState().layouts?.desk).toEqual({ order: 'nodes' });
  expect(view.getState().commits).toMatchObject([{
    parent: at.cursor, actor: 'user', intent: note.words, viewId: 'layout:desk', field: 'order', value: 'nodes',
  }]);
  expect((await view.setLayoutNote(note, { at, as: 'user' })).ok).toBe(false);
  expect(session.log.records).toHaveLength(1);
});

it.each([
  { as: 'agent' as const },
  { as: 'system' as const },
  { as: 'user' as const, refreshOnAction: false },
])('refuses viewer confirmation on an incompatible session view %o before dispatch', async options => {
  const session = networkDashboard().createSession();
  const view = createSessionView(sessionSource(session), options);
  await view.refresh();
  const dispatch = vi.spyOn(session, 'dispatch');
  expect((await view.setLayoutNote(note, { at: view.getState(), as: 'user' })).ok).toBe(false);
  expect(dispatch).not.toHaveBeenCalled();
  expect(session.log.records).toHaveLength(0);
  // Without confirmation the original, actor-specific layout request is unchanged.
  expect(await view.setLayoutNote(note)).toEqual({ ok: true });
  expect(dispatch).toHaveBeenCalledExactlyOnceWith({
    verb: 'navigate', viewId: 'layout:desk', field: 'order', value: 'nodes',
    cause: { requestedBy: options.as, computedBy: options.as, intent: note.words },
  }, { as: options.as });
  expect(session.log.records).toHaveLength(1);
});

it('cannot turn an agent action into a viewer confirmation by matching the agent role', async () => {
  const session = networkDashboard().createSession();
  const view = createSessionView(sessionSource(session), { as: 'agent' });
  await view.refresh();
  // @ts-expect-error Confirmation belongs to a viewer, including for untyped callers.
  expect((await view.setLayoutNote(note, { at: view.getState(), as: 'agent' })).ok).toBe(false);
  expect(session.log.records).toHaveLength(0);
});

it('refuses a polled snapshot without sending a layout request', async () => {
  const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ records: [] }));
  const view = createSessionView(pollingSource({ fetchImpl }));
  await view.refresh();
  fetchImpl.mockClear();
  expect((await view.setLayoutNote(note, { at: view.getState(), as: 'user' })).ok).toBe(false);
  expect(fetchImpl).not.toHaveBeenCalled();
});

it('refuses an unrefreshed view and a replaced snapshot even at the same cursor', async () => {
  const session = networkDashboard().createSession();
  const view = createSessionView(sessionSource(session));
  expect((await view.setLayoutNote(note, { at: view.getState(), as: 'user' })).ok).toBe(false);
  await view.refresh();
  const at = view.getState();
  await view.refresh();
  expect(view.getState().cursor).toBe(at.cursor);
  expect((await view.setLayoutNote(note, { at, as: 'user' })).ok).toBe(false);
  const last = view.getState();
  view.dispose();
  expect((await view.setLayoutNote(note, { at: last, as: 'user' })).ok).toBe(false);
  expect(session.log.records).toHaveLength(0);
});

it('lets the session reject a stale asOf when a second view has already written', async () => {
  const session = networkDashboard().createSession();
  // Simulate a delayed notification so the stale approval reaches the session guard.
  vi.spyOn(session, 'onSessionChange').mockReturnValueOnce(() => {});
  const viewer = createSessionView(sessionSource(session));
  const other = createSessionView(sessionSource(session));
  await viewer.refresh();
  await other.refresh();
  const at = viewer.getState();
  const { asOf } = await session.overview();
  expect(await other.setLayoutNote({ ...note, value: 'edges', words: 'Show the edges' })).toEqual({ ok: true });
  expect(viewer.getState()).toBe(at);
  const result = await viewer.setLayoutNote(note, { at, as: 'user' });
  expect(result.ok === false && result.sentence).toContain(asOf);
  expect(session.log.records).toHaveLength(1);
  expect((await session.overview()).layouts.desk).toEqual({ order: 'edges' });
});

it('cannot revive a disposed viewer with a pending refresh or another explicit read', async () => {
  const session = networkDashboard().createSession();
  const view = createSessionView(sessionSource(session));
  await view.refresh();
  const at = view.getState();
  const pending = view.refresh();
  view.dispose();
  await pending;
  const dispatch = vi.spyOn(session, 'dispatch');
  for (const snapshot of [view.getState(), await view.refresh().then(view.getState)]) {
    expect((await view.setLayoutNote(note, { at: snapshot, as: 'user' })).ok).toBe(false);
    expect(snapshot).toBe(at);
  }
  expect(dispatch).not.toHaveBeenCalled();
  expect(session.log.records).toHaveLength(0);
});

it('never applies a confirmation to a different path sharing the exact same cursor', async () => {
  const session = networkDashboard().createSession();
  const first = createSessionView(sessionSource(session));
  const other = createSessionView(sessionSource(session));
  await first.refresh();
  await first.setLayoutNote(note);
  const at = first.getState();
  const next = { ...note, value: 'edges', words: 'Show the edges' };
  const before = await session.overview();
  await other.newPathAt(at.cursor!, 'second');
  expect((await session.overview()).asOf).toBe(before.asOf);
  expect(other.getState().paths.current).toBe('second');
  expect((await first.setLayoutNote(next, { at, as: 'user' })).ok).toBe(false);
  expect(session.log.records).toHaveLength(1);
  await first.refresh();
  expect((await first.setLayoutNote(next, { at: first.getState(), as: 'user' })).ok).toBe(true);
  expect(first.getState().paths.current).toBe('second');
  expect(first.getState().layouts?.desk).toEqual({ order: 'edges' });
});

it('distinguishes detached and attached approvals at the same tip', async () => {
  const session = networkDashboard().createSession();
  const view = createSessionView(sessionSource(session));
  await view.refresh();
  await view.setLayoutNote(note);
  const at = view.getState();
  session.seek(at.cursor!);
  expect((await view.setLayoutNote(note, { at, as: 'user' })).ok).toBe(false);
  await view.refresh();
  expect(view.getState().paths.current).toBe(null);
  const next = { ...note, value: 'edges', words: 'Show the edges' };
  expect((await view.setLayoutNote(next, { at: view.getState(), as: 'user' })).ok).toBe(true);
  expect(session.log.records).toHaveLength(2);
});
