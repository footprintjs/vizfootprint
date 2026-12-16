// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { locatePort } from '../contract/locate.js';
import { createPointer, domStage, onScreen } from './index.js';
import type { Spot } from './index.js';
import { handFrames, runFrames } from './fakes.coverage.helpers.js';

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
    seen.push(document.querySelector('.vzf-step-caption')!.textContent!);
  }});
  const held = await port.prepare('viz.dispatch', pick);
  expect(document.querySelector('[role=status]')).toBeNull();
  if (held.status !== 'ready') throw Error('Expected prepared selection');
  const [a,b] = await Promise.all([held.land(), held.land()]);
  expect(a).toEqual(b);
  expect(a.ok).toBe(true);
  expect(seen).toEqual(['Step 2 of 4 · score = 2']);
  expect(document.querySelector('.vzf-step-caption')).toBeNull();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(document.querySelector('[role=status]')!.textContent).toBe('Step 2 of 4 · score = 2');
  await port.call('viz.whats_here');
  expect(seen).toHaveLength(1);
  pointer.dispose();
  pointer.caption!({phase:'showing',words:'Too late'});
  expect(document.querySelector('.vzf-step-caption')).toBeNull();
  stage.remove();
  expect(document.querySelector('[role=status]')).toBeNull();
});

it('a highlight with no gesture stays with the step’s words, for a reader who prefers less motion; with no caption it names its place', async () => {
  const note = () => document.querySelector('.vzf-pointer-note')!.textContent;
  for (const [captions, said] of [[undefined, 'score = 2'], [false, 'the x value 2 of "score" was highlighted at its place on screen, with no gesture.']] as const) {
    const pointer = createPointer({ stage: domStage(), frames: null, where: () => found });
    expect((await onScreen(inner(), { pointer, views, captions }).call('viz.dispatch', pick)).ok).toBe(true);
    expect(note()).toBe(said);
    pointer.dispose();
    document.body.replaceChildren();
  }
});

it('an arrow that points and does not press leaves the step’s words on the place too; its own words come first', async () => {
  const note = () => document.querySelector('.vzf-pointer-note')!.textContent;
  for (const [caption, words, said] of [['score = 2', undefined, 'score = 2'], ['score = 2', 'pointing at "score"', 'pointing at "score"'], [undefined, undefined, 'the chart was highlighted at its place on screen, with no gesture.']] as const) {
    const frames = handFrames();
    const pointer = createPointer({ stage: domStage(), frames, reducedMotion: () => false, where: () => found });
    if (caption !== undefined) pointer.caption!({ phase: 'showing', words: caption });
    const playing = pointer.play({ target: { on: 'element', selector: '#plot', name: 'the chart' }, gesture: 'point', ...(words !== undefined && { words }) }, () => undefined);
    await runFrames(frames);
    expect((await playing).status).toBe('shown');
    expect(note()).toBe(said);
    pointer.dispose();
    document.body.replaceChildren();
  }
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
  expect(announce).not.toHaveBeenCalled();
  await new Promise((resolve) => setTimeout(resolve, 0));
  pointer.clear();
  expect(container.querySelector('.vzf-step-caption')).toBeNull();
  expect(live.textContent).toBe('A score');
  pointer.dispose();
  stage.remove();
  expect(live.isConnected).toBe(false);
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
  expect(document.querySelector('.vzf-step-caption')).toBeNull();
  stage.remove();
  expect(document.querySelector('[role=status]')).toBeNull();
});

