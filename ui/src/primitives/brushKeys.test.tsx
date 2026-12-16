// @vitest-environment jsdom
/**
 * THE KEYBOARD PATH LANDS THE SAME ACT A DRAG LANDS, AND SAYS WHAT THE RECORD HOLDS.
 *
 * Case | Keys | What is said / recorded
 * nothing in force | Tab | ONE button, "Select a range of …"; no slider (a slider at each axis end would sound like a selection)
 * the button | Enter or Space | a preview at the axis's ends, focus on the first thumb, the group says "not applied until Enter"; nothing recorded
 * a preview, then Enter | arrows / Page / Shift+arrow / Home / End | ONE emission, byte for byte a drag's over the same positions (any drag long enough to count as one)
 * a range under 4 units by keys | Enter | lands as a range; a drag over the same positions is a tap and clears
 * a range of no width | Enter | nothing; the preview stays to be widened
 * a range in force past the plot | — / a key on the other end, Enter | the thumb says the record's bound and "beyond the drawn axis"; the untouched bound lands exactly as recorded
 * a range wholly outside the axis | — / a key inwards, Enter | both thumbs say their bounds and that the range lies outside; the moved one comes in at the plot's edge
 * moved away and back | Enter | nothing (the preview equals the range in force)
 * an end pushed past the other | arrows, Home, End | stops at the other end; the limits follow the other thumb
 * Escape, or leaving the brush | after a preview | the range in force (or the button) again
 * the tab order | Tab | every thumb is a tab stop, x "from", x "to" (then y), before the axis labels
 * the words | — | the declared title, the end, the value in the axis's own format at a step's precision, the limits, the instructions by `aria-describedby`
 * no `onEmit` | — | no keyboard path at all; the band of the range in force is still drawn; an `img` root
 * a chart that has the path, on both mounts | — | its root is a group, and no control sits inside an `img`
 * Charts: the scatter (x and y), the line (numbers, dates, a band) and the histogram (bucket edges).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import type { ChartEmission } from 'vizfootprint/selection';
import { selectionForView } from '../contract/selection.js';
import { histogramRenderer, lineRenderer, scatterRenderer, RENDERER_PROTOCOL_VERSION } from '../contract/index.js';
import type { RenderSelection, Renderer } from '../contract/index.js';
import { VizHistogram } from '../charts/VizHistogram.js';
import { VizLine } from '../charts/VizLine.js';
import { VizScatter } from '../charts/VizScatter.js';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { useHorizontalBrush, BrushOverlay } from './brush.js';
import { BIG_STEP, STEPS_ACROSS, valueOnScale, type Said } from './brushKeys.js';
import type { HeldRange } from './rangeInForce.js';
import { linearScale, logScale } from './scales.js';

polyfillPointerEvent();
afterEach(cleanup);

const W = 400;
const H = 300;
const ROWS = [{ id: 'a', x: 10, y: 5 }, { id: 'b', x: 20, y: 8 }, { id: 'c', x: 30, y: 2 }, { id: 'd', x: 40, y: 6 }];
const BINS = [{ x0: 10, x1: 20, count: 1 }, { x0: 20, x1: 30, count: 1 }, { x0: 30, x1: 40, count: 2 }];

const edge = (svg: Element, which: string): SVGElement => svg.querySelector<SVGElement>(`[data-edge="${which}"]`)!;
const at = (thumb: Element, axis: 'x' | 'y'): number => Number(thumb.getAttribute(axis)) + 3;
const said = (thumb: Element): [number, string] => [Number(thumb.getAttribute('aria-valuenow')), thumb.getAttribute('aria-valuetext')!];
const limits = (thumb: Element): [number, number] => [Number(thumb.getAttribute('aria-valuemin')), Number(thumb.getAttribute('aria-valuemax'))];
const press = (target: Element, key: string, times = 1, shiftKey = false): void => {
  for (let n = 0; n < times; n += 1) fireEvent.keyDown(target, { key, shiftKey });
};
const startButton = (svg: Element): SVGElement | null => svg.querySelector<SVGElement>('.vzf-brush-start');
/** Press the one control a brush with nothing in force has. */
const begin = (svg: Element, key = 'Enter'): void => {
  const button = startButton(svg)!;
  button.focus();
  fireEvent.keyDown(button, { key });
};
const group = (svg: Element): Element => svg.querySelector('.vzf-brush-keys')!;
/** The group's markup with its generated id (React's `useId`, which differs from mount to mount) written as ID. */
const markup = (svg: Element): string => {
  const g = group(svg);
  return g.outerHTML.replaceAll(g.querySelector('.vzf-brush-help')!.id, 'ID');
};
const own = (field: string, value: unknown): RenderSelection => selectionForView([{ viewId: 'v', field, kind: 'interval', value } as never], 'v');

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
    // nothing in force: one button, no slider
    expect(svg.querySelectorAll('[role="slider"]')).toHaveLength(0);
    begin(svg);
    const [from, to] = axis === 'x' ? ['x-from', 'x-to'] : ['y-from', 'y-to'];
    expect(document.activeElement).toBe(edge(svg, from));
    press(edge(svg, from), axis === 'x' ? 'ArrowRight' : 'ArrowUp', moves[0]);
    press(edge(svg, to), axis === 'x' ? 'ArrowLeft' : 'ArrowDown', moves[1]);
    // a preview, drawn as a drag's, said as one, and nothing recorded
    expect(byKeys).toHaveLength(0);
    expect(svg.querySelector('.vzf-brush:not([data-brush])')).not.toBeNull();
    expect(group(svg).getAttribute('aria-label')).toMatch(/: a preview, not applied until Enter$/);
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

