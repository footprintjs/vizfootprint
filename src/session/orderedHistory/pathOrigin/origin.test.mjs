import { it, expect } from 'vitest';
import { vizAsTools } from 'vizfootprint/agent';
import * as api from 'vizfootprint/session';
import { create, identity, other } from '../undo/public.fixture.mjs';

it('associates two moves to the same tip with the exact recorded actors and IDs', async () => {
  const session = create();
  const history = api.openOrderedHistory(session, identity, {pathEventOrigins: true});
  await other(session);
  const tip = session.cursor();
  session.seek(tip, 'user');
  session.switchPath('main', 'agent');
  const rows = [history.at(1), history.at(2)];
  const grant = { session, reader:'one', revision:'1', pathEventOrigins:
    api.grantPathEventOrigins(history, rows.map(row => ({actId:row.id, by:true, id:true}))) };
  const port = vizAsTools(session, {pathEventOrigins:true, readPosition:()=>grant});
  const answer = await port.call('viz.whats_here');
  expect(answer.paths.events.slice(-2).map(event => event.origin)).toEqual(rows.map(row => ({actId:row.id, by:row.by})));
  expect((await session.overview()).paths.events.some(event => 'origin' in event)).toBe(false);
});
