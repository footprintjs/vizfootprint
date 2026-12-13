// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DashboardContextProvider, createDashboardContext } from '../chartContext/index.js';
import { VizBar } from '../charts/VizBar.js';
import { createVizDashboardAssistant, createVizScreenContext, createVizScreenTools, measuredInstructions, vizScreenToolsMenu } from './index.js';

const chart = { viewId: 'peers', field: 'region', title: 'Visitors', unit: 'people' };
const cleanups: Array<() => void> = [];
const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const ring = () => document.querySelector('.vzf-pointer-highlight:not([hidden])');
const skipped = { display: 'not_attempted' };
const shown = { display: 'shown' };
const uncertain = { display: 'unconfirmed' };
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  for (const dispose of cleanups.splice(0)) dispose();
  cleanup();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function mount({ pairedPoints = true, glide = false, zero = false, pages = false } = {}) {
  const dashboard = createDashboardContext();
  const scope: { value: string | null } = { value: 'authorized' };
  const controller = new AbortController();
  const signal = vi.fn(() => controller.signal);
  const onShown = vi.fn(), onEmit = vi.fn();
  const assistant = createVizDashboardAssistant(dashboard, {
    charts: [chart], revision: () => 'screen', scope: () => scope.value,
    pairedPoints, pages, onePointPerMessage: true, onShown, glide, signal,
  });
  cleanups.push(assistant.dispose);
  const data = [{ category: 'A', count: 3 }, { category: 'B', count: zero ? 0 : 8 }];
  const view = render(<DashboardContextProvider context={dashboard}>
    <VizBar viewId={chart.viewId} field={chart.field} data={data} selected="A" screen={assistant.bar(chart.viewId)} onEmit={onEmit} />
  </DashboardContextProvider>);
  const svg = view.container.querySelector('svg')!;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 250 }) as DOMRect;
  document.elementFromPoint = () => svg;
  const turn = await assistant.prepareWithMeasurements();
  const read = turn.measurements;
  if (!read.ok || read.kind !== 'full') throw Error('Missing picture');
  const pair = { snapshot: read.snapshot, mark: read.marks[0]!.mark, secondMark: read.marks[1]!.mark };
  const point = (args: unknown = pair) => turn.call('point_at_mark', args);
  return { point, pair, turn, assistant, svg, scope, onShown, onEmit, signal, controller, data };
}

it('keeps one-mark calls, the ordinary menu and system text unchanged without explicit enrollment', async () => {
  const { turn, pair, point, onShown } = await mount({ pairedPoints: false });
  expect(turn.tools).toEqual(vizScreenToolsMenu());
  expect(turn.system).toBe(measuredInstructions({ onePointPerMessage: true }));
  expect(turn.system).not.toContain('secondMark');
  expect(await point()).toEqual({ ok: false, reason: 'bad_arguments' });
  expect(onShown).not.toHaveBeenCalled();
  const { snapshot, mark } = pair;
  expect(await point({ snapshot, mark })).toEqual({ ok: true, mark, display: 'shown', action: 'point_only' });
});

it.each([false, true])('one comparison request shows A then B, with a dwell, in reduced motion %s', async reduced => {
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  const { turn, point, pair, onShown, onEmit, signal } = await mount({ glide: true });
  expect(turn.system).toBe(measuredInstructions({ pairedPoints: true, onePointPerMessage: true }));
  expect(turn.system).toContain('If the second fails, report only the first');
  expect(turn.system).toContain('secondMark');
  expect(turn.tools).toEqual(vizScreenToolsMenu({ pairedPoints: true }));
  expect(turn.tools[1]!.inputSchema).toMatchObject({
    properties: { secondMark: { type: 'string' } }, required: ['snapshot', 'mark'], additionalProperties: false,
  });
  const pending = point();
  await advance(reduced ? 100 : 1000);
  expect(ring()).toBeTruthy();
  expect(onShown).toHaveBeenCalledTimes(1);
  expect(onShown.mock.calls[0]![0].label).toBe('A');
  expect(await point()).toEqual({ ok: false, reason: 'busy' });
  await advance(2500);
  expect(await pending).toEqual({
    ok: true, display: 'shown', action: 'point_only', mark: pair.mark, secondMark: pair.secondMark, points: [shown, shown],
  });
  expect(onShown.mock.calls.map(([mark]) => mark.label)).toEqual(['A', 'B']);
  expect(signal).toHaveBeenCalledTimes(1);
  expect(onEmit).not.toHaveBeenCalled();
});