describe('nothing in force: one control starts a range', () => {
  it('is a button named for the column, described by hidden instructions; Enter or Space starts a preview at the axis’s ends', () => {
    const onEmit = vi.fn();
    const { container } = render(<VizScatter viewId="v" data={ROWS} xField="mass" fieldLabels={[{ field: 'mass', label: 'Mass', unit: 'kg' }]} width={W} height={H} onEmit={onEmit} />);
    const button = startButton(container)!;
    expect(button.getAttribute('role')).toBe('button');
    expect(button.getAttribute('aria-label')).toBe('Select a range of Mass (kg)');
    expect(document.getElementById(button.getAttribute('aria-describedby')!)!.textContent).toContain('nothing is applied until Enter');
    expect(group(container).getAttribute('aria-label')).toBe('range of Mass (kg): none in force');
    expect(container.querySelectorAll('[aria-description]')).toHaveLength(0);
    // another key is the host's
    expect(fireEvent.keyDown(button, { key: 'a' })).toBe(true);
    begin(container, ' ');
    expect(startButton(container)).toBeNull();
    expect(document.activeElement).toBe(edge(container, 'x-from'));
    expect(said(edge(container, 'x-from'))[0]).toBeLessThan(10);
    expect(said(edge(container, 'x-to'))[0]).toBeGreaterThan(40);
    expect(onEmit).not.toHaveBeenCalled();
    // Escape puts the button back, and the focus on it
    press(edge(container, 'x-from'), 'Escape');
    expect(document.activeElement).toBe(startButton(container));
    expect(onEmit).not.toHaveBeenCalled();
  });

  it('a range landed while the host has not yet answered leaves the focus on the brush (the button again)', () => {
    const onEmit = vi.fn();
    const { container } = render(<VizScatter viewId="v" data={ROWS} width={W} height={H} onEmit={onEmit} />);
    begin(container);
    press(edge(container, 'x-from'), 'ArrowRight', 10);
    press(edge(container, 'x-from'), 'Enter');
    expect(onEmit).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(startButton(container));
  });
});

describe('Enter, Enter shapes no range: a preview just started lands nothing until an end moves', () => {
  it.each([
    { name: 'one axis (a scatter on x)', draw: (onEmit: (e: ChartEmission) => void) => <VizScatter viewId="v" data={ROWS} width={W} height={H} onEmit={onEmit} />, kind: 'interval' },
    { name: 'a box (a scatter in box mode)', draw: (onEmit: (e: ChartEmission) => void) => <VizScatter viewId="v" data={ROWS} brushAxis="xy" width={W} height={H} onEmit={onEmit} />, kind: 'cell' },
    { name: 'one axis with stops (a histogram)', draw: (onEmit: (e: ChartEmission) => void) => <VizHistogram viewId="v" data={BINS} field="x" width={W} height={H} onEmit={onEmit} />, kind: 'interval' },
  ])('$name: Enter, Enter lands nothing and keeps the preview; Enter, one arrow, Enter lands one act', ({ draw, kind }) => {
    const onEmit = vi.fn();
    const { container } = render(draw(onEmit));
    begin(container);
    press(edge(container, 'x-from'), 'Enter');
    expect(onEmit).not.toHaveBeenCalled();
    // the preview stays, to be shaped
    expect(group(container).getAttribute('aria-label')).toMatch(/: a preview, not applied until Enter$/);
    expect(document.activeElement).toBe(edge(container, 'x-from'));
    // an end moved and moved back is no shaping either
    press(edge(container, 'x-from'), 'ArrowRight');
    press(edge(container, 'x-from'), 'ArrowLeft');
    press(edge(container, 'x-from'), 'Enter');
    expect(onEmit).not.toHaveBeenCalled();
    press(edge(container, 'x-from'), 'ArrowRight');
    press(edge(container, 'x-from'), 'Enter');
    expect(onEmit).toHaveBeenCalledTimes(1);
    expect(onEmit.mock.calls[0]![0].encoding.kind).toBe(kind);
  });
});

describe('a range by keys is a range, even one narrower than a drag can make', () => {
  it('two steps (over 4 units): the keys and a drag land the same range; one step (under 4): the keys land a range, a drag clears; no width: nothing', () => {
    const land = (steps: number): { keys: ChartEmission[]; drag: ChartEmission[] } => {
      const keys: ChartEmission[] = [];
      const first = render(<VizScatter data={ROWS} width={W} height={H} onEmit={(e) => keys.push(e)} />);
      const svg = first.container.querySelector('svg')!;
      begin(svg);
      press(edge(svg, 'x-to'), 'Home');
      // the "to" end cannot pass "from": a range of no width, which lands nothing and stays to be widened
      press(edge(svg, 'x-to'), 'Enter');
      expect(keys).toHaveLength(0);
      expect(group(svg).getAttribute('aria-label')).toMatch(/a preview/);
      press(edge(svg, 'x-to'), 'ArrowRight', steps);
      const [a, b] = [at(edge(svg, 'x-from'), 'x'), at(edge(svg, 'x-to'), 'x')];
      press(edge(svg, 'x-to'), 'Enter');
      first.unmount();
      const drag: ChartEmission[] = [];
      const second = render(<VizScatter data={ROWS} width={W} height={H} onEmit={(e) => drag.push(e)} />);
      const surface = second.container.querySelector('svg')!;
      fireEvent.pointerDown(surface, { clientX: a, clientY: 100, pointerId: 1 });
      fireEvent.pointerMove(surface, { clientX: b, clientY: 100, pointerId: 1 });
      fireEvent.pointerUp(surface, { clientX: b, clientY: 100, pointerId: 1 });
      second.unmount();
      return { keys, drag };
    };
    const plot = W - 52 - 18;
    expect(plot / STEPS_ACROSS).toBeLessThan(4);
    expect((2 * plot) / STEPS_ACROSS).toBeGreaterThanOrEqual(4);
    const wide = land(2);
    expect(wide.keys).toHaveLength(1);
    expect(wide.drag).toEqual(wide.keys);
    const narrow = land(1);
    expect(narrow.keys).toHaveLength(1);
    expect(narrow.keys[0]!.encoding).toEqual({ kind: 'interval', field: 'x' });
    expect((narrow.keys[0]!.rawValue as number[])[1]).toBeGreaterThan((narrow.keys[0]!.rawValue as number[])[0]!);
    expect(narrow.drag).toEqual([{ rawValue: null, encoding: { kind: 'interval', field: 'x' } }]);
  });
});

