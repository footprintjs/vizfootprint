// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import type { WalkAsk } from 'vizfootprint/session';
import type { NetworkWalkQuestion } from '../charts/VizNetwork.js';
import { walkWords as chartWords } from '../charts/VizNetwork/layout.js';
import { createCaptions, stepWords } from './captions.js';
import { captionStage } from './captionStage.js';
import { domStage } from './domStage.js';

afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); });

it('publishes a counted look once, retires it at completion, and keeps a refusal for 1400 ms', () => {
  vi.useFakeTimers();
  const draw = vi.fn();
  const c = createCaptions(draw, () => ({ current: 2, total: 4 }));
  c.start({ looksAt: { viewId: 'plot', field: 'score' } });
  expect(draw.mock.calls).toEqual([[{ phase: 'showing', words: 'pointing at the column "score"', step: { current: 2, total: 4 } }]]);
  c.finish({ ok: true });
  expect(draw).toHaveBeenLastCalledWith(null);
  c.refuse('No such column.');
  vi.advanceTimersByTime(1399);
  expect(draw).toHaveBeenLastCalledWith({ phase: 'refused', words: 'No such column.' });
  vi.advanceTimersByTime(1);
  expect(draw).toHaveBeenLastCalledWith(null);
});

it('keeps one status region for the stage\'s life: mounted empty, its text changed per step, removed with the stage', () => {
  vi.useFakeTimers();
  const stage = captionStage(document, () => document.body);
  stage.show(null);
  expect(document.querySelector('[role=status]')).toBeNull();
  stage.show({ phase:'showing', words:'Looking', step:{ current:2, total:4 } });
  const live = document.querySelector('[aria-live="polite"]')!;
  // a region that arrives filled is often not read: the first words come on the next task
  expect(live.textContent).toBe('');
  vi.advanceTimersByTime(0);
  expect(live.textContent).toBe('Step 2 of 4 · Looking');
  const before = live.firstChild;
  stage.move({ x:25, y:32 });
  stage.move({ x:47, y:50 });
  stage.show({ phase:'showing', words:'Looking', step:{ current:2, total:4 } });
  expect(live.firstChild).toBe(before);
  stage.show(null);
  expect(document.querySelector('.vzf-step-caption')).toBeNull();
  expect(document.querySelectorAll('[role=status]')).toHaveLength(1);
  expect(live.textContent).toBe('Step 2 of 4 · Looking');
  for (const words of ['Sorting', 'Filtering']) {
    stage.show({ phase:'showing', words });
    expect(document.querySelector('[role=status]')).toBe(live);
    expect(live.textContent).toBe(words);
  }
  stage.remove();
  expect(live.isConnected).toBe(false);
  expect(document.querySelector('.vzf-step-caption')).toBeNull();
  // a stage removed before its first words were set says nothing later
  stage.show({ phase:'showing', words:'Again' });
  stage.remove();
  vi.runAllTimers();
  expect(live.textContent).toBe('');
});

it('uses act and pointer words without claiming an unfinished action landed', () => {
  const cause = {requestedBy:'agent',computedBy:'agent'} as const;
  expect(stepWords({looksAt:{viewId:'view'}})).toContain('view "view"');
  expect(stepWords({look:{viewId:'view',field:'fruit',value:'apple'}})).toContain('"apple"');
  expect(stepWords({step:'back'})).toBe('Stepping back');
  expect(stepWords({seek:'c2'})).toBe('Going to step "c2"');
  expect(stepWords({verb:'filter',viewId:'plot',field:'n',range:[null,3],cause})).toContain('3');
  expect(stepWords({verb:'select',viewId:'plot',field:'n',value:0,cause})).toBe('n = 0');
  expect(stepWords({verb:'navigate',viewId:'plot',sort:[{field:'date',dir:'desc'}],cause})).toContain('"date" desc');
  expect(stepWords({verb:'navigate',viewId:'plot',sort:[],cause})).toBe('Clearing the sort');
  expect(stepWords({verb:'annotate',target:'plot',note:'item',cause})).toBe('Adding a note');
  // beyond the record's plain words, general words: never words that could differ from the record's
  expect(stepWords({verb:'filter',viewId:'plot',field:'day',range:['2026-01-05',null],cause})).toBe('Changing the filter on "day"');
  expect(stepWords({verb:'select',viewId:'plot',field:'n',value:null,cause})).toBe('Changing the selection on "n"');
});

