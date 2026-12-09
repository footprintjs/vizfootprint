// @vitest-environment jsdom
/**
 * THE KEYBOARD PATH LANDS THE SAME ACT A DRAG LANDS.
 *
 * Case | Keys | What is recorded
 * an edge moved, then Enter | arrows / Page / Shift+arrow / Home / End | ONE emission, byte for byte the drag's over the same positions
 * an edge moved, no Enter | any number of key presses | nothing (a preview, drawn as a drag's)
 * Escape, or leaving the brush | after a preview | nothing; the range in force is drawn again
 * Enter with nothing previewed, Escape with nothing previewed | — | nothing, and the key is left to the host
 * a range of no length | Enter | nothing
 * an edge pushed past the other end | arrows | stops at the other end
 * the tab order | Tab / Space / Shift+Space | one tab stop; Space walks the edges; leaving puts the stop back on the first
 * the words | — | the declared axis title, which end, the value, the limits
 * Charts: the scatter (x and y), the line (numbers, dates, a band) and the histogram (bucket edges).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import type { ChartEmission } from 'vizfootprint/selection';
import { selectionForView } from '../contract/selection.js';
import { VizHistogram } from '../charts/VizHistogram.js';
import { VizLine } from '../charts/VizLine.js';
import { VizScatter } from '../charts/VizScatter.js';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { useHorizontalBrush, BrushOverlay } from './brush.js';
import { BIG_STEP, STEPS_ACROSS } from './brushKeys.js';

polyfillPointerEvent();
afterEach(cleanup);

const W = 400;
const H = 300;
const ROWS = [{ id: 'a', x: 10, y: 5 }, { id: 'b', x: 20, y: 8 }, { id: 'c', x: 30, y: 2 }, { id: 'd', x: 40, y: 6 }];
const BINS = [{ x0: 10, x1: 20, count: 1 }, { x0: 20, x1: 30, count: 1 }, { x0: 30, x1: 40, count: 2 }];

const edge = (svg: Element, which: string): SVGElement => svg.querySelector<SVGElement>(`[data-edge="${which}"]`)!;
const at = (thumb: Element, axis: 'x' | 'y'): number => Number(thumb.getAttribute(axis)) + 3;
const press = (target: Element, key: string, times = 1, shiftKey = false): void => {
  for (let n = 0; n < times; n += 1) fireEvent.keyDown(target, { key, shiftKey });
};

interface Brushing {
  readonly name: string;
  readonly axis: 'x' | 'y';
  /** How many steps each end moves in: one stop where the chart steps by its own stops, many hundredths elsewhere. */
  readonly moves: readonly [number, number];
  readonly draw: (onEmit: (e: ChartEmission) => void) => JSX.Element;
}
const CHARTS: readonly Brushing[] = [
  { name: 'a scatter on x', moves: [12, 23], axis: 'x', draw: (onEmit) => <VizScatter data={ROWS} width={W} height={H} onEmit={onEmit} /> },
  { name: 'a scatter on y', moves: [12, 23], axis: 'y', draw: (onEmit) => <VizScatter data={ROWS} brushAxis="y" width={W} height={H} onEmit={onEmit} /> },
  { name: 'a line over numbers', moves: [12, 23], axis: 'x', draw: (onEmit) => <VizLine data={ROWS.map((r) => ({ at: r.x, value: r.y }))} width={W} height={H} onEmit={onEmit} /> },
  { name: 'a line over dates', moves: [1, 1], axis: 'x', draw: (onEmit) => <VizLine data={['2026-01-01', '2026-01-05', '2026-01-09', '2026-01-20'].map((date, i) => ({ date, value: i }))} width={W} height={H} onEmit={onEmit} /> },
  { name: 'a line over a band', moves: [1, 1], axis: 'x', draw: (onEmit) => <VizLine data={['A', 'B', 'C', 'D'].map((category, i) => ({ category, value: i }))} width={W} height={H} onEmit={onEmit} /> },
  { name: 'a histogram', moves: [1, 1], axis: 'x', draw: (onEmit) => <VizHistogram data={BINS} field="x" width={W} height={H} onEmit={onEmit} /> },
];

