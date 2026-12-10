// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { locatePort } from '../contract/locate.js';
import { createPointer, domStage, onScreen } from './index.js';
import type { Spot } from './index.js';

afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); });

const inner = () => vizAsTools(buildDashboard({
  meta: { title: 'Scores' }, data: { data: { rows: [{ score: 2 }] } },
  actors: { plot: { actor: 'user', label: 'Scores' } },
  encodings: [{ viewId: 'plot', chartKind: 'bar', channels: ['x'], initial: { x:'score' } }],
}).createSession());
const views = () => ({ locate: locatePort(), element: '#plot', shows: { x:'score' } });
const found: Spot = { found:true, box:{left:20,top:20,width:10,height:10}, from:{x:25,y:25}, to:{x:25,y:25} };
const pick = { verb:'select', viewId:'plot', field:'score', value:2 };

it('shows the prepared act once, before reveal, and clears it at land; a plain read has no caption', async () => {
  const stage = domStage();
  const pointer = createPointer({ stage, frames:null, where:() => found });
  const seen: string[] = [];
  const port = onScreen(inner(), {pointer, views, stepCount:() => ({current:2,total:4}), reveal:() => {
    seen.push(document.querySelector('[role=status]')!.textContent!);
  }});
  const held = await port.prepare('viz.dispatch', pick);
  expect(document.querySelector('[role=status]')).toBeNull();
  if (held.status !== 'ready') throw Error('Expected prepared selection');
  const [a,b] = await Promise.all([held.land(), held.land()]);
  expect(a).toEqual(b);
  expect(a.ok).toBe(true);
  expect(seen).toEqual(['Step 2 of 4 · score = 2']);
  expect(document.querySelector('[role=status]')).toBeNull();
  await port.call('viz.whats_here');
  expect(seen).toHaveLength(1);
  pointer.dispose();
  pointer.caption!({phase:'showing',words:'Too late'});
  expect(document.querySelector('[role=status]')).toBeNull();
});

it('lets the host render the same step, or turn it off without sampling its count', async () => {
  vi.useFakeTimers();
  const stage = domStage({container:document.body});
  const pointer = createPointer({stage, frames:null, where:() => found});
  const count = vi.fn(() => ({current:1,total:1}));
  const draw = vi.fn();
  for (const captions of [false,draw] as const) {
    const port = onScreen(inner(), {pointer, views, captions, stepCount:count});
    expect((await port.call('viz.dispatch', pick)).ok).toBe(true);
    expect(document.querySelector('.vzf-step-caption')).toBeNull();
    const refused = await port.call('viz.dispatch', {verb:'not-a-verb'});
    if (captions) {
      expect(draw.mock.calls[0]![0]).toMatchObject({words:'score = 2',step:{current:1,total:1}});
      expect(draw.mock.calls[1]).toEqual([null]);
      expect(draw).toHaveBeenLastCalledWith({phase:'refused',words:refused.detail});
      vi.advanceTimersByTime(1400);
      expect(draw).toHaveBeenLastCalledWith(null);
    }
  }
  expect(count).toHaveBeenCalledTimes(1);
  pointer.dispose();
});

it('repeated motion leaves the live words alone, including when the target cannot be seen', async () => {
  const container = document.createElement('div');
  document.body.append(container);
  const stage = domStage({container});
  const announce = vi.fn();
  let spot: Spot = found;
  const pointer = createPointer({stage, frames:null, where:() => spot, announce});
  const place = {target:{on:'element', selector:'#plot'}, gesture:'point', words:'A score'} as const;
  pointer.caption!({phase:'showing',words:'A score'});
  pointer.caption!({phase:'showing',words:'A score'});
  const live = container.querySelector('[role=status]')!;
  const node = live.firstChild;
  await pointer.play(place, () => {});
  spot = {found:false,status:'no-place',says:'A score'};
  await pointer.play(place, () => {});
  expect(live.firstChild).toBe(node);
  expect(announce.mock.calls.flat()).not.toContain('A score');
  pointer.clear();
  expect(live.isConnected).toBe(false);
  pointer.dispose();
});

it('a stopped multi-item call shows no first step, and disposing an active caption clears it', async () => {
  const stage = domStage();
  const pointer = createPointer({stage,frames:null,where:() => found});
  const draw = vi.fn();
  const port = onScreen({
    tools: () => [], call: async () => ({ok:true}),
    prepare: async () => ({status:'ready', tool:'show', shows:[
      {kind:'step',to:'a',direction:'forward'}, {kind:'step',to:'b',direction:'forward'},
    ], land: async () => ({ok:true})}),
  }, {pointer, views, signal: () => AbortSignal.abort(), captions:draw});
  expect((await port.call('viz.show')).shown).toMatchObject({status:'stopped'});
  expect(draw).not.toHaveBeenCalled();
  pointer.caption!({phase:'showing',words:'Reading'});
  pointer.dispose();
  expect(document.querySelector('[role=status]')).toBeNull();
});
