import { expect, it, vi } from 'vitest';
import { openOrderedHistory } from 'vizfootprint/session';
import { create, identity, other } from '../undo/public.fixture.mjs';

async function twoCommits(session) {
  await other(session, 'A');
  await other(session, 'B');
}

it.each(['off', 'ordinary', 'nativeUndo'])('preserves public cursor access for the %s history profile', async profile => {
  const session = create();
  if (profile !== 'off') openOrderedHistory(session, identity, {nativeUndo: profile === 'nativeUndo'});
  await twoCommits(session);
  const start = session.refs.events().length;
  const nativeCursor = session.cursor.bind(session);
  const samples = [];
  const spy = vi.spyOn(session, 'cursor').mockImplementation(() => {
    const cursor = nativeCursor();
    samples.push({cursor, events:session.refs.events().length - start});
    return cursor;
  });
  try {
    expect(session.seek('s1', 'user')).toEqual({ok:true, cursor:'s1'});
    expect(session.switchPath('main', 'agent')).toEqual({ok:true, name:'main', cursor:'s2'});
    expect(samples).toEqual(profile === 'off' ? [] : [
      {cursor:'s2', events:0},  // seek appends its row before the ref event
      {cursor:'s1', events:2},  // named switch appends its row after the ref event
    ]);
  } finally { spy.mockRestore(); }
});