describe.each(CHARTS)('$name: keys land the drag’s act', ({ axis, moves, draw }) => {
  it('one Enter lands ONE emission, equal to a drag over the same positions; the moves before it record nothing', () => {
    const byKeys: ChartEmission[] = [];
    const { container, unmount } = render(draw((e) => byKeys.push(e)));
    const svg = container.querySelector('svg')!;
    const [from, to] = axis === 'x' ? ['x-from', 'x-to'] : ['y-from', 'y-to'];
    const low = edge(svg, from);
    low.focus();
    press(low, axis === 'x' ? 'ArrowRight' : 'ArrowUp', moves[0]);
    press(low, ' ');
    expect(document.activeElement).toBe(edge(svg, to));
    press(edge(svg, to), axis === 'x' ? 'ArrowLeft' : 'ArrowDown', moves[1]);
    // a preview, drawn as a drag's, and nothing recorded
    expect(byKeys).toHaveLength(0);
    expect(svg.querySelector('.vzf-brush:not([data-brush])')).not.toBeNull();
    const [a, b] = [at(edge(svg, from), axis), at(edge(svg, to), axis)];
    press(edge(svg, to), 'Enter');
    expect(byKeys).toHaveLength(1);
    unmount();

    const byDrag: ChartEmission[] = [];
    const again = render(draw((e) => byDrag.push(e)));
    const surface = again.container.querySelector('svg')!;
    const point = (p: number) => (axis === 'x' ? { clientX: p, clientY: 100, pointerId: 1 } : { clientX: 100, clientY: p, pointerId: 1 });
    fireEvent.pointerDown(surface, point(a));
    fireEvent.pointerMove(surface, point(b));
    fireEvent.pointerUp(surface, point(b));
    expect(byDrag).toEqual(byKeys);
  });
});

