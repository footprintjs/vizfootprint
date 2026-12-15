// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { layerAddress } from 'vizfootprint/def';
import { createDashboardContext, DashboardContextProvider, applyDashboardUpdate } from '../chartContext/index.js';
import { createVizDashboardAssistant } from '../pointer/screenAssistant.js';
import { applyMeasurementUpdate } from '../pointer/screenMeasurements.js';
import { Plot, Layer, Dot, Rule, Bar, Stem, type PlotProps } from './index.js';

const id=layerAddress('board','routes');
const chart={viewId:id,field:'duration',title:'Route duration',unit:'ms'};
const options={ charts:[chart], revision:()=> 'screen', scope:()=> 'conversation' };
const props={ id:'board', keyField:'id', title:chart.title, width:460, height:180, domain:[0,10] as const };
const layer={ id:'routes', category:'name', value:chart.field, unit:chart.unit };
const rows=(value:number)=>['North','South','West','East'].map((name,i)=>({name,id:'private-'+i,duration:i===0?value:i-1}));

beforeEach(()=>{ vi.spyOn(Element.prototype,'getBoundingClientRect').mockReturnValue(new DOMRect(10,10,30,30)); });
afterEach(()=>{ cleanup(); vi.restoreAllMocks(); });

it.each([1,4])('updates a fixed-axis %i-mark chart and discards the earlier address',async count=>{
  const ctx=createDashboardContext();
  const agent=createVizDashboardAssistant(ctx,options);
  const draw=(v:number,width=props.width)=> <DashboardContextProvider context={ctx}>
    <Plot {...props} data={rows(v).slice(0,count)} screen={agent.marks} width={width}>
      <Layer {...layer}><Stem/><Dot/></Layer>
    </Plot>
  </DashboardContextProvider>;
  const app=render(draw(4));
  const first=await agent.prepareWithMeasurements();
  const description=applyDashboardUpdate(undefined,first.packet);
  const start=applyMeasurementUpdate(undefined,first.measurements);
  expect(start?.marks[0]?.measure).toBe(4);
  expect(JSON.stringify(start)).not.toContain('private-');
  first.acknowledge();
  app.rerender(draw(6));
  expect(first.current()).toBe(false);
  expect(await first.call('point_at_mark')).toMatchObject({ok:false,reason:'refresh_context'});
  const next=await agent.prepareWithMeasurements(true);
  expect(next.packet).toMatchObject({kind:'delta',changed:[]});
  expect(applyDashboardUpdate(description,next.packet)).toEqual(ctx.read());
  expect(next.measurements).toMatchObject(count===1?{kind:'full'}:{kind:'delta',changes:[{index:0,measure:6}]});
  const now=applyMeasurementUpdate(start,next.measurements);
  expect(now?.marks.map(row=>row.measure)).toEqual(rows(6).slice(0,count).map(row=>row.duration));
  expect(now?.marks[0]?.mark).not.toBe(start?.marks[0]?.mark);
  next.acknowledge();
  const reset=await agent.prepareWithMeasurements(false);
  expect(reset.packet.kind).toBe('full');
  expect(reset.measurements).toMatchObject({kind:'full'});
  app.rerender(draw(6,0));
  expect(reset.current()).toBe(false);
  expect(()=>agent.prepare()).toThrow('View unavailable');
  app.rerender(draw(5));
  expect((await agent.prepareWithMeasurements(true)).measurements).toMatchObject({kind:'full'});
  app.unmount();
  expect(ctx.read().charts).toEqual([]);
  agent.dispose();
});

it('requires an explicit grant and retires the bound reader when the value policy changes',async()=>{
  const visible=createDashboardContext();
  const hidden=createDashboardContext({includeValues:false});
  const agent=createVizDashboardAssistant(visible,options);
  const screen=vi.fn(agent.marks);
  const draw=(context:typeof visible|null, get:PlotProps['screen']=screen)=>
    <DashboardContextProvider context={context}>
      <Plot {...props} data={rows(8)} screen={get}>
        <Layer {...layer} selectedKey="private-0"><Bar/></Layer>
        <Rule value={7} label="Goal"/>
      </Plot>
    </DashboardContextProvider>;
  const app=render(draw(null));
  app.rerender(draw(hidden));
  expect(screen).not.toHaveBeenCalled();
  const summary=hidden.read().charts[0]!;
  expect(summary.details).toBeUndefined();
  expect(summary.channels.x?.domain).toBeUndefined();
  app.rerender(draw(visible));
  expect(screen).toHaveBeenCalledWith(id);
  const open=await agent.prepareWithMeasurements();
  expect(open.measurements).toMatchObject({ok:true,marks:[{outline:'selected',measure:8},{measure:0},{measure:1},{measure:2}]});
  app.rerender(draw(visible,()=>undefined));
  expect(open.current()).toBe(false);
  expect((await agent.prepareWithMeasurements()).measurements).toMatchObject({ok:false});
  app.rerender(draw(hidden));
  expect(visible.read().charts).toEqual([]);
  agent.dispose();
});

it('keeps two layers independently scoped and refuses ambiguous labels',async()=>{
  const ctx=createDashboardContext();
  const second=layerAddress('board','other');
  let access:string|null='ok';
  const agent=createVizDashboardAssistant(ctx,{...options,revision:()=>access,describeOnly:[second]});
  const screen=(address:string)=>address===id?agent.marks(id):undefined;
  const draw=(duplicate=false)=> <DashboardContextProvider context={ctx}>
    <Plot {...props} height={300} data={rows(7).map((r,i)=>duplicate && i===1?{...r,name:'North'}:r)} screen={screen}>
      <Layer {...layer}><Dot/></Layer>
      <Layer {...layer} id="other"><Bar/></Layer>
    </Plot>
  </DashboardContextProvider>;
  const app=render(draw());
  const turn=await agent.prepareWithMeasurements();
  expect(turn.measurements).toMatchObject({ok:true,charts:[{title:chart.title}]});
  expect(ctx.read().charts.map(c=>c.viewId)).toEqual([id,second]);
  access=null;
  expect(turn.current()).toBe(false);
  access='ok';
  expect(turn.current()).toBe(false);
  app.rerender(draw(true));
  expect((await agent.prepareWithMeasurements()).measurements).toMatchObject({ok:false,reason:'ambiguous'});
  agent.dispose();
});
