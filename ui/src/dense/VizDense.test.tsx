// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createLiveTable } from 'vizfootprint/live';
import { createDashboardContext, DashboardContextProvider } from 'vizfootprint/ui/context';
import { prepareDensePlot, VizDense } from './index.js';
import { ink } from './ink.js';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const rows = [{ id: 'a', x: 1, y: 0 }, { id: 'b', x: 2, y: 10 }, { id: 'c', x: 2, y: 10 }];
const options = { width: 100, height: 60, kind: 'scatter' } as const;
const scatter = prepareDensePlot({ rows, version: 3 }, options);
const line = prepareDensePlot({
  rows: [rows[0]!, { id: 'gap', x: 1.5, y: null }, rows[1]!, rows[2]!], version: 4,
}, { ...options, kind: 'line', sampling: 'minmax' });
function pointer(svg: Element, action: string, x: number, y: number, pointerId = 1, button = 0) {
  const event = new MouseEvent('pointer' + action, { bubbles: true, clientX: x, clientY: y, button });
  Object.defineProperty(event, 'pointerId', { value: pointerId });
  fireEvent(svg, event);
}

it('uses one SVG for the marks and one for the changing rings and commits the visible grain', () => {
  const context = createDashboardContext();
  const { container, rerender, getByRole } = render(
    <DashboardContextProvider context={context} dataVersion={4}>
      <VizDense label="Counts" plot={line} selected={['a', 'a', 'gap', 'omitted']} />
    </DashboardContextProvider>,
  );
  expect(container.querySelectorAll('polyline')).toHaveLength(1);
  expect(container.querySelectorAll('svg[aria-hidden] circle')).toHaveLength(1);
  expect(container.querySelectorAll('[data-highlight]')).toHaveLength(1);
  const image = getByRole('img');
  expect(image.getAttribute('aria-label')).toContain('3 of 4');
  pointer(image, 'down', 6, 54);
  fireEvent.keyDown(image, { key: 'Enter' });
  expect(context.read().charts[0]).toMatchObject({
    viewId: 'Counts', kind: 'line', marks: 3, omitted: 1, actions: [], outline: { values: ['a'], exclude: false },
    details: { version: 4, runs: 2, gaps: 1, sampling: 'minmax', maxBucket: 1, highlighted: 1, renderer: 'svg' },
  });
  rerender(<VizDense label="Counts" plot={scatter} renderer="svg" />);
  expect(context.read().charts).toHaveLength(0);
  expect(container.querySelectorAll('svg[aria-hidden] circle')).toHaveLength(3);
});

it('preserves ties on a tap, accepts a reversed box and cancels projection failure and unrelated pointers', () => {
  const pick = vi.fn();
  const { getByRole } = render(<VizDense plot={scatter} label="Latency" onPick={pick} />);
  const target = getByRole('slider');
  const matrix = vi.fn(() => ({ inverse: () => ({ a: 1, b: 0, c: 0, d: 1, e: -10, f: 0 }) }));
  Object.assign(target, { getScreenCTM: matrix, setPointerCapture: vi.fn() });
  pointer(target, 'down', 104, 6, 1, 2);
  pointer(target, 'up', 104, 6);
  matrix.mockImplementationOnce(() => { throw Error(); });
  pointer(target, 'down', 104, 6);
  pointer(target, 'up', 104, 6);
  pointer(target, 'down', 104, 6);
  matrix.mockImplementationOnce(() => { throw Error(); });
  pointer(target, 'up', 104, 6);
  expect(pick).not.toHaveBeenCalled();
  pointer(target, 'down', 104, 6);
  pointer(target, 'down', 16, 54, 2);
  pointer(target, 'cancel', 16, 54, 2);
  pointer(target, 'up', 16, 54, 2);
  pointer(target, 'up', 104, 6);
  expect(pick.mock.calls).toEqual([[['b', 'c'], 3]]);
  pointer(target, 'down', 104, 6);
  pointer(target, 'move', 16, 54);
  expect(target.querySelector('rect')?.getAttribute('width')).toBe('88');
  pointer(target, 'up', 16, 54);
  expect(pick).toHaveBeenLastCalledWith(['a', 'b', 'c'], 3);
  expect(target.querySelector('rect')).toBeNull();
  pointer(target, 'down', 104, 6);
  pointer(target, 'cancel', 104, 6);
  pointer(target, 'up', 104, 6);
  expect(pick).toHaveBeenCalledTimes(2);
});

