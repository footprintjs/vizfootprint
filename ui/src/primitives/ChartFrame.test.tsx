// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { useState } from 'react';
import { ChartFrame, thumbnailSize } from './ChartFrame.js';
import { createDashboardContext, DashboardContextProvider } from '../chartContext/index.js';
import { VizBar } from '../charts/VizBar.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/**
 * Point the frame's LAYOUT box (offsetWidth/offsetHeight — what ChartFrame
 * measures) at a controllable size. jsdom lays nothing out, so both getters
 * are stubbed at the prototype.
 */
function mockRect(width: number, height: number): { set: (w: number, h: number) => void } {
  const box = { width, height };
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => box.width);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => box.height);
  return {
    set: (w, h) => {
      box.width = w;
      box.height = h;
    },
  };
}

describe('ChartFrame — container measurement', () => {
  it('measures its box once and hands { width, height } to the render prop (floored)', () => {
    mockRect(512.7, 341.2);
    const seen: { width: number; height: number }[] = [];
    const { container } = render(
      <ChartFrame>
        {(size) => {
          seen.push(size);
          return <svg className="vzf-chart" data-w={size.width} data-h={size.height} />;
        }}
      </ChartFrame>,
    );
    expect(seen).toEqual([{ width: 512, height: 341 }]);
    expect(container.querySelector('[data-vzf="chart-frame"] svg')?.getAttribute('data-w')).toBe('512');
  });

  it('renders NOTHING while the box has no layout (0×0 — jsdom default, display:none)', () => {
    const child = vi.fn(() => <svg />);
    const { container } = render(<ChartFrame>{child}</ChartFrame>);
    expect(child).not.toHaveBeenCalled();
    expect(container.querySelector('[data-vzf="chart-frame"]')?.childNodes).toHaveLength(0);
  });

  it('re-renders at the new size when a ResizeObserver fires, and ignores a same-size echo', () => {
    const rect = mockRect(400, 300);
    let fire: (() => void) | undefined;
    class RO {
      constructor(cb: ResizeObserverCallback) {
        fire = () => cb([], this as unknown as ResizeObserver);
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    vi.stubGlobal('ResizeObserver', RO);
    const seen: { width: number; height: number }[] = [];
    render(<ChartFrame>{(s) => (seen.push(s), (<svg />))}</ChartFrame>);
    expect(seen).toEqual([{ width: 400, height: 300 }]);
    // a resize → new size flows through
    rect.set(600, 250);
    act(() => fire!());
    expect(seen.at(-1)).toEqual({ width: 600, height: 250 });
    // an echo at the SAME size → the state object is REUSED (React can bail out
    // on the identical reference; any extra render sees the very same object)
    const before = seen.at(-1)!;
    act(() => fire!());
    expect(seen.at(-1)).toBe(before);
  });

  it('retires the registered chart and its mark reader at either zero dimension, including a layout change', () => {
    const box = mockRect(720, 330);
    let measure!: () => void;
    vi.stubGlobal('ResizeObserver', class {
      constructor(notify: () => void) { measure = notify; }
      observe() {}
      disconnect() {}
    });
    const context = createDashboardContext();
    const detach = vi.fn();
    const screen = { attach: vi.fn(() => detach) };
    const chart = (layout: string, count: number) => <DashboardContextProvider context={context}>
      <ChartFrame layout={layout}>{size =>
        <VizBar {...size} viewId="sales" field="region" markScreen={screen} data={[{ category: 'East', count }]} />}
      </ChartFrame>
    </DashboardContextProvider>;
    const { container, rerender } = render(chart('grid', 5));
    const wide = context.read();
    expect(wide.charts).toMatchObject([{ viewId: 'sales', marks: 1 }]);
    box.set(320, 330);
    act(measure);
    expect(context.read()).toBe(wide);
    box.set(0, 330);
    act(measure);
    expect(container.querySelector('svg')).toBeNull();
    expect(context.read().charts).toEqual([]);
    expect(detach).toHaveBeenCalledTimes(1);
    rerender(chart('grid', 9));
    expect(context.read().charts).toEqual([]);
    box.set(320, 330);
    act(measure);
    expect(context.read().charts).toMatchObject([{ channels: { y: { domain: [0, 9] } } }]);
    expect(screen.attach).toHaveBeenCalledTimes(2);
    box.set(320, 0);
    rerender(chart('flow', 9));
    expect(context.read().charts).toEqual([]);
    expect(detach).toHaveBeenCalledTimes(2);
    box.set(320, 330);
    act(measure);
    act(measure);
    expect(context.read().charts).toHaveLength(1);
    expect(screen.attach).toHaveBeenCalledTimes(3);
  });

  it('disconnects its observer on unmount', () => {
    mockRect(400, 300);
    const disconnect = vi.fn();
    class RO {
      observe(): void {}
      unobserve(): void {}
      disconnect = disconnect;
    }
    vi.stubGlobal('ResizeObserver', RO);
    const { unmount } = render(<ChartFrame>{() => <svg />}</ChartFrame>);
    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('passes className through onto the frame', () => {
    const { container } = render(<ChartFrame className="cell-a">{() => <svg />}</ChartFrame>);
    expect(container.querySelector('.vzf-chart-frame')?.classList.contains('cell-a')).toBe(true);
  });

  it('measures the LAYOUT box, never the transform-inclusive visual rect (the FLIP-morph letterbox regression)', () => {
    // the cell is mid-FLIP: layout says 450×977 (the settled flow cell) while the
    // visual rect still reads the pre-morph 610×480 grid box (inverse transform).
    // ChartFrame must hand the chart the LAYOUT truth — the visual rect froze the
    // old size into the viewBox and letterboxed every chart to ~1/3 height.
    mockRect(450, 977);
    const gbcr = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      () => ({ width: 610, height: 480, top: 0, left: 0, right: 610, bottom: 480, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect,
    );
    let fire: (() => void) | undefined;
    class RO {
      constructor(cb: ResizeObserverCallback) {
        fire = () => cb([], this as unknown as ResizeObserver);
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    vi.stubGlobal('ResizeObserver', RO);
    const seen: { width: number; height: number }[] = [];
    render(<ChartFrame>{(s) => (seen.push(s), (<svg />))}</ChartFrame>);
    expect(seen.at(-1)).toEqual({ width: 450, height: 977 });
    // the arrangement-change notification arrives while the morph transform is live
    act(() => fire!());
    expect(seen.at(-1)).toEqual({ width: 450, height: 977 }); // still the layout truth
    expect(gbcr).not.toHaveBeenCalled(); // the measurement path never consults the visual rect
  });
});

/**
 * A THUMBNAIL is a picture of the live chart: drawn at the least size it is given, in the frame's shape,
 * and scaled down to the frame; inert, so no pointer gesture or tab stop reaches the scaled drawing.
 * Before: the cockpit's focus rail drew each chart at its 103 × 74 slot, where a plot chart is refused,
 * and the rail showed refusals cut to "this line chart is 103 px".
 */
describe('ChartFrame — a thumbnail', () => {
  it('draws at the least size in the frame\'s shape, scaled to the frame, and inert', () => {
    mockRect(103, 74);
    const seen: { width: number; height: number }[] = [];
    const { container } = render(
      <ChartFrame thumbnail={{ width: 194, height: 160 }}>
        {(size) => {
          seen.push(size);
          return <svg className="vzf-chart" />;
        }}
      </ChartFrame>,
    );
    // 160 / 74 grows the 103 × 74 slot more than 194 / 103 does: 223 × 160, scaled back by 103 / 223
    expect(seen).toEqual([{ width: 223, height: 160 }]);
    const scale = container.querySelector<HTMLElement>('.vzf-chart-scale')!;
    expect(scale.style.width).toBe('223px');
    expect(scale.style.height).toBe('160px');
    expect(scale.style.transform).toBe(`scale(${String(103 / 223)})`);
    expect(scale.hasAttribute('inert')).toBe(true);
    expect(thumbnailSize({ width: 103, height: 74 }, { width: 194, height: 160 })).toEqual({ size: { width: 223, height: 160 }, scale: 103 / 223 });
    // a wide least width grows it by width instead
    expect(thumbnailSize({ width: 100, height: 100 }, { width: 300 }).size).toEqual({ width: 300, height: 300 });
  });

  it('a slot already as large as the least size draws at its own size, still a picture', () => {
    mockRect(400, 300);
    const { container } = render(<ChartFrame thumbnail={{ height: 160 }}>{(size) => <svg data-w={size.width} data-h={size.height} />}</ChartFrame>);
    expect(container.querySelector('svg')!.getAttribute('data-w')).toBe('400');
    expect(container.querySelector<HTMLElement>('.vzf-chart-scale')!.style.transform).toBe('scale(1)');
  });

  it('becoming a thumbnail and back keeps the same chart (no remount) and drops the scale and the inert mark', () => {
    mockRect(103, 74);
    let mounts = 0;
    function Chart(props: { width: number }): JSX.Element {
      useState(() => mounts++);
      return <svg data-w={props.width} />;
    }
    const { container, rerender } = render(<ChartFrame>{(size) => <Chart width={size.width} />}</ChartFrame>);
    rerender(<ChartFrame thumbnail={{ height: 160 }}>{(size) => <Chart width={size.width} />}</ChartFrame>);
    expect(container.querySelector('svg')!.getAttribute('data-w')).toBe('223');
    rerender(<ChartFrame>{(size) => <Chart width={size.width} />}</ChartFrame>);
    const scale = container.querySelector<HTMLElement>('.vzf-chart-scale')!;
    expect(container.querySelector('svg')!.getAttribute('data-w')).toBe('103');
    expect(scale.style.transform).toBe('');
    expect(scale.style.width).toBe('');
    expect(scale.hasAttribute('inert')).toBe(false);
    expect(mounts).toBe(1);
  });
});

/**
 * A CHANGE OF LAYOUT never draws at the size from the layout the frame left. Before: leaving the cockpit's
 * Focus for Flow rendered the rail's charts at their stale 103 × 74 for a commit, and each plot chart
 * mounted its refusal there before the new size arrived.
 */
describe('ChartFrame — a change of layout', () => {
  it('measures its new box before it draws again: the chart is never handed the old layout\'s size', () => {
    const rect = mockRect(103, 74);
    const seen: string[] = [];
    const draw = (size: { width: number; height: number }): JSX.Element => {
      seen.push(`${String(size.width)}x${String(size.height)}`);
      return <svg data-w={size.width} />;
    };
    const { container, rerender } = render(<ChartFrame layout="focus|thumb">{draw}</ChartFrame>);
    expect(seen).toEqual(['103x74']);
    // the cell leaves the rail: its box is 400 × 300 in the new layout
    rect.set(400, 300);
    rerender(<ChartFrame layout="flow|cell">{draw}</ChartFrame>);
    expect(seen).toEqual(['103x74', '400x300']);
    expect(container.querySelector('svg')!.getAttribute('data-w')).toBe('400');
  });

  it('a new layout with the same box draws again at once, and an unchanged layout redraws as it always did', () => {
    mockRect(200, 100);
    const seen: string[] = [];
    const draw = (size: { width: number }): JSX.Element => {
      seen.push(String(size.width));
      return <svg />;
    };
    const { rerender } = render(<ChartFrame layout="a">{draw}</ChartFrame>);
    rerender(<ChartFrame layout="b">{draw}</ChartFrame>);
    rerender(<ChartFrame layout="b">{draw}</ChartFrame>);
    expect(seen).toEqual(['200', '200', '200']);
  });
});