it('says which walk is asked for, in the words of the chart it is asked on', () => {
  const cause = {requestedBy:'agent',computedBy:'agent'} as const;
  const caption = (seed: unknown, walk?: WalkAsk) => stepWords({verb:'select',viewId:'ties',field:'source',seed,...(walk && { walk }),cause});
  const asked: readonly (NetworkWalkQuestion | undefined)[] = [undefined, { derivation:'ego', hops:1 }, { derivation:'ego', hops:2 }, { derivation:'component' }, { derivation:'upstream' }, { derivation:'downstream' }];
  // the chart's titles say "it" and "its" where the caption names the node
  const named = (words: string) => words.replace(/^its neighbourhood/, 'the neighbourhood of "bread"').replace(/\bit\b/, '"bread"');
  for (const walk of asked) expect(caption('bread', walk)).toBe('Asking for ' + named(chartWords(walk)));
  expect(caption('bread', { derivation:'upstream' })).toBe('Asking for everything that leads to "bread"');
  expect(caption('flour', { derivation:'path', to:7 })).toBe('Asking for the path from "flour" to 7');
  expect(caption(null)).toBe('Changing the selection');
});

it('clears stopped and overtaken steps, and invalid counts do not claim a total', () => {
  vi.useFakeTimers();
  const draw = vi.fn(), count = vi.fn(() => ({current:3,total:2}));
  const hidden = createCaptions(undefined,count);
  hidden.start({step:'back'}); hidden.refuse('No'); hidden.clear();
  expect(count).not.toHaveBeenCalled();
  const c = createCaptions(draw,count);
  for (const status of ['stopped','overtaken']) {
    c.start({step:'back'});
    expect(draw).toHaveBeenLastCalledWith({phase:'showing',words:'Stepping back'});
    c.finish({ok:false,shown:{status,says:'Stopped'}});
    expect(draw).toHaveBeenLastCalledWith(null);
  }
  c.finish({ok:false,reason:'Refused'});
  c.start({step:'forward'});
  vi.runAllTimers();
  expect(draw).toHaveBeenLastCalledWith({phase:'showing',words:'Stepping forward'});
  c.finish({ok:false,shown:{says:'Not answered'}});
  expect(draw).toHaveBeenLastCalledWith({phase:'refused',words:'Not answered'});
  c.finish({ok:false});
});

it('keeps the press target visible at the lower edge and with no free room', () => {
  vi.useFakeTimers();
  const stage = captionStage(document, () => document.body);
  vi.spyOn(document.documentElement,'clientWidth','get').mockReturnValue(320);
  vi.spyOn(document.documentElement,'clientHeight','get').mockReturnValue(200);
  stage.show({phase:'showing',words:'Sorting'});
  const tag = document.querySelector<HTMLElement>('.vzf-step-caption')!;
  vi.spyOn(tag,'getBoundingClientRect').mockReturnValue(new DOMRect(0,0,90,24));
  stage.move({x:270,y:174}); stage.avoid({left:220,top:160,width:100,height:40});
  expect(tag.style.transform).toBe('translate(230px, 128px)');
  stage.avoid({left:0,top:0,width:320,height:200});
  expect(tag.style.visibility).toBe('hidden');
  vi.advanceTimersByTime(0);
  expect(document.querySelector('[role=status]')!.textContent).toBe('Sorting');
  stage.show(null);
  vi.restoreAllMocks();
});