it('holds each comparison ring for 700 ms and clears the last one before the answer can reflow the chart', async () => {
  const { point, assistant, onShown } = await mount();
  const finish = vi.fn((_answer: unknown) => ring());
  const pending = point().then(finish);
  await advance(699);
  const first = ring();
  expect(first).toBeTruthy();
  expect(onShown).toHaveBeenCalledTimes(1);
  await advance(1);
  expect(first!.isConnected).toBe(false);
  const second = ring();
  expect(second).toBeTruthy();
  expect(onShown.mock.calls.map(([mark]) => mark.label)).toEqual(['A', 'B']);
  await advance(699);
  expect(finish).not.toHaveBeenCalled();
  expect(ring()).toBe(second);
  expect(assistant.cueShowing()).toBe(true);
  expect(await point()).toEqual({ ok: false, reason: 'busy' });
  await advance(1);
  expect(await pending).toBeNull();
  expect(finish).toHaveBeenCalledWith(expect.objectContaining({ ok: true, points: [shown, shown] }));
  expect(assistant.cueShowing()).toBe(false);
});

it.each(['abort', 'scroll', 'revision', 'move', 'hide', 'data'])('rechecks the last ring at the final tick on %s', async why => {
  const { point, controller, scope, svg, data, onShown } = await mount();
  const pending = point();
  await advance(1399);
  expect(onShown).toHaveBeenCalledTimes(2);
  switch (why) {
    case 'abort': controller.abort(); break;
    case 'scroll': window.dispatchEvent(new Event('scroll')); break;
    case 'revision': scope.value = null; break;
    case 'move': svg.getBoundingClientRect = () => ({ left: 130, top: 0, width: 400, height: 250 }) as DOMRect; break;
    case 'hide': ring()!.setAttribute('hidden', ''); break;
    case 'data': data[0]!.count++; break;
  }
  await advance(1);
  expect(await pending).toEqual({
    ok: false, reason: why === 'abort' || why === 'scroll' ? 'stopped' : 'refresh_context',
    points: [shown, shown],
  });
  expect(ring()).toBeNull();
});

it('leaves a successor ring intact when the old pair loses its final dwell', async () => {
  const { point, assistant } = await mount();
  const pending = point();
  await advance(1050);
  const next = await assistant.prepareWithMeasurements();
  const read = next.measurements;
  if (!read.ok || read.kind !== 'full') throw Error('Missing picture');
  expect(await next.call('point_at_mark', { snapshot: read.snapshot, mark: read.marks[0]!.mark })).toMatchObject({ ok: true });
  const successor = ring();
  await advance(350);
  expect(await pending).toEqual({ ok: false, reason: 'refresh_context', points: [shown, shown] });
  expect(successor).toBeTruthy();
  expect(ring()).toBe(successor);
});

it('samples the signal even when another abort listener keeps the ring mounted', async () => {
  const { point, controller } = await mount();
  controller.signal.addEventListener('abort', event => event.stopImmediatePropagation());
  const pending = point();
  await advance(1399);
  controller.abort();
  expect(ring()).toBeTruthy();
  await advance(1);
  expect(await pending).toEqual({ ok: false, reason: 'stopped', points: [shown, shown] });
  expect(ring()).toBeNull();
});

it('validates both IDs on one page before showing either, with no getters or extra operations', async () => {
  const { point, pair, onShown } = await mount();
  const get = vi.fn(() => pair.secondMark);
  for (const args of [{ ...pair, secondMark: [] }, { ...pair, thirdMark: 'x' },
    { ...pair, secondMark: '' }, { ...pair, secondMark: undefined },
    Object.defineProperty({ ...pair }, 'secondMark', { get })]) {
    expect(await point(args)).toEqual({ ok: false, reason: 'bad_arguments' });
  }
  expect(get).not.toHaveBeenCalled();
  for (const [args, reason] of [
    [{ ...pair, snapshot: 'other' }, 'refresh_context'], [{ ...pair, mark: 'private' }, 'unknown_mark'],
    [{ ...pair, secondMark: 'private' }, 'unknown_mark'], [{ ...pair, secondMark: pair.mark }, 'bad_arguments'],
  ] as const) {
    expect(await point(args)).toEqual({ ok: false, reason, points: [skipped, skipped] });
  }
  expect(ring()).toBeNull();
  expect(onShown).not.toHaveBeenCalled();
  const { mark, snapshot } = pair;
  expect(await point({ mark, snapshot })).toEqual({ ok: true, mark, display: 'shown', action: 'point_only' });
});

it.each(['abort', 'revision', 'resize', 'data', 'next', 'reset'])('stops after the first verified display on %s', async why => {
  const { point, scope, assistant, controller, data, onShown } = await mount();
  const pending = point();
  await advance(150);
  expect(ring()).toBeTruthy();
  switch (why) {
    case 'abort': controller.abort(); break;
    case 'revision': scope.value = null; break;
    case 'resize': window.dispatchEvent(new Event('resize')); break;
    case 'data': data[1]!.count++; break;
    case 'next': await assistant.prepareWithMeasurements(); break;
    case 'reset': assistant.reset(); break;
  }
  await advance(800);
  expect(await pending).toEqual({
    ok: false, reason: why === 'abort' || why === 'resize' ? 'stopped' : 'refresh_context',
    points: [shown, skipped],
  });
  expect(onShown).toHaveBeenCalledTimes(1);
  expect(ring()).toBeNull();
});