describe('what a key does', () => {
  const scatter = (onEmit = vi.fn(), more: Record<string, unknown> = {}) => render(<VizScatter data={ROWS} width={W} height={H} onEmit={onEmit} {...more} />);
  const plot = { left: 52, right: W - 18 };
  const step = (plot.right - plot.left) / STEPS_ACROSS;

  it('arrows move one hundredth of the axis; Page Up / Page Down and a shifted arrow move ten; Home and End go to the ends', () => {
    const { container } = scatter();
    const low = edge(container, 'x-from');
    expect(at(low, 'x')).toBeCloseTo(plot.left);
    press(low, 'ArrowRight');
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(plot.left + step);
    press(low, 'PageUp');
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(plot.left + step * (1 + BIG_STEP));
    press(low, 'ArrowRight', 1, true);
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(plot.left + step * (1 + 2 * BIG_STEP));
    press(low, 'PageDown');
    press(low, 'ArrowDown');
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(plot.left + step * BIG_STEP);
    press(low, 'End');
    // an edge never passes the other end of its range: the "to" edge stands at the axis's end
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(plot.right);
    press(low, 'Home');
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(plot.left);
    const high = edge(container, 'x-to');
    press(high, 'Home');
    expect(at(edge(container, 'x-to'), 'x')).toBeCloseTo(plot.left);
    press(high, 'ArrowLeft');
    expect(at(edge(container, 'x-to'), 'x')).toBeCloseTo(plot.left);
  });

  it('Escape puts the range in force back; so does leaving the brush; moving between its own edges does not', () => {
    const own = selectionForView([{ viewId: 'scatter', field: 'x', kind: 'interval', value: [20, 30] } as never], 'scatter');
    const onEmit = vi.fn();
    const { container } = scatter(onEmit, { selection: own });
    const held = (): Element | null => container.querySelector('.vzf-brush[data-brush="in-force"]');
    const before = at(edge(container, 'x-from'), 'x');
    expect(held()).not.toBeNull();
    const low = edge(container, 'x-from');
    low.focus();
    press(low, 'ArrowLeft', 5);
    expect(held()).toBeNull();
    press(low, 'Escape');
    expect(held()).not.toBeNull();
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(before);
    press(low, 'ArrowLeft', 5);
    press(low, ' ');
    expect(held()).toBeNull(); // still previewing: focus stayed inside the brush
    fireEvent.blur(edge(container, 'x-to'), { relatedTarget: null });
    expect(held()).not.toBeNull();
    expect(onEmit).not.toHaveBeenCalled();
  });

  it('Enter or Escape with nothing previewed records nothing and leaves the key to the host; a range of no length lands nothing', () => {
    const onEmit = vi.fn();
    const { container } = scatter(onEmit);
    const low = edge(container, 'x-from');
    expect(fireEvent.keyDown(low, { key: 'Enter' })).toBe(true);
    expect(fireEvent.keyDown(low, { key: 'Escape' })).toBe(true);
    expect(fireEvent.keyDown(low, { key: 'a' })).toBe(true);
    press(low, 'End');
    press(low, 'Enter');
    expect(onEmit).not.toHaveBeenCalled();
  });

  it('one tab stop: one edge is in the tab order, Space walks the edges both ways, and leaving puts the stop back on the first', () => {
    const { container } = scatter();
    const stops = (): Element[] => [...container.querySelectorAll('[role="slider"][tabindex="0"]')];
    expect(stops()).toEqual([edge(container, 'x-from')]);
    edge(container, 'x-from').focus();
    press(edge(container, 'x-from'), ' ');
    expect(stops()).toEqual([edge(container, 'x-to')]);
    press(edge(container, 'x-to'), ' ', 1, true);
    expect(document.activeElement).toBe(edge(container, 'x-from'));
    press(edge(container, 'x-from'), ' ', 1, true);
    expect(document.activeElement).toBe(edge(container, 'x-to'));
    fireEvent.blur(edge(container, 'x-to'), { relatedTarget: document.body });
    expect(stops()).toEqual([edge(container, 'x-from')]);
    // the brush comes after the marks and before the axis labels in the chart's tab order
    const order = [...container.querySelectorAll('[tabindex="0"]')];
    expect(order.indexOf(edge(container, 'x-from'))).toBeLessThan(order.findIndex((el) => el.classList.contains('vzf-axis-group')));
  });

  it('says the declared axis title, which end, its value and the axis’s limits', () => {
    const { container } = render(<VizScatter data={ROWS} xField="mass" fieldLabels={[{ field: 'mass', label: 'Mass', unit: 'kg' }]} width={W} height={H} />);
    const low = edge(container, 'x-from');
    const high = edge(container, 'x-to');
    expect([low.getAttribute('aria-label'), high.getAttribute('aria-label')]).toEqual(['Mass (kg), from', 'Mass (kg), to']);
    expect(low.getAttribute('aria-orientation')).toBe('horizontal');
    expect(Number(low.getAttribute('aria-valuemin'))).toBeCloseTo(Number(low.getAttribute('aria-valuenow')));
    expect(Number(high.getAttribute('aria-valuemax'))).toBeCloseTo(Number(high.getAttribute('aria-valuenow')));
    expect(Number(low.getAttribute('aria-valuemin'))).toBeLessThan(10);
    expect(low.getAttribute('aria-valuetext')).toBe(String(Number(low.getAttribute('aria-valuetext'))));
    expect(low.getAttribute('aria-description')).toContain('Enter selects the range');
    cleanup();
    const vertical = render(<VizScatter data={ROWS} brushAxis="y" width={W} height={H} />);
    const bottom = edge(vertical.container, 'y-from');
    expect(bottom.getAttribute('aria-orientation')).toBe('vertical');
    // the "from" end of a y axis is its bottom edge
    expect(at(bottom, 'y')).toBeGreaterThan(at(edge(vertical.container, 'y-to'), 'y'));
  });

  it('a histogram steps one bucket edge, and lands the buckets between its edges', () => {
    const onEmit = vi.fn();
    const { container } = render(<VizHistogram data={BINS} field="x" width={W} height={H} onEmit={onEmit} />);
    const low = edge(container, 'x-from');
    const hit = (x0: number) => Number(container.querySelector(`rect.vzf-hist-hit[data-bucket="${x0}"]`)!.getAttribute('x'));
    press(low, 'ArrowRight');
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(hit(20));
    expect(edge(container, 'x-from').getAttribute('aria-valuetext')).toBe('20');
    press(edge(container, 'x-to'), 'ArrowLeft');
    press(edge(container, 'x-to'), 'Enter');
    expect(onEmit).toHaveBeenCalledTimes(1);
    expect(onEmit).toHaveBeenCalledWith({ rawValue: [20, 30], encoding: { kind: 'interval', field: 'x' } });
    // no edge past the last: the key does nothing
    press(edge(container, 'x-to'), 'End');
    const last = at(edge(container, 'x-to'), 'x');
    expect(last).toBeCloseTo(hit(30) + Number(container.querySelector('rect.vzf-hist-hit[data-bucket="30"]')!.getAttribute('width')));
    press(edge(container, 'x-to'), 'ArrowRight');
    expect(at(edge(container, 'x-to'), 'x')).toBeCloseTo(last);
  });

  it('a line over dates says the day; a line over a band says the slot', () => {
    const dated = render(<VizLine data={[{ date: '2026-01-01', value: 1 }, { date: '2026-01-05', value: 2 }]} width={W} height={H} />);
    expect(edge(dated.container, 'x-to').getAttribute('aria-valuetext')).toBe('2026-01-05');
    cleanup();
    const band = render(<VizLine data={[{ category: 'A', value: 1 }, { category: 'B', value: 2 }]} width={W} height={H} />);
    expect([edge(band.container, 'x-from').getAttribute('aria-valuetext'), edge(band.container, 'x-to').getAttribute('aria-valuetext')]).toEqual(['A', 'B']);
    cleanup();
    const empty = render(<VizLine data={[]} width={W} height={H} />);
    expect(edge(empty.container, 'x-from').getAttribute('aria-valuetext')).toBe('');
  });
});

