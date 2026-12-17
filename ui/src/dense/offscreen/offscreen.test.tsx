// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createDashboardContext, DashboardContextProvider } from 'vizfootprint/ui/context';
import { prepareDensePlot, VizDense, type DenseDrawWorker } from '../index.js';
import type { PaintRequest } from './types.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const rows = [{ id: 'a', x: 1, y: 3 }, { id: 'b', x: 2, y: 9 }];
const prepared = (scale = 1) => prepareDensePlot({ rows, version: 4 }, {
  kind: 'line', width: 100 * scale, height: 60, xRange: [0, scale * 3],
});
const plot = prepared();

function setup() {
  vi.stubGlobal('OffscreenCanvas', class {});
  vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} arc() {} });
  const color = { color: 'rgb(10, 50, 90)' };
  const computed = window.getComputedStyle;
  vi.spyOn(window, 'getComputedStyle').mockImplementation((node, pseudo) =>
    node instanceof HTMLCanvasElement ? color as CSSStyleDeclaration : computed(node, pseudo));
  const ctx = { clearRect: vi.fn(), stroke: vi.fn(), fill: vi.fn(), drawImage: vi.fn() };
  const contexts = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const postMessage = vi.fn();
  const worker: DenseDrawWorker = { onmessage: null, onerror: null, onmessageerror: null,
    postMessage, terminate: vi.fn() };
  const factory = vi.fn(() => worker);
  const reply = (id: number, width = 100, height = 60) => {
    const bitmap = { width, height, close: vi.fn() };
    act(() => { worker.onmessage!.call(worker as Worker, new MessageEvent('message', { data: { id, bitmap } })); });
    expect(bitmap.close).toHaveBeenCalledOnce();
    return bitmap;
  };
  return { factory, worker, ctx, contexts, reply, postMessage, color };
}

it('opens the default module worker only on opt-in and actual mount, with drawing off the page', async () => {
  const { worker, postMessage, reply, ctx, color } = setup();
  const create = vi.fn(function () { return worker; });
  vi.stubGlobal('Worker', create);
  const chart = <VizDense plot={plot} label="Sensor" renderer="offscreen" />;
  expect(renderToStaticMarkup(chart)).toContain('aria-busy="true"');
  const { container, rerender, unmount } = render(<VizDense plot={plot} label="Sensor" />);
  expect(create).not.toHaveBeenCalled();
  rerender(chart);
  await waitFor(() => expect(postMessage).toHaveBeenCalledOnce());
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ pathname: expect.stringMatching(/\/dense-worker\.js$/) }),
    { type: 'module' });
  const [request, transfer] = postMessage.mock.calls[0]! as [PaintRequest, ArrayBuffer[]];
  const drawing = request.drawing!;
  expect(request).toEqual({ id: 1, color: color.color, drawing: {
    width: 100, height: 60, kind: 'line',
    xy: new Float64Array(plot.points.flatMap(p => [p.x, p.y])), starts: new Uint32Array([0]),
  } });
  expect(transfer).toEqual([drawing.xy.buffer, drawing.starts.buffer]);
  structuredClone(request, { transfer });
  expect(plot.mark('a')).toEqual(plot.points[0]);
  expect(plot.detail('b')).toEqual([rows[1]]);
  const bitmap = reply(1);
  expect(ctx.drawImage).toHaveBeenCalledWith(bitmap, 0, 0);
  expect(ctx.stroke).not.toHaveBeenCalled();
  expect(container.querySelector('[data-renderer="offscreen"] [aria-busy]')).toBeNull();
  unmount();
  expect(worker.terminate).toHaveBeenCalledOnce();
});