it('cancels an in-flight second cue without losing the first confirmation', async () => {
  const { point, controller, onShown } = await mount({ glide: true });
  const pending = point();
  await advance(1650);
  expect(document.querySelector<HTMLElement>('.vzf-pointer')?.dataset.pointer).toBe('moving');
  controller.abort();
  await advance(900);
  expect(await pending).toEqual({ ok: false, reason: 'stopped', points: [shown, uncertain] });
  expect(onShown).toHaveBeenCalledTimes(1);
  expect(ring()).toBeNull();
});

it('prevents the next gesture on immediate revocation by the first observer', async () => {
  const { point, scope, onShown } = await mount();
  onShown.mockImplementationOnce(() => { scope.value = null; });
  expect(await point()).toEqual({ ok: false, reason: 'refresh_context', points: [shown, skipped] });
  expect(onShown).toHaveBeenCalledTimes(1);
  expect(ring()).toBeNull();
});

it('distinguishes an undrawn first or second target from an unattempted one', async () => {
  const { point, pair, onShown } = await mount({ zero: true });
  expect(await point({ ...pair, mark: pair.secondMark, secondMark: pair.mark }))
    .toEqual({ ok: false, reason: 'no-place', points: [uncertain, skipped] });
  const pending = point();
  await advance(800);
  expect(await pending).toEqual({ ok: false, reason: 'no-place', points: [shown, uncertain] });
  expect(onShown).toHaveBeenCalledTimes(1);
});

it('refuses a valid ID from a different page even on a standalone, paired port', async () => {
  const port = createVizScreenTools({ charts: [chart], pages: true, pairedPoints: true, revision: () => 'r' });
  cleanups.push(port.dispose);
  const { container } = render(<VizBar screen={port.bar(chart.viewId)} field={chart.field} viewId={chart.viewId}
    data={[{ category: 'A', count: 1 }, { category: 'B', count: 2 }]} />);
  const svg = container.querySelector('svg')!;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 250 }) as DOMRect;
  document.elementFromPoint = () => svg;
  const page = async (offset: number) => await port.call('chart_context', { chart: 'c1', offset, limit: 1 }) as {
    snapshot: string; marks: { mark: string }[];
  };
  const a = await page(0);
  const b = await page(1);
  const res = await port.call('point_at_mark', { snapshot: b.snapshot, mark: b.marks[0]!.mark, secondMark: a.marks[0]!.mark });
  expect(res).toEqual({ ok: false, reason: 'unknown_mark', points: [skipped, skipped] });
  expect(ring()).toBeNull();
});

it('a revoked scope observed by the readiness check is final even if restored between ticks', async () => {
  const { point, scope, assistant, turn, onShown } = await mount();
  const pending = point();
  await advance(45);
  expect(assistant.usable()[0]!.state).toBe('drawn');
  scope.value = null;
  expect(assistant.usable()).toEqual([]);
  expect(ring()).toBeNull();
  scope.value = 'authorized';
  expect(turn.current()).toBe(false);
  await advance(800);
  expect(await pending).toEqual({ ok: false, reason: 'refresh_context', points: [shown, skipped] });
  expect(onShown).toHaveBeenCalledTimes(1);
  expect((await assistant.prepareWithMeasurements()).current()).toBe(true);
});

it.each(['repaint', 'silent', 'cover', 'hide', 'detach', 'remove', 'opacity'])('retires a lost or moved first ring on %s', async why => {
  const { point, svg, assistant, onShown } = await mount();
  const pending = point();
  await advance(45);
  expect(assistant.cueShowing()).toBe(true);
  const original = ring()!;
  switch (why) {
    case 'repaint': case 'silent':
      svg.getBoundingClientRect = () => ({ left: 130, top: 0, width: 400, height: 250 }) as DOMRect;
      if (why === 'repaint') {
        assistant.bar(chart.viewId).changed!();
        expect(ring()).toBeNull();
      }
      break;
    case 'cover': document.elementFromPoint = () => document.body; break;
    case 'hide': original.setAttribute('hidden', ''); break;
    case 'detach': document.querySelector('.vzf-pointer')!.remove(); break;
    case 'remove': original.remove(); break;
    case 'opacity': original.checkVisibility = () => false; break;
  }
  if (!['repaint', 'silent', 'cover'].includes(why)) expect(assistant.cueShowing()).toBe(false);
  await advance(800);
  expect(await pending).toEqual({ ok: false, reason: 'refresh_context', points: [shown, skipped] });
  expect(onShown).toHaveBeenCalledTimes(1);
  expect(assistant.cueShowing()).toBe(false);
  expect(ring()).toBeNull();
});