it('does not finish a stale drag after out-of-order updates, even when the final point has the same id', () => {
  const feed = createLiveTable({ rows, maxRows: 4 });
  const context = createDashboardContext();
  const pick = vi.fn();
  const down = feed.read();
  const initial = prepareDensePlot(down, options);
  function view() {
    const current = feed.read();
    const plot = current === down ? initial : prepareDensePlot(current, options);
    return <DashboardContextProvider context={context} dataVersion={current.version}>
      <VizDense plot={plot} live={feed.status()} viewId="live" label="Live chart" onPick={(ids, version) => pick(feed.select(current, ids), version)} />
    </DashboardContextProvider>;
  }
  const { getByRole, rerender } = render(view());
  const svg = getByRole('slider');
  pointer(svg, 'down', 6, 54);
  feed.push({ version: 2, changes: [{ op: 'delete', id: 'b' }, { op: 'delete', id: 'c' }] });
  expect(feed.read()).toBe(down);
  rerender(view());
  expect(context.read().charts[0]!.details).toMatchObject({ version: 0, missing: 1, pending: 1 });
  expect(svg.getAttribute('aria-label')).toContain('waiting for version 1, 1 buffered');
  pointer(svg, 'move', 20, 41);
  expect(svg.querySelector('rect')).not.toBeNull();
  feed.push({ version: 1, changes: [{ op: 'put', row: { id: 'a', x: 1, y: 9 } }] });
  expect(feed.select(down, ['a'])).toEqual({ ok: false, reason: 'stale' });
  rerender(view());
  expect(svg.querySelector('rect')).toBeNull();
  pointer(svg, 'up', 94, 6);
  expect(pick).not.toHaveBeenCalled();
  expect(context.read()).toMatchObject({
    dataVersion: 2, charts: [{ viewId: 'live', marks: 1, actions: ['pick', 'box'], details: { version: 2 } }],
  });
  expect(context.read().charts[0]!.details?.missing).toBeUndefined();
  pointer(svg, 'down', 50, 30);
  pointer(svg, 'up', 50, 30);
  expect(pick).toHaveBeenCalledWith({ ok: true, rows: [{ id: 'a', x: 1, y: 9 }] }, 2);
});

it.each([
  ['m4', 'budgeted envelope sampling'],
  ['bucket-envelope', 'budgeted envelope sampling'],
  ['m4-pixel', 'M4 per pixel column'],
] as const)('announces the actual sampling rule for %s', (sampling, words) => {
  const plot = prepareDensePlot({ rows, version: 3 }, { ...options, kind: 'line', sampling, budget: 8 });
  const { getByRole } = render(<VizDense plot={plot} label="Chart" />);
  expect(getByRole('img').getAttribute('aria-label')).toContain(words);
});

it('rejects unknown renderers instead of claiming they drew a canvas', () => {
  expect(() => renderToStaticMarkup(<VizDense plot={scatter} label="Chart" renderer={'other' as 'auto'} />)).toThrow('Unknown dense renderer');
});

