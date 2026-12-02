import { expect, it } from 'vitest';
import { grantPathEventOrigins, openOrderedHistory } from 'vizfootprint/session';
import { vizAsTools } from 'vizfootprint/agent';
import { allow, create, fresh, identity, portFor, read, unavailable } from './public.fixture.mjs';

it('requires both native enrollment and a live exact-position registration', async () => {
  const ordinary = openOrderedHistory(create(),identity);
  expect(() => grantPathEventOrigins(ordinary,[])).toThrow();
  expect(() => vizAsTools(ordinary.session,{pathEventOrigins:true})).toThrow(/exact-position/);
  const grant = {session:ordinary.session,reader:'r',revision:'one'};
  expect(await read(portFor(ordinary,()=>grant))).toEqual(unavailable);

  const {history,session} = await fresh();
  session.switchPath('main','user');
  const all = allow(history);
  const ordinaryFields = {...all,pathEventOrigins:undefined};
  expect((await read(portFor(history,()=>ordinaryFields))).paths.events.at(-1).origin).toBeUndefined();
  const unenrolledPort = vizAsTools(session,{readPosition:()=>all});
  expect((await read(unenrolledPort)).paths.events.at(-1).origin).toBeUndefined();
  expect(() => grantPathEventOrigins({...history},[])).toThrow();
});
