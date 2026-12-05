// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { StrictMode } from 'react';
import { cleanup, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { VizFrame, type VizFrameLayer } from '../VizFrame.js';
import { VizScatter } from '../VizScatter.js';
import { VizLine } from '../VizLine.js';
import { VizHistogram } from '../VizHistogram.js';
import { VizBoxPlot } from '../VizBoxPlot.js';
import { VizBar } from '../VizBar.js';

afterEach(cleanup);
const rows = Array.from({length:12}, (_,i) => ({category:String(i),count:1,value:1}));
const point = (high:number) => <VizScatter data={[{id:'one', x:1, y:12}]} domain={{y:[0,high]}} />;
const points: VizFrameLayer[] = [
  { layerId:'first',kind:'point',render:()=>point(5) },
  { layerId:'second',kind:'point',render:()=>point(10) },
];

it('keeps equal counts on different spans distinct, even under strict mounting', () => {
  const { container } = render(<StrictMode><VizFrame layers={points} /></StrictMode>);
  const notes = [...container.querySelectorAll('li')].map(n => n.textContent);
  expect(notes).toEqual([expect.stringMatching(/first.*\[0, 5\]/),expect.stringMatching(/second.*\[0, 10\]/)]);
});

it('groups measured crowding from bars and band lines and clears it when the slots widen', () => {
  const layers:VizFrameLayer[] = [
    {layerId:'bars',kind:'bar',render:draw=><VizBar {...draw} field="category" data={rows}/>},
    {layerId:'line',kind:'line',render:draw=><VizLine {...draw} data={rows}/>},
  ];
  const { container, rerender } = render(<VizFrame layers={layers} width={260} />);
  const notes=[...container.querySelectorAll('li')].map(n=>n.textContent);
  expect(notes).toEqual([expect.stringMatching(/bars, line.*closer together than a pointer can separate/)]);
  expect(container.querySelector('.vzf-crowded-note')).toBeNull();
  rerender(<VizFrame layers={layers} width={600} />);
  expect(container.querySelector('ul')).toBeNull();
});

it('keeps different marks in one custom layer and removes only an unmounted reporter', () => {
  const bins = <VizHistogram field="x" data={[{x0:1,x1:2,count:9}]} domain={{y:[0,4]}} />;
  const box = <VizBoxPlot data={[{category:'one',q1:3,median:4,q3:6,whiskerLo:1,whiskerHi:7,outliers:[],count:2}]} domain={{y:[0,5]}} />;
  const layer = (both:boolean):VizFrameLayer => ({ layerId:'combined',kind:'histogram',render:()=><>{bins}{both && box}</> });
  const { container, rerender } = render(<VizFrame layers={[layer(true)]} />);
  expect(container.querySelectorAll('li')).toHaveLength(2);
  expect(container.querySelector('ul')?.textContent).toMatch(/1 bin outside.*1 box that reaches outside/);
  rerender(<VizFrame layers={[layer(false)]} />);
  expect(container.querySelectorAll('li')).toHaveLength(1);
  expect(container.querySelector('li')?.textContent).toMatch(/1 bin outside/);
});

it('keeps existing warning text visible and accessible in server-only markup', () => {
  const markup = renderToString(<VizFrame layers={points}/>);
  const el = document.createElement('div');
  el.innerHTML = markup;
  expect(el.querySelectorAll('text.vzf-outside-note')).toHaveLength(2);
  expect(el.querySelector('.vzf-scatter')?.getAttribute('aria-label')).toContain('1 value outside');
  expect(el.querySelector('.vzf-frame-warnings')).toBeNull();
});

it('reporting preserves the dimensions and number of calls to a host’s height-dependent layer', () => {
  const heights:number[]=[];
  const layer:VizFrameLayer={layerId:'custom',kind:'point',render:draw=>{
    heights.push(draw.height);
    return point(draw.height < 240 ? 15 : 5);
  }};
  const { container } = render(<VizFrame layers={[layer]} width={320} height={240} className="custom-frame"/>);
  expect(heights).toEqual([240]);
  expect(container.querySelector('.custom-frame li')?.textContent).toMatch(/custom.*1 value outside/);
});

it('keeps unrelated frames with the same layer IDs independent', () => {
  const { container } = render(<>
    <VizFrame ariaLabel="First" layers={points} />
    <VizFrame ariaLabel="Second" layers={[{...points[0]!,render:()=>point(30)}]} />
  </>);
  expect(container.querySelector('[aria-label="First"] ul')).not.toBeNull();
  expect(container.querySelector('[aria-label="Second"] ul')).toBeNull();
});

it('keeps the original declared pair when two axes display the same normalized bounds', () => {
  const layer = (layerId: string, y: readonly [number, number]): VizFrameLayer => ({
    layerId, kind: 'point', render: () => <VizScatter data={[{id:'one', x:1, y:12}]}
      domain={{ y, declared: { y: true } }} />,
  });
  const frame = (reverse: boolean) => <VizFrame layers={[layer('left', [0, 10]), layer('right', reverse ? [10, 0] : [0, 10])]} />;
  const { container, rerender } = render(frame(false));
  const notes = () => [...container.querySelectorAll('li')].map(node => node.textContent);
  expect(notes()).toEqual([expect.stringMatching(/left, right.*declared bounds \[0, 10\]/)]);
  rerender(frame(true));
  expect(notes()).toEqual([
    expect.stringMatching(/left.*declared bounds \[0, 10\].*given \[0, 10\]/),
    expect.stringMatching(/right.*declared bounds \[0, 10\].*given \[10, 0\]/),
  ]);
  rerender(frame(false));
  expect(notes()).toEqual([expect.stringMatching(/left, right.*declared bounds \[0, 10\]/)]);
});