describe('the thumbs say the record’s bounds, and an end not moved keeps its bound', () => {
  const scatter = (onEmit: (e: ChartEmission) => void, selection: RenderSelection) => render(<VizScatter viewId="v" data={ROWS} width={W} height={H} onEmit={onEmit} selection={selection} />);

  it('a range that goes on past the plot: the thumb says the true bound; moving the other end lands that bound exactly', () => {
    const onEmit = vi.fn();
    const { container } = scatter(onEmit, own('x', [-50, 25]));
    const low = edge(container, 'x-from');
    expect(said(low)).toEqual([-50, '-50, beyond the drawn axis']);
    expect(said(edge(container, 'x-to'))).toEqual([25, '25']);
    // the limits follow the other thumb: "from" runs from the lower of the axis's end and itself to "to"
    expect(limits(low)).toEqual([-50, 25]);
    const [axisLow, axisHigh] = [limits(low)[0], limits(edge(container, 'x-to'))[1]];
    expect(axisHigh).toBeGreaterThan(40);
    expect(limits(edge(container, 'x-to'))[0]).toBe(-50);
    expect(group(container).getAttribute('aria-label')).toBe('range of x: in force');
    void axisLow;
    press(edge(container, 'x-to'), 'ArrowRight');
    press(edge(container, 'x-to'), 'Enter');
    expect(onEmit).toHaveBeenCalledTimes(1);
    const [lo, hi] = onEmit.mock.calls[0]![0].rawValue as [number, number];
    expect(lo).toBe(-50);
    expect(hi).toBeCloseTo(25.33, 1);
  });

  // CHANGED ON PURPOSE (a brush off the drawn axis moves by keys): an end past the plot used to jump to the plot's
  // edge on its first move inwards and not move at all outwards; it now moves from where it is, by the same step
  // (a hundredth of the drawn axis's span, in data units), either way, and is never cut to the plot
  it('a thumb past the plot moves from where it is, a step in data units either way, and lands as it says', () => {
    const onEmit = vi.fn();
    const { container } = scatter(onEmit, own('x', [-50, 25]));
    // the drawn axis is 8.5 – 41.5 (the data's 10 – 40 with its room), so one step is 0.33
    press(edge(container, 'x-from'), 'ArrowLeft');
    expect(said(edge(container, 'x-from'))).toEqual([-50.3, '-50.3, beyond the drawn axis']);
    expect(group(container).getAttribute('aria-label')).toMatch(/a preview/);
    press(edge(container, 'x-from'), 'ArrowRight', 2);
    expect(said(edge(container, 'x-from'))).toEqual([-49.7, '-49.7, beyond the drawn axis']);
    // its handle stays at the plot's edge, the marker that the range goes on past it
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(52);
    press(edge(container, 'x-from'), 'Enter');
    // never cut to the axis's end (8.5): the value the thumb said, and the end not moved exactly as recorded
    expect(onEmit.mock.calls[0]![0].rawValue).toEqual([-49.7, 25]);
    // the same past the high end, outwards too
    const high = scatter(vi.fn(), own('x', [20, 500]));
    press(edge(high.container, 'x-to'), 'ArrowRight');
    expect(said(edge(high.container, 'x-to'))).toEqual([500.3, '500.3, beyond the drawn axis']);
    // Home brings an end past the plot to its limit on the plot at once
    press(edge(container, 'x-from'), 'Home');
    expect(said(edge(container, 'x-from'))[1]).not.toContain('beyond');
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(52);
  });

  it('an end past the plot that a step would carry past the other end stays where it is', () => {
    const onEmit = vi.fn();
    // wholly past the high end, a hundredth (0.33) apart
    const { container } = scatter(onEmit, own('x', [60, 60.2]));
    press(edge(container, 'x-from'), 'ArrowRight');
    expect(group(container).getAttribute('aria-label')).toBe('range of x: in force');
    press(edge(container, 'x-to'), 'ArrowLeft');
    expect(group(container).getAttribute('aria-label')).toBe('range of x: in force');
    press(edge(container, 'x-to'), 'ArrowRight');
    press(edge(container, 'x-to'), 'Enter');
    expect(onEmit).toHaveBeenCalledWith({ rawValue: [60, 60.5], encoding: { kind: 'interval', field: 'x' } });
  });

  it('a bound that is open is said as no limit', () => {
    const { container } = scatter(vi.fn(), own('x', [null, 25]));
    expect(said(edge(container, 'x-from'))[1]).toBe('no lower limit, beyond the drawn axis');
    cleanup();
    const high = scatter(vi.fn(), own('x', [20, null]));
    expect(said(edge(high.container, 'x-to'))[1]).toBe('no upper limit, beyond the drawn axis');
  });

  it('a range wholly outside the axis: both thumbs say their bounds and that it lies outside; one moved in lands with the other kept', () => {
    const onEmit = vi.fn();
    const data = ['2024-01-01', '2024-02-01', '2024-03-01'].map((date, i) => ({ date, value: i }));
    const { container } = render(<VizLine viewId="v" data={data} width={W} height={H} onEmit={onEmit} selection={own('date', ['2023-01-01', '2023-02-01'])} />);
    // CHANGED ON PURPOSE (a date axis says the moment the sentence says): the kept high day, a date with no time,
    // is one moment, 00:00 UTC; the name and the "to" thumb said the bare day
    expect(container.querySelector('svg')!.getAttribute('aria-label')).toContain('the selected range of date, 2023-01-01 – 2023-02-01 00:00 UTC, lies outside the drawn axis');
    expect(said(edge(container, 'x-from'))[1]).toBe('2023-01-01; the selected range lies outside the drawn axis');
    expect(said(edge(container, 'x-to'))[1]).toBe('2023-02-01 00:00 UTC; the selected range lies outside the drawn axis');
    // "from" cannot come in past "to", which is outside below it
    press(edge(container, 'x-from'), 'ArrowRight');
    expect(group(container).getAttribute('aria-label')).toBe('range of date: in force');
    press(edge(container, 'x-to'), 'ArrowRight');
    expect(said(edge(container, 'x-to'))[1]).toBe('2024-01-01');
    press(edge(container, 'x-to'), 'Enter');
    expect(onEmit).toHaveBeenCalledWith({ rawValue: ['2023-01-01', '2024-01-01'], encoding: { kind: 'interval', field: 'date' } });
    cleanup();
    // and past the high end
    const above = render(<VizLine viewId="v" data={data} width={W} height={H} onEmit={vi.fn()} selection={own('date', ['2025-01-01', '2025-02-01'])} />);
    press(edge(above.container, 'x-from'), 'ArrowLeft');
    expect(said(edge(above.container, 'x-from'))[1]).toBe('2024-03-01');
  });

  it('a preview moved away and back is the range in force: Enter lands nothing', () => {
    const onEmit = vi.fn();
    const { container } = scatter(onEmit, own('x', [20, 30]));
    press(edge(container, 'x-from'), 'ArrowRight');
    expect(group(container).getAttribute('aria-label')).toMatch(/a preview/);
    press(edge(container, 'x-from'), 'ArrowLeft');
    expect(group(container).getAttribute('aria-label')).toBe('range of x: in force');
    expect(fireEvent.keyDown(edge(container, 'x-from'), { key: 'Enter' })).toBe(true);
    expect(onEmit).not.toHaveBeenCalled();
  });

  it('an end never passes the other: End on "from" stops at "to", Home on "to" stops at "from"', () => {
    const { container } = scatter(vi.fn(), own('x', [20, 30]));
    const to = at(edge(container, 'x-to'), 'x');
    press(edge(container, 'x-from'), 'End');
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(to);
    expect(at(edge(container, 'x-from'), 'x')).toBeLessThan(W - 18 - 1);
    press(edge(container, 'x-from'), 'Escape');
    const from = at(edge(container, 'x-from'), 'x');
    press(edge(container, 'x-to'), 'Home');
    expect(at(edge(container, 'x-to'), 'x')).toBeCloseTo(from);
    press(edge(container, 'x-to'), 'ArrowLeft', 3);
    expect(at(edge(container, 'x-to'), 'x')).toBeCloseTo(from);
  });

  it('a y axis: "from" is the bottom, and its lower limit is the axis’s lowest value', () => {
    const { container } = render(<VizScatter viewId="v" data={ROWS} brushAxis="y" width={W} height={H} onEmit={vi.fn()} selection={own('y', [4, 6])} />);
    const bottom = edge(container, 'y-from');
    expect(bottom.getAttribute('aria-orientation')).toBe('vertical');
    expect(at(bottom, 'y')).toBeGreaterThan(at(edge(container, 'y-to'), 'y'));
    expect(limits(bottom)[0]).toBeLessThan(2);
    expect(limits(bottom)[1]).toBe(6);
    expect(limits(edge(container, 'y-to'))[1]).toBeGreaterThan(8);
  });

  it('Escape puts the range in force back; so does leaving the brush; moving between its own thumbs does not', () => {
    const onEmit = vi.fn();
    const { container } = scatter(onEmit, own('x', [20, 30]));
    const held = (): Element | null => container.querySelector('.vzf-brush[data-brush="in-force"]');
    const before = at(edge(container, 'x-from'), 'x');
    const low = edge(container, 'x-from');
    low.focus();
    press(low, 'ArrowLeft', 5);
    expect(held()).toBeNull();
    expect(fireEvent.keyDown(low, { key: 'Escape' })).toBe(false);
    expect(held()).not.toBeNull();
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(before);
    // Escape with nothing previewed is the host's
    expect(fireEvent.keyDown(low, { key: 'Escape' })).toBe(true);
    press(low, 'ArrowLeft', 5);
    fireEvent.blur(low, { relatedTarget: edge(container, 'x-to') });
    expect(held()).toBeNull(); // still previewing: focus stayed inside the brush
    fireEvent.blur(edge(container, 'x-to'), { relatedTarget: document.body });
    expect(held()).not.toBeNull();
    expect(onEmit).not.toHaveBeenCalled();
  });
});

