// @vitest-environment jsdom
/**
 * A PERSON'S ZOOM ON THE SCATTER AND THE LINE (`./README.md`, "Gestures").
 *
 * | gesture                                   | what is pinned                                                                    |
 * |-------------------------------------------|-----------------------------------------------------------------------------------|
 * | a burst of wheel events with Ctrl         | drawn live; ONE `onWindow` 150 ms after the last, the value under the pointer still under it (an oracle over the dots' places, not the chart's scale) |
 * | a wheel with ⌘, in lines, in pages        | the same act; one event never zooms past √2                                       |
 * | a plain wheel, a sideways wheel           | not taken: the page scrolls, nothing drawn, nothing recorded                      |
 * | a wheel over a chart that cannot zoom     | not taken (no `onWindow`, a run of dates, a band, a bar)                          |
 * | a drag with Shift held                    | a pan: ONE act at the release; a cancel records nothing; the brush lands nothing  |
 * | two fingers                               | a pinch about their middle: ONE act when a finger lifts; the first finger's drag is dropped |
 * | a double-click, the `0` key, the reset    | the whole range: one act when a window is recorded, nothing when none is          |
 * | `+` `=` `-` `_`, the arrow keys           | drawn live, ONE act when the keys rest; a key with Ctrl is the browser's          |
 * | a gesture that ends where it began        | nothing recorded                                                                  |
 * | the whole range, the narrowest window     | never left; never narrower than a thousandth of it                                |
 * | the end of a gesture                      | the record is drawn again at once, or when the host's promise settles             |
 * | the record moving under a gesture         | another's act drops the gesture; the chart's own act landing lets it go on        |
 * | the keyboard control                      | its markup, its name, the keys it says                                            |
 * | a control marked disabled (a paused cockpit) | takes no key: nothing drawn, nothing recorded                                  |
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { ChartEmission } from 'vizfootprint/selection';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { VizBar } from '../VizBar.js';
import { VizLine } from '../VizLine.js';
import { VizScatter, type VizScatterProps } from '../VizScatter.js';
import { MIN_WINDOW_SHARE, WINDOW_SETTLE_MS, windowKeysHelp, zoomable, type ChartWindow } from './index.js';

polyfillPointerEvent();
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const DATA = [
  { id: 'a', x: 10, y: 1 },
  { id: 'b', x: 50, y: 5 },
  { id: 'c', x: 90, y: 9 },
];
/** Declared spans, so the whole range is two round pairs: x 0 – 100, y 0 – 10. */
const DOMAIN = { x: [0, 100], y: [0, 10] } as const;
/** The plot box of a 520 × 340 scatter (pinned against the keyboard control's own box below). */
const PLOT = { left: 52, top: 18, width: 450, height: 278 };
const at = (fx: number, fy: number): { clientX: number; clientY: number } => ({ clientX: PLOT.left + fx * PLOT.width, clientY: PLOT.top + (1 - fy) * PLOT.height });

type Recorded = ReturnType<typeof vi.fn<(window: ChartWindow) => unknown>>;

function scatter(props: Partial<VizScatterProps> = {}, onWindow: Recorded | null = vi.fn()) {
  const emitted: ChartEmission[] = [];
  const chart = (over: Partial<VizScatterProps> = {}): JSX.Element => (
    <VizScatter data={DATA} xField="x" yField="y" domain={DOMAIN} onEmit={(e) => { emitted.push(e); }} {...(onWindow === null ? {} : { onWindow })} {...props} {...over} />
  );
  const view = render(chart());
  const svg = (): SVGSVGElement => view.container.querySelector('svg.vzf-scatter')!;
  return { onWindow: onWindow as Recorded, emitted, svg, container: view.container, rerender: (over: Partial<VizScatterProps> = {}) => view.rerender(chart(over)), unmount: view.unmount };
}

/** The span each axis is drawn on, read from where the dots for (10, 1) and (90, 9) stand: no scale of the chart's is asked. */
function drawn(svg: SVGSVGElement): { x: [number, number]; y: [number, number] } {
  const dots = [...svg.querySelectorAll('circle.vzf-dot')];
  const [a, c] = [dots[0]!, dots[2]!];
  const perX = 80 / (Number(c.getAttribute('cx')) - Number(a.getAttribute('cx')));
  const xlo = 10 - (Number(a.getAttribute('cx')) - PLOT.left) * perX;
  const perY = 8 / (Number(a.getAttribute('cy')) - Number(c.getAttribute('cy')));
  const ylo = 1 - (PLOT.top + PLOT.height - Number(a.getAttribute('cy'))) * perY;
  return { x: [xlo, xlo + PLOT.width * perX], y: [ylo, ylo + PLOT.height * perY] };
}
const expectSpan = (got: readonly [number, number] | undefined, want: readonly [number, number]): void => {
  expect(got).toBeDefined();
  expect(got![0]).toBeCloseTo(want[0], 6);
  expect(got![1]).toBeCloseTo(want[1], 6);
};
/** A wheel event; `true` when the chart took it (the page does not scroll). */
const wheel = (svg: Element, init: WheelEventInit): boolean => !fireEvent.wheel(svg, init);
const settle = (ms = WINDOW_SETTLE_MS): void => { act(() => { vi.advanceTimersByTime(ms); }); };
const keys = (root: Element): Element => root.querySelector('.vzf-window-keys')!;
const key = (root: Element, name: string, init: KeyboardEventInit = {}): boolean => !fireEvent.keyDown(keys(root), { key: name, ...init });
const words = (root: Element): string | undefined => root.querySelector('.vzf-window-words')?.textContent ?? undefined;
/** The span a zoom by `k` about the share `f` of `[lo, hi]` leaves: the value there stays there. */
const about = ([lo, hi]: readonly [number, number], f: number, k: number): [number, number] => {
  const held = lo + f * (hi - lo);
  const length = (hi - lo) / k;
  return [held - f * length, held - f * length + length];
};

