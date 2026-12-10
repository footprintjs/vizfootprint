// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { createCaptions, stepWords } from './captions.js';
import { captionStage } from './captionStage.js';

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

it('moves the visual caption without rewriting the polite announcement', () => {
  const stage = captionStage(document, () => document.body);
  stage.show({ phase:'showing', words:'Looking', step:{ current:2, total:4 } });
  const live = document.querySelector('[aria-live="polite"]')!;
  const before = live.firstChild;
  stage.move({ x:25, y:32 });
  stage.move({ x:47, y:50 });
  expect(live.firstChild).toBe(before);
  expect(live.textContent).toBe('Step 2 of 4 · Looking');
  stage.show(null);
  expect(document.querySelector('.vzf-step-caption')).toBeNull();
  expect(live.isConnected).toBe(false);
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
