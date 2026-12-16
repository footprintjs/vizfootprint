// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { VizBar } from '../charts/VizBar.js';
import { VizLine } from '../charts/VizLine.js';
import { createVizScreenTools, type MarkFrame, type ScreenMark, type VizScreenTools } from './index.js';
import { createVizDashboardAssistant } from './screenAssistant.js';

const chart = { viewId: 'secret-locator', title: 'Wait', field: 'private', unit: 'ms' };
type Answer = { snapshot: string; marks: { mark: string; label: string }[] };
async function read(port: VizScreenTools, args: unknown = {}) {
  return await port.call('chart_context', args) as Answer;
}
const point = (port: VizScreenTools, { snapshot, marks }: Answer, index = 0) =>
  port.call('point_at_mark', { snapshot, mark: marks[index]!.mark });
const ports: VizScreenTools[] = [];
function fixture(count = 2, tag = 'rect', glide = false) {
  let grant: string | null = 'session';
  const port = createVizScreenTools({ charts: [chart], revision: () => grant, pages: true, glide });
  ports.push(port);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  document.body.append(svg);
  svg.getBoundingClientRect = () => ({ width: 400, height: 400 }) as DOMRect;
  const marks = Array.from({ length: count }, (_, i) => {
    const element = document.createElementNS(svg.namespaceURI, tag);
    svg.append(element);
    element.getBoundingClientRect = () => ({ left: i * 100, top: 0, width: 100, height: 80 }) as DOMRect;
    return { element, key: 'secret' + i, label: 'Q' + i, measure: 7, outline: 'none' as ScreenMark['outline'] };
  });
  const frame = { element: svg, marks, omitted: 3 };
  const detach = port.marks(chart.viewId).attach(() => frame);
  document.elementFromPoint = (x) => marks[Math.floor(x / 100)]!.element;
  return { port, frame, marks, svg, detach, revoke: () => { grant = null; } };
}