describe('the steps', () => {
  it('a hundredth of the axis on a scatter; Page Up / Page Down and a shifted arrow ten', () => {
    const { container } = render(<VizScatter data={ROWS} width={W} height={H} onEmit={vi.fn()} />);
    begin(container);
    const plot = { left: 52, right: W - 18 };
    const step = (plot.right - plot.left) / STEPS_ACROSS;
    const low = edge(container, 'x-from');
    press(low, 'ArrowRight');
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(plot.left + step);
    press(low, 'PageUp');
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(plot.left + step * (1 + BIG_STEP));
    press(low, 'ArrowRight', 1, true);
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(plot.left + step * (1 + 2 * BIG_STEP));
    press(low, 'PageDown');
    press(low, 'ArrowDown');
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(plot.left + step * BIG_STEP);
    press(low, 'ArrowLeft', 1, true);
    expect(at(edge(container, 'x-from'), 'x')).toBeCloseTo(plot.left);
  });

  it('on a chart with stops, Page Up / Page Down and a shifted arrow move ten stops, and no stop past the last', () => {
    const bins = Array.from({ length: 25 }, (_, i) => ({ x0: i, x1: i + 1, count: 1 }));
    const onEmit = vi.fn();
    const { container } = render(<VizHistogram data={bins} field="x" width={W} height={H} onEmit={onEmit} />);
    begin(container);
    const low = edge(container, 'x-from');
    expect(said(low)[1]).toBe('0');
    press(low, 'PageUp');
    expect(said(edge(container, 'x-from'))[1]).toBe('10');
    press(low, 'ArrowRight', 1, true);
    expect(said(edge(container, 'x-from'))[1]).toBe('20');
    press(low, 'PageDown');
    expect(said(edge(container, 'x-from'))[1]).toBe('10');
    press(low, 'ArrowRight');
    expect(said(edge(container, 'x-from'))[1]).toBe('11');
    const high = edge(container, 'x-to');
    expect(said(high)[1]).toBe('25');
    press(high, 'ArrowRight');
    expect(said(edge(container, 'x-to'))[1]).toBe('25');
    press(high, 'ArrowLeft');
    press(high, 'Enter');
    expect(onEmit).toHaveBeenCalledWith({ rawValue: [11, { exclusive: 24 }], encoding: { kind: 'interval', field: 'x' } });
  });

  it('a histogram bound the record holds between edges is said and kept as recorded', () => {
    const onEmit = vi.fn();
    const { container } = render(<VizHistogram viewId="v" data={BINS} field="x" width={W} height={H} onEmit={onEmit} selection={own('x', [15, 30])} />);
    expect(said(edge(container, 'x-from'))).toEqual([15, '15']);
    press(edge(container, 'x-to'), 'ArrowRight');
    press(edge(container, 'x-to'), 'Enter');
    expect(onEmit).toHaveBeenCalledWith({ rawValue: [15, 40], encoding: { kind: 'interval', field: 'x' } });
  });

  it('a bar pressed, then its kept end moved by key: the end that leaves its value out stays left out', () => {
    const onEmit = vi.fn();
    const { container } = render(<VizHistogram viewId="v" data={BINS} field="x" width={W} height={H} onEmit={onEmit} selection={own('x', [20, { exclusive: 30 }])} />);
    // the thumb on the left-out end says it in its own words
    expect(said(edge(container, 'x-to'))).toEqual([30, 'less than 30']);
    expect(said(edge(container, 'x-from'))).toEqual([20, '20']);
    press(edge(container, 'x-from'), 'ArrowLeft');
    press(edge(container, 'x-from'), 'Enter');
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: [10, { exclusive: 30 }], encoding: { kind: 'interval', field: 'x' } });
  });

  it('a low end that leaves its value out is said as "more than"', () => {
    const { container } = render(<VizHistogram viewId="v" data={BINS} field="x" width={W} height={H} onEmit={vi.fn()} selection={own('x', [{ exclusive: 20 }, 40])} />);
    expect(said(edge(container, 'x-from'))).toEqual([20, 'more than 20']);
    expect(said(edge(container, 'x-to'))).toEqual([40, '40']);
  });

  it('a histogram over dates says its edges as days', () => {
    const bins = [{ x0: '2026-01-01', x1: '2026-01-08', count: 1 }, { x0: '2026-01-08', x1: '2026-01-15', count: 2 }];
    const { container } = render(<VizHistogram viewId="v" data={bins} field="day" width={W} height={H} onEmit={vi.fn()} selection={own('day', ['2026-01-01', '2026-01-08'])} />);
    expect(said(edge(container, 'x-from'))[1]).toBe('2026-01-01');
    // CHANGED ON PURPOSE (a date axis says the moment the sentence says): a kept high day said "2026-01-08" alone
    expect(said(edge(container, 'x-to'))[1]).toBe('2026-01-08 00:00 UTC');
    cleanup();
    // the range a pressed bar lands leaves its high edge out: "before" a day means what it says, and says the day
    const pressed = render(<VizHistogram viewId="v" data={bins} field="day" width={W} height={H} onEmit={vi.fn()} selection={own('day', ['2026-01-01', { exclusive: '2026-01-08' }])} />);
    expect(said(edge(pressed.container, 'x-from'))[1]).toBe('2026-01-01');
    expect(said(edge(pressed.container, 'x-to'))[1]).toBe('before 2026-01-08');
  });

  it('a fine histogram edge is said in full, so two neighbouring edges never read alike', () => {
    const bins = [{ x0: 0.125, x1: 0.13, count: 1 }, { x0: 0.13, x1: 0.135, count: 1 }];
    const { container } = render(<VizHistogram data={bins} field="x" width={W} height={H} onEmit={vi.fn()} />);
    begin(container);
    expect(said(edge(container, 'x-from'))[1]).toBe('0.125');
    expect(said(edge(container, 'x-to'))[1]).toBe('0.135');
  });

  it('a line over dates says the day; a line over a band says the slot; a line with no points says nothing', () => {
    const dated = render(<VizLine data={[{ date: '2026-01-01', value: 1 }, { date: '2026-01-05', value: 2 }]} width={W} height={H} onEmit={vi.fn()} />);
    begin(dated.container);
    expect(edge(dated.container, 'x-to').getAttribute('aria-valuetext')).toBe('2026-01-05');
    cleanup();
    const band = render(<VizLine data={[{ category: 'A', value: 1 }, { category: 'B', value: 2 }]} width={W} height={H} onEmit={vi.fn()} />);
    begin(band.container);
    expect([edge(band.container, 'x-from').getAttribute('aria-valuetext'), edge(band.container, 'x-to').getAttribute('aria-valuetext')]).toEqual(['A', 'B']);
    cleanup();
    const empty = render(<VizLine data={[]} width={W} height={H} onEmit={vi.fn()} />);
    begin(empty.container);
    expect(edge(empty.container, 'x-from').getAttribute('aria-valuetext')).toBe('');
  });

  it('a line over numbers says a bound in force as written', () => {
    const { container } = render(<VizLine viewId="v" data={ROWS.map((r) => ({ at: r.x, value: r.y }))} width={W} height={H} onEmit={vi.fn()} selection={own('date', [20, 30])} />);
    expect(said(edge(container, 'x-from'))).toEqual([20, '20']);
  });
});

