// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { layerAddress } from 'vizfootprint/def';
import { DashboardContextProvider, createDashboardContext } from '../chartContext/index.js';
import { Plot, Layer, Stem, Dot, Bar, Glyph, Rule, createRecordLinks } from './index.js';

afterEach(cleanup);
const plot = { id:'delivery', keyField:'id', title:'On time', width:380, height:230,
  data:[{id:'a', name:'North', rate:0}, {id:2, name:'West', rate:93}, {id:3, name:'East', rate:null}] };
const layer = { id:'rates', category:'name', value:'rate', unit:'%' };
const address = layerAddress(plot.id,layer.id);

it('keeps one semantic observation through decorations, keyboard selection and redraw', () => {
  const ctx = createDashboardContext();
  const links = createRecordLinks();
  const choose = vi.fn();
  const show = (selectedKey?: string | number) =>
    <DashboardContextProvider context={ctx}>
      <Plot {...plot} domain={[0,100]}>
        <Layer {...layer} onSelect={choose} selectedKey={selectedKey} recordRef={key=>links.bind(address,key)}>
          <Stem/><Dot target/>
        </Layer>
        <Rule value={80} label="Goal"/>
      </Plot>
    </DashboardContextProvider>;
  const app=render(show());
  expect(app.getAllByRole('button')).toHaveLength(2);
  expect(app.container.querySelectorAll('circle')).toHaveLength(2);
  expect(app.container.querySelectorAll('line')).toHaveLength(3);
  expect(ctx.read().charts).toMatchObject([{viewId:address,marks:2,omitted:1,actions:['select'],
    details:{target:80,glyph:'dot',guide:'Goal',stem:0}}]);
  const mark=app.getByRole('button',{name:'West · 93%'});
  fireEvent.click(mark);
  expect(choose).toHaveBeenCalledWith(2);
  app.rerender(show(2));
  expect(mark.getAttribute('aria-pressed')).toBe('true');
  expect(ctx.read().charts[0]?.details?.selected).toBe('West');
  fireEvent.keyDown(mark,{key:'Enter'});
  expect(choose).toHaveBeenLastCalledWith(null);
  fireEvent.keyDown(app.getByRole('button',{name:'North · 0%'}),{key:' '});
  expect(choose.mock.calls).toEqual([[2],[null],['a']]);
  expect(links.point(address,2)).toBe(true);
  expect(choose).toHaveBeenCalledTimes(3);
  links.dispose();
  app.unmount();
  expect(ctx.read()).toMatchObject({charts:[],omittedCharts:0});
});

it('keeps zero visible in a bar and reports separate layers without leaking private keys', () => {
  const ctx=createDashboardContext();
  const app=render(<DashboardContextProvider context={ctx}>
    <Plot {...plot} data={[{id:'secret',name:'A',rate:0},{id:2,name:'B',rate:-5}]}>
      <Layer {...layer}><Bar/></Layer>
      <Layer {...layer} id="bounds" title="Bounds">
        <Glyph name="diamond">{({value})=><path aria-label={String(value)} d="M-5,0 L0,-5 L5,0 L0,5 Z"/>}</Glyph>
      </Layer>
    </Plot>
  </DashboardContextProvider>);
  expect(app.getByText('Bounds · B')).toBeTruthy();
  expect(app.getByText('rate · B')).toBeTruthy();
  expect(app.container.querySelectorAll('path')).toHaveLength(2);
  expect(app.container.querySelector('rect[height="12"]')!.getAttribute('width')).toBe('2');
  expect(ctx.read().charts).toMatchObject([
    {marks:2,actions:[],details:{glyph:'bar'}},
    {marks:2,title:'Bounds',details:{glyph:'diamond'},viewId:layerAddress('delivery','bounds')}]);
  expect(JSON.stringify(ctx.read())+app.container.innerHTML).not.toContain('secret');
});

it('withholds undersized or collapsed layers until the plot fits, even if chart data is empty', () => {
  const ctx=createDashboardContext();
  const draw=(width:number,height:number)=> <DashboardContextProvider context={ctx}>
    <Plot {...plot} width={width} height={height} data={[]}>
      <Layer {...layer} onSelect={()=>{}}><Dot/></Layer>
    </Plot>
  </DashboardContextProvider>;
  const app=render(draw(179,200));
  for(const size of [[NaN,200],[300,1],[0,0],[179,200]] as const) {
    app.rerender(draw(size[0],size[1]));
    expect(app.getByRole('status').textContent).toContain('room');
    expect(ctx.read().omittedCharts).toBe(1);
  }
  app.rerender(draw(300,120));
  expect(ctx.read()).toMatchObject({omittedCharts:0,charts:[{marks:0,actions:[]}]});
});

it.each([180, 240])('keeps the category and omissions visible at %i px, including an empty sibling', width => {
  const ctx = createDashboardContext();
  const draw = (height: number) => <DashboardContextProvider context={ctx}>
    <Plot {...plot} width={width} height={height} domain={[0,100]}>
      <Layer {...layer} title="Observed"><Dot/></Layer>
      <Layer {...layer} title="Expected" id="forecast" value="future"><Bar/></Layer>
    </Plot>
  </DashboardContextProvider>;
  const app = render(draw(126));
  const text = [...app.container.querySelectorAll('text')].map(node => node.textContent);
  expect(text).toContain('North');
  expect(text).toContain('West');
  expect(text).toContain(width === 180 ? 'Observ…' : 'Observed');
  expect(text[0]).toMatch(/^4 omitted/);
  expect(text.some(t => t?.startsWith('No values · 3 omitted'))).toBe(true);
  expect(app.container.querySelectorAll('circle')).toHaveLength(2);
  expect(ctx.read().charts).toMatchObject([{marks:2,omitted:1},{marks:0,omitted:3}]);
  app.rerender(draw(125));
  expect(app.getByRole('status').textContent).toContain('room');
  expect(ctx.read().omittedCharts).toBe(2);
});

it('keeps every digit of a number: an amount is grouped, the ends of the axis are not, and a long one is squeezed', () => {
  const rows = [{ id: 'a', name: 'North', rate: 1234567 }, { id: 'b', name: 'West', rate: 2019 }];
  const { container } = render(<Plot {...plot} data={rows} domain={[2019, 1234567]}><Layer {...layer} unit="flights"><Dot/></Layer></Plot>);
  const numbers = [...container.querySelectorAll('text')].filter(text => /^[\d,]+$/.test(text.textContent!));
  expect(numbers.map(text => [text.textContent, text.getAttribute('textLength')])).toEqual([
    ['1,234,567', '48'], ['2,019', null], ['2019', null], ['1234567', null],
  ]);
  expect(container.querySelector('svg')!.getAttribute('aria-label')).toBe('On time · 2019 – 1234567 flights');
});