afterEach(() => {
  for (const port of ports.splice(0)) port.dispose();
  cleanup();
  document.body.replaceChildren();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the same two calls over an opt-in renderer', () => {
  it('resolves equal values by their exact elements, with no private keys or selection changes', async () => {
    const { port, svg, marks, detach } = fixture();
    expect(port.tools()[0]!.inputSchema.properties).toHaveProperty('chart');
    const a = await read(port);
    expect(JSON.stringify(a)).not.toMatch(/secret|element|private/);
    expect(a).toMatchObject({ charts: [{ omitted: 3 }], marks: [{ label: 'Q0' }, { label: 'Q1' }] });
    const click = vi.fn();
    svg.addEventListener('click', click);
    expect(await point(port, a, 1)).toMatchObject({ ok: true, display: 'shown' });
    expect(document.querySelector('.vzf-pointer-note')!.textContent).toContain('Q1');
    expect(click).not.toHaveBeenCalled();
    marks[1]!.key += 'changed';
    expect(await point(port, a, 1)).toMatchObject({ reason: 'refresh_context' });
    const b = await read(port);
    const replacement = marks[1]!.element.cloneNode() as Element;
    replacement.getBoundingClientRect = marks[1]!.element.getBoundingClientRect;
    marks[1]!.element.replaceWith(replacement);
    marks[1]!.element = replacement;
    expect(await point(port, b, 1)).toMatchObject({ reason: 'refresh_context' });
    detach();
    expect(await read(port)).toMatchObject({ reason: 'unavailable' });
  });

  it('says a number beside the arrow the way the chart writes it, and hands the assistant the number itself', async () => {
    const { port, marks } = fixture();
    Object.assign(marks[0]!, { measure: 2008, plain: true });
    Object.assign(marks[1]!, { measure: 3775 });
    const answer = await read(port);
    expect(answer.marks).toEqual([
      { mark: expect.any(String), chart: 'c1', label: 'Q0', measure: 2008, outline: 'none' },
      { mark: expect.any(String), chart: 'c1', label: 'Q1', measure: 3775, outline: 'none' },
    ]);
    const said = async (index: number) => {
      expect(await point(port, answer, index)).toMatchObject({ ok: true, display: 'shown' });
      return document.querySelector('.vzf-pointer-note')!.textContent;
    };
    expect([await said(0), await said(1)]).toEqual(['"Q0" · 2008 ms', '"Q1" · 3,775 ms']);
  });

  it('says a mean the way its dot’s tooltip does, and hands the assistant every digit of it', async () => {
    const port = createVizScreenTools({ charts: [chart], revision: () => 'session', pages: true, glide: false });
    ports.push(port);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300 } as DOMRect);
    const data = [{ at: 1, value: 3775 }, { at: 1, value: 3775 }, { at: 1, value: 3776 }];
    const { container } = render(<VizLine data={data} screen={port.marks(chart.viewId)} yLabel="wait" />);
    const dot = container.querySelector('.vzf-line-dot')!;
    document.elementFromPoint = () => dot;
    const answer = await read(port);
    expect(answer.marks).toEqual([{ mark: expect.any(String), chart: 'c1', label: '1', measure: 11326 / 3, outline: 'none' }]);
    expect(await point(port, answer)).toMatchObject({ ok: true, display: 'shown' });
    expect(document.querySelector('.vzf-pointer-note')!.textContent).toBe('"1" · 3,775.33 ms');
    expect(dot.querySelector('title')!.textContent).toContain('mean wait 3,775.33 ');
  });

  it('fails closed for malformed, duplicate, hidden and foreign marks', async () => {
    const { port, frame, svg, marks, detach } = fixture();
    const a = marks[0]!;
    const good = { ...a };
    for (const invalid of [{ key: '' }, { label: '' }, { measure: Infinity }, { outline: 'other' }]) {
      Object.assign(a, good, invalid);
      expect(await read(port)).toMatchObject({ reason: 'unsupported' });
    }
    const b = marks[1]!;
    for (const duplicate of [{ key: b.key }, { label: b.label }, { element: b.element }]) {
      Object.assign(a, good, duplicate);
      expect(await read(port)).toMatchObject({ reason: 'ambiguous' });
    }
    for (const element of [svg, document.body]) {
      Object.assign(a, good, { element });
      expect(await read(port)).toMatchObject({ reason: 'unavailable' });
    }
    Object.assign(a, good);
    a.element.checkVisibility = () => false;
    expect(await read(port)).toMatchObject({ reason: 'unavailable' });
    for (frame.omitted of [-1, 1.5]) expect(await read(port)).toMatchObject({ reason: 'unsupported' });
    detach();
    const withheld: MarkFrame = { ...frame, marks: 'unsupported', omitted: 0 };
    port.marks(chart.viewId).attach(() => withheld);
    expect(await read(port)).toMatchObject({ reason: 'unsupported' });
  });

  it('only points inside shapes, including a region with a hole in its centre', async () => {
    const { port, marks } = fixture(1, 'path');
    const a = await read(port);
    expect(await point(port, a)).toMatchObject({ ok: true });
    document.elementFromPoint = (x, y) => x === 25 && y === 60 ? marks[0]!.element : document.body;
    expect(await point(port, a)).toMatchObject({ ok: true });
    document.elementFromPoint = () => document.body;
    expect(await point(port, a)).toMatchObject({ reason: 'not-seen' });
  });

  it('rechecks the actual picture on the final hit test, including without animation', async () => {
    const { port, marks } = fixture();
    const a = await read(port);
    document.elementFromPoint = () => { marks[0]!.measure++; return marks[0]!.element; };
    expect(await point(port, a)).toMatchObject({ reason: 'refresh_context' });
    expect(document.querySelector('.vzf-pointer')).toBeNull();
  });

  it('does not report a landing after a grant expires mid-glide', async () => {
    vi.useFakeTimers();
    const { port, revoke } = fixture(2, 'rect', true);
    const request = point(port, await read(port));
    revoke();
    await vi.advanceTimersByTimeAsync(1000);
    expect(await request).toMatchObject({ reason: 'refresh_context' });
  });
});