describe('the words are the axis’s own, to a step’s precision', () => {
  it('a scatter of millions says its thumbs in the ticks’ unit, and every step reads differently from the last', () => {
    const big = [1e6, 2e6, 3e6, 4e6, 5e6].map((x, i) => ({ id: String(i), x, y: i }));
    const { container } = render(<VizScatter data={big} width={W} height={H} onEmit={vi.fn()} />);
    expect([...container.querySelectorAll('text.vzf-tick')].map((t) => t.textContent)).toContain('2M');
    begin(container);
    const words = [said(edge(container, 'x-from'))[1]];
    for (let n = 0; n < 30; n += 1) {
      press(edge(container, 'x-from'), 'ArrowRight');
      words.push(said(edge(container, 'x-from'))[1]);
    }
    expect(new Set(words).size).toBe(words.length);
    for (const word of words) expect(word).toMatch(/^\d+(\.\d+)?M$/);
  });

  it('valueOnScale: the place of a step’s leading digit on a linear axis, significant digits on a log one, the value itself with no step', () => {
    expect(valueOnScale(linearScale(0, 1, 0, 100))(33.3333)).toEqual({ now: 0.33, text: '0.33' });
    expect(valueOnScale(linearScale(0, 1000, 0, 100))(33.3333)).toEqual({ now: 330, text: '330' });
    expect(valueOnScale(logScale(1, 1000, 0, 100), 'log')(50).text).toBe('31.62');
    expect(valueOnScale(linearScale(5, 5, 0, 100))(0).now).toBe(5);
    expect(valueOnScale(linearScale(0, 1, 0, 100), undefined, (v) => `${v} kg`)(50).text).toBe('0.5 kg');
  });
});

