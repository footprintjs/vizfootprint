import { expect, it, vi } from 'vitest';
import { createVizDashboardAssistant } from './screenAssistant.js';

function setup() {
  const read = (omittedCharts: number, viewId = 'group') =>
    ({ revision: 2, omittedCharts, dataVersion: 5, charts: [{ viewId }] });
  let state = read(1);
  const forTurn = vi.fn((_prior?: typeof state): {revision: number; kind?: string; omittedCharts?: number; charts?: typeof state.charts; focus?: unknown; base?: number; changed?: unknown} =>
    ({ kind: 'full', ...state }));
  const app = createVizDashboardAssistant({ read: () => state, forTurn }, {
    charts: [{viewId:'group', field:'q', title:'Count', unit:'rows'}],
    revision: () => 'can-read', allowPartial: true,
    focus: () => ({viewId:'group', rowCount:1, label:'A'}),
  });
  return {app,forTurn,read:()=> state,show(n:number, id?:string) {state=read(n,id);}};
}
it('withholds actions, prior focus, reads and ranks until the next complete picture', async () => {
  const {app,forTurn,show} = setup();
  show(0);
  app.prepare().acknowledge({viewId:'group',label:'A'});
  show(2);
  const turn = await app.prepareWithMeasurements(true, {keepDelivered:true});
  expect(forTurn).toHaveBeenLastCalledWith(undefined);
  expect(turn.packet).toMatchObject({kind:'full', omittedCharts:2});
  expect(turn.packet.focus).toBeUndefined();
  expect(turn.tools).toEqual([]);
  expect(turn.system).toContain('never rank');
  expect(turn.measurements).toEqual({ok:false,reason:'incomplete'});
  expect(turn.leaders('c1').ok).toBe(false);
  expect(await turn.call('chart_context')).toEqual({ok:false,reason:'incomplete'});
  expect(await turn.call('point_at_mark')).toEqual({ok:false,reason:'incomplete'});
  turn.acknowledge();
  show(0);
  const next = app.prepare(true);
  expect(forTurn).toHaveBeenLastCalledWith(undefined);
  expect(next.tools.length).toBeGreaterThan(0);
  expect(next.packet.focus?.lastDelivered).toBeNull();
  app.dispose();
});
it('rejects malformed, mixed and out-of-grant partial snapshots', () => {
  const {app,forTurn,show,read} = setup();
  for (const omitted of [0.5, -1, Number.MAX_SAFE_INTEGER]) {
    show(omitted);
    expect(()=>app.prepare()).toThrow('View unavailable');
  }
  show(1,'unknown');
  expect(()=>app.prepare()).toThrow('View unavailable');
  show(1);
  for (const bad of [{}, {kind:'delta'}, {kind:'full'}, {kind:'full', omittedCharts:2},
      {kind:'full', omittedCharts:1}, {kind:'full', omittedCharts:1, charts:[{viewId:'unauthorized'}]},
      ...[{focus:{}},{base:2},{changed:[]}].map(extra=>({kind:'full',omittedCharts:1, charts:read().charts,...extra}))]) {
    forTurn.mockReturnValueOnce({revision:2,...bad});
    expect(()=>app.prepare()).toThrow('View unavailable');
  }
  app.dispose();
});

it('rejects strings used as sets of individual grant characters', () => {
  const dashboard = { read: () => ({revision:0,charts:[],omittedCharts:0}), forTurn:()=>({revision:0}) };
  for (const key of ['frames','facets','describeOnly','focusTables']) {
    for (const invalid of ['team',['']]) {
      expect(()=>createVizDashboardAssistant(dashboard, {
        charts:[],revision:()=> 'live',[key]:invalid,
      })).toThrow('Invalid description grant');
    }
  }
});