describe('the wheel', () => {
  it('a burst with Ctrl is drawn as it runs and recorded once, 150 ms after the last, about the pointer', () => {
    const s = scatter();
    const k = 2 ** 0.2; // deltaY −10 under Ctrl: 10 × 0.002 × 10
    for (let i = 1; i <= 3; i++) {
      expect(wheel(s.svg(), { deltaY: -10, ctrlKey: true, ...at(0.25, 0.5) })).toBe(true);
      expectSpan(drawn(s.svg()).x, about([0, 100], 0.25, k ** i));
      expectSpan(drawn(s.svg()).y, about([0, 10], 0.5, k ** i));
      settle(WINDOW_SETTLE_MS - 1);
      expect(s.onWindow).not.toHaveBeenCalled();
    }
    // while it runs the chart says it shows a window, with the way back
    expect(words(s.container)).toMatch(/^showing x about [\d.]+ – about [\d.]+ and y about [\d.]+ – about [\d.]+; nothing is filtered$/);
    expect(s.container.querySelector('.vzf-window-reset')).not.toBeNull();
    settle(1);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    const sent = s.onWindow.mock.calls[0]![0];
    expectSpan(sent.x as [number, number], about([0, 100], 0.25, k ** 3));
    expectSpan(sent.y as [number, number], about([0, 10], 0.5, k ** 3));
    // the record is drawn again: it holds no window until the host hands the new one in
    expectSpan(drawn(s.svg()).x, [0, 100]);
    expect(words(s.container)).toBeUndefined();
    s.rerender({ window: sent });
    expectSpan(drawn(s.svg()).x, sent.x as [number, number]);
    settle(1000);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expect(s.emitted).toEqual([]);
  });

  it.each([
    ['⌘, in pixels', { deltaY: -100, metaKey: true }, 2 ** 0.2],
    ['⌘, in lines', { deltaY: -3, deltaMode: 1, metaKey: true }, 2 ** 0.15],
    ['⌘, in pages: one event is capped at √2', { deltaY: -1, deltaMode: 2, metaKey: true }, Math.SQRT2],
    ['Ctrl, one notch of a mouse wheel: capped at √2', { deltaY: -100, ctrlKey: true }, Math.SQRT2],
    ['Ctrl, away: capped at 1/√2 of a window', { deltaY: 100, ctrlKey: true }, Math.SQRT1_2],
  ])('%s', (_name, init, k) => {
    const s = scatter({ window: { x: [40, 60] } });
    expect(wheel(s.svg(), { ...init, ...at(0.5, 0.5) })).toBe(true);
    expectSpan(drawn(s.svg()).x, about([40, 60], 0.5, k));
    settle();
    expect(s.onWindow).toHaveBeenCalledTimes(1);
  });

  it('a pointer beside the plot is held at its edge: the zoom is about the axis\'s end', () => {
    const s = scatter();
    wheel(s.svg(), { deltaY: -100, ctrlKey: true, clientX: 2, clientY: 338 });
    expectSpan(drawn(s.svg()).x, [0, 100 / Math.SQRT2]);
    expectSpan(drawn(s.svg()).y, [0, 10 / Math.SQRT2]);
    wheel(s.svg(), { deltaY: -100, ctrlKey: true, clientX: 518, clientY: 2 });
    expectSpan(drawn(s.svg()).x, [100 / Math.SQRT2 - 50, 100 / Math.SQRT2]);
  });

  it('the plain wheel and a sideways wheel are the page\'s: not taken, nothing drawn, nothing recorded', () => {
    const s = scatter();
    expect(wheel(s.svg(), { deltaY: -100, ...at(0.5, 0.5) })).toBe(false);
    expect(wheel(s.svg(), { deltaY: 0, deltaX: 40, ctrlKey: true, ...at(0.5, 0.5) })).toBe(false);
    expectSpan(drawn(s.svg()).x, [0, 100]);
    settle();
    expect(s.onWindow).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('away from the whole range is the chart\'s still (the page does not zoom), and ends where it began: nothing recorded', () => {
    const s = scatter();
    expect(wheel(s.svg(), { deltaY: 100, ctrlKey: true, ...at(0.5, 0.5) })).toBe(true);
    expectSpan(drawn(s.svg()).x, [0, 100]);
    expect(words(s.container)).toBeUndefined();
    settle();
    expect(s.onWindow).not.toHaveBeenCalled();
  });

  it('a chart that cannot zoom does not take the wheel', () => {
    const taken = (root: Element): boolean => wheel(root.querySelector('svg')!, { deltaY: -100, ctrlKey: true, clientX: 200, clientY: 100 });
    // no door to record a window through
    const plain = scatter({}, null);
    expect(taken(plain.container)).toBe(false);
    expect(plain.container.querySelector('.vzf-window-keys')).toBeNull();
    cleanup();
    const onWindow = vi.fn();
    // a run of dates and a band take no gesture
    for (const data of [
      [{ date: '2026-04-01', value: 1 }, { date: '2026-04-09', value: 4 }],
      [{ date: 'North', value: 1 }, { date: 'South', value: 2 }],
    ]) {
      const { container } = render(<VizLine data={data} onWindow={onWindow} onEmit={vi.fn()} />);
      expect(taken(container)).toBe(false);
      expect(container.querySelector('.vzf-window-keys')).toBeNull();
      cleanup();
    }
    // one of the seven that do not zoom
    const bar = render(<VizBar data={[{ category: 'A', count: 2 }, { category: 'B', count: 5 }]} />);
    expect(taken(bar.container)).toBe(false);
    settle();
    expect(onWindow).not.toHaveBeenCalled();
  });

  it('the listener follows the chart: gone when it stops recording, back when it records again, gone at unmount', () => {
    const s = scatter();
    const svg = s.svg();
    const removed = vi.spyOn(svg, 'removeEventListener');
    expect(wheel(svg, { deltaY: -10, ctrlKey: true, ...at(0.5, 0.5) })).toBe(true);
    // the chart stops recording while the gesture runs: nothing lands, and the record is drawn
    s.rerender({ onWindow: undefined });
    expect(removed).toHaveBeenCalledWith('wheel', expect.any(Function));
    expect(wheel(svg, { deltaY: -10, ctrlKey: true, ...at(0.5, 0.5) })).toBe(false);
    settle();
    expect(s.onWindow).not.toHaveBeenCalled();
    expectSpan(drawn(s.svg()).x, [0, 100]);
    s.rerender();
    expect(wheel(svg, { deltaY: -10, ctrlKey: true, ...at(0.5, 0.5) })).toBe(true);
    s.unmount();
    expect(removed).toHaveBeenCalledTimes(2);
    // a gesture cut by the unmount records nothing and leaves no timer
    expect(vi.getTimerCount()).toBe(0);
    expect(s.onWindow).not.toHaveBeenCalled();
  });

  it('a chart refused for room has no svg to listen on; the listener arrives with the svg', () => {
    const onWindow = vi.fn();
    const view = render(<VizScatter data={DATA} domain={DOMAIN} width={60} height={40} onWindow={onWindow} />);
    expect(view.container.querySelector('svg.vzf-scatter')).toBeNull();
    view.rerender(<VizScatter data={DATA} domain={DOMAIN} onWindow={onWindow} />);
    expect(wheel(view.container.querySelector('svg.vzf-scatter')!, { deltaY: -10, ctrlKey: true, ...at(0.5, 0.5) })).toBe(true);
    view.rerender(<VizScatter data={DATA} domain={DOMAIN} width={60} height={40} onWindow={onWindow} />);
    view.unmount();
    expect(onWindow).not.toHaveBeenCalled();
  });
});

describe('a drag with Shift held pans', () => {
  const down = (svg: Element, fx: number, fy: number, init: PointerEventInit = {}): void => { fireEvent.pointerDown(svg, { shiftKey: true, pointerId: 1, ...at(fx, fy), ...init }); };
  const move = (svg: Element, fx: number, fy: number, init: PointerEventInit = {}): void => { fireEvent.pointerMove(svg, { pointerId: 1, ...at(fx, fy), ...init }); };
  const up = (svg: Element, fx: number, fy: number, init: PointerEventInit = {}): void => { fireEvent.pointerUp(svg, { pointerId: 1, ...at(fx, fy), ...init }); };

  it('the value under the pointer follows it; ONE act at the release; the brush lands nothing', () => {
    const s = scatter({ window: { x: [20, 60], y: [2, 6] } });
    const capture = vi.fn();
    (s.svg() as unknown as { setPointerCapture: unknown }).setPointerCapture = capture;
    down(s.svg(), 0.5, 0.5);
    expect(capture).toHaveBeenCalledWith(1);
    move(s.svg(), 0.6, 0.5);
    expectSpan(drawn(s.svg()).x, [16, 56]);
    // another pointer moving meanwhile is not the pan's
    move(s.svg(), 0.9, 0.9, { pointerId: 7 });
    fireEvent.pointerUp(s.svg(), { pointerId: 7, ...at(0.9, 0.9) });
    fireEvent.pointerCancel(s.svg(), { pointerId: 7, ...at(0.9, 0.9) });
    expectSpan(drawn(s.svg()).x, [16, 56]);
    move(s.svg(), 0.75, 0.25);
    expectSpan(drawn(s.svg()).x, [10, 50]);
    expectSpan(drawn(s.svg()).y, [3, 7]);
    expect(s.onWindow).not.toHaveBeenCalled();
    up(s.svg(), 0.75, 0.25);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    const sent = s.onWindow.mock.calls[0]![0];
    expectSpan(sent.x as [number, number], [10, 50]);
    expectSpan(sent.y as [number, number], [3, 7]);
    settle(1000);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expect(s.emitted).toEqual([]);
  });

  it('a channel on its whole range stays on it and is left out of the act; a pan past an end stops there', () => {
    const s = scatter({ window: { x: [20, 60] } });
    down(s.svg(), 0.5, 0.5);
    move(s.svg(), 3, 0.9);
    expectSpan(drawn(s.svg()).x, [0, 40]);
    expectSpan(drawn(s.svg()).y, [0, 10]);
    up(s.svg(), 3, 0.9);
    expect(s.onWindow).toHaveBeenCalledWith({ x: [0, 40] });
  });

  it('a cancelled pan records nothing, and the record is drawn again', () => {
    const s = scatter({ window: { x: [20, 60] } });
    down(s.svg(), 0.5, 0.5);
    move(s.svg(), 0.6, 0.5);
    fireEvent.pointerCancel(s.svg(), { pointerId: 1, ...at(0.6, 0.5) });
    expectSpan(drawn(s.svg()).x, [20, 60]);
    up(s.svg(), 0.6, 0.5);
    expect(s.onWindow).not.toHaveBeenCalled();
    expect(s.emitted).toEqual([]);
  });

  it('there and back, or a press with no move, ends where it began: nothing recorded', () => {
    const s = scatter({ window: { x: [20, 60] } });
    down(s.svg(), 0.5, 0.5);
    move(s.svg(), 0.7, 0.5);
    move(s.svg(), 0.5, 0.5);
    up(s.svg(), 0.5, 0.5);
    down(s.svg(), 0.2, 0.2);
    up(s.svg(), 0.2, 0.2);
    expect(s.onWindow).not.toHaveBeenCalled();
    expect(s.emitted).toEqual([]);
  });

  it('without Shift, with another button, or on an axis label, the press is the brush\'s as it was', () => {
    const s = scatter();
    // a plain drag is the brush: one interval on x
    fireEvent.pointerDown(s.svg(), { pointerId: 1, ...at(0.2, 0.5) });
    fireEvent.pointerMove(s.svg(), { pointerId: 1, ...at(0.6, 0.5) });
    fireEvent.pointerUp(s.svg(), { pointerId: 1, ...at(0.6, 0.5) });
    expect(s.emitted).toHaveLength(1);
    expect(s.emitted[0]!.encoding).toEqual({ kind: 'interval', field: 'x' });
    expect((s.emitted[0]!.rawValue as number[])[0]).toBeCloseTo(20, 6);
    expect((s.emitted[0]!.rawValue as number[])[1]).toBeCloseTo(60, 6);
    // Shift with the second button is not a pan
    down(s.svg(), 0.2, 0.5, { button: 2 });
    move(s.svg(), 0.6, 0.5);
    up(s.svg(), 0.6, 0.5);
    expect(s.emitted).toHaveLength(2);
    // a press on an axis label is the label's
    const label = s.container.querySelector('.vzf-axis-group')!;
    fireEvent.pointerDown(label, { shiftKey: true, pointerId: 1, ...at(0.5, 0.5) });
    move(s.svg(), 0.9, 0.5);
    up(s.svg(), 0.9, 0.5);
    fireEvent.doubleClick(label);
    expectSpan(drawn(s.svg()).x, [0, 100]);
    expect(s.onWindow).not.toHaveBeenCalled();
  });
});

describe('two fingers pinch', () => {
  const finger = (type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel', svg: Element, id: number, fx: number, fy: number): void => {
    fireEvent[type](svg, { pointerType: 'touch', pointerId: id, ...at(fx, fy) });
  };

  it('zooms about their middle and moves with it; ONE act when a finger lifts; the first finger\'s drag lands nothing', () => {
    const s = scatter({ window: { x: [20, 60] } });
    finger('pointerDown', s.svg(), 1, 0.4, 0.5);
    finger('pointerMove', s.svg(), 1, 0.45, 0.5);
    expect(s.svg().querySelector('rect.vzf-brush')).not.toBeNull(); // the first finger began the brush's drag
    finger('pointerDown', s.svg(), 2, 0.55, 0.5);
    expect(s.svg().querySelector('rect.vzf-brush:not([data-brush="in-force"])')).toBeNull(); // dropped
    // the fingers part to twice the distance about the same middle (0.5): the span halves about the value there
    finger('pointerMove', s.svg(), 1, 0.4, 0.5);
    finger('pointerMove', s.svg(), 2, 0.6, 0.5);
    expectSpan(drawn(s.svg()).x, about([20, 60], 0.5, 2));
    // y is on its whole range, and a pinch across x alone still scales both: it zooms in about its middle
    expectSpan(drawn(s.svg()).y, about([0, 10], 0.5, 2));
    // both move right by a tenth of the plot: the held value follows the middle
    finger('pointerMove', s.svg(), 1, 0.5, 0.5);
    finger('pointerMove', s.svg(), 2, 0.7, 0.5);
    expectSpan(drawn(s.svg()).x, [28, 48]);
    // a third finger is nobody's
    finger('pointerDown', s.svg(), 3, 0.9, 0.9);
    finger('pointerMove', s.svg(), 3, 0.1, 0.1);
    finger('pointerUp', s.svg(), 3, 0.1, 0.1);
    finger('pointerDown', s.svg(), 4, 0.9, 0.9);
    finger('pointerCancel', s.svg(), 4, 0.9, 0.9);
    expectSpan(drawn(s.svg()).x, [28, 48]);
    expect(s.onWindow).not.toHaveBeenCalled();
    finger('pointerUp', s.svg(), 2, 0.7, 0.5);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expectSpan(s.onWindow.mock.calls[0]![0].x as [number, number], [28, 48]);
    finger('pointerUp', s.svg(), 1, 0.5, 0.5);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expect(s.emitted).toEqual([]);
  });

  it('a cancelled pinch records nothing; fingers that began on one spot only move the window', () => {
    const s = scatter({ window: { x: [20, 60] } });
    finger('pointerDown', s.svg(), 1, 0.5, 0.5);
    finger('pointerDown', s.svg(), 2, 0.5, 0.5);
    finger('pointerMove', s.svg(), 2, 0.7, 0.5); // the middle moved a tenth of the plot; no distance to compare
    expectSpan(drawn(s.svg()).x, [16, 56]);
    finger('pointerCancel', s.svg(), 1, 0.5, 0.5);
    expectSpan(drawn(s.svg()).x, [20, 60]);
    finger('pointerUp', s.svg(), 2, 0.7, 0.5);
    expect(s.onWindow).not.toHaveBeenCalled();
    expect(s.emitted).toEqual([]);
  });

  it('one finger is still the brush', () => {
    const s = scatter();
    finger('pointerDown', s.svg(), 1, 0.2, 0.5);
    finger('pointerMove', s.svg(), 1, 0.6, 0.5);
    finger('pointerUp', s.svg(), 1, 0.6, 0.5);
    expect(s.emitted).toHaveLength(1);
    expect(s.onWindow).not.toHaveBeenCalled();
  });

  it('a pinch on a trackpad arrives as a wheel with Ctrl: small steps, one act', () => {
    const s = scatter();
    for (let i = 0; i < 8; i++) wheel(s.svg(), { deltaY: -2.5, ctrlKey: true, ...at(0.5, 0.5) });
    expectSpan(drawn(s.svg()).x, about([0, 100], 0.5, 2 ** (8 * 0.05)));
    settle();
    expect(s.onWindow).toHaveBeenCalledTimes(1);
  });
});

describe('the whole range again', () => {
  it('a double-click records the whole range when a window is recorded, and nothing when none is', () => {
    const s = scatter({ window: { x: [20, 60] } });
    fireEvent.doubleClick(s.svg());
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expect(s.onWindow).toHaveBeenCalledWith({});
    s.rerender({ window: undefined });
    fireEvent.doubleClick(s.svg());
    expect(s.onWindow).toHaveBeenCalledTimes(1);
  });

  it('a double-click on a control is two presses of that control, never a reset by the plot', () => {
    const coloured = DATA.map((d, i) => ({ ...d, category: i === 1 ? 'West' : 'East', row: { id: d.id, group: i === 1 ? 'West' : 'East' }, rowIds: [d.id] }));
    const s = scatter({ viewId: 'dots', window: { x: [20, 60] }, data: coloured, colorField: 'group', selectGroups: true });
    const entry = s.container.querySelector('.vzf-scatter-legend [role="button"]')!;
    fireEvent.doubleClick(entry);
    fireEvent.doubleClick(s.container.querySelector('.vzf-window-reset')!);
    fireEvent.doubleClick(s.container.querySelector('.vzf-axis-group')!);
    expect(s.onWindow).not.toHaveBeenCalled();
    expectSpan(drawn(s.svg()).x, [20, 60]);
  });

  it('the 0 key is the same reset; a reset while a gesture runs on a whole chart drops the gesture and records nothing', () => {
    const s = scatter({ window: { y: [2, 6] } });
    expect(key(s.container, '0')).toBe(true);
    expect(s.onWindow).toHaveBeenCalledWith({});
    s.rerender({ window: undefined });
    wheel(s.svg(), { deltaY: -100, ctrlKey: true, ...at(0.5, 0.5) });
    expect(words(s.container)).toContain('showing x');
    fireEvent.click(s.container.querySelector('.vzf-window-reset')!);
    expectSpan(drawn(s.svg()).x, [0, 100]);
    settle();
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a reset while the chart\'s own act is still on its way is sent after it: the window that act lands does not outlive the reset', async () => {
    const onWindow: Recorded = vi.fn((window: ChartWindow) => ('x' in window ? new Promise<void>(() => {}) : undefined));
    const s = scatter({}, onWindow);
    key(s.container, '+');
    settle();
    expect(onWindow).toHaveBeenCalledTimes(1);
    expectSpan(drawn(s.svg()).x, [25, 75]); // held: the record has not answered
    fireEvent.doubleClick(s.svg());
    expect(onWindow.mock.calls.map(([window]) => window)).toEqual([{ x: [25, 75], y: [2.5, 7.5] }, {}]);
    expectSpan(drawn(s.svg()).x, [0, 100]);
  });

  it('a window the chart cannot draw is still one to reset, and a gesture from it records what is drawn', () => {
    const s = scatter({ window: { x: ['2026-01-01', '2026-02-01'] } });
    expect(words(s.container)).toBe('a window on x could not be drawn, so the whole range is shown');
    key(s.container, '+');
    expect(words(s.container)).toContain('showing x 25 – 75 and y 2.5 – 7.5; nothing is filtered');
    settle();
    expect(s.onWindow).toHaveBeenLastCalledWith({ x: [25, 75], y: [2.5, 7.5] });
    fireEvent.doubleClick(s.svg());
    expect(s.onWindow).toHaveBeenLastCalledWith({});
  });
});

describe('the keys', () => {
  it('a control marked disabled takes no key (a paused cockpit marks every control in its charts so)', () => {
    const s = scatter({ window: { x: [20, 80] } });
    // what `VizCockpit` does to every focusable in its read-only band (`../../layout/VizCockpit.test.tsx`)
    keys(s.container).setAttribute('tabindex', '-1');
    keys(s.container).setAttribute('aria-disabled', 'true');
    for (const name of ['+', '-', 'ArrowLeft', '0']) expect(key(s.container, name), name).toBe(false);
    settle();
    expect(s.onWindow).not.toHaveBeenCalled();
    expectSpan(drawn(s.svg()).x, [20, 80]);
    // acting again: the control takes its keys
    keys(s.container).removeAttribute('aria-disabled');
    expect(key(s.container, '+')).toBe(true);
    settle();
    expect(s.onWindow).toHaveBeenCalledTimes(1);
  });

  it('+ and = zoom in, - and _ zoom out, about the middle; a run of keys is ONE act when they rest', () => {
    const s = scatter();
    expect(key(s.container, '+')).toBe(true);
    expectSpan(drawn(s.svg()).x, [25, 75]);
    settle(100);
    expect(key(s.container, '=')).toBe(true);
    expectSpan(drawn(s.svg()).x, [37.5, 62.5]);
    expectSpan(drawn(s.svg()).y, [3.75, 6.25]);
    settle(100);
    expect(key(s.container, '-')).toBe(true);
    expectSpan(drawn(s.svg()).x, [25, 75]);
    expect(s.onWindow).not.toHaveBeenCalled();
    settle();
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expect(s.onWindow).toHaveBeenCalledWith({ x: [25, 75], y: [2.5, 7.5] });
    s.rerender({ window: { x: [25, 75], y: [2.5, 7.5] } });
    expect(key(s.container, '_')).toBe(true);
    settle();
    // back on the whole range: every channel is left out
    expect(s.onWindow).toHaveBeenLastCalledWith({});
  });

  it('an arrow moves the window a tenth of its span along its axis', () => {
    const s = scatter({ window: { x: [20, 60], y: [2, 6] } });
    expect(key(s.container, 'ArrowRight')).toBe(true);
    expectSpan(drawn(s.svg()).x, [24, 64]);
    expectSpan(drawn(s.svg()).y, [2, 6]);
    expect(key(s.container, 'ArrowUp')).toBe(true);
    expectSpan(drawn(s.svg()).y, [2.4, 6.4]);
    expect(key(s.container, 'ArrowLeft')).toBe(true);
    expect(key(s.container, 'ArrowLeft')).toBe(true);
    expectSpan(drawn(s.svg()).x, [16, 56]);
    expect(key(s.container, 'ArrowDown')).toBe(true);
    expect(key(s.container, 'ArrowDown')).toBe(true);
    settle();
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    const sent = s.onWindow.mock.calls[0]![0];
    expectSpan(sent.x as [number, number], [16, 56]);
    expectSpan(sent.y as [number, number], [1.6, 5.6]);
  });

  it('a key with Ctrl, ⌘ or Alt, and any other key, is not the chart\'s', () => {
    const s = scatter();
    expect(key(s.container, '+', { ctrlKey: true })).toBe(false);
    expect(key(s.container, '-', { metaKey: true })).toBe(false);
    expect(key(s.container, 'ArrowLeft', { altKey: true })).toBe(false);
    expect(key(s.container, 'a')).toBe(false);
    expect(key(s.container, 'Tab')).toBe(false);
    settle();
    expect(s.onWindow).not.toHaveBeenCalled();
    expectSpan(drawn(s.svg()).x, [0, 100]);
  });

  it('zoom in again and again stops at a thousandth of the whole range', () => {
    const s = scatter();
    for (let i = 0; i < 30; i++) key(s.container, '+');
    settle();
    const sent = s.onWindow.mock.calls[0]![0];
    const length = (bounds: unknown): number => (bounds as [number, number])[1] - (bounds as [number, number])[0];
    expect(length(sent.x)).toBeCloseTo(100 * MIN_WINDOW_SHARE, 9);
    expect(length(sent.y)).toBeCloseTo(10 * MIN_WINDOW_SHARE, 9);
  });

  it('on a logarithmic axis the zoom runs in decades', () => {
    const data = [{ id: 'a', x: 10, y: 1 }, { id: 'b', x: 100, y: 5 }];
    const onWindow = vi.fn();
    const { container } = render(<VizScatter data={data} domain={{ x: [1, 1000], y: [0, 10], transform: { x: 'log' } }} onWindow={onWindow} />);
    key(container, '+');
    settle();
    const sent = onWindow.mock.calls[0]![0] as ChartWindow;
    expectSpan(sent.x as [number, number], [10 ** 0.75, 10 ** 2.25]);
    expectSpan(sent.y as [number, number], [2.5, 7.5]);
  });
});

describe('the end of a gesture, and the record', () => {
  it('a window the record does not take is put back: with no answer from the host the record is drawn at once', () => {
    const s = scatter({ window: { x: [20, 60] } });
    key(s.container, '+');
    expectSpan(drawn(s.svg()).x, [30, 50]);
    settle();
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    // the host never hands a new window in (the session refused it): the chart shows what the record holds
    expectSpan(drawn(s.svg()).x, [20, 60]);
    expect(words(s.container)).toBe('showing x 20 – 60; nothing is filtered');
  });

  it('a host that answers with a promise: the gesture\'s picture stays until it settles, then the record is drawn', async () => {
    for (const settleWith of ['resolve', 'reject'] as const) {
      let answer!: { resolve(): void; reject(e: unknown): void };
      const onWindow: Recorded = vi.fn(() => new Promise<void>((resolve, reject) => { answer = { resolve, reject }; }));
      const s = scatter({ window: { x: [20, 60] } }, onWindow);
      key(s.container, '+');
      settle();
      expect(onWindow).toHaveBeenCalledTimes(1);
      expectSpan(drawn(s.svg()).x, [30, 50]);
      await act(async () => { if (settleWith === 'resolve') answer.resolve(); else answer.reject(new Error('refused')); });
      // refused (or the host has not redrawn yet): the record's window
      expectSpan(drawn(s.svg()).x, [20, 60]);
      cleanup();
    }
  });

  it('the record arriving while the picture is held is drawn, and the late answer changes nothing', async () => {
    let resolve!: () => void;
    const onWindow: Recorded = vi.fn(() => new Promise<void>((done) => { resolve = done; }));
    const s = scatter({ window: { x: [20, 60] } }, onWindow);
    key(s.container, '+');
    settle();
    s.rerender({ window: { x: [30, 50] } });
    expectSpan(drawn(s.svg()).x, [30, 50]);
    await act(async () => { resolve(); });
    expectSpan(drawn(s.svg()).x, [30, 50]);
    expect(onWindow).toHaveBeenCalledTimes(1);
  });

  it('a gesture begun on a held picture goes on from it; one that goes nowhere records nothing and waits for the answer', async () => {
    const answers: (() => void)[] = [];
    const onWindow: Recorded = vi.fn(() => new Promise<void>((done) => { answers.push(done); }));
    const s = scatter({ window: { x: [20, 60] } }, onWindow);
    key(s.container, '+');
    settle();
    expect(onWindow).toHaveBeenCalledTimes(1);
    // a pan there and back on the held picture: nothing to record, and the picture is still held
    fireEvent.pointerDown(s.svg(), { shiftKey: true, pointerId: 1, ...at(0.5, 0.5) });
    fireEvent.pointerMove(s.svg(), { pointerId: 1, ...at(0.6, 0.5) });
    fireEvent.pointerMove(s.svg(), { pointerId: 1, ...at(0.5, 0.5) });
    fireEvent.pointerUp(s.svg(), { pointerId: 1, ...at(0.5, 0.5) });
    expect(onWindow).toHaveBeenCalledTimes(1);
    expectSpan(drawn(s.svg()).x, [30, 50]);
    // a second gesture from the held picture, recorded; the first act's answer then changes nothing
    key(s.container, '+');
    expectSpan(drawn(s.svg()).x, [35, 45]);
    settle();
    expect(onWindow).toHaveBeenCalledTimes(2);
    expect(onWindow).toHaveBeenLastCalledWith({ x: [35, 45], y: [3.75, 6.25] });
    await act(async () => { answers[0]!(); });
    expectSpan(drawn(s.svg()).x, [35, 45]);
    await act(async () => { answers[1]!(); });
    expectSpan(drawn(s.svg()).x, [20, 60]);
  });

  it('an answer that comes while the next gesture runs leaves it running; ending where it began then draws the record', async () => {
    let resolve!: () => void;
    const onWindow: Recorded = vi.fn(() => new Promise<void>((done) => { resolve = done; }));
    const s = scatter({ window: { x: [20, 60] } }, onWindow);
    key(s.container, '+');
    settle();
    fireEvent.pointerDown(s.svg(), { shiftKey: true, pointerId: 1, ...at(0.5, 0.5) });
    await act(async () => { resolve(); });
    expectSpan(drawn(s.svg()).x, [30, 50]);
    fireEvent.pointerUp(s.svg(), { pointerId: 1, ...at(0.5, 0.5) });
    expect(onWindow).toHaveBeenCalledTimes(1);
    expectSpan(drawn(s.svg()).x, [20, 60]);
  });

  it('another\'s act moving the record under a gesture drops the gesture: the record is drawn, nothing is recorded', () => {
    const s = scatter({ window: { x: [20, 60] } });
    wheel(s.svg(), { deltaY: -100, ctrlKey: true, ...at(0.5, 0.5) });
    s.rerender({ window: { x: [70, 90] } });
    expectSpan(drawn(s.svg()).x, [70, 90]);
    settle();
    expect(s.onWindow).not.toHaveBeenCalled();
    // and with no gesture running a new record is simply drawn
    s.rerender({ window: { x: [10, 30] } });
    expectSpan(drawn(s.svg()).x, [10, 30]);
  });

  it('the chart\'s own act landing lets the next gesture go on from where it is', () => {
    const s = scatter({ window: { x: [20, 60] } });
    key(s.container, '+');
    settle();
    const first = s.onWindow.mock.calls[0]![0];
    // the person goes on before the host has redrawn: the gesture begins on the record as it stands
    key(s.container, 'ArrowRight');
    expectSpan(drawn(s.svg()).x, [24, 64]);
    s.rerender({ window: first });
    expectSpan(drawn(s.svg()).x, [24, 64]);
    settle();
    expect(s.onWindow).toHaveBeenCalledTimes(2);
    expectSpan(s.onWindow.mock.calls[1]![0].x as [number, number], [24, 64]);
  });
});

describe('the line', () => {
  const POINTS = [{ at: 0, value: 1 }, { at: 50, value: 5 }, { at: 100, value: 3 }];
  /** The x span a numeric line is drawn on, read from where its dots for 0 and 100 stand and the keyboard control's box. */
  const lineSpan = (root: Element): [number, number] => {
    const dots = [...root.querySelectorAll('circle.vzf-line-dot')];
    const box = keys(root);
    const [left, width] = [Number(box.getAttribute('x')), Number(box.getAttribute('width'))];
    const per = 100 / (Number(dots[2]!.getAttribute('cx')) - Number(dots[0]!.getAttribute('cx')));
    const lo = 0 - (Number(dots[0]!.getAttribute('cx')) - left) * per;
    return [lo, lo + width * per];
  };

  it('a run of numbers zooms on x only: the wheel, the keys and the reset, one act each', () => {
    const onWindow = vi.fn();
    const { container, rerender } = render(<VizLine data={POINTS} dateField="step" onWindow={onWindow} onEmit={vi.fn()} />);
    const svg = container.querySelector('svg.vzf-line')!;
    expectSpan(lineSpan(container), [0, 100]);
    const box = keys(container);
    const middle = { clientX: Number(box.getAttribute('x')) + Number(box.getAttribute('width')) / 2, clientY: Number(box.getAttribute('y')) + 5 };
    expect(wheel(svg, { deltaY: -100, ctrlKey: true, ...middle })).toBe(true);
    expectSpan(lineSpan(container), about([0, 100], 0.5, Math.SQRT2));
    expect(words(container)).toMatch(/^showing x about [\d.]+ – about [\d.]+; nothing is filtered$/);
    settle();
    expect(onWindow).toHaveBeenCalledTimes(1);
    expectSpan((onWindow.mock.calls[0]![0] as ChartWindow).x as [number, number], about([0, 100], 0.5, Math.SQRT2));
    expect((onWindow.mock.calls[0]![0] as ChartWindow).y).toBeUndefined();
    // the value axis has no window: Up and Down are not the chart's keys
    expect(key(container, 'ArrowUp')).toBe(false);
    expect(key(container, 'ArrowDown')).toBe(false);
    expect(key(container, 'ArrowRight')).toBe(true);
    settle();
    rerender(<VizLine data={POINTS} dateField="step" window={{ x: [25, 75] }} onWindow={onWindow} onEmit={vi.fn()} />);
    expect(words(container)).toBe('showing x 25 – 75; nothing is filtered');
    expect(key(container, '+')).toBe(true);
    expectSpan(lineSpan(container), [37.5, 62.5]);
    settle();
    expect(onWindow).toHaveBeenLastCalledWith({ x: [37.5, 62.5] });
    fireEvent.click(container.querySelector('.vzf-window-reset')!);
    expect(onWindow).toHaveBeenLastCalledWith({});
  });

  it('a run of dates keeps its recorded window, its words and its reset, and takes no gesture', () => {
    const onWindow = vi.fn();
    const dated = [{ date: '2026-04-01', value: 1 }, { date: '2026-04-09', value: 4 }, { date: '2026-04-20', value: 2 }];
    const { container } = render(<VizLine data={dated} window={{ x: ['2026-04-05', '2026-04-15'] }} onWindow={onWindow} />);
    expect(words(container)).toBe('showing x 2026-04-05 – 2026-04-15; nothing is filtered');
    expect(container.querySelector('.vzf-window-keys')).toBeNull();
    fireEvent.doubleClick(container.querySelector('svg.vzf-line')!);
    expect(onWindow).not.toHaveBeenCalled();
    fireEvent.click(container.querySelector('.vzf-window-reset')!);
    expect(onWindow).toHaveBeenCalledWith({});
  });
});

describe('the keyboard control', () => {
  it('is one tab stop over the plot, named by the axes and the window it shows, and says its keys', () => {
    const s = scatter({ xLabel: 'Price', yLabel: 'Rating' });
    const control = keys(s.container);
    expect(control.getAttribute('role')).toBe('application');
    expect(control.getAttribute('tabindex')).toBe('0');
    expect(control.getAttribute('style')).toBe('pointer-events: none;');
    expect(control.getAttribute('aria-label')).toBe('Window of Price and Rating: the whole range is shown');
    expect(['x', 'y', 'width', 'height'].map((k) => Number(control.getAttribute(k)))).toEqual([PLOT.left, PLOT.top, PLOT.width, PLOT.height]);
    const help = s.container.querySelector(`[id="${control.getAttribute('aria-describedby')}"]`)!;
    expect(help.textContent).toBe('Plus zooms in and Minus zooms out. The arrow keys move the window. 0 shows the whole range. A zoom filters nothing, and is recorded as one act when the keys rest.');
    expect(help.getAttribute('display')).toBe('none');
    expect(s.svg().getAttribute('role')).toBe('group');
    s.rerender({ window: { x: [20, 60] } });
    expect(keys(s.container).getAttribute('aria-label')).toBe('Window of Price and Rating: showing x 20 – 60; nothing is filtered');
  });

  it('a root that holds only this control is a group; a chart that records no window is an image as before', () => {
    const lone = render(<VizScatter data={DATA} onWindow={vi.fn()} />);
    expect(lone.container.querySelector('svg.vzf-scatter')!.getAttribute('role')).toBe('group');
    cleanup();
    const none = render(<VizScatter data={DATA} />);
    expect(none.container.querySelector('svg.vzf-scatter')!.getAttribute('role')).toBe('img');
    cleanup();
    const line = render(<VizLine data={[{ at: 0, value: 1 }, { at: 9, value: 2 }]} dateField="step" onWindow={vi.fn()} />);
    expect(line.container.querySelector('svg.vzf-line')!.getAttribute('role')).toBe('group');
    expect(keys(line.container).getAttribute('aria-label')).toBe('Window of step: the whole range is shown');
    const help = line.container.querySelector(`[id="${keys(line.container).getAttribute('aria-describedby')}"]`)!;
    expect(help.textContent).toContain('Left and Right move the window.');
  });

  it('the words name the arrows the chart takes', () => {
    expect(windowKeysHelp(['x'])).toContain('Left and Right move the window.');
    expect(windowKeysHelp(['y'])).toContain('Up and Down move the window.');
    expect(windowKeysHelp(['x', 'y'])).toContain('The arrow keys move the window.');
  });
});

describe('zoomable', () => {
  it('a whole range with a length is a channel; one with none is not; a logarithmic one is read as the scale draws it', () => {
    expect(zoomable('x', undefined, [0, 10], [2, 4])).toEqual([{ channel: 'x', kind: undefined, full: [0, 10], recorded: [2, 4] }]);
    expect(zoomable('x', undefined, [5, 5], undefined)).toEqual([]);
    expect(zoomable('y', 'log', [0, 100], undefined)).toEqual([{ channel: 'y', kind: 'log', full: [10, 100], recorded: undefined }]);
  });
});