describe('explicitly bounded single-chart reads', () => {
  it('states page position, omissions and remaining rows. Earlier pages are no longer targets', async () => {
    const { port } = fixture(25);
    expect(await read(port)).toMatchObject({ reason: 'context_too_large' });
    const a = await read(port, { chart: 'c1' });
    expect(a.marks).toHaveLength(24);
    expect(a).toMatchObject({ charts: [{ offset: 0, nextOffset: 24, total: 25, omitted: 3 }] });
    const b = await read(port, { chart: 'c1', offset: 24, limit: 4 });
    expect(b).toMatchObject({ charts: [{ offset: 24, nextOffset: null }], marks: [{ label: 'Q24' }] });
    expect(await point(port, a)).toMatchObject({ reason: 'refresh_context' });
    const c = await read(port, { chart: 'c1', offset: 1, limit: 1 });
    expect(await point(port, c)).toMatchObject({ display: 'shown' });
    expect(await read(fixture(513).port, { chart: 'c1' })).toMatchObject({ reason: 'context_too_large' });
  });

  it('opens only the named chart and supports a denser native bar through the same call', async () => {
    const port = createVizScreenTools({ charts: [chart, { ...chart, viewId: 'bar', field: 'category' }], revision: () => 'v', pages: true });
    ports.push(port);
    const other = vi.fn();
    port.marks(chart.viewId).attach(other);
    const data = Array.from({ length: 25 }, (_, i) => ({ category: 'Q' + i, count: i }));
    const view = render(<VizBar data={data} screen={port.bar('bar')} />);
    view.container.querySelector('svg')!.getBoundingClientRect = () => ({ width: 300, height: 200 }) as DOMRect;
    expect(await read(port, { chart: 'c2', offset: 24 })).toMatchObject({ charts: [{ chart: 'c2', total: 25 }], marks: [{ measure: 24 }] });
    expect(other).not.toHaveBeenCalled();
  });

  it('refuses inherited, accessor, extra or unbounded page inputs without invoking supplied code', async () => {
    const { port } = fixture();
    const get = vi.fn();
    const page = { chart: 'c1' };
    for (const bad of [
      { chart: 'c0' }, { chart: 'c2' }, { offset: 0 }, { ...page, offset: 3 }, { ...page, limit: 25 },
      { ...page, offset: -1 }, { ...page, offset: Number.MAX_VALUE }, { ...page, limit: 0 }, { ...page, limit: 1.5 },
      { ...page, offset: '0' }, { ...page, limit: '2' }, { ...page, raw: true }, Object.create(page),
      Object.defineProperty({}, 'chart', { get }), Object.defineProperty({ ...page }, 'offset', { get }),
      Object.defineProperty({ ...page }, 'limit', { get }),
    ]) expect(await read(port, bad)).toMatchObject({ reason: 'bad_arguments' });
    expect(get).not.toHaveBeenCalled();
    const plain = createVizScreenTools({ charts: [chart], revision: () => 'v' });
    expect(await read(plain, page)).toMatchObject({ reason: 'bad_arguments' });
    plain.dispose();
  });
});


it('retires a glide on a dashboard change even when the viewer grant and measurements stay the same', async () => {
  vi.useFakeTimers();
  let snapshot = { revision: 1, charts: [chart], omittedCharts: 0 };
  const app = createVizDashboardAssistant({ read: () => snapshot, forTurn: () => snapshot },
    { charts: [chart], revision: () => 'same viewer', glide: true });
  const { frame } = fixture(1);
  app.marks(chart.viewId).attach(() => frame);
  const turn = app.prepare();
  const a = await turn.call('chart_context') as Answer;
  const flight = turn.call('point_at_mark', { snapshot: a.snapshot, mark: a.marks[0]!.mark });
  await vi.advanceTimersByTimeAsync(41);
  snapshot = { ...snapshot, revision: 2 };
  await vi.advanceTimersByTimeAsync(1000);
  expect(await flight).toMatchObject({ reason: 'refresh_context' });
  expect(document.querySelector('.vzf-pointer')).toBeNull();
  app.dispose();
});