it('publishes picks and outlines only for the visible plot, bounds waiting work and refuses stale frames', async () => {
  const { factory, postMessage, ctx, reply, worker } = setup();
  const pick = vi.fn();
  const context = createDashboardContext();
  const chart = (current = plot, selected = ['a']) =>
    <DashboardContextProvider context={context} dataVersion={4}>
      <VizDense plot={current} label="Chart" selected={selected} onPick={pick}
        renderer="offscreen" offscreen={factory} />
    </DashboardContextProvider>;
  const { container, getByRole, rerender } = render(chart());
  expect(getByRole('slider').getAttribute('aria-busy')).toBe('true');
  fireEvent.keyDown(getByRole('slider'), { key: 'Enter' });
  expect(pick).not.toHaveBeenCalled();
  expect(context.read().charts[0]).toMatchObject({
    marks: undefined, omitted: 2, actions: [], unavailable: 'Drawing in progress', details: { drawn: 0, highlighted: 0 },
  });
  expect(container.querySelector('[data-highlight]')).toBeNull();
  await waitFor(() => expect(postMessage).toHaveBeenCalledOnce());
  rerender(chart(prepared(2)));
  const newest = prepared(3);
  rerender(chart(newest));
  expect(postMessage).toHaveBeenCalledOnce();
  reply(1);
  expect(ctx.drawImage).not.toHaveBeenCalled();
  expect(postMessage).toHaveBeenCalledTimes(2);
  expect(postMessage.mock.calls[1]![0]).toMatchObject({ id: 3, drawing: { width: 300 } });
  reply(1);
  const accepted = reply(3, 300);
  reply(1);
  expect(ctx.drawImage.mock.calls).toEqual([[accepted, 0, 0]]);
  expect(context.read().charts[0]).toMatchObject({
    marks: 2, omitted: 0, actions: ['pick', 'box'], details: { renderer: 'offscreen', drawn: 2, highlighted: 1 },
  });
  expect(context.read().charts[0]!.unavailable).toBeUndefined();
  fireEvent.keyDown(getByRole('slider'), { key: 'Enter' });
  expect(pick.mock.calls).toEqual([[['a'], 4]]);
  rerender(chart(newest, ['b']));
  expect(container.querySelector('[data-highlight]')!.getAttribute('data-highlight')).toBe('b');
  expect(postMessage).toHaveBeenCalledTimes(2);
  rerender(chart(prepared(3))); // A separate handle with identical dimensions and version.
  expect(getByRole('slider').getAttribute('aria-busy')).toBe('true');
  expect(container.querySelector('[data-highlight]')).toBeNull();
  expect(postMessage).toHaveBeenCalledTimes(3);
  reply(4, 300);
  expect(getByRole('slider').getAttribute('aria-busy')).toBeNull();
  expect(factory).toHaveBeenCalledOnce();
  expect(worker.terminate).not.toHaveBeenCalled();
});

it.each(['worker', 'canvas'] as const)('retains focus and withholds stale picks until a replacement frame lands on %s', async renderer => {
  const { factory, worker, postMessage, reply } = setup();
  const pick = vi.fn();
  const chart = (current = plot) =>
    <VizDense plot={current} label="Chart" onPick={pick} renderer="offscreen" offscreen={factory} />;
  const { container, getByRole, rerender } = render(chart());
  await waitFor(() => expect(postMessage).toHaveBeenCalledOnce());
  reply(1);
  const slider = getByRole('slider');
  act(() => slider.focus());
  fireEvent.keyDown(slider, { key: 'End' });
  expect(slider.getAttribute('aria-valuetext')).toContain('b,');
  expect(document.activeElement).toBe(slider);

  const next = prepareDensePlot({ rows: [{ id: 'fresh', x: 3, y: 8 }], version: plot.summary.version },
    { kind: 'line', width: plot.width, height: plot.height });
  rerender(chart(next));
  expect(getByRole('slider')).toBe(slider);
  expect(slider.tabIndex).toBe(0);
  expect(slider.getAttribute('aria-busy')).toBe('true');
  expect(slider.getAttribute('aria-disabled')).toBe('true');
  expect(slider.getAttribute('aria-valuetext')).toBe('Drawing in progress');
  expect(slider.querySelector('circle')).toBeNull();
  for (const key of ['Enter', ' ', 'ArrowRight']) fireEvent.keyDown(slider, { key });
  fireEvent.pointerDown(slider, { pointerId: 3, button: 0 });
  fireEvent.pointerUp(slider, { pointerId: 3, button: 0 });
  expect(pick).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(slider);

  if (renderer === 'worker') reply(2);
  else act(() => { worker.onerror!.call(worker as Worker, new ErrorEvent('error')); });
  expect(container.querySelector('[data-renderer]')!.getAttribute('data-renderer')).toBe(
    renderer === 'worker' ? 'offscreen' : 'canvas');
  expect(document.activeElement).toBe(slider);
  expect(slider.getAttribute('aria-disabled')).toBeNull();
  expect(slider.getAttribute('aria-valuetext')).toContain('fresh,');
  expect(slider.querySelector('circle')).not.toBeNull();
  fireEvent.keyDown(slider, { key: 'Enter' });
  expect(pick.mock.calls).toEqual([[['fresh'], plot.summary.version]]);
  rerender(chart());
  if (renderer === 'worker') reply(3);
  expect(document.activeElement).toBe(slider);
  fireEvent.keyDown(slider, { key: 'Enter' });
  expect(pick).toHaveBeenLastCalledWith(['a'], plot.summary.version);
  expect(factory).toHaveBeenCalledOnce();
});

