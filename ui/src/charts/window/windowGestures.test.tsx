// @vitest-environment jsdom
/**
 * A PERSON'S ZOOM ON THE SCATTER AND THE LINE (`./README.md`, "Gestures").
 *
 * | gesture                                   | what is pinned                                                                    |
 * |-------------------------------------------|-----------------------------------------------------------------------------------|
 * | a burst of wheel events with Ctrl         | drawn live; ONE `onWindow` 150 ms after the last, the value under the pointer still under it (an oracle over the dots' places, not the chart's scale) |
 * | a wheel with ⌘, in lines, in pages        | the same act; one event never zooms past √2                                       |
 * | a plain wheel, a sideways wheel           | not taken: the page scrolls, nothing drawn, nothing recorded                      |
 * | a wheel over a chart that cannot zoom     | not taken (no `onWindow`, a single calendar date, a band, a bar)                  |
 * | a drag with Shift held                    | a pan: ONE act at the release; a cancel records nothing; the brush lands nothing  |
 * | two fingers                               | a pinch about their middle: ONE act when a finger lifts; the first finger's drag is dropped |
 * | a finger whose release is heard nowhere   | none: the chart holds each one until it lifts, and forgets them when it goes away or is moved in the page |
 * | the `0` key, the reset control            | the whole range: one act when a window is recorded, nothing when none is          |
 * | a double-click                            | no reset: two clicks, as on a chart that takes no zoom                            |
 * | `+` `=` `-` `_`, the arrow keys           | drawn live, ONE act when the keys rest; a key with Ctrl is the browser's          |
 * | a gesture that ends where it began        | nothing recorded: one wheel notch in and one out, and 150 generated round trips through the chart (wheel, keys, arrows; fractions, negative ends, a logarithmic axis) with none missed; across two gestures the second act is `{}` |
 * | a key or a wheel in the middle of a pan or a pinch | part of that gesture: no act while the pointer is down, the drag goes on, ONE act at the release (or when the keys have rested) |
 * | a window waiting for its record           | the words end "not recorded yet" and the plot carries `data-vzf="window-waiting"`, for as long as the host's promise is unsettled |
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
    // A single calendar date has no range. An unplaceable date adds none.
    for (const data of [
      [{ date: '2026-04-01', value: 1 }, { date: '2026-04-01', value: 4 }],
      [{ date: 'North', value: 1 }, { date: 'South', value: 2 }],
      [{ category: 'North', value: 1 }, { category: 'South', value: 2 }],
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

  it('a click with Shift held is the start of a pan, so it does not clear the brush; a plain click still does', () => {
    const s = scatter();
    fireEvent.pointerDown(s.svg(), { pointerId: 1, ...at(0.2, 0.5) });
    fireEvent.pointerMove(s.svg(), { pointerId: 1, ...at(0.6, 0.5) });
    fireEvent.pointerUp(s.svg(), { pointerId: 1, ...at(0.6, 0.5) });
    expect(s.emitted).toHaveLength(1);
    // Shift+click: a pan that went nowhere. Nothing is recorded, and the brush is not told
    down(s.svg(), 0.8, 0.5);
    up(s.svg(), 0.8, 0.5);
    expect(s.emitted).toHaveLength(1);
    expect(s.onWindow).not.toHaveBeenCalled();
    // a plain click on the same spot clears, as it always did
    fireEvent.pointerDown(s.svg(), { pointerId: 1, ...at(0.8, 0.5) });
    fireEvent.pointerUp(s.svg(), { pointerId: 1, ...at(0.8, 0.5) });
    expect(s.emitted).toHaveLength(2);
    expect(s.emitted[1]!.rawValue).toBeNull();
  });

  it('without Shift the press is the brush\'s, and on an axis label the label\'s', () => {
    const s = scatter();
    // a plain drag is the brush: one interval on x
    fireEvent.pointerDown(s.svg(), { pointerId: 1, ...at(0.2, 0.5) });
    fireEvent.pointerMove(s.svg(), { pointerId: 1, ...at(0.6, 0.5) });
    fireEvent.pointerUp(s.svg(), { pointerId: 1, ...at(0.6, 0.5) });
    expect(s.emitted).toHaveLength(1);
    expect(s.emitted[0]!.encoding).toEqual({ kind: 'interval', field: 'x' });
    expect((s.emitted[0]!.rawValue as number[])[0]).toBeCloseTo(20, 6);
    expect((s.emitted[0]!.rawValue as number[])[1]).toBeCloseTo(60, 6);
    // a press on an axis label is the label's
    const label = s.container.querySelector('.vzf-axis-group')!;
    fireEvent.pointerDown(label, { shiftKey: true, pointerId: 1, ...at(0.5, 0.5) });
    move(s.svg(), 0.9, 0.5);
    up(s.svg(), 0.9, 0.5);
    expectSpan(drawn(s.svg()).x, [0, 100]);
    expect(s.onWindow).not.toHaveBeenCalled();
  });

  it.each([['the second button', { button: 2 }], ['Ctrl', { ctrlKey: true }]])('%s opens a menu: with Shift it pans nothing, draws no range and clears none', (_, menu) => {
    const s = scatter({ window: { x: [20, 60] } });
    for (const to of [0.6, 0.2]) { // a drag, then a click
      down(s.svg(), 0.2, 0.5, menu);
      move(s.svg(), to, 0.5, menu);
      expectSpan(drawn(s.svg()).x, [20, 60]);
      expect(s.svg().querySelector('rect.vzf-brush')).toBeNull();
      up(s.svg(), to, 0.5, menu);
    }
    expect(s.onWindow).not.toHaveBeenCalled();
    expect(s.emitted).toEqual([]);
  });

  it('a finger that touches the chart meanwhile draws nothing and clears nothing, and the pan goes on; the next press after a lost release is heard', () => {
    const s = scatter({ window: { x: [20, 60] } });
    const captured = new Set<number>();
    Object.assign(s.svg(), { setPointerCapture: (id: number) => captured.add(id), hasPointerCapture: (id: number) => captured.has(id) });
    const touch = { pointerId: 5, pointerType: 'touch', ...at(0.3, 0.5) };
    const tap = (): void => { fireEvent.pointerDown(s.svg(), touch); fireEvent.pointerUp(s.svg(), touch); };
    down(s.svg(), 0.5, 0.5);
    move(s.svg(), 0.6, 0.5);
    tap();
    expect(s.emitted).toEqual([]);
    move(s.svg(), 0.75, 0.5);
    up(s.svg(), 0.75, 0.5);
    expect(s.onWindow.mock.calls).toHaveLength(1);
    expectSpan(s.onWindow.mock.calls[0]![0].x as [number, number], [10, 50]);
    down(s.svg(), 0.5, 0.5);
    captured.clear();
    tap();
    expect(s.emitted.map((e) => e.rawValue)).toEqual([null]);
  });

  it('a click with Ctrl is the brush\'s click, and none once it opened the menu', () => {
    const s = scatter();
    const click = (during: () => void = () => undefined): void => {
      fireEvent.pointerDown(s.svg(), { ctrlKey: true, pointerId: 1, ...at(0.5, 0.5) });
      during();
      up(s.svg(), 0.5, 0.5, { ctrlKey: true });
    };
    click(() => { fireEvent.contextMenu(s.svg()); });
    expect(s.emitted).toEqual([]);
    click();
    expect(s.emitted.map((e) => e.rawValue)).toEqual([null]);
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

  // (with real fingers: `../../primitives/drag.browser.test.ts`)
  it('the chart holds each finger until it lifts, wherever that is: the dot one pressed may leave the picture meanwhile', () => {
    const s = scatter();
    const capture = vi.fn();
    Object.assign(s.svg(), { setPointerCapture: capture });
    finger('pointerDown', s.svg(), 1, 0.4, 0.5);
    finger('pointerDown', s.svg().querySelector('circle.vzf-dot')!, 2, 0.1, 0.1);
    expect(new Set(capture.mock.calls.flat())).toEqual(new Set([1, 2]));
  });

  it.each(['the next render', 'the next press'])('a chart that was moved in the page holds no finger: the pinch is dropped at %s, and one finger draws again', (when) => {
    const s = scatter();
    const captured = new Set<number>();
    Object.assign(s.svg(), { setPointerCapture: (id: number) => captured.add(id), hasPointerCapture: (id: number) => captured.has(id) });
    finger('pointerDown', s.svg(), 1, 0.4, 0.5);
    finger('pointerDown', s.svg(), 2, 0.6, 0.5);
    finger('pointerMove', s.svg(), 2, 0.8, 0.5);
    expect(drawn(s.svg()).x).not.toEqual([0, 100]);
    captured.clear();
    if (when === 'the next render') {
      s.rerender();
      expectSpan(drawn(s.svg()).x, [0, 100]);
    }
    finger('pointerDown', s.svg(), 3, 0.2, 0.5);
    expectSpan(drawn(s.svg()).x, [0, 100]);
    finger('pointerMove', s.svg(), 3, 0.6, 0.5);
    finger('pointerUp', s.svg(), 3, 0.6, 0.5);
    expect(s.emitted).toHaveLength(1);
    expect(s.onWindow).not.toHaveBeenCalled();
  });

  it.each([
    ['stopped recording', { onWindow: undefined }],
    ['was refused for room', { width: 60, height: 40 }],
  ])('fingers that were on the chart when it %s are not on it once it is back: the next one alone is the brush', (_, gone) => {
    const s = scatter();
    finger('pointerDown', s.svg(), 1, 0.4, 0.5);
    finger('pointerDown', s.svg(), 2, 0.6, 0.5);
    finger('pointerMove', s.svg(), 2, 0.8, 0.5);
    s.rerender(gone);
    s.rerender();
    expectSpan(drawn(s.svg()).x, [0, 100]); // the pinch went with them
    finger('pointerDown', s.svg(), 3, 0.2, 0.5);
    finger('pointerMove', s.svg(), 3, 0.6, 0.5);
    finger('pointerUp', s.svg(), 3, 0.6, 0.5);
    expect(s.emitted).toHaveLength(1);
    expect(s.onWindow).not.toHaveBeenCalled();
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
  it('a double-click is not a reset: it is two clicks, as on a chart that takes no zoom, and records no window', () => {
    /** A press and a release on one spot, twice, then the double-click the browser sends after them. */
    const doubleClick = (svg: Element): void => {
      for (let i = 0; i < 2; i++) {
        fireEvent.pointerDown(svg, { pointerId: 1, ...at(0.5, 0.5) });
        fireEvent.pointerUp(svg, { pointerId: 1, ...at(0.5, 0.5) });
        fireEvent.click(svg, at(0.5, 0.5));
      }
      fireEvent.doubleClick(svg, at(0.5, 0.5));
    };
    const zooming = scatter({ window: { x: [20, 60] } });
    doubleClick(zooming.svg());
    expect(zooming.onWindow).not.toHaveBeenCalled();
    expectSpan(drawn(zooming.svg()).x, [20, 60]);
    // what the brush makes of the two clicks is what it makes of them on a chart with no `onWindow`
    const plain = scatter({ window: { x: [20, 60] } }, null);
    doubleClick(plain.svg());
    expect(zooming.emitted).toEqual(plain.emitted);
  });

  it('the 0 key and the reset control record the whole range when a window is recorded, and nothing when none is; a reset while a gesture runs on a whole chart drops the gesture', () => {
    const s = scatter({ window: { y: [2, 6] } });
    expect(key(s.container, '0')).toBe(true);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expect(s.onWindow).toHaveBeenCalledWith({});
    fireEvent.click(s.container.querySelector('.vzf-window-reset')!);
    expect(s.onWindow).toHaveBeenCalledTimes(2);
    expect(s.onWindow).toHaveBeenLastCalledWith({});
    s.rerender({ window: undefined });
    // the whole range is recorded and drawn: 0 is still the chart's key, and there is nothing to record
    expect(key(s.container, '0')).toBe(true);
    expect(s.onWindow).toHaveBeenCalledTimes(2);
    wheel(s.svg(), { deltaY: -100, ctrlKey: true, ...at(0.5, 0.5) });
    expect(words(s.container)).toContain('showing x');
    fireEvent.click(s.container.querySelector('.vzf-window-reset')!);
    expectSpan(drawn(s.svg()).x, [0, 100]);
    settle();
    expect(s.onWindow).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a reset while the chart\'s own act is still on its way is sent after it: the window that act lands does not outlive the reset', async () => {
    const onWindow: Recorded = vi.fn((window: ChartWindow) => ('x' in window ? new Promise<void>(() => {}) : undefined));
    const s = scatter({}, onWindow);
    key(s.container, '+');
    settle();
    expect(onWindow).toHaveBeenCalledTimes(1);
    expectSpan(drawn(s.svg()).x, [25, 75]); // held: the record has not answered
    key(s.container, '0');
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
    key(s.container, '0');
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

describe('a gesture that ends where it began records nothing', () => {
  it('one notch of the wheel in and one out at the same point, then 150 ms: no act, and the whole range is drawn as the whole range', () => {
    const s = scatter();
    expect(wheel(s.svg(), { deltaY: -100, ctrlKey: true, ...at(0.3, 0.6) })).toBe(true);
    expect(wheel(s.svg(), { deltaY: 100, ctrlKey: true, ...at(0.3, 0.6) })).toBe(true);
    // back on the whole range while the gesture still runs: no window is said, and no reset is drawn
    expect(words(s.container)).toBeUndefined();
    expect(s.container.querySelector('.vzf-window-reset')).toBeNull();
    settle();
    expect(s.onWindow).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('across two gestures the second act is the whole range, said as `{}`, and the chart then says no window', () => {
    const s = scatter();
    wheel(s.svg(), { deltaY: -100, ctrlKey: true, ...at(0.3, 0.6) });
    settle();
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    s.rerender({ window: s.onWindow.mock.calls[0]![0] });
    wheel(s.svg(), { deltaY: 100, ctrlKey: true, ...at(0.3, 0.6) });
    settle();
    expect(s.onWindow).toHaveBeenCalledTimes(2);
    expect(s.onWindow.mock.calls[1]![0]).toEqual({});
    s.rerender({ window: undefined });
    expect(words(s.container)).toBeUndefined();
    expect(s.container.querySelector('.vzf-window-reset')).toBeNull();
  });

  /** A small seeded generator (mulberry32), so a failing case names its seed. */
  function rng(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const cents = (v: number): number => Math.round(v * 100) / 100;

  it('150 generated round trips through the chart (in N and out N by the wheel and by the keys, the arrows there and back; ranges with fractions and negative ends, a logarithmic axis): none records an act, and from the whole range the way back in a second gesture is `{}`', () => {
    const missed: string[] = [];
    const made = new Set<string>();
    for (let seed = 1; seed <= 150; seed++) {
      const r = rng(seed);
      const log = seed % 5 === 0;
      // two-decimal ends, a negative low end every other time; decades on the logarithmic axis
      const xlo = log ? cents(0.01 + r() * 5) : cents(r() * 400 - (seed % 2 === 0 ? 300 : 0));
      const x: [number, number] = [xlo, log ? cents(xlo * 10 ** (1 + r() * 3)) : cents(xlo + 0.5 + r() * 300)];
      const ylo = cents(r() * 40 - 20);
      const y: [number, number] = [ylo, cents(ylo + 0.5 + r() * 90)];
      const trip = (['wheel', 'keys', 'arrows'] as const)[seed % 3]!;
      const n = 1 + Math.floor(r() * (trip === 'wheel' ? 12 : 5));
      const point = at(r(), r());
      const onWindow = vi.fn();
      // the arrows need room to come back from: they begin on a window in the middle of the range
      const middle = (lo: number, hi: number): [number, number] => (log ? [lo * (hi / lo) ** 0.4, lo * (hi / lo) ** 0.6] : [lo + 0.4 * (hi - lo), lo + 0.6 * (hi - lo)]);
      const recorded = trip === 'arrows' ? { x: middle(x[0], x[1]), y: [y[0] + 0.4 * (y[1] - y[0]), y[0] + 0.6 * (y[1] - y[0])] as [number, number] } : undefined;
      const chart = (window: ChartWindow | undefined): JSX.Element => (
        <VizScatter data={[{ id: 'a', x: x[0], y: y[0] }, { id: 'b', x: x[1], y: y[1] }]} domain={{ x, y, ...(log ? { transform: { x: 'log' as const } } : {}) }} onWindow={onWindow} {...(window === undefined ? {} : { window })} />
      );
      const view = render(chart(recorded));
      const svg = view.container.querySelector('svg.vzf-scatter')!;
      const there = (): void => { for (let i = 0; i < n; i++) if (trip === 'wheel') wheel(svg, { deltaY: -100, ctrlKey: true, ...point }); else key(view.container, trip === 'keys' ? '+' : i % 2 === 0 ? 'ArrowRight' : 'ArrowUp'); };
      const back = (): void => { for (let i = 0; i < n; i++) if (trip === 'wheel') wheel(svg, { deltaY: 100, ctrlKey: true, ...point }); else key(view.container, trip === 'keys' ? '-' : i % 2 === 0 ? 'ArrowLeft' : 'ArrowDown'); };
      const label = `seed ${seed} ${trip} ×${n} ${JSON.stringify({ x, y, log })}`;
      made.add(`${trip} ${log ? 'log' : 'linear'}`);
      // there and back in ONE gesture: it ended where it began
      there();
      back();
      settle();
      if (onWindow.mock.calls.length > 0) missed.push(`${label} one gesture → ${JSON.stringify(onWindow.mock.calls[0]![0])}`);
      onWindow.mockClear();
      // there, recorded and handed back in; then back in a SECOND gesture: from the whole range that act is `{}`
      if (trip !== 'arrows') {
        there();
        settle();
        const sent = onWindow.mock.calls[0]![0] as ChartWindow;
        view.rerender(chart(sent));
        back();
        settle();
        if (onWindow.mock.calls.length !== 2 || JSON.stringify(onWindow.mock.calls[1]![0]) !== '{}') missed.push(`${label} two gestures → ${JSON.stringify(onWindow.mock.calls[1]?.[0])}`);
      }
      cleanup();
    }
    expect([...made].sort()).toEqual(['arrows linear', 'arrows log', 'keys linear', 'keys log', 'wheel linear', 'wheel log']);
    // pinned from the run: zero
    expect(missed).toEqual([]);
  });

  it('a trip that really ended elsewhere is still recorded: one step short of the way back', () => {
    const s = scatter();
    for (let i = 0; i < 3; i++) key(s.container, '+');
    for (let i = 0; i < 2; i++) key(s.container, '-');
    settle();
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expect(s.onWindow).toHaveBeenCalledWith({ x: [25, 75], y: [2.5, 7.5] });
  });
});

describe('one gesture while a button or a finger is down', () => {
  const down = (svg: Element, fx: number, fy: number): void => { fireEvent.pointerDown(svg, { shiftKey: true, pointerId: 1, ...at(fx, fy) }); };
  const move = (svg: Element, fx: number, fy: number): void => { fireEvent.pointerMove(svg, { pointerId: 1, ...at(fx, fy) }); };
  const up = (svg: Element, fx: number, fy: number): void => { fireEvent.pointerUp(svg, { pointerId: 1, ...at(fx, fy) }); };
  const finger = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', svg: Element, id: number, fx: number, fy: number): void => {
    fireEvent[type](svg, { pointerType: 'touch', pointerId: id, ...at(fx, fy) });
  };

  it('Shift+down, move, +, 150 ms, keep dragging, release: no act while the pointer is down, the drag goes on from the key\'s picture, ONE act at the release', () => {
    const s = scatter({ window: { x: [20, 60] } });
    down(s.svg(), 0.5, 0.5);
    move(s.svg(), 0.6, 0.5);
    expectSpan(drawn(s.svg()).x, [16, 56]);
    expect(key(s.container, '+')).toBe(true);
    expectSpan(drawn(s.svg()).x, [26, 46]);
    expectSpan(drawn(s.svg()).y, [2.5, 7.5]);
    // no timer was armed, so none fires
    expect(vi.getTimerCount()).toBe(0);
    settle();
    expect(s.onWindow).not.toHaveBeenCalled();
    // the rest of the drag is drawn: a tenth of the plot is a tenth of the span the key left, from where the pointer stood
    move(s.svg(), 0.7, 0.5);
    expectSpan(drawn(s.svg()).x, [24, 44]);
    expectSpan(drawn(s.svg()).y, [2.5, 7.5]);
    move(s.svg(), 0.8, 0.6);
    expectSpan(drawn(s.svg()).x, [22, 42]);
    expectSpan(drawn(s.svg()).y, [2, 7]);
    expect(s.onWindow).not.toHaveBeenCalled();
    up(s.svg(), 0.8, 0.6);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    const sent = s.onWindow.mock.calls[0]![0];
    expectSpan(sent.x as [number, number], [22, 42]);
    expectSpan(sent.y as [number, number], [2, 7]);
    settle(1000);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expect(s.emitted).toEqual([]);
  });

  it('a release before the keys have rested: the one act is sent when they have, 150 ms after the last key', () => {
    const s = scatter({ window: { x: [20, 60] } });
    down(s.svg(), 0.5, 0.5);
    move(s.svg(), 0.6, 0.5);
    key(s.container, '+');
    settle(50);
    up(s.svg(), 0.6, 0.5);
    expect(s.onWindow).not.toHaveBeenCalled();
    // a key after the release, inside the wait, is still the same gesture
    settle(99);
    expect(s.onWindow).not.toHaveBeenCalled();
    key(s.container, 'ArrowRight');
    settle(WINDOW_SETTLE_MS - 1);
    expect(s.onWindow).not.toHaveBeenCalled();
    settle(1);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expectSpan(s.onWindow.mock.calls[0]![0].x as [number, number], [28, 48]);
  });

  it('a release right at the rest, or after a clock that jumped back, never waits longer than the settle time', () => {
    const s = scatter({ window: { x: [20, 60] } });
    down(s.svg(), 0.5, 0.5);
    key(s.container, '+');
    // the clock is set back an hour while the button is down
    vi.setSystemTime(Date.now() - 3_600_000);
    up(s.svg(), 0.5, 0.5);
    expect(s.onWindow).not.toHaveBeenCalled();
    settle(WINDOW_SETTLE_MS - 1);
    expect(s.onWindow).not.toHaveBeenCalled();
    settle(1);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
  });

  it('a wheel in the middle of a pan is part of it: the zoom is about the pointer, the drag goes on, ONE act at the release', () => {
    const s = scatter({ window: { x: [20, 60] } });
    down(s.svg(), 0.5, 0.5);
    move(s.svg(), 0.6, 0.5);
    expect(wheel(s.svg(), { deltaY: -100, ctrlKey: true, ...at(0.6, 0.5) })).toBe(true);
    const zoomed = about([16, 56], 0.6, Math.SQRT2);
    expectSpan(drawn(s.svg()).x, zoomed);
    settle();
    expect(s.onWindow).not.toHaveBeenCalled();
    // the value under the pointer still follows it: back to the middle of the plot, a tenth of the span the wheel left
    move(s.svg(), 0.5, 0.5);
    const length = zoomed[1] - zoomed[0];
    expectSpan(drawn(s.svg()).x, [zoomed[0] + 0.1 * length, zoomed[1] + 0.1 * length]);
    up(s.svg(), 0.5, 0.5);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expectSpan(s.onWindow.mock.calls[0]![0].x as [number, number], [zoomed[0] + 0.1 * length, zoomed[1] + 0.1 * length]);
    settle(1000);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
  });

  it('a wheel just before the press is one gesture with the pan: its timer does not fire while the button is down', () => {
    const s = scatter({ window: { x: [20, 60] } });
    wheel(s.svg(), { deltaY: -100, ctrlKey: true, ...at(0.5, 0.5) });
    settle(100);
    down(s.svg(), 0.5, 0.5);
    expect(vi.getTimerCount()).toBe(0);
    settle(1000);
    expect(s.onWindow).not.toHaveBeenCalled();
    up(s.svg(), 0.5, 0.5);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expectSpan(s.onWindow.mock.calls[0]![0].x as [number, number], about([20, 60], 0.5, Math.SQRT2));
  });

  it('0 in the middle of a pan shows the whole range as part of the gesture: nothing is sent until the release, then one act', () => {
    const s = scatter({ window: { x: [20, 60] } });
    down(s.svg(), 0.5, 0.5);
    move(s.svg(), 0.6, 0.5);
    expect(key(s.container, '0')).toBe(true);
    expectSpan(drawn(s.svg()).x, [0, 100]);
    expect(s.onWindow).not.toHaveBeenCalled();
    // the whole range has nowhere to move to
    move(s.svg(), 0.9, 0.5);
    expectSpan(drawn(s.svg()).x, [0, 100]);
    settle();
    up(s.svg(), 0.9, 0.5);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expect(s.onWindow).toHaveBeenCalledWith({});
  });

  it('a key in the middle of a pinch is part of it: no act while the fingers are down, the pinch goes on, ONE act when a finger lifts', () => {
    const s = scatter({ window: { x: [20, 60] } });
    finger('pointerDown', s.svg(), 1, 0.4, 0.5);
    finger('pointerDown', s.svg(), 2, 0.6, 0.5);
    // the fingers part to twice the distance about the middle: the span halves
    finger('pointerMove', s.svg(), 1, 0.3, 0.5);
    finger('pointerMove', s.svg(), 2, 0.7, 0.5);
    expectSpan(drawn(s.svg()).x, [30, 50]);
    expect(key(s.container, '-')).toBe(true);
    expectSpan(drawn(s.svg()).x, [20, 60]);
    expect(vi.getTimerCount()).toBe(0);
    settle();
    expect(s.onWindow).not.toHaveBeenCalled();
    // the pinch goes on from the key's picture and from where the fingers stand now: they close to half their distance
    finger('pointerMove', s.svg(), 1, 0.4, 0.5);
    finger('pointerMove', s.svg(), 2, 0.6, 0.5);
    expectSpan(drawn(s.svg()).x, [0, 80]);
    finger('pointerUp', s.svg(), 2, 0.6, 0.5);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expectSpan(s.onWindow.mock.calls[0]![0].x as [number, number], [0, 80]);
    finger('pointerUp', s.svg(), 1, 0.4, 0.5);
    settle(1000);
    expect(s.onWindow).toHaveBeenCalledTimes(1);
  });
});

describe('a window waiting for its record says so', () => {
  const WAITING = '[data-vzf="window-waiting"]';

  it('a host promise that never settles: the words say "not recorded yet" and the plot carries the marker, for as long as it waits; the record arriving ends it', () => {
    const onWindow: Recorded = vi.fn(() => new Promise<void>(() => {}));
    const s = scatter({ window: { x: [20, 60] }, ariaLabel: 'dots' }, onWindow);
    key(s.container, '+');
    // while the gesture runs the picture is the gesture's, and nothing is sent yet
    expect(words(s.container)).toBe('showing x 30 – 50 and y 2.5 – 7.5; nothing is filtered');
    expect(s.container.querySelector(WAITING)).toBeNull();
    settle();
    expect(onWindow).toHaveBeenCalledTimes(1);
    const waiting = 'showing x 30 – 50 and y 2.5 – 7.5; nothing is filtered; not recorded yet';
    expect(words(s.container)).toBe(waiting);
    expect(s.container.querySelector(WAITING)).toBe(keys(s.container));
    expect(keys(s.container).getAttribute('aria-label')).toBe(`Window of x and y: ${waiting}`);
    expect(s.svg().getAttribute('aria-label')).toBe(`dots — ${waiting}`);
    // a minute on, nothing has answered: it still says so, and the way back is still there
    settle(60_000);
    expect(words(s.container)).toBe(waiting);
    expect(s.container.querySelector(WAITING)).not.toBeNull();
    expect(s.container.querySelector('.vzf-window-reset')).not.toBeNull();
    // the record takes the window: the words are the record's
    s.rerender({ window: { x: [30, 50], y: [2.5, 7.5] }, ariaLabel: 'dots' });
    expect(words(s.container)).toBe('showing x 30 – 50 and y 2.5 – 7.5; nothing is filtered');
    expect(s.container.querySelector(WAITING)).toBeNull();
  });

  it('when the answer comes the words are the record\'s: a promise kept, and a promise refused (the record is restored)', async () => {
    for (const settleWith of ['resolve', 'reject'] as const) {
      let answer!: { resolve(): void; reject(e: unknown): void };
      const onWindow: Recorded = vi.fn(() => new Promise<void>((resolve, reject) => { answer = { resolve, reject }; }));
      const s = scatter({ window: { x: [20, 60] } }, onWindow);
      key(s.container, '+');
      settle();
      expect(words(s.container)).toMatch(/; not recorded yet$/);
      expect(s.container.querySelector(WAITING)).not.toBeNull();
      await act(async () => { if (settleWith === 'resolve') answer.resolve(); else answer.reject(new Error('refused')); });
      expectSpan(drawn(s.svg()).x, [20, 60]);
      expect(words(s.container)).toBe('showing x 20 – 60; nothing is filtered');
      expect(s.container.querySelector(WAITING)).toBeNull();
      cleanup();
    }
  });

  it('a whole range that waits for its record says that too, and offers no reset', () => {
    const onWindow: Recorded = vi.fn(() => new Promise<void>(() => {}));
    const s = scatter({ window: { x: [25, 75], y: [2.5, 7.5] } }, onWindow);
    key(s.container, '-');
    settle();
    expect(onWindow).toHaveBeenCalledWith({});
    expect(words(s.container)).toBe('the whole range is shown; not recorded yet');
    expect(keys(s.container).getAttribute('aria-label')).toBe('Window of x and y: the whole range is shown; not recorded yet');
    expect(s.container.querySelector(WAITING)).not.toBeNull();
    expect(s.container.querySelector('.vzf-window-reset')).toBeNull();
  });

  it('an answer that comes while the next gesture runs ends the wait: the running gesture\'s picture is said as any gesture\'s is', async () => {
    let resolve!: () => void;
    const onWindow: Recorded = vi.fn(() => new Promise<void>((done) => { resolve = done; }));
    const s = scatter({ window: { x: [20, 60] } }, onWindow);
    key(s.container, '+');
    settle();
    key(s.container, 'ArrowRight');
    expect(words(s.container)).toMatch(/^showing x 32 – 52 .*; not recorded yet$/);
    await act(async () => { resolve(); });
    expect(words(s.container)).toBe('showing x 32 – 52 and y 2.5 – 7.5; nothing is filtered');
    expect(s.container.querySelector(WAITING)).toBeNull();
  });

  it('a host that answers nothing never waits', () => {
    const s = scatter({ window: { x: [20, 60] } });
    key(s.container, '+');
    settle();
    expect(s.onWindow).toHaveBeenCalledTimes(1);
    expect(words(s.container)).toBe('showing x 20 – 60; nothing is filtered');
    expect(s.container.querySelector(WAITING)).toBeNull();
  });

  it('the line says it too', () => {
    const onWindow = vi.fn(() => new Promise<void>(() => {}));
    const { container } = render(<VizLine data={[{ at: 0, value: 1 }, { at: 50, value: 5 }, { at: 100, value: 3 }]} dateField="step" onWindow={onWindow} />);
    key(container, '+');
    settle();
    expect(words(container)).toBe('showing x 25 – 75; nothing is filtered; not recorded yet');
    expect(container.querySelector(WAITING)).toBe(keys(container));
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

  it('keeps calendar zoom, pan and brush separate across a daylight-saving weekend', () => {
    const data = ['07', '08', '09', '10', '11'].map((day, value) => ({ date: '2026-03-' + day, value }));
    const onWindow = vi.fn();
    const onEmit = vi.fn();
    const draw = (window?: ChartWindow, record = true) =>
      <VizLine data={data} window={window} onWindow={record ? onWindow : undefined} onEmit={onEmit} />;
    const { container, rerender } = render(draw(undefined, false));
    const svg = container.querySelector('svg.vzf-line')!;
    const spin = { ctrlKey: true, deltaY: -100 };
    expect(keys(container)).toBeNull();
    expect(wheel(svg, spin)).toBe(false);
    rerender(draw());
    const box = keys(container);
    const atShare = (share: number) => ({
      clientX: Number(box.getAttribute('x')) + share * Number(box.getAttribute('width')),
      clientY: Number(box.getAttribute('y')) + 10,
    });
    const zoom = { x: ['2026-03-08T00:00:00.000Z', '2026-03-10T00:00:00.000Z'] } as const;
    expect(wheel(svg, { deltaY: -100, ...atShare(0.5) })).toBe(false);
    for (let i = 0; i < 2; i++) expect(wheel(svg, { ...spin, ...atShare(0.5) })).toBe(true);
    expect(words(container)).toContain(zoom.x.join(' – '));
    expect(onWindow).not.toHaveBeenCalled();
    settle();
    expect(onWindow).toHaveBeenCalledExactlyOnceWith(zoom);
    rerender(draw(zoom));
    fireEvent.pointerDown(svg, { pointerId: 1, shiftKey: true, ...atShare(0.5) });
    fireEvent.pointerMove(svg, { pointerId: 1, ...atShare(0) });
    fireEvent.pointerUp(svg, { pointerId: 1, ...atShare(0) });
    expect(onWindow).toHaveBeenCalledTimes(2);
    expect(onWindow).toHaveBeenLastCalledWith({ x: ['2026-03-09T00:00:00.000Z', '2026-03-11T00:00:00.000Z'] });
    expect(onEmit).not.toHaveBeenCalled();

    // The host kept the previous window. An ordinary drag still snaps to the original day strings.
    fireEvent.pointerDown(svg, { pointerId: 2, ...atShare(0) });
    fireEvent.pointerMove(svg, { pointerId: 2, ...atShare(1) });
    fireEvent.pointerUp(svg, { pointerId: 2, ...atShare(1) });
    expect(onEmit).toHaveBeenCalledExactlyOnceWith({
      rawValue: ['2026-03-08', '2026-03-10'], encoding: { kind: 'interval', field: 'date' },
    });
    expect(onWindow).toHaveBeenCalledTimes(2);
  });

  it('zooms a recorded calendar window from its current bounds without changing the original dates', () => {
    const onWindow = vi.fn();
    const dated = [{ date: '2026-04-01', value: 1 }, { date: '2026-04-09', value: 4 }, { date: '2026-04-20', value: 2 }];
    const { container } = render(<VizLine data={dated} window={{ x: ['2026-04-05', '2026-04-15'] }} onWindow={onWindow} />);
    expect(words(container)).toBe('showing x 2026-04-05 – 2026-04-15; nothing is filtered');
    expect(key(container, '+')).toBe(true);
    const bounds = ['2026-04-07T12:00:00.000Z', '2026-04-12T12:00:00.000Z'];
    expect(words(container)).toContain(bounds.join(' – '));
    expect(onWindow).not.toHaveBeenCalled();
    settle();
    expect(onWindow).toHaveBeenCalledExactlyOnceWith({ x: bounds });
    expect(words(container)).toContain('2026-04-05 – 2026-04-15');
    fireEvent.click(container.querySelector('.vzf-window-reset')!);
    expect(onWindow).toHaveBeenLastCalledWith({});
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