describe('the public horizontal brush', () => {
  function Probe({ onEmit, keyed = true, nothing = false }: { onEmit: (e: ChartEmission) => void; keyed?: boolean; nothing?: boolean }): JSX.Element {
    const { svgRef, brush, handlers, edges } = useHorizontalBrush({
      plotLeft: 0, plotRight: 100, width: 100, field: 'price', snap: (lo, hi) => [lo, hi], onEmit,
      ...(nothing ? { select: () => null } : {}),
      ...(keyed ? { keys: { label: 'price', valueAt: (px: number) => ({ now: px, text: String(px) }), crossStart: 0, crossSpan: 50 } } : {}),
    });
    return <svg ref={svgRef} {...handlers}><BrushOverlay brush={brush} y={0} height={50} />{edges}</svg>;
  }
  it('without `held`, a range landed by keys stays drawn, as a landed drag does', () => {
    const onEmit = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} />);
    press(edge(container, 'x-from'), 'ArrowRight', 20);
    press(edge(container, 'x-from'), 'Enter');
    expect(onEmit).toHaveBeenCalledWith({ rawValue: [20, 100], encoding: { kind: 'interval', field: 'price' } });
    expect(Number(container.querySelector('rect.vzf-brush')!.getAttribute('x'))).toBe(20);
    // the edges stand on the range drawn
    expect(at(edge(container, 'x-from'), 'x')).toBe(20);
    // a pointer takes over from a preview
    press(edge(container, 'x-from'), 'ArrowRight', 5);
    expect(Number(container.querySelector('rect.vzf-brush')!.getAttribute('x'))).toBe(25);
    fireEvent.pointerDown(container.querySelector('svg')!, { clientX: 60, pointerId: 1 });
    expect(container.querySelector('rect.vzf-brush')).toBeNull();
  });
  it('a range the chart makes nothing of lands nothing, by keys as by a drag', () => {
    const onEmit = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} nothing />);
    press(edge(container, 'x-from'), 'ArrowRight', 20);
    press(edge(container, 'x-from'), 'Enter');
    expect(onEmit).not.toHaveBeenCalled();
    expect(container.querySelector('rect.vzf-brush')).toBeNull();
  });
  it('without `keys`, no edges', () => {
    const { container } = render(<Probe onEmit={vi.fn()} keyed={false} />);
    expect(container.querySelector('.vzf-brush-keys')).toBeNull();
  });
});