describe('the tab order, the roles and who has a path', () => {
  it('every thumb is a tab stop, in a fixed order, before the axis labels', () => {
    const { container } = render(<VizScatter viewId="v" data={ROWS} width={W} height={H} onEmit={vi.fn()} selection={own('x', [20, 30])} />);
    const order = [...container.querySelectorAll('[tabindex="0"]')];
    const thumbs = order.filter((el) => el.getAttribute('role') === 'slider');
    expect(thumbs.map((t) => t.getAttribute('data-edge'))).toEqual(['x-from', 'x-to']);
    expect(order.indexOf(thumbs[1]!)).toBeLessThan(order.findIndex((el) => el.classList.contains('vzf-axis-group')));
    // a key that is not the brush's is the host's
    expect(fireEvent.keyDown(thumbs[0]!, { key: 'a' })).toBe(true);
    expect(fireEvent.keyDown(thumbs[0]!, { key: ' ' })).toBe(true);
  });

  it('a chart with no onEmit has no keyboard path, still draws the band in force, and stays an image', () => {
    const scatter = render(<VizScatter viewId="v" data={ROWS} width={W} height={H} selection={own('x', [20, 30])} />);
    expect(scatter.container.querySelector('.vzf-brush-keys')).toBeNull();
    expect(scatter.container.querySelector('.vzf-brush[data-brush="in-force"]')).not.toBeNull();
    expect(scatter.container.querySelector('svg')!.getAttribute('role')).toBe('img');
    cleanup();
    const line = render(<VizLine viewId="v" data={ROWS.map((r) => ({ at: r.x, value: r.y }))} width={W} height={H} selection={own('date', [20, 30])} />);
    expect(line.container.querySelector('.vzf-brush-keys')).toBeNull();
    expect(line.container.querySelector('.vzf-brush[data-brush="in-force"]')).not.toBeNull();
    expect(line.container.querySelector('svg')!.getAttribute('role')).toBe('img');
    cleanup();
    const histogram = render(<VizHistogram viewId="v" data={BINS} field="x" width={W} height={H} selection={own('x', [20, 30])} />);
    expect(histogram.container.querySelector('.vzf-brush-keys')).toBeNull();
    expect(histogram.container.querySelector('.vzf-brush[data-brush="in-force"]')).not.toBeNull();
  });

  const MOUNTS: readonly { readonly name: string; readonly renderer: () => Renderer; readonly rows: readonly Record<string, unknown>[]; readonly encodings: Record<string, string> }[] = [
    { name: 'scatter', renderer: () => scatterRenderer(), rows: ROWS, encodings: { x: 'x', y: 'y' } },
    { name: 'line', renderer: () => lineRenderer(), rows: ROWS, encodings: { x: 'x', y: 'y' } },
    { name: 'histogram', renderer: () => histogramRenderer(), rows: BINS, encodings: { x: 'x' } },
  ];
  it.each(MOUNTS)('the $name, through the renderer contract and as a component, is a group, and no control sits inside an image', ({ renderer, rows, encodings }) => {
    const el = document.createElement('div');
    document.body.append(el);
    const live = renderer().mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION, callbacks: { emit() {}, hover() {}, navigate() {}, reencodeRequest() {} } });
    for (const selection of [selectionForView([], 'v'), own('x', [20, 30])]) {
      live.update({ rows, encodings, selection, hover: null, theme: {}, size: { width: W, height: H } });
      expect(el.querySelector('svg')!.getAttribute('role')).toBe('group');
      expect(el.querySelectorAll('.vzf-brush-keys [tabindex="0"]').length).toBeGreaterThan(0);
      expect(el.querySelectorAll('[role="img"] [role="slider"], [role="img"] [role="button"].vzf-brush-start')).toHaveLength(0);
    }
    live.unmount();
    el.remove();
  });
  it.each(CHARTS)('$name as a component is a group, and no control sits inside an image', ({ draw }) => {
    const { container } = render(draw(vi.fn()));
    expect(container.querySelector('svg')!.getAttribute('role')).toBe('group');
    expect(container.querySelectorAll('[role="img"] .vzf-brush-keys')).toHaveLength(0);
  });
});

describe('no pointer target, and ids of its own', () => {
  /** Every control of the keyboard brush, and whether a pointer could hit it. */
  const targets = (root: Element): string[] => [...root.querySelectorAll('.vzf-brush-keys [tabindex]')].map((el) => getComputedStyle(el).pointerEvents);
  it.each(CHARTS)('$name: the start button and every thumb are no pointer target, inline, so a frame’s rule cannot give it back', ({ draw }) => {
    // the rule a frame's upper layer carries (styles.css · THE POINTER LAW OF A STACK)
    const rule = document.createElement('style');
    rule.textContent = '.vzf-frame-layer.vzf-frame-over rect { pointer-events: auto; }';
    document.head.append(rule);
    try {
      const { container } = render(<div className="vzf-frame-layer vzf-frame-over"><svg><rect data-probe="" /></svg>{draw(vi.fn())}</div>);
      // the rule is in force here: a plain shape of the layer takes the pointer
      expect(getComputedStyle(container.querySelector('[data-probe]')!).pointerEvents).toBe('auto');
      expect(targets(container)).toEqual(['none']);
      begin(container);
      const thumbs = targets(container);
      expect(thumbs.length).toBeGreaterThanOrEqual(2);
      expect(thumbs.every((value) => value === 'none')).toBe(true);
    } finally {
      rule.remove();
    }
  });
  it('a scatter’s box: its four thumbs are no pointer target either', () => {
    const { container } = render(<VizScatter data={ROWS} width={W} height={H} brushAxis="xy" onEmit={vi.fn()} />);
    expect(targets(container)).toEqual(['none']);
    begin(container);
    expect(targets(container)).toEqual(['none', 'none', 'none', 'none']);
  });
  it('two charts over the same field, in one document, share no id, and each points at its own instructions', () => {
    const { container } = render(<div>
      <VizScatter viewId="v" data={ROWS} width={W} height={H} onEmit={vi.fn()} />
      <VizScatter viewId="v" data={ROWS} width={W} height={H} onEmit={vi.fn()} selection={own('x', [20, 30])} />
      <VizHistogram viewId="v" field="x" data={BINS} width={W} height={H} onEmit={vi.fn()} />
      <VizHistogram viewId="v" field="x" data={BINS} width={W} height={H} onEmit={vi.fn()} />
    </div>);
    const ids = [...container.querySelectorAll('[id]')].map((el) => el.id);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
    for (const keys of container.querySelectorAll('.vzf-brush-keys')) {
      for (const control of keys.querySelectorAll('[aria-describedby]')) {
        expect(keys.querySelector('.vzf-brush-help')!.id).toBe(control.getAttribute('aria-describedby'));
      }
    }
  });
});