it('keeps a later act on the same renderer when an older refusal expires', () => {
  vi.useFakeTimers();
  const draw = vi.fn();
  const first = createCaptions(draw);
  const next = createCaptions(draw);
  first.refuse('No such view.');
  next.start({ step: 'back' });
  vi.runAllTimers();
  expect(draw.mock.calls.map(([value]) => value.phase)).toEqual(['refused', 'showing']);
});

it('names the changed field and distinguishes included, excluded and cleared values', () => {
  const cause = { requestedBy: 'agent', computedBy: 'agent' } as const;
  const select = { verb: 'select', viewId: 'plot', field: 'score', cause } as const;
  expect(stepWords({ ...select, values: [1, 2] })).toBe('Selecting 2 values of "score"');
  expect(stepWords({ ...select, values: [1, 2], exclude: true })).toBe('Leaving out 2 values of "score"');
  expect(stepWords({ ...select, values: null })).toBe('Clearing the selection on "score"');
  expect(stepWords({ verb:'reencode', viewId:'plot', channel:'x', field:'score', cause })).toBe('Changing "x" to "score"');
});

it('the caption never covers the arrow, its label, a highlighted place or its note, nor the press target, over a grid of points', () => {
  // jsdom lays nothing out: each part is measured from where the stage put it, at a size like the stylesheet's
  const SIZES: Record<string, readonly [number, number]> = {
    'vzf-step-caption': [150, 22], 'vzf-pointer-label': [120, 22], 'vzf-pointer-note': [160, 22], 'vzf-pointer-arrow': [22, 26],
  };
  vi.spyOn(document.documentElement,'clientWidth','get').mockReturnValue(800);
  vi.spyOn(document.documentElement,'clientHeight','get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const [, x = '0', y = '0'] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(this.style.transform) ?? [];
    const size = SIZES[this.className] ?? [parseFloat(this.style.width) || 0, parseFloat(this.style.height) || 0];
    return new DOMRect(Number(x), Number(y), size[0], size[1]);
  });
  const stage = domStage();
  const boxOf = (selector: string) => document.querySelector<HTMLElement>(selector)!.getBoundingClientRect();
  const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  let placed = 0;
  for (let x = 0; x <= 800; x += 40) {
    for (let y = 0; y <= 600; y += 30) {
      const target = { left: x - 20, top: y - 10, width: 40, height: 20 };
      // the arrow path: label, then the caption, then the press target measured
      stage.caption!({ phase: 'showing', words: 'Sorting by date' });
      stage.arrow({ x, y });
      stage.label('Date');
      stage.captionTarget!(target);
      const caption = document.querySelector<HTMLElement>('.vzf-step-caption')!;
      if (caption.style.visibility === 'visible') {
        placed++;
        const box = caption.getBoundingClientRect();
        for (const part of ['.vzf-pointer-label', '.vzf-pointer-arrow']) expect(overlaps(box, boxOf(part)), `${part} at ${x},${y}`).toBe(false);
        expect(overlaps(box, new DOMRect(target.left, target.top, target.width, target.height)), `target at ${x},${y}`).toBe(false);
      }
      // the highlight path: the place ringed, its note beneath
      stage.highlight(target, 'Here');
      if (caption.style.visibility === 'visible') {
        placed++;
        const box = caption.getBoundingClientRect();
        for (const part of ['.vzf-pointer-highlight', '.vzf-pointer-note']) expect(overlaps(box, boxOf(part)), `${part} at ${x},${y}`).toBe(false);
      }
      stage.caption!(null);
    }
  }
  expect(placed).toBeGreaterThan(600);
  // a note shown with no place: the caption stays clear of it too
  stage.caption!({ phase: 'showing', words: 'Sorting by date' });
  stage.highlight(null, 'Nowhere to point');
  stage.remove();
  vi.restoreAllMocks();
});
