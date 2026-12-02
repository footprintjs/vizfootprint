import { expect, it, vi } from 'vitest';
import { openWalkSelectionReader } from '../../agent/index.js';
import { edges, selectWalk, walkSession } from '../../agent/walkSelection/fixture.coverage.helpers.js';
import { registerRecordIndex } from '../../log/recordIndex.js';
import { activeWalkCommit, findSettledWalk, settleWalk } from './source.js';

const tool = 'viz.selection_value';
const unavailable = { ok: false, reason: 'WALK_SELECTION_UNAVAILABLE' };
const start = (commitId: string) => JSON.stringify({ viewId: edges, commitId });

it('admits the settled native commit and rejects mid-publication, replay and direct append', async () => {
  const session = walkSession();
  let during: unknown = 'observer not called';
  const off = session.log.port.listen(() => {
    const commitId = activeWalkCommit(session, edges);
    expect(commitId).toBeDefined();
    during = findSettledWalk(session, { viewId: edges, commitId: commitId! });
  });
  const actual = await selectWalk(session);
  off();
  expect(during).toBeUndefined();
  const grant = Object.freeze({ session, reader: 'native', allows: () => true });
  const reader = openWalkSelectionReader(session, { currentGrant: () => grant, overviewMaxBytes: 16_000 });
  expect(await reader.call(tool, start(actual.id))).toMatchObject({ ok: true, ids: ['flu', 'cold', 'strep'] });
  expect(findSettledWalk(session, { viewId: edges, commitId: actual.id })?.record).toBe(actual);
  expect(Object.isFrozen(actual.value)).toBe(true);
  expect(Object.isFrozen((actual.value as { ids: unknown[] }).ids)).toBe(true);

  const replay = walkSession();
  expect((await replay.replay(session.log.records)).ok).toBe(true);
  const replayGrant = Object.freeze({ ...grant, session: replay });
  const replayReader = openWalkSelectionReader(replay, { currentGrant: () => replayGrant, overviewMaxBytes: 16_000 });
  expect(activeWalkCommit(replay, edges)).toBe(actual.id);
  expect(await replayReader.call(tool, start(actual.id))).toEqual(unavailable);

  const direct = session.log.commit({
    id: 'direct-lookalike', parent: actual.id, viewId: edges, kind: 'neighbourhood', field: actual.field,
    fields: actual.fields!, actorMeta: actual.actorMeta, cause: actual.cause, value: actual.value,
  }).record;
  expect(direct.value).toEqual(actual.value);
  expect(await reader.call(tool, start(direct.id))).toEqual(unavailable);
});

it('withholds a prepared reply when exact canonical ownership changes before delivery', async () => {
  const session = walkSession();
  const actual = await selectWalk(session);
  const grant = Object.freeze({ session, reader: 'native', allows: () => true });
  const reader = openWalkSelectionReader(session, { currentGrant: () => grant, overviewMaxBytes: 16_000 });
  const prepared = await reader.prepare(tool, start(actual.id));
  expect(prepared).toBeDefined();
  registerRecordIndex(session.log, new Map([[actual.id, { ...actual }]]));
  expect(reader.send(prepared!)).toBe(false);
  expect(reader.receive()).toBeUndefined();
  expect(await reader.call(tool, start(actual.id))).toEqual(unavailable);
});

it('preserves the settled native path question without a connection', async () => {
  const session = walkSession();
  const outcome = await session.dispatch({
    verb: 'select', viewId: edges, field: 'source', seed: 'flu', walk: { derivation: 'path', to: 'isolated' },
    cause: { requestedBy: 'user', computedBy: 'user' },
  });
  expect(outcome.ok).toBe(true);
  if (!outcome.ok || !outcome.commit) throw new Error('fixture path did not land');
  const grant = Object.freeze({ session, reader: 'native', allows: () => true });
  const reader = openWalkSelectionReader(session, { currentGrant: () => grant, overviewMaxBytes: 16_000 });
  const page = await reader.call(tool, start(outcome.commit.id));
  expect(page).toMatchObject({ ok: true, ids: ['flu', 'isolated'],
    question: { seed: 'flu', to: 'isolated', derivation: 'path', hops: null } });
});

it('refuses an oversized array even if a broken internal owner marks it settled', async () => {
  const session = walkSession();
  const a = await selectWalk(session);
  const broken = { ...a, value: { seed: 'flu', derivation: 'component', hops: 1, ids: new Array(10_001) } };
  registerRecordIndex(session.log, new Map([[a.id, broken]]));
  settleWalk(session, broken);
  expect(findSettledWalk(session, { viewId: edges, commitId: a.id })).toBeUndefined();
});

it.each(['lookup', 'return', 'enqueue'] as const)(
  'uses the original private owner for a historical read at %s', async (boundary) => {
    const session = walkSession();
    const a = await selectWalk(session);
    await selectWalk(session, 'strep');
    const log = session.log;
    const descriptor = Object.getOwnPropertyDescriptor(session, 'log')!;
    const publicRead = vi.fn(() => log);
    const watchPublicLog = () => Object.defineProperty(session, 'log', { configurable: true, get: publicRead });
    let remainingPolicyChecks = Infinity;
    const grant = Object.freeze({
      session, reader: 'historical', allows: () => {
        if (--remainingPolicyChecks === 0) watchPublicLog();
        return true;
      },
    });
    const reader = openWalkSelectionReader(session, { currentGrant: () => grant, overviewMaxBytes: 16_000 });
    try {
      if (boundary === 'lookup') {
        watchPublicLog();
        expect(await reader.call(tool, start(a.id))).toMatchObject({ ok: true, commitId: a.id, ids: ['flu', 'cold', 'strep'] });
      } else {
        const first = await reader.call(tool, start(a.id));
        const args = JSON.stringify({ read: first.read, offset: 1 });
        if (boundary === 'return') {
          remainingPolicyChecks = 2;
          expect(await reader.call(tool, args)).toMatchObject({ ok: true, commitId: a.id, ids: ['cold', 'strep'] });
        } else {
          const prepared = await reader.prepare(tool, args);
          expect(prepared).toBeDefined();
          remainingPolicyChecks = 1;
          expect(reader.send(prepared!)).toBe(true);
          expect(JSON.parse(reader.receive()!)).toMatchObject({ ok: true, commitId: a.id, ids: ['cold', 'strep'] });
        }
        expect(remainingPolicyChecks).toBe(0);
      }
      expect(publicRead).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(session, 'log', descriptor);
    }
  },
);

it('requires the concrete owner and a canonical record before recording settlement', async () => {
  const session = walkSession();
  const actual = await selectWalk(session);
  const address = { viewId: edges, commitId: actual.id };
  const unregistered = Object.create(session) as typeof session;
  settleWalk(unregistered, actual);
  expect(findSettledWalk(unregistered, address)).toBeUndefined();
  expect(findSettledWalk(session, address)?.record).toBe(actual);

  const unpublished = { ...actual };
  settleWalk(session, unpublished);
  registerRecordIndex(session.log, new Map([[actual.id, unpublished]]));
  expect(findSettledWalk(session, address)).toBeUndefined();
});
