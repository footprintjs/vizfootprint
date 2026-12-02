import { expect, it, vi } from 'vitest';
import { openOrderedHistory } from 'vizfootprint/session';
import { create, identity, other, pointer, portFor, read, recover } from './public.fixture.mjs';

it('pairs each enrolled move with its native starting cursor even if the public accessor is replaced', async () => {
  const session = create();
  const history = openOrderedHistory(session, identity, {pathEventOrigins:true});
  await other(session, 'A');
  await other(session, 'B');
  const spy = vi.spyOn(session, 'cursor').mockImplementation(() => { throw Error('public cursor invoked'); });
  try {
    expect(session.seek('s1', 'user').ok).toBe(true);
    expect(session.switchPath('main', 'agent').ok).toBe(true);
    expect(spy).not.toHaveBeenCalled();
  } finally { spy.mockRestore(); }

  const moves = [history.at(2), history.at(3)];
  expect(moves.map(row => [row.kind, row.at, row.to, row.by])).toEqual([
    ['seek', 's2', 's1', 'user'], ['switch-path', 's1', 's2', 'agent'],
  ]);
  const events = session.refs.events().slice(-2);
  const expected = events.map((event, i) => ({...event, origin:{actId:moves[i].id, by:moves[i].by}}));
  const cold = await recover(await history.checkpoint(), pointer(history));
  for (const h of [history, cold]) {
    expect([h.at(2), h.at(3)]).toEqual(moves);
    expect((await read(portFor(h))).paths.events.slice(-2)).toEqual(expected);
  }
});