it('rejects a paged comparison after the viewer scope briefly expires during a read', async () => {
  const { assistant, scope, turn, onShown } = await mount({ pages: true });
  const page = { chart: 'c1', offset: 0, limit: 2 };
  const read = await turn.call('chart_context', page) as { snapshot: string; marks: { mark: string }[] };
  const pending = turn.call('point_at_mark', {
    snapshot: read.snapshot, mark: read.marks[0]!.mark, secondMark: read.marks[1]!.mark,
  });
  await advance(45);
  scope.value = 'different';
  expect(assistant.usable()).toEqual([]);
  scope.value = 'authorized';
  await advance(800);
  expect(await pending).toEqual({ ok: false, reason: 'refresh_context', points: [shown, skipped] });
  expect(onShown).toHaveBeenCalledTimes(1);
  expect(await turn.call('chart_context', page)).toEqual({ ok: false, reason: 'refresh_context' });
  expect(await assistant.prepare().call('chart_context', page)).toMatchObject({ ok: true });
});

it.each([false, true])('requires the real port to enroll the optional third point argument (%s)', async pairedPoints => {
  const port = createVizScreenTools({ charts: [chart], pairedPoints, revision: () => 'r' });
  cleanups.push(port.dispose);
  const { container } = render(<VizBar screen={port.bar(chart.viewId)} field={chart.field} viewId={chart.viewId}
    data={[{ category: 'A', count: 1 }, { category: 'B', count: 2 }]} />);
  const svg = container.querySelector('svg')!;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 250 }) as DOMRect;
  document.elementFromPoint = () => svg;
  const context = createVizScreenContext(port);
  const read = await context.read({ scope: 'private' });
  if (!read.ok || read.kind !== 'full') throw Error('Missing snapshot');
  const result = context.point(read.snapshot, read.marks[0]!.mark, read.marks[1]!.mark);
  await advance(850);
  expect(!!ring()).toBe(pairedPoints);
  await advance(550);
  expect(await result).toMatchObject(pairedPoints
    ? { ok: true, points: [shown, shown] }
    : { ok: false, reason: 'bad_arguments' });
  expect(ring()).toBeNull();
});

it('binds an opt-in evidence choice to the measured turn and never claims an intentional skip failed', async () => {
  const {turn, pair, onShown, onEmit, assistant} = await mount();
  const choose = (subject: string) => turn.finding(pair.snapshot, {subject});
  expect(await choose('selection')).toMatchObject({ok:false,reason:'missing_or_ambiguous'});
  for (const subject of ['text_only','clarify']) {
    expect(await choose(subject)).toEqual({ok:true,action:'none',display:'not_attempted',reason:subject});
  }
  expect(await turn.finding('older', {subject:'leaders',chart:'c1'})).toMatchObject({reason:'refresh_context'});
  expect(await turn.showFinding({snapshot:pair.snapshot,subject:{chart:'c1',label:'other'}})).toMatchObject({ok:false});
  expect(onShown).not.toHaveBeenCalled();
  const actual = await turn.finding(pair.snapshot,{subject:'leaders',chart:'c1'});
  expect(actual).toMatchObject({ok:true,display:'shown',facts:{unit:'people',values:[{label:'B',measure:8}]}});
  expect(onShown).toHaveBeenCalledTimes(1);
  expect(onEmit).not.toHaveBeenCalled();
  assistant.reset();
  expect(await choose('text_only')).toMatchObject({reason:'refresh_context'});
  expect(await turn.showFinding({snapshot:pair.snapshot,subject:{chart:'c1',label:'B'}})).toMatchObject({reason:'refresh_context'});
});
it('does not convert a refused comparison into a single point or a measured answer', async () => {
  const {turn, pair, onShown} = await mount({pairedPoints:false});
  const reply = await turn.finding(pair.snapshot,{subject:'mark',mark:pair.mark,peerLabel:'B'});
  expect(reply).toEqual({ok:false, reason:'pair_unavailable'});
  expect(onShown).not.toHaveBeenCalled();
});

it('withholds facts if the scope closes after the display has settled', async () => {
  const {assistant,scope} = await mount();
  const turn = assistant.prepare();
  const read = await turn.call('chart_context');
  const display = turn.showFinding;
  vi.spyOn(turn, 'showFinding').mockImplementation(async request => {
    const receipt = await display(request);
    expect(receipt.display).toBe('shown');
    scope.value = null;
    return receipt;
  });
  expect(await turn.finding(String(read.snapshot), {subject:'leaders',chart:'c1'})).toEqual({ok:false,reason:'refresh_context'});
});
