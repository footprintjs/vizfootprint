import { expect, it } from 'vitest';
import { openOrderedHistory, restoreOrderedHistory } from 'vizfootprint/session';
import { bind, digest, issue, memoryStore, response } from '../undo/public.fixture.mjs';
import { create, fresh, identity, other, pointer, portFor, read, recover, rows } from './public.fixture.mjs';

function seal(parsed) {
  const body = JSON.stringify(parsed);
  return { body, sha256: digest(body) };
}

it.each([2,3])('discards receipt-shaped extras across promotion of version %i and a second reopen', async version => {
  const session = create();
  const undo = version === 3;
  const options = undo ? {nativeUndo:true} : undefined;
  const history = openOrderedHistory(session, identity, options);
  await other(session);
  session.seek('s1','user');
  const raw = JSON.parse((await history.checkpoint()).body);
  const row = raw.entries.at(-1);
  row.pathOrigin = {id:row.id,witness:row.witness,by:'user',from:'s1',kind:'seek',ordinal:1,type:'switch',path:null,target:'s1'};
  const saved = seal(raw);
  const ordinary = await restoreOrderedHistory(create, identity, saved.body, saved.sha256, options);
  expect(ordinary.at(1)).not.toHaveProperty('pathOrigin');
  const promoted = await recover(saved,pointer(history,version),undo);
  promoted.session.switchPath('main','agent');
  const next = await promoted.checkpoint();
  expect(JSON.parse(next.body).entries[1]).not.toHaveProperty('pathOrigin');
  for (const h of [promoted, await recover(next,pointer(promoted),undo)]) {
    const moves = (await read(portFor(h))).paths.events.filter(e => e.type === 'switch');
    expect(moves.map(e=>e.origin)).toEqual([undefined,{actId:h.at(2).id,by:'agent'}]);
    expect(rows(h)).toEqual([history.at(0), history.at(1), promoted.at(2)]);
    const reader = bind(h, memoryStore(), {mode:'ordinary'});
    const page = await response(h, reader, issue(reader));
    expect(page.acts.map(act => act.kind)).toEqual(['select','seek','switch-path']);
    expect(JSON.stringify({page,rows:rows(h)})).not.toMatch(/"witness"|"pathOrigin"|"origin"/);
  }
  await expect(restoreOrderedHistory(create, identity, next.body, next.sha256, options)).rejects.toThrow();
});

it('rejects a crossed lineage, profile, digest or same-destination receipt', async () => {
  const {session,history} = await fresh();
  session.switchPath('main','user');
  session.switchPath('main','agent');
  const trusted = pointer(history), saved = await history.checkpoint();
  await expect(recover(saved,{...trusted,lineage:crypto.randomUUID()})).rejects.toThrow();
  await expect(recover(saved,{...trusted,dashboardRevision:'different'})).rejects.toThrow();
  await expect(recover(saved,{...trusted,version:2})).rejects.toThrow();
  await expect(recover(saved,trusted,true)).rejects.toThrow();
  await expect(recover({...saved,sha256:'invalid'},trusted)).rejects.toThrow();
  const raw = JSON.parse(saved.body);
  const [one,two] = raw.entries.slice(-2);
  [one.pathOrigin,two.pathOrigin] = [two.pathOrigin,one.pathOrigin];
  await expect(recover(seal(raw),trusted)).rejects.toThrow(/path-origin/);
});

it('excludes automatic discard at the same destination and admits an audited ordinary refusal', async () => {
  const {session,history} = await fresh();
  await other(session,'B');
  session.seek('s1','user');
  expect(session.discardFromHere({as:'agent'}).ok).toBe(true);
  session.switchPath('main','agent');
  expect(session.switchPath('missing','user').ok).toBe(false);
  const restored = await recover(await history.checkpoint(),pointer(history));
  for (const h of [history,restored]) {
    const matches = (await read(portFor(h))).paths.events.filter(e => e.type === 'switch' && e.to === 'main' && e.at === 's1');
    expect(matches.length).toBe(2);
    expect(matches[0].ts).toBeLessThan(matches[1].ts);
    expect(matches.map(e=>e.origin)).toEqual([undefined,{actId:h.at(h.length-2).id,by:'agent'}]);
    expect(h.at(h.length-1)).toMatchObject({kind:'refused',by:'user'});
  }
});
