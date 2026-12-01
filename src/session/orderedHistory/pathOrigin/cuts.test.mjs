import { expect, it } from 'vitest';
import { fresh, other, pointer, portFor, read, recover } from './public.fixture.mjs';

it('makes the complete pair checkpointable at native return, before yielding', async () => {
  const {history,session} = await fresh();
  session.seek('s1','user');
  const outer = history.checkpoint();
  session.switchPath('main','agent');
  const both = history.checkpoint();
  for (const [index,cut] of [await outer,await both].entries()) {
    const expected = ['user','agent'].slice(0,index+1);
    const cold = await recover(cut,pointer(history));
    const answer = await read(portFor(cold));
    expect(answer.paths.events.filter(e=>e.origin).map(e=>e.origin.by)).toEqual(expected);
  }
});

it('keeps a missing seek checkpointable and a fork unattributed', async () => {
  const {history,session} = await fresh();
  expect(session.seek('missing','agent').ok).toBe(false);
  await other(session,'B');
  expect((await session.dispatch({verb:'fork',fromCommitId:'s1',cause:{requestedBy:'user',computedBy:'user'}})).ok).toBe(true);
  const cold = await recover(await history.checkpoint(),pointer(history));
  for (const h of [history,cold]) {
    expect(h.at(1).kind).toBe('refused');
    expect(h.at(3).kind).toBe('fork');
    const events = (await read(portFor(h))).paths.events;
    expect(events.at(-1)).toMatchObject({type:'switch',to:null,at:'s1'});
    expect(events.some(event=>event.origin)).toBe(false);
  }
});
