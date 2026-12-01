import { expect, it } from 'vitest';
import { vizAsTools } from 'vizfootprint/agent';
import { createSessionView, sessionSource } from '../../../../ui/src/adapter/sessionView.ts';
import { nativeEntries } from '../nativeEntries.js';
import { pathRecorder } from './state.js';
import { fresh, other, pointer, portFor, read, recover } from './public.fixture.mjs';

it.each([['user','agent'],['agent','user']])('pairs %s Back before a reentrant %s switch at publication', async (back, next) => {
  const {history,session} = await fresh();
  session.newPathAt('s1','study','user');
  await other(session,'B');
  const view = createSessionView(sessionSource(session),{as:back});
  const port = vizAsTools(session,{as:next});
  await view.refresh();
  let outer, inner;
  const handles = [];
  function remember() {
    const event = session.refs.events().at(-1);
    const row = nativeEntries.get(history).at(-1);
    expect(Object.isFrozen(event) && Object.isFrozen(row)).toBe(true);
    expect(pathRecorder(session).pairs.events.get(event)).toBe(row);
    handles.push({event, row});
  }
  const unsubscribe = view.subscribe(() => {
    if (!outer && session.cursor() === 's1') {
      remember();
      outer = history.checkpoint();
      inner = port.call('viz.paths',{action:'switch',name:'main'});
    }
  });
  try {
    expect((await view.stepBack()).ok).toBe(true);
    expect(await inner).toEqual({ok:true,name:'main',cursor:'s1'});
    remember();
    expect(handles.map(({row}) => [row.kind,row.by,row.at,row.to])).toEqual([
      ['seek',back,'s2','s1'], ['switch-path',next,'s1','s1'],
    ]);
    expect(handles[1].event.ts).toBe(handles[0].event.ts+1);
    expect(handles[0].row.id).not.toBe(handles[1].row.id);
    const cuts = [await outer, await history.checkpoint()];
    for (const [index, cut] of cuts.entries()) {
      const cold = await recover(cut,pointer(history));
      const original = handles.slice(0,index+1);
      const paths = (await read(portFor(cold))).paths;
      expect(paths.events.slice(-original.length)).toEqual(original.map(({event,row}) =>
        ({...event,origin:{actId:row.id,by:row.by}})));
      expect(cold.length).toBe(4+index);
    }
  } finally { unsubscribe(); view.dispose(); }
});