describe('a host\'s caption code never changes what an act did, or the answer about it', () => {
  /** The inner port, with its lands counted: the act is written once or not at all. */
  const counted = () => {
    const base = inner();
    const lands = { n: 0 };
    const port: typeof base = {
      ...base,
      prepare: async (...args: Parameters<typeof base.prepare>) => {
        const prepared = await base.prepare(...args);
        return prepared.status === 'ready' ? { ...prepared, land: (...rest: Parameters<typeof prepared.land>) => { lands.n++; return prepared.land(...rest); } } : prepared;
      },
    };
    return { port, lands };
  };
  const throwing = (when: (data: unknown) => boolean) => vi.fn((data: unknown) => { if (when(data)) throw new Error('renderer broke'); });
  const cases = [
    ['a renderer that throws on show', { captions: throwing((d) => d !== null) }],
    ['a renderer that throws on clear', { captions: throwing((d) => d === null) }],
    ['a renderer that always throws', { captions: throwing(() => true) }],
    ['a step count that throws', { captions: vi.fn(), stepCount: () => { throw new Error('count broke'); } }],
    ['a step count whose fields throw', { captions: vi.fn(), stepCount: () => ({ get current(): number { throw new Error('getter broke'); }, total: 2 }) }],
  ] as const;

  it.each(cases)('%s: a landed act is answered as landed, once', async (_, host) => {
    const clean = counted();
    const expected = await onScreen(clean.port, { pointer: createPointer({ stage: domStage(), frames: null, where: () => found }), views, captions: false }).call('viz.dispatch', pick);
    expect(expected.ok).toBe(true);
    const { port, lands } = counted();
    const pointer = createPointer({ stage: domStage(), frames: null, where: () => found });
    const answer = await onScreen(port, { pointer, views, ...host }).call('viz.dispatch', pick);
    expect(answer).toEqual(expected);
    expect(lands.n).toBe(1);
    expect(host.captions).toHaveBeenCalled();
    pointer.dispose();
  });

  it('a refusal and a failed land are answered as they are, whatever the renderer does', async () => {
    const captions = throwing(() => true);
    const pointer = createPointer({ stage: domStage(), frames: null, where: () => found });
    const port = onScreen(inner(), { pointer, views, captions });
    expect((await port.call('viz.dispatch', { verb: 'not-a-verb' })).ok).toBe(false);
    const failing = onScreen({ ...inner(), prepare: async () => ({ status: 'ready', tool: 'viz.dispatch', act: pick, land: async () => { throw new Error('land broke'); } }) } as never, { pointer, views, captions });
    await expect(failing.call('viz.dispatch', pick)).rejects.toThrow('land broke');
    pointer.dispose();
  });

  it('a host stage whose caption throws leaves the pointer working, and the pointer speaks for itself', async () => {
    const inner = domStage();
    const announce = vi.fn();
    const stage = { ...inner, caption: () => { throw new Error('stage broke'); } };
    const pointer = createPointer({ stage, frames: null, where: () => found, announce });
    pointer.caption!({ phase: 'showing', words: 'A score' });
    await pointer.play({ target: { on: 'element', selector: '#plot' }, gesture: 'point', words: 'A score' }, () => {});
    expect(announce).toHaveBeenCalledWith('A score');
    pointer.clear();
    pointer.dispose();
    inner.remove();
  });
});

it('a step is announced once: the caption\'s status speaks, the pointer adds no second message; with no caption the pointer speaks', async () => {
  vi.useFakeTimers();
  for (const captions of [undefined, false] as const) {
    const stage = domStage();
    const announce = vi.fn();
    const pointer = createPointer({ stage, frames: null, where: () => found, announce });
    const port = onScreen(inner(), { pointer, views, stepCount: () => ({ current: 1, total: 3 }), ...(captions === false ? { captions } : {}) });
    const statusSaid: string[] = [];
    const status = () => document.querySelector('[role=status]');
    const watch = new MutationObserver(() => { const text = status()?.textContent; if (text) statusSaid.push(text); });
    watch.observe(document.body, { subtree: true, childList: true, characterData: true });
    const landing = port.call('viz.dispatch', pick);
    await vi.advanceTimersByTimeAsync(0);
    expect((await landing).ok).toBe(true);
    await Promise.resolve();
    watch.disconnect();
    if (captions === false) {
      expect(status()).toBeNull();
      expect(announce).toHaveBeenCalledTimes(1);
    } else {
      expect(announce).not.toHaveBeenCalled();
      expect(statusSaid).toEqual(['Step 1 of 3 · score = 2']);
    }
    pointer.dispose();
    stage.remove();
  }
});

it('applies the step label to the caption only, leaving the submitted pick unchanged', async () => {
  const pointer = createPointer({ stage: domStage(), frames: null, where: () => found });
  const captions = vi.fn();
  const port = onScreen(inner(), { pointer, views, captions,
    captionWording: act => 'field' in act && act.field === 'score' ? { fieldLabel: 'Final score' } : undefined,
  });
  const args = Object.freeze({ ...pick });
  expect((await port.call('viz.dispatch', args)).ok).toBe(true);
  expect(captions.mock.calls[0]![0].words).toBe('Final score = 2');
  expect(args.field).toBe('score');
  pointer.dispose();
});