describe('continuing a dense chart without joining different pictures', () => {
  const page = { chart: 'c1', limit: 1 };
  it('discovers public chart titles, pages 512 marks, then rereads the earlier target', async () => {
    const { port } = fixture(512);
    expect(await read(port)).toEqual({ ok: false, reason: 'context_too_large', retry: 'read_one_chart',
      charts: [{ chart: 'c1', title: chart.title, unit: chart.unit }] });
    const first = await read(port, page);
    const last = await read(port, { ...page, offset: 511, after: first.snapshot });
    expect(last).toMatchObject({ charts: [{ total: 512, nextOffset: null }], marks: [{ label: 'Q511' }] });
    const back = await read(port, { ...page, after: last.snapshot });
    expect(await point(port, back)).toMatchObject({ display: 'shown' });
    expect(await read(port, { ...page, after: first.snapshot })).toMatchObject({ reason: 'refresh_context' });
    expect(await read(port, { ...page, after: back.snapshot })).toMatchObject({ reason: 'refresh_context' });
  });

  it('refuses changed measurements, mount identities, grants and chart switches', async () => {
    const { port, marks } = fixture(3);
    const start = () => read(port, page);
    const resume = (a: Answer, chart = 'c1') => read(port, { chart, offset: 1, after: a.snapshot });
    const stale = { reason: 'refresh_context' };
    const first = await start();
    marks[2]!.measure++;
    expect(await resume(first)).toMatchObject(stale);
    const second = await start();
    marks[0]!.key += '-new';
    expect(await resume(second)).toMatchObject(stale);
    expect(await resume(await start(), 'c2')).toMatchObject(stale);
    expect(await resume(await read(port))).toMatchObject(stale);
    const grant = await start();
    const other = createVizScreenTools({ charts: [chart], revision: () => 'v2', pages: true });
    expect(await read(other, { ...page, after: grant.snapshot })).toMatchObject(stale);
    other.dispose();
  });

  it('checks visibility of earlier marks before offering the next page', async () => {
    const { port, marks } = fixture(2);
    const first = await read(port, page);
    marks[0]!.element.checkVisibility = () => false;
    expect(await read(port, { ...page, offset: 1, after: first.snapshot })).toEqual({ ok: false, reason: 'unavailable' });
    marks[0]!.element.checkVisibility = () => true;
    expect(await read(port, { ...page, offset: 1, after: first.snapshot })).toMatchObject({ reason: 'refresh_context' });
  });

  it('compares page inputs under the same grant, including off-page changes on native bars', async () => {
    let revision = 'alpha';
    const port = createVizScreenTools({ charts: [{ ...chart, viewId: 'bar', field: 'category' }], revision: () => revision, pages: true });
    ports.push(port);
    const data = [{ category: 'first', count: 4 }, { category: 'second', count: 3 }];
    const bar = <VizBar data={data} screen={port.bar('bar')} />;
    const view = render(bar);
    view.container.querySelector('svg')!.getBoundingClientRect = () => ({ width: 300, height: 200 }) as DOMRect;
    const start = await read(port, page);
    revision = 'beta';
    expect(await read(port, { ...page, after: start.snapshot })).toMatchObject({ reason: 'refresh_context' });
    const next = await read(port, page);
    view.rerender(<VizBar data={[data[0]!, { category: 'second', count: 17 }]} screen={port.bar('bar')} />);
    expect(await read(port, { ...page, after: next.snapshot })).toMatchObject({ reason: 'refresh_context' });
  });

  it('offers a real source narrowing path, never truncating a label or exposing the raw data', async () => {
    const { port, marks } = fixture(513);
    expect(await read(port, page)).toMatchObject({ retry: 'narrow_source' });
    marks.pop()!.element.remove();
    expect(await read(port, page)).toMatchObject({ ok: true });
    marks[0]!.label = '測'.repeat(1600);
    expect(await read(port, { ...page, limit: 2 })).toMatchObject({ retry: 'reduce_limit_or_filter' });
    expect(await read(port, page)).toMatchObject({ retry: 'narrow_source' });
    const get = vi.fn();
    for (const bad of ['', true, 'wrong', '0'.repeat(33)]) expect(await read(port, { ...page, after: bad })).toMatchObject({ reason: 'bad_arguments' });
    expect(await read(port, Object.defineProperty({ ...page }, 'after', { get }))).toMatchObject({ reason: 'bad_arguments' });
    expect(get).not.toHaveBeenCalled();
  });

  it('bounds directory bytes and withholds it if access changes while reading', async () => {
    let grant = 'allowed';
    const { frame } = fixture(25);
    const charts = [chart, { ...chart, viewId: 'second', title: '甲'.repeat(1500) }, { ...chart, viewId: 'third' }];
    const port = createVizScreenTools({ charts, revision: () => grant, pages: true });
    ports.push(port);
    port.marks(chart.viewId).attach(() => frame);
    const detach = port.marks('second').attach(() => frame);
    expect(await read(port)).toEqual({ ok: false, reason: 'context_too_large', retry: 'read_one_chart', registered: 3 });
    detach();
    expect(await read(port)).toMatchObject({ charts: [{ chart: 'c1' }] });
    const changed = createVizScreenTools({ charts, revision: () => grant, pages: true });
    changed.marks(chart.viewId).attach(() => { grant = 'revoked'; return frame; });
    expect(await read(changed)).toEqual({ ok: false, reason: 'unavailable' });
    changed.dispose();
  });
});