it('changes only ink, supersedes an older ink and closes even a late result after a port swap', async () => {
  const { factory, worker, postMessage, reply, ctx, color } = setup();
  const chart = (port: () => DenseDrawWorker) =>
    <VizDense plot={plot} label="Chart" renderer="offscreen" offscreen={port} />;
  const { container, rerender } = render(chart(factory));
  await waitFor(() => expect(postMessage).toHaveBeenCalledOnce());
  reply(1);
  color.color = 'red';
  container.className = 'first';
  await Promise.resolve();
  color.color = 'blue';
  container.className = 'second';
  await Promise.resolve();
  reply(2);
  expect(postMessage.mock.calls.slice(1)).toEqual([
    [{ id: 2, color: 'red', drawing: undefined }, []],
    [{ id: 3, color: 'blue', drawing: undefined }, []],
  ]);
  expect(ctx.drawImage).toHaveBeenCalledOnce();
  const late = worker.onmessage!;
  const lateError = worker.onerror!;
  const next = { ...worker, postMessage: vi.fn(), terminate: vi.fn() };
  rerender(chart(() => next));
  await waitFor(() => expect(next.postMessage).toHaveBeenCalledOnce());
  expect(worker.terminate).toHaveBeenCalledOnce();
  expect(worker.onmessage).toBeNull();
  const close = vi.fn();
  late.call(worker as Worker, new MessageEvent('message', { data: { id: 3, bitmap: { close } } }));
  lateError.call(worker as Worker, new ErrorEvent('error'));
  expect(next.terminate).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledOnce();
  expect(ctx.drawImage).toHaveBeenCalledOnce();
});

it('does not create a worker after a mount is retired during loading', async () => {
  const { factory } = setup();
  const { unmount } = render(<VizDense plot={plot} label="Chart" renderer="offscreen" offscreen={factory} />);
  unmount();
  await vi.dynamicImportSettled();
  expect(factory).not.toHaveBeenCalled();
});

it.each(['OffscreenCanvas', 'Worker'])('keeps ordinary canvas marks without %s', missing => {
  const { ctx } = setup();
  vi.stubGlobal(missing, undefined);
  const { container } = render(<VizDense plot={plot} label="Chart" renderer="offscreen" />);
  expect(container.querySelector('[data-renderer="canvas"]')).not.toBeNull();
  expect(ctx.stroke).toHaveBeenCalledOnce();
});

it.each(['throw', 'null', 'factory', 'submit', 'error', 'decode', 'context', 'missing', 'width', 'height', 'blit', 'stroke', 'timeout'])(
  'falls back on %s with a fresh canvas or SVG and releases the worker', async cause => {
    const { factory, worker, ctx, contexts, postMessage, reply } = setup();
    const error = () => { throw Error('unavailable'); };
    if (cause === 'null') contexts.mockReturnValue(null);
    if (cause === 'throw') contexts.mockImplementation(error);
    if (cause === 'factory') factory.mockImplementation(error);
    if (cause === 'submit') postMessage.mockImplementation(error);
    if (cause === 'timeout') vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { container } = render(<VizDense plot={plot} label="Chart" renderer="offscreen" offscreen={factory} />);
    const first = container.querySelector('canvas');
    await act(async () => { await vi.dynamicImportSettled(); });
    act(() => {
      switch (cause) {
        case 'error': worker.onerror!.call(worker as Worker, new ErrorEvent('error')); break;
        case 'decode': worker.onmessageerror!.call(worker as Worker, new MessageEvent('messageerror')); break;
        case 'context': fireEvent(first!, new Event('contextlost')); break;
        case 'missing': worker.onmessage!.call(worker as Worker, new MessageEvent('message', { data: { id: 1 } })); break;
        case 'width': reply(1, 50); break;
        case 'height': reply(1, 100, 20); break;
        case 'blit': ctx.drawImage.mockImplementation(error); reply(1); break;
        case 'stroke': ctx.stroke.mockImplementation(error); reply(1, 50); break;
        case 'timeout': vi.advanceTimersByTime(5000); break;
      }
    });
    expect(container.querySelector('canvas')).not.toBe(first);
    if (cause === 'null' || cause === 'throw' || cause === 'stroke') {
      expect(container.querySelector('[data-renderer="svg"] polyline')).not.toBeNull();
    } else {
      expect(container.querySelector('[data-renderer="canvas"]')).not.toBeNull();
      expect(ctx.stroke).toHaveBeenCalledOnce();
    }
    expect(worker.terminate).toHaveBeenCalledTimes(['throw', 'null', 'factory'].includes(cause) ? 0 : 1);
  });