it('allows keyboard picking by id, even for coincident centers, and resets the cursor on replacement', () => {
  const pick = vi.fn();
  const { getByRole, rerender } = render(<VizDense plot={scatter} label="Chart" onPick={pick} />);
  const target = getByRole('slider');
  const keys = (...names: string[]) => names.forEach(key => fireEvent.keyDown(target, { key }));
  fireEvent.focus(target);
  keys('End', 'Enter', 'ArrowLeft', ' ', 'Home', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab', 'Enter');
  expect(pick.mock.calls).toEqual([[['c'], 3], [['b'], 3], [['b'], 3]]);
  keys('End');
  const next = prepareDensePlot({ version: 5, rows: rows.slice(0, 1) }, options);
  rerender(<VizDense plot={next} label="Chart" onPick={pick} />);
  expect(target.getAttribute('aria-valuetext')).toContain('a,');
  fireEvent.blur(target);
  keys('Enter');
  expect(pick).toHaveBeenLastCalledWith(['a'], 5);
});

function webgl() {
  return {
    ARRAY_BUFFER: 1, FLOAT: 2, POINTS: 3, LINE_STRIP: 4, NO_ERROR: 0,
    createProgram: vi.fn(() => ({})), createBuffer: vi.fn(() => ({})), createShader: vi.fn(() => ({})),
    shaderSource: vi.fn(), compileShader: vi.fn(), attachShader: vi.fn(), deleteShader: vi.fn(),
    linkProgram: vi.fn(), getProgramParameter: vi.fn(() => true), useProgram: vi.fn(),
    bindBuffer: vi.fn(), bufferData: vi.fn(), getAttribLocation: vi.fn(), vertexAttribPointer: vi.fn(),
    enableVertexAttribArray: vi.fn(), getUniformLocation: vi.fn(), viewport: vi.fn(), clear: vi.fn(),
    uniform4fv: vi.fn(), uniform1i: vi.fn(), drawArrays: vi.fn(), getError: vi.fn(() => 0), deleteProgram: vi.fn(), deleteBuffer: vi.fn(),
  };
}

function canvasContext() {
  const path = { moveTo: vi.fn(), lineTo: vi.fn(), arc: vi.fn() };
  vi.stubGlobal('Path2D', class { constructor() { Object.assign(this, path); } });
  return { ...path, clearRect: vi.fn(), fill: vi.fn(), stroke: vi.fn(), fillStyle: '', strokeStyle: '' };
}

it('uses Canvas automatically above 2,000 points with no redraw on selection alone', () => {
  const ctx = canvasContext();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const many = Array.from({ length: 2001 }, (_, i) => ({ id: String(i), x: i, y: 1 }));
  const plot = prepareDensePlot({ rows: many, version: 2 }, options);
  const { container, rerender } = render(<VizDense plot={plot} label="Large" />);
  expect(container.querySelector('[data-renderer]')!.getAttribute('data-renderer')).toBe('canvas');
  expect(ctx.arc).toHaveBeenCalledTimes(2001);
  rerender(<VizDense plot={plot} label="Large" selected={['172']} />);
  expect(ctx.arc).toHaveBeenCalledTimes(2001);
  expect(container.querySelector('[data-highlight]')!.getAttribute('data-highlight')).toBe('172');
  rerender(<VizDense plot={line} label="Line" renderer="canvas" />);
  expect(ctx.stroke).toHaveBeenCalledTimes(2);
  expect(ctx.lineTo).toHaveBeenCalledOnce();
  expect(ctx.arc).toHaveBeenCalledTimes(2002);
});

it('submits each WebGL run separately and falls back to a new canvas on context loss', () => {
  theme();
  const gpu = webgl(), ctx = canvasContext();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValueOnce(gpu as unknown as WebGLRenderingContext)
    .mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const { container } = render(<VizDense plot={line} label="Chart" renderer="webgl" />);
  const surface = container.querySelector('[data-renderer]')!;
  const old = surface.querySelector('canvas')!;
  expect(gpu.drawArrays.mock.calls).toEqual([[gpu.POINTS, 0, 1], [gpu.LINE_STRIP, 1, 2]]);
  expect(gpu.deleteProgram).not.toHaveBeenCalled();
  expect(gpu.deleteBuffer).not.toHaveBeenCalled();
  fireEvent(old, new Event('webglcontextlost'));
  expect(gpu.deleteProgram).toHaveBeenCalledOnce();
  expect(gpu.deleteBuffer).toHaveBeenCalledOnce();
  fireEvent(old, new Event('webglcontextrestored'));
  expect(surface.getAttribute('data-renderer')).toBe('canvas');
  expect(surface.querySelector('canvas')).not.toBe(old);
  expect(ctx.stroke).toHaveBeenCalledOnce();
});

it('falls back through missing WebGL and 2D contexts to actual SVG marks', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const { container } = render(<VizDense plot={scatter} label="Chart" renderer="webgl" />);
  expect(container.querySelector('[data-renderer]')!.getAttribute('data-renderer')).toBe('svg');
  expect(container.querySelectorAll('circle')).toHaveLength(3);
});

it.each(['createProgram', 'createBuffer', 'createShader', 'getProgramParameter', 'getError'])(
  'refuses failed WebGL draw at %s', key => {
    const gpu = { ...webgl(), [key]: () => key === 'getError' ? 1 : null };
    theme();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValueOnce(gpu as unknown as WebGLRenderingContext)
      .mockReturnValue(null);
    const { container } = render(<VizDense plot={line} label="Chart" renderer="webgl" />);
    expect(container.querySelector('[data-renderer]')!.getAttribute('data-renderer')).toBe('svg');
    expect(gpu.deleteProgram).toHaveBeenCalledOnce();
    expect(gpu.deleteBuffer).toHaveBeenCalledOnce();
  });

// JSDOM keeps unresolved var() text. Simulate the computed property only on
// the canvas. The Chromium check exercises actual inheritance and pixels.
function theme() {
  const computed = window.getComputedStyle;
  const state = { color: 'rgb(37, 125, 224)' };
  vi.spyOn(window, 'getComputedStyle').mockImplementation((node, pseudo) =>
    node instanceof HTMLCanvasElement ? state as CSSStyleDeclaration : computed(node, pseudo));
  return state;
}

it('uses one theme token and a bare-chart fallback even before hydration', () => {
  expect(ink).toBe('var(--vzf-group-blue, #257de0)');
  const svg = renderToStaticMarkup(<VizDense plot={line} label="Chart" renderer="svg" />);
  expect(svg).toContain(`fill="${ink}"`);
  expect(svg).toContain(`stroke="${ink}"`);
  const bitmap = renderToStaticMarkup(<VizDense plot={line} label="Chart" renderer="canvas" />);
  expect(bitmap).toContain('color:' + ink);
});