describe('the markup of the keyboard brush (the part the chart markup pins leave out)', () => {
  it('nothing in force, a range in force, and a preview', () => {
    const { container, rerender } = render(<VizScatter viewId="v" data={ROWS} width={W} height={H} onEmit={vi.fn()} />);
    expect(markup(container)).toMatchInlineSnapshot(`"<g class="vzf-brush-keys" role="group" aria-label="range of x: none in force"><text id="ID" class="vzf-brush-help" display="none">Enter or Space starts a preview at the ends of the axis; nothing is applied until Enter.</text><rect class="vzf-brush-start" role="button" tabindex="0" aria-label="Select a range of x" aria-describedby="ID" style="pointer-events: none;" x="52" y="18" width="330" height="238"></rect></g>"`);
    rerender(<VizScatter viewId="v" data={ROWS} width={W} height={H} onEmit={vi.fn()} selection={own('x', [-50, 25])} />);
    expect(markup(container)).toMatchInlineSnapshot(`"<g class="vzf-brush-keys" role="group" aria-label="range of x: in force"><text id="ID" class="vzf-brush-help" display="none">Tab moves between the ends. Arrow keys move an end one step; Page Up and Page Down, or Shift with an arrow, move it ten; Home and End move it to its limits. Moving an end is a preview: Enter applies it, Escape puts back the range in force. Delete clears the range in force.</text><rect class="vzf-brush-edge" role="slider" tabindex="0" aria-label="x, from" aria-orientation="horizontal" aria-valuemin="-50" aria-valuemax="25" aria-valuenow="-50" aria-valuetext="-50, beyond the drawn axis" aria-describedby="ID" data-edge="x-from" style="pointer-events: none;" x="49" y="18" width="6" height="238"></rect><rect class="vzf-brush-edge" role="slider" tabindex="0" aria-label="x, to" aria-orientation="horizontal" aria-valuemin="-50" aria-valuemax="41.5" aria-valuenow="25" aria-valuetext="25" aria-describedby="ID" data-edge="x-to" style="pointer-events: none;" x="214" y="18" width="6" height="238"></rect></g>"`);
    press(edge(container, 'x-to'), 'ArrowRight');
    expect(markup(container)).toMatchInlineSnapshot(`"<g class="vzf-brush-keys" role="group" aria-label="range of x: a preview, not applied until Enter"><text id="ID" class="vzf-brush-help" display="none">Tab moves between the ends. Arrow keys move an end one step; Page Up and Page Down, or Shift with an arrow, move it ten; Home and End move it to its limits. Moving an end is a preview: Enter applies it, Escape puts back the range in force. Delete clears the range in force.</text><rect class="vzf-brush-edge" role="slider" tabindex="0" aria-label="x, from" aria-orientation="horizontal" aria-valuemin="-50" aria-valuemax="25.3" aria-valuenow="-50" aria-valuetext="-50, beyond the drawn axis" aria-describedby="ID" data-edge="x-from" style="pointer-events: none;" x="49" y="18" width="6" height="238"></rect><rect class="vzf-brush-edge" role="slider" tabindex="0" aria-label="x, to" aria-orientation="horizontal" aria-valuemin="-50" aria-valuemax="41.5" aria-valuenow="25.3" aria-valuetext="25.3" aria-describedby="ID" data-edge="x-to" style="pointer-events: none;" x="217.3" y="18" width="6" height="238"></rect></g>"`);
  });
});

