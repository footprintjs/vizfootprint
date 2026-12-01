import { expect, it, vi } from 'vitest';
import { applySurfaceDelta, vizAsTools } from 'vizfootprint/agent';
import { allow, fresh, other, read } from './public.fixture.mjs';

const cap = 16000;
const strict = { budgetedOverview: true };
const bytes = value => Buffer.byteLength(JSON.stringify(value));
const refusal = { ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE' };

async function moved() {
  const { session, history } = await fresh();
  await other(session, 'B');
  expect(session.seek('s1', 'user').ok).toBe(true);
  expect(session.switchPath('main', 'agent').ok).toBe(true);
  const grant = { ...allow(history), overviewPartSizes: true };
  return { session, history, grant };
}

function serve(session, current, overviewMaxBytes = cap) {
  return vizAsTools(session, { pathEventOrigins: true, readPosition: current, overviewMaxBytes });
}

it('reconstructs authorized switch origins and keeps partial replies out of the baseline', async () => {
  const { session, history, grant } = await moved();
  const port = serve(session, () => grant);
  const held = await read(port);
  expect(held.overviewCoverage).toBe('complete');
  expect(held.paths.events.slice(-2).map(event => event.origin)).toEqual(
    [history.at(2), history.at(3)].map(({ id, by }) => ({ actId: id, by })),
  );
  expect(bytes(held)).toBeLessThanOrEqual(cap);
  const raw = await read(vizAsTools(session));
  expect(raw.paths).toEqual((await session.overview()).paths);
  expect(raw.paths.events.every(event => event.origin === undefined)).toBe(true);

  expect(session.bookmark('after both moves', undefined, 'user').ok).toBe(true);
  const subset = await read(port, { of: ['paths'], since: held.basis.readPosition });
  expect(subset.overviewCoverage).toBe('partial');
  expect(subset.paths).toEqual(held.paths);
  expect(subset.basis.readPosition).toBeUndefined();
  expect(applySurfaceDelta(held, subset, strict).ok).toBe(false);

  const current = await read(port);
  const delta = await read(port, { since: held.basis.readPosition });
  expect(delta.overviewCoverage).toBe('delta');
  expect(current.asOf).toBe(held.asOf);
  expect(current.basis.readPosition).not.toBe(held.basis.readPosition);
  expect(JSON.stringify(applySurfaceDelta(held, delta, strict).answer)).toBe(JSON.stringify(current));
  expect(applySurfaceDelta(current, delta, strict).ok).toBe(false);

  const limited = await read(serve(session, () => grant, bytes(current) - 1));
  expect(bytes(limited)).toBeLessThan(bytes(current));
  expect(limited.overviewCoverage).toBe('partial');
  expect(limited.basis.readPosition).toBeUndefined();
  expect(applySurfaceDelta(held, limited, strict).ok).toBe(false);
});

it('drops a held read on narrower origin permission and serves a fresh complete replacement', async () => {
  const { session, history, grant } = await moved();
  const port = serve(session, () => grant);
  const held = await read(port);
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  const original = session.overview.bind(session);
  vi.spyOn(session, 'overview').mockImplementationOnce(async (...args) => {
    const value = await original(...args);
    entered.resolve();
    await release.promise;
    return value;
  });
  const pending = read(port, { since: held.basis.readPosition });
  await entered.promise;
  grant.pathEventOrigins = allow(history, []).pathEventOrigins;
  release.resolve();
  expect(await pending).toEqual(refusal);

  const replacement = await read(port, { since: held.basis.readPosition });
  expect(replacement.since).toMatchObject({ served: 'full', reason: 'not-held' });
  expect(replacement.basis.readPosition).not.toBe(held.basis.readPosition);
  const rebuilt = applySurfaceDelta(held, replacement, strict);
  expect(rebuilt.ok).toBe(true);
  expect(rebuilt.answer.paths.events.every(event => event.origin === undefined)).toBe(true);
  expect(JSON.stringify(rebuilt.answer)).toBe(JSON.stringify(await read(port)));
});

it('rechecks the origin grant before publishing a budgeted position and rejects a foreign grant', async () => {
  const { session, history, grant } = await moved();
  const restricted = allow(history, []);
  let checks = 0;
  const port = serve(session, () => {
    if (++checks === 3) grant.pathEventOrigins = restricted.pathEventOrigins;
    return grant;
  });
  const uuid = 'aaaaaaaa-aaaa-4000-8000-000000000000';
  const allocate = vi.spyOn(crypto, 'randomUUID').mockReturnValueOnce(uuid);
  try {
    expect(await read(port)).toEqual(refusal);
    expect(allocate).toHaveBeenCalledOnce();
    const next = await read(port, { since: 'r-' + uuid });
    expect(next.since.served).toBe('full');
    expect(next.basis.readPosition).not.toBe('r-' + uuid);
  } finally {
    allocate.mockRestore();
  }
  const foreign = await fresh();
  expect(await read(serve(session, () => ({ ...grant, pathEventOrigins: allow(foreign.history).pathEventOrigins })))).toEqual(refusal);
});