it('reuses the canvas paths across ancestor changes and stops on context loss', async () => {
  const ctx = canvasContext();
  const state = theme();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const { container } = render(<VizDense plot={line} label="Chart" renderer="canvas" selected={['a']} />);
  const canvas = container.querySelector('canvas')!;
  const ring = container.querySelector('[data-highlight]')!;
  expect(ctx.fillStyle).toBe(state.color);
  state.color = 'rgba(80, 90, 20, 0.2)';
  container.style.setProperty('--line', state.color);
  await Promise.resolve();
  expect(ctx.fillStyle).toBe(state.color);
  expect(ctx.strokeStyle).toBe(state.color);
  expect(ctx.stroke).toHaveBeenCalledTimes(2);
  expect(ctx.stroke.mock.calls[1]![0]).toBe(ctx.stroke.mock.calls[0]![0]);
  expect(ctx.fill.mock.calls[1]![0]).toBe(ctx.fill.mock.calls[0]![0]);
  expect(ctx.lineTo).toHaveBeenCalledOnce();
  expect(ctx.arc).toHaveBeenCalledOnce();
  expect(container.querySelector('[data-highlight]')).toBe(ring);
  fireEvent(canvas, new Event('contextlost'));
  expect(container.querySelector('polyline')).not.toBeNull();
  state.color = 'rgb(1, 2, 3)';
  container.className = 'later';
  await Promise.resolve();
  expect(ctx.stroke).toHaveBeenCalledTimes(2);
});

it('repaints WebGL only for a new ink, preserves the buffer and releases it on unmount', async () => {
  const state = theme();
  const mode = new EventTarget();
  vi.stubGlobal('matchMedia', vi.fn(() => mode));
  const gpu = webgl();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(gpu as unknown as WebGLRenderingContext);
  const { container, rerender, unmount } = render(<VizDense plot={scatter} label="Chart" renderer="webgl" />);
  const canvas = container.querySelector('canvas')!;
  expect(window.matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
  expect(gpu.uniform4fv.mock.calls[0]![1]).toEqual([37 / 255, 125 / 255, 224 / 255, 1]);
  rerender(<VizDense plot={scatter} label="Chart" renderer="webgl" selected={['b']} />);
  container.className = 'same-ink';
  await Promise.resolve();
  expect(gpu.drawArrays).toHaveBeenCalledOnce();
  state.color = 'rgba(255, 0, 0, 0.25)';
  mode.dispatchEvent(new Event('change'));
  expect(gpu.uniform4fv.mock.calls[1]![1]).toEqual([1, 0, 0, 0.25]);
  state.color = 'rgb(0, 0, 0)';
  container.dataset.theme = 'light';
  await Promise.resolve();
  expect(gpu.uniform4fv.mock.calls[2]![1]).toEqual([0, 0, 0, 1]);
  expect(gpu.bufferData).toHaveBeenCalledOnce();
  expect(gpu.linkProgram).toHaveBeenCalledOnce();
  expect(container.querySelector('canvas')).toBe(canvas);
  expect(container.querySelector('[data-highlight]')!.getAttribute('data-highlight')).toBe('b');
  unmount();
  state.color = 'rgb(80, 0, 0)';
  mode.dispatchEvent(new Event('change'));
  expect(gpu.drawArrays).toHaveBeenCalledTimes(3);
  expect(gpu.deleteBuffer).toHaveBeenCalledOnce();
  expect(gpu.deleteProgram).toHaveBeenCalledOnce();
});

it('converts a non-sRGB CSS color through one browser pixel or falls back if unavailable', () => {
  const gpu = webgl(), state = theme();
  const mode = new EventTarget();
  vi.stubGlobal('matchMedia', () => mode);
  state.color = 'oklch(52% 0.19 55)';
  const swatch = { fillStyle: '', fillRect: vi.fn(), getImageData: () => ({ data: [195, 68, 16, 255] }) };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValueOnce(gpu as unknown as WebGLRenderingContext)
    .mockReturnValueOnce(swatch as unknown as CanvasRenderingContext2D)
    .mockReturnValue(null);
  const { container } = render(<VizDense plot={scatter} label="Chart" renderer="webgl" />);
  expect(swatch.fillStyle).toBe(state.color);
  expect(swatch.fillRect).toHaveBeenCalledWith(0, 0, 1, 1);
  expect(gpu.uniform4fv.mock.calls[0]![1]).toEqual([195 / 255, 68 / 255, 16 / 255, 1]);
  state.color = 'color(display-p3 1 0 0)';
  fireEvent(mode as unknown as Element, new Event('change'));
  expect(container.querySelectorAll('circle')).toHaveLength(3);
  expect(gpu.deleteProgram).toHaveBeenCalledOnce();
});