describe('the public horizontal brush', () => {
  function Probe({ onEmit, keyed = true, nothing = false, chosen, held, say }: { onEmit: (e: ChartEmission) => void; keyed?: boolean; nothing?: boolean; chosen?: ChartEmission; held?: HeldRange; say?: (bound: unknown) => Said | null }): JSX.Element {
    const { svgRef, brush, handlers, edges } = useHorizontalBrush({
      plotLeft: 0, plotRight: 100, width: 100, field: 'price', snap: (lo, hi) => [lo, hi], onEmit,
      ...(nothing ? { select: () => null } : chosen === undefined ? {} : { select: () => chosen }),
      ...(held === undefined ? {} : { held }),
      ...(keyed ? { keys: { label: 'price', valueAt: (px: number) => ({ now: px, text: String(px) }), crossStart: 0, crossSpan: 50, ...(say === undefined ? {} : { say }) } } : {}),
    });
    return <svg ref={svgRef} {...handlers}><BrushOverlay brush={brush} y={0} height={50} />{edges}</svg>;
  }
  it('without `held`, a range landed by keys stays drawn, as a landed drag does, and its thumbs stand on it', () => {
    const onEmit = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} />);
    expect(document.getElementById(startButton(container)!.getAttribute('aria-describedby')!)!.textContent).toContain('nothing is applied until Enter');
    begin(container);
    press(edge(container, 'x-from'), 'ArrowRight', 20);
    press(edge(container, 'x-from'), 'Enter');
    expect(onEmit).toHaveBeenCalledWith({ rawValue: [20, 100], encoding: { kind: 'interval', field: 'price' } });
    expect(Number(container.querySelector('rect.vzf-brush')!.getAttribute('x'))).toBe(20);
    expect(at(edge(container, 'x-from'), 'x')).toBe(20);
    // a range drawn without a record's bounds keeps the position's value
    press(edge(container, 'x-to'), 'ArrowLeft', 10);
    press(edge(container, 'x-to'), 'Enter');
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: [20, 90], encoding: { kind: 'interval', field: 'price' } });
    // a pointer takes over from a preview
    press(edge(container, 'x-from'), 'ArrowRight', 5);
    expect(Number(container.querySelector('rect.vzf-brush')!.getAttribute('x'))).toBe(25);
    fireEvent.pointerDown(container.querySelector('svg')!, { clientX: 60, pointerId: 1 });
    expect(container.querySelector('rect.vzf-brush')).toBeNull();
  });
  it('a range the chart makes nothing of lands nothing, by keys as by a drag; the preview stays to be moved', () => {
    const onEmit = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} nothing />);
    begin(container);
    press(edge(container, 'x-from'), 'ArrowRight', 20);
    press(edge(container, 'x-from'), 'Enter');
    expect(onEmit).not.toHaveBeenCalled();
    // CHANGED ON PURPOSE: the preview stays (it went away, so a key range that landed nothing vanished with no word)
    expect(Number(container.querySelector('rect.vzf-brush')!.getAttribute('x'))).toBe(20);
    expect(group(container).getAttribute('aria-label')).toMatch(/a preview/);
  });
  it('a host that says no bound (no `say`, or `say` answering null) has its thumbs say their positions', () => {
    const held: HeldRange = { start: 20, span: 50, bounds: [20.004, 70.004] };
    const { container } = render(<Probe onEmit={vi.fn()} held={held} />);
    expect(said(edge(container, 'x-from'))).toEqual([20, '20']);
    cleanup();
    const asked = vi.fn((): Said | null => null);
    const again = render(<Probe onEmit={vi.fn()} held={held} say={asked} />);
    expect(said(edge(again.container, 'x-to'))).toEqual([70, '70']);
    expect(asked).toHaveBeenCalledWith(70.004);
  });
  it('Delete clears: without `held` the range drawn goes, as a tap takes it; with nothing in force, or no clear, the key is the host’s', () => {
    const onEmit = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} />);
    begin(container);
    press(edge(container, 'x-from'), 'ArrowRight', 20);
    // a preview of nothing in force has nothing to clear
    press(edge(container, 'x-from'), 'Delete');
    expect(onEmit).not.toHaveBeenCalled();
    press(edge(container, 'x-from'), 'Enter');
    onEmit.mockClear();
    press(edge(container, 'x-to'), 'Backspace');
    expect(onEmit).toHaveBeenCalledWith({ rawValue: null, encoding: { kind: 'interval', field: 'price' } });
    expect(container.querySelector('rect.vzf-brush')).toBeNull();
    expect(startButton(container)).not.toBeNull();
    cleanup();
    // a chart that makes its own act (`select`) gives no clear: Delete does nothing
    const quiet = vi.fn();
    const again = render(<Probe onEmit={quiet} nothing held={{ start: 20, span: 50, bounds: [20, 70] }} />);
    press(edge(again.container, 'x-from'), 'Delete');
    expect(quiet).not.toHaveBeenCalled();
    expect(group(again.container).getAttribute('aria-label')).not.toMatch(/Delete/);
  });
  it('keys that act while a drag is under way: a drag taken away puts back the range they left, never the one before', () => {
    // | the keys, mid-drag | in force after them | a drag that is cancelled then draws |
    const cases: readonly [string, (container: HTMLElement) => void, unknown, readonly [number, number] | null][] = [
      ['Delete clears', (c) => { press(edge(c, 'x-to'), 'Delete'); }, null, null],
      ['Enter lands another range', (c) => { press(edge(c, 'x-to'), 'ArrowLeft', 10); press(edge(c, 'x-to'), 'Enter'); }, [50, 80], [50, 30]],
    ];
    for (const [, keys, landed, drawn] of cases) {
      const onEmit = vi.fn();
      const { container, unmount } = render(<Probe onEmit={onEmit} />);
      const svg = container.querySelector('svg')!;
      const band = (): readonly [number, number] | null => {
        const rect = container.querySelector('rect.vzf-brush');
        return rect === null ? null : [Number(rect.getAttribute('x')), Number(rect.getAttribute('width'))];
      };
      // a range in force, drawn by the brush itself
      fireEvent.pointerDown(svg, { clientX: 20, pointerId: 1 });
      fireEvent.pointerUp(svg, { clientX: 80, pointerId: 1 });
      expect(band()).toEqual([20, 60]);
      // a second drag is under way, and the keys act before it ends (the thumbs stand on what is drawn)
      fireEvent.pointerDown(svg, { clientX: 50, pointerId: 1 });
      fireEvent.pointerMove(svg, { clientX: 90, pointerId: 1 });
      onEmit.mockClear();
      keys(container);
      expect(onEmit.mock.calls.map(([e]) => (e as ChartEmission).rawValue)).toEqual([landed]);
      fireEvent.pointerMove(svg, { clientX: 95, pointerId: 1 });
      expect(band()).toEqual([50, 45]);
      fireEvent.pointerCancel(svg, { clientX: 95, pointerId: 1 });
      expect(band()).toEqual(drawn);
      expect(onEmit).toHaveBeenCalledTimes(1);
      unmount();
    }
  });
  it('a host’s range with no `ends`: an end past the plot is known by its side; a key inwards brings it to the edge, outwards it stays', () => {
    const cases: readonly [string, HeldRange, 'x-from' | 'x-to', string, number][] = [
      ['goes on past the low end', { start: 0, span: 40, continues: 'low', bounds: [-30, 40] }, 'x-from', 'ArrowLeft', 0],
      ['goes on past both ends', { start: 0, span: 100, continues: 'both', bounds: [-30, 130] }, 'x-to', 'ArrowRight', 100],
      ['lies wholly past the low end', { start: 0, span: 0, continues: 'low', outside: true, bounds: [-30, -10] }, 'x-to', 'ArrowLeft', 0],
      ['lies wholly past the high end', { start: 100, span: 0, continues: 'high', outside: true, bounds: [130, 150] }, 'x-from', 'ArrowRight', 100],
    ];
    for (const [, held, which, outwards, edgeAt] of cases) {
      const onEmit = vi.fn();
      const { container, unmount } = render(<Probe onEmit={onEmit} held={held} />);
      const thumb = edge(container, which);
      // outwards: no place to go, so no preview
      press(thumb, outwards);
      expect(group(container).getAttribute('aria-label')).not.toMatch(/a preview/);
      press(thumb, outwards === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft');
      expect(said(thumb)[0]).toBe(edgeAt);
      unmount();
    }
  });
  it('an act of the chart’s own that holds no range lands as it is: no bound to keep', () => {
    const onEmit = vi.fn();
    const chosen = { rawValue: 'all of it', encoding: { kind: 'interval', field: 'price' } } as unknown as ChartEmission;
    const { container } = render(<Probe onEmit={onEmit} chosen={chosen} held={{ start: 20, span: 50, bounds: [20, 70] }} />);
    press(edge(container, 'x-from'), 'ArrowRight');
    press(edge(container, 'x-from'), 'Enter');
    expect(onEmit).toHaveBeenCalledWith(chosen);
  });
  it('an open end (`ends` null) has no place: a key outwards leaves it open, inwards brings it to the edge', () => {
    const onEmit = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} held={{ start: 0, span: 70, continues: 'low', bounds: [null, 70], ends: [null, 70] }} />);
    const from = edge(container, 'x-from');
    press(from, 'ArrowLeft');
    expect(group(container).getAttribute('aria-label')).not.toMatch(/a preview/);
    press(from, 'ArrowRight');
    expect(said(from)[0]).toBe(0);
    press(from, 'Enter');
    expect(onEmit).toHaveBeenCalledWith({ rawValue: [0, 70], encoding: { kind: 'interval', field: 'price' } });
  });
  it('without `keys`, no path', () => {
    const { container } = render(<Probe onEmit={vi.fn()} keyed={false} />);
    expect(container.querySelector('.vzf-brush-keys')).toBeNull();
  });
});
