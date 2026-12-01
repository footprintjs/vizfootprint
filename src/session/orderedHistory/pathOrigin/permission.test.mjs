import { expect, it, vi } from 'vitest';
import { applySurfaceDelta, vizAsTools } from 'vizfootprint/agent';
import { allow, fresh, portFor, read, rows, unavailable } from './public.fixture.mjs';

it('requires both fields for the exact occurrence and retains exact-position reconstruction', async () => {
  const { session, history } = await fresh();
  session.switchPath('main','user');
  session.bookmark('between', undefined, 'agent');
  session.switchPath('main','agent');
  session.switchPath('main');
  expect(JSON.parse((await history.checkpoint()).body).entries.at(-1)).not.toHaveProperty('pathOrigin');
  const moves = rows(history).filter(row => row.kind === 'switch-path');
  const origins = answer => answer.paths.events.filter(e => e.type === 'switch').map(e => e.origin);
  for (const [by, id] of [[true,false],[false,true],[true,true]]) {
    const grant = allow(history, moves.slice(1).map(row => ({actId:row.id, by, id})));
    const port = portFor(history, () => grant);
    const expected = [undefined, by && id ? {actId:moves[1].id,by:'agent'} : undefined, undefined];
    const prior = await read(port);
    expect(origins(prior)).toEqual(expected);
    expect(origins(await read(port, {of:['paths']}))).toEqual(expected);
    session.bookmark('later ' + by + id, undefined, 'user');
    const delta = await read(port, {since:prior.basis.readPosition});
    expect(delta.since.served).toBe('delta');
    const rebuilt = applySurfaceDelta(prior,delta);
    expect(JSON.stringify(rebuilt.answer)).toBe(JSON.stringify(await read(port)));
  }
  expect(origins(await read(vizAsTools(session)))).toEqual([undefined,undefined,undefined]);
});

it.each(['withdraw','narrow','replace reader','regenerate'])('withholds a held read on %s and lets a fresh call proceed', async change => {
  const { history, session } = await fresh();
  session.seek('s1','user');
  let current = allow(history);
  const port = portFor(history, () => current);
  const before = await read(port);
  const entered = Promise.withResolvers(), release = Promise.withResolvers();
  const native = session.overview.bind(session);
  vi.spyOn(session,'overview').mockImplementationOnce(async (...args) => {
    const full = await native(...args);
    entered.resolve(); await release.promise; return full;
  });
  const pending = read(port);
  await entered.promise;
  if (change === 'withdraw') current = undefined;
  else if (change === 'narrow') current.pathEventOrigins = allow(history, []).pathEventOrigins;
  else if (change === 'replace reader') current.reader = 'another';
  else current = allow(history);
  release.resolve();
  expect(await pending).toEqual(unavailable);
  if (!current) current = allow(history, []);
  const next = await read(port,{since:before.basis.readPosition});
  expect(next.since.served).toBe('full');
  expect(next.paths.events.at(-1).origin?.by).toBe(['regenerate','replace reader'].includes(change) ? 'user' : undefined);
});

it('rechecks before remembering a position and refuses another session’s grant', async () => {
  const {history, session} = await fresh();
  session.seek('s1','user');
  const full = allow(history), restricted = allow(history, []);
  let calls = 0;
  const port = portFor(history, () => ++calls < 3 ? full : restricted);
  expect(await read(port)).toEqual(unavailable);
  const next = await read(port);
  expect(next.paths.events.at(-1).origin).toBeUndefined();
  const foreign = await fresh();
  expect(await read(portFor(history, () => ({...full, pathEventOrigins:allow(foreign.history).pathEventOrigins})))).toEqual(unavailable);
});
