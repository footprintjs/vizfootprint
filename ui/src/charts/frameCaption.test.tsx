// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createDashboardContext, DashboardContextProvider } from '../chartContext/index.js';
import { open } from '../chartContext/boundUpdates.coverage.helpers.js';
import { layeredRenderer } from '../contract/renderers.js';
import type { RenderLayer, ResolvedChannel } from '../contract/types.js';
import { CAPTION_ROOM, VizFrame, type VizFrameLayer } from './VizFrame.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const layers: VizFrameLayer[] = ['temp', 'rain'].map(layerId => ({
  layerId, kind: 'line', ownY: true,
  render: draw => <svg data-height={draw.height} />,
}));
const words = 'Left is temperature, right is rain. Heights are not comparable across scales.';

it('keeps the measured caption below the aligned plot through wrapping and font changes, then disconnects', () => {
  const height = vi.spyOn(HTMLSpanElement.prototype, 'offsetHeight', 'get').mockReturnValue(49);
  const disconnect = vi.fn();
  let notify!: () => void;
  vi.stubGlobal('ResizeObserver', class {
    constructor(fn: () => void) { notify = fn; }
    observe() {}
    disconnect = disconnect;
  });
  const context = createDashboardContext();
  const picture = (width: number) => <DashboardContextProvider context={context}>
    <VizFrame layers={layers} width={width} height={320} guide="per-layer" words={words} x={{ scale: 'quantitative', label: 'Day' }} />
  </DashboardContextProvider>;
  const { container, rerender, unmount } = render(picture(320));
  const caption = container.querySelector<HTMLElement>('[role=note]')!;
  const label = container.querySelector('[data-vzf="axis-title"]')!;
  const layerHeights = () => Array.from(container.querySelectorAll('[data-height]'), el => Number(el.getAttribute('data-height')));
  const narrow = layerHeights();
  expect(caption.style.height).toBe('49px');
  expect(label.getAttribute('y')).toBe(String(320 - 49 - 8));
  const original = context.read();
  expect(original.charts[0]?.details).toEqual({
    layers: 2, guide: 'per-layer', yScales: 'independent', leftLayer: 'temp', rightLayer: 'rain', caution: words,
  });
  height.mockReturnValue(215);
  act(notify);
  expect(caption.tabIndex).toBe(0);
  expect(caption.style.height).toBe('160px');
  act(notify);
  height.mockReturnValue(15);
  act(notify);
  expect(caption.hasAttribute('tabindex')).toBe(false);
  expect(caption.style.height).toBe(CAPTION_ROOM + 'px');
  expect(layerHeights()).toEqual(narrow.map(h => h + 49 - CAPTION_ROOM));
  rerender(picture(720));
  expect(context.read()).toBe(original);
  expect(disconnect).toHaveBeenCalledOnce();
  unmount();
  expect(disconnect).toHaveBeenCalledTimes(2);
});

it('measures replacement text at the same width even without ResizeObserver', () => {
  vi.stubGlobal('ResizeObserver', undefined);
  const height = vi.spyOn(HTMLSpanElement.prototype, 'offsetHeight', 'get').mockReturnValue(46);
  const { container, rerender } = render(<VizFrame layers={layers} words={words} />);
  const caption = container.querySelector<HTMLElement>('p')!;
  expect(caption.style.height).toBe('46px');
  height.mockReturnValue(61);
  rerender(<VizFrame layers={layers} words={words + ' New text.'} />);
  expect(caption.style.height).toBe('61px');
});

it('keeps each stock layer and unit on the correct edge even for identically named fields and a shared scale drawn twice', () => {
  const context = createDashboardContext({ includeValues: false });
  const view = open(layeredRenderer({ layers: { temp: { kind: 'line' }, rain: { kind: 'line' } } }),
    'weather', context, ['temp', 'rain']);
  const series = (layerId: string, unit: string): RenderLayer => ({
    layerId, table: layerId, rows: [{ x: 1, value: 2 }, { x: 2, value: 7 }],
    encodings: { x: 'x', y: 'value' }, fieldLabels: [{ field: 'x', unit: 'day' }, { field: 'value', unit }],
  });
  const draw = (layers: RenderLayer[], y: ResolvedChannel) => {
    view.draw({ rows: [], encodings: {}, layers, frame: {
      x: { mode: 'shared', guide: 'merged', basis: 'table', scale: 'quantitative', domain: [1, 2] }, y,
    } });
    return context.read().charts.find(c => c.kind === 'frame')!;
  };
  try {
    const independent = { mode: 'independent', guide: 'per-layer' } as const;
    const t = series('temp', '°C'), r = series('rain', 'mm');
    const frame = draw([t, r], independent);
    const caution = view.el.querySelector('[role=note]')!.textContent;
    expect(caution).toMatch(/heights are not comparable/);
    expect(view.el.querySelector('.vzf-frame')?.getAttribute('aria-label')).toContain(caution);
    expect(frame.details).toEqual({
      guide: 'per-layer', layers: 2, yScales: 'independent', caution,
      leftLayer: 'temp', leftField: 'value', leftUnit: '°C', rightLayer: 'rain', rightField: 'value', rightUnit: 'mm',
    });
    expect(frame.channels.x?.domain).toBeUndefined();
    expect(draw([r, t], independent).details).toMatchObject({ leftLayer: 'rain', leftUnit: 'mm', rightLayer: 'temp', rightUnit: '°C' });
    const shared = draw([t, series('rain', '°C')], {
      mode: 'shared', guide: 'per-layer', basis: 'table', scale: 'quantitative', domain: [0, 10],
    });
    expect(shared.details).toMatchObject({ yScales: 'shared', leftUnit: '°C', rightUnit: '°C' });
    expect(shared.details).not.toHaveProperty('caution');
    expect(view.el.querySelector('.vzf-frame-caption')).toBeNull();
  } finally {
    view.close();
  }
});
