// @vitest-environment jsdom
/**
 * A BRUSH IN FORCE OFF THE DRAWN AXIS IS REACHABLE AND MOVABLE BY KEYBOARD (`../primitives/brushKeys.tsx`).
 *
 * Case | Keys | What is drawn, said and landed
 * partly past the plot | Tab | both thumbs are tab stops; the band is cut at the plot with a dashed end
 * wholly past one end | Tab | both thumbs are tab stops at that end; the marker there says the range goes on past it
 * an end past the plot | arrows, either way | moves a step in data units from where it is (a hundredth of the drawn axis), says "beyond the drawn axis"
 * …on a chart with stops | arrows | the next stop that way: inwards the first one on the plot, outwards none, so it stays
 * a moved end still past the plot | Enter | lands the value its thumb said, never the axis's end; the end not moved exactly as recorded
 * any range in force | Delete / Backspace | the cleared act a tap lands
 * a window (scatter) | — | a range past the window is past the drawn axis, the same rules
 * a box with a side past the plot (scatter) | Tab, arrows, Enter | four thumbs; that side's marker; a key lands the cell with the other side exact
 * an end landed past the plot | Enter | in the record's own type: a date as the data writes it, never an epoch (generated over six axes)
 * a range that covers no bucket (histogram) | Enter | nothing lands; the preview stays; the live region says why
 * Charts: the scatter (x, y, box), the line (numbers, dates) and the histogram.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import type { ChartEmission } from 'vizfootprint/selection';
import { selectionForView } from '../contract/selection.js';
import type { RenderSelection } from '../contract/types.js';
import { VizScatter } from './VizScatter.js';
import { VizLine } from './VizLine.js';
import { VizHistogram } from './VizHistogram.js';

afterEach(cleanup);

const W = 400;
const H = 300;
const ROWS = [{ id: 'a', x: 10, y: 5 }, { id: 'b', x: 20, y: 8 }, { id: 'c', x: 30, y: 2 }, { id: 'd', x: 40, y: 6 }];
const BINS = [{ x0: 10, x1: 20, count: 1 }, { x0: 20, x1: 30, count: 1 }, { x0: 30, x1: 40, count: 2 }];
const DATES = ['2024-01-01', '2024-02-01', '2024-03-01'].map((date, i) => ({ date, value: i }));

const own = (field: string, value: unknown): RenderSelection => selectionForView([{ viewId: 'v', field, kind: 'interval', value } as never], 'v');
const cell = (fields: readonly [string, string], value: unknown): RenderSelection => selectionForView([{ viewId: 'v', field: fields.join(' × '), fields, kind: 'cell', value } as never], 'v');
const thumb = (root: Element, which: string): SVGElement => root.querySelector<SVGElement>(`[data-edge="${which}"]`)!;
const said = (el: Element): [number, string] => [Number(el.getAttribute('aria-valuenow')), el.getAttribute('aria-valuetext')!];
const press = (el: Element, key: string, times = 1): void => {
  for (let n = 0; n < times; n += 1) fireEvent.keyDown(el, { key });
};
const keysName = (root: Element): string => root.querySelector('.vzf-brush-keys')!.getAttribute('aria-label')!;

interface Chart {
  readonly name: string;
  readonly field: string;
  /** A range wholly past the drawn axis's high end, and one partly past its low end. */
  readonly high: readonly [unknown, unknown];
  readonly part: readonly [unknown, unknown];
  readonly draw: (selection: RenderSelection, onEmit: (e: ChartEmission) => void) => JSX.Element;
}
const CHARTS: readonly Chart[] = [
  { name: 'a scatter', field: 'x', high: [60, 70], part: [-50, 25], draw: (selection, onEmit) => <VizScatter viewId="v" data={ROWS} width={W} height={H} selection={selection} onEmit={onEmit} /> },
  { name: 'a line over numbers', field: 'date', high: [60, 70], part: [-50, 25], draw: (selection, onEmit) => <VizLine viewId="v" data={ROWS.map((r) => ({ at: r.x, value: r.y }))} width={W} height={H} selection={selection} onEmit={onEmit} /> },
  { name: 'a line over dates', field: 'date', high: ['2025-01-01', '2025-02-01'], part: ['2023-06-01', '2024-02-01'], draw: (selection, onEmit) => <VizLine viewId="v" data={DATES} width={W} height={H} selection={selection} onEmit={onEmit} /> },
  { name: 'a histogram', field: 'x', high: [50, 60], part: [0, 25], draw: (selection, onEmit) => <VizHistogram viewId="v" data={BINS} field="x" width={W} height={H} selection={selection} onEmit={onEmit} /> },
];

describe.each(CHARTS)('$name: a range off the drawn axis', ({ field, high, part, draw }) => {
  it('wholly past one end: both thumbs are tab stops and take focus; the marker at that end says it goes on past it', () => {
    const { container } = render(draw(own(field, high), vi.fn()));
    for (const which of ['x-from', 'x-to']) {
      const el = thumb(container, which);
      expect(el.getAttribute('tabindex')).toBe('0');
      el.focus();
      expect(document.activeElement).toBe(el);
      expect(said(el)[1]).toContain('the selected range lies outside the drawn axis');
    }
    const marker = container.querySelector('.vzf-brush-beyond')!;
    expect(marker.getAttribute('data-continues')).toBe('high');
    expect(marker.querySelector('title')!.textContent).toBe('the selected range continues past this end of the drawn axis');
    // the chart's name says it too
    expect(container.querySelector('svg')!.getAttribute('aria-label')).toContain('lies outside the drawn axis');
  });

  it('partly past one end: the band is cut there with a dashed end, and the thumb on it says its bound', () => {
    const { container } = render(draw(own(field, part), vi.fn()));
    expect(container.querySelector('.vzf-brush-cut')).not.toBeNull();
    expect(said(thumb(container, 'x-from'))[1]).toContain('beyond the drawn axis');
    expect(thumb(container, 'x-from').getAttribute('tabindex')).toBe('0');
  });

  it('the far end moves inwards and lands with the near end exactly as recorded; nothing is cut to the axis', () => {
    const onEmit = vi.fn();
    const { container } = render(draw(own(field, high), onEmit));
    const from = thumb(container, 'x-from');
    // inwards, twice: a step (or a stop) at a time
    press(from, 'ArrowLeft', 2);
    expect(keysName(container)).toMatch(/a preview/);
    press(from, 'Enter');
    expect(onEmit).toHaveBeenCalledTimes(1);
    const [lo, hi] = onEmit.mock.calls[0]![0].rawValue as [unknown, unknown];
    expect(hi).toEqual(high[1]);
    expect(lo).not.toEqual(high[0]);
  });

  it('Delete clears the range in force with the act a tap lands; so does Backspace', () => {
    for (const key of ['Delete', 'Backspace']) {
      const onEmit = vi.fn();
      const { container, unmount } = render(draw(own(field, high), onEmit));
      press(thumb(container, 'x-to'), key);
      expect(onEmit).toHaveBeenCalledWith({ rawValue: null, encoding: { kind: 'interval', field } });
      unmount();
    }
  });
});

describe('an end past the plot on an axis with no stops moves in data units, either way', () => {
  // the drawn axis is 8.5 – 41.5 (the data's 10 – 40 with its room): one step is 0.33
  it.each([
    ['a scatter on x', (s: RenderSelection, e: (x: ChartEmission) => void) => <VizScatter viewId="v" data={ROWS} width={W} height={H} selection={s} onEmit={e} />, 'x', 'x'],
    ['a scatter on y', (s: RenderSelection, e: (x: ChartEmission) => void) => <VizScatter viewId="v" data={ROWS} brushAxis="y" width={W} height={H} selection={s} onEmit={e} />, 'y', 'y'],
  ] as const)('%s', (_name, draw, field, axis) => {
    const onEmit = vi.fn();
    const { container } = render(draw(own(field, [60, 70]), onEmit));
    const to = thumb(container, `${axis}-to`);
    press(to, axis === 'x' ? 'ArrowRight' : 'ArrowUp');
    const out = said(to);
    expect(out[1]).toContain('beyond the drawn axis');
    expect(out[0]).toBeGreaterThan(70);
    press(to, axis === 'x' ? 'ArrowLeft' : 'ArrowDown', 3);
    const [now, text] = said(to);
    expect(now).toBeLessThan(70);
    expect(text).toBe(`${String(now)}, beyond the drawn axis`);
    press(to, 'Enter');
    expect(onEmit).toHaveBeenCalledWith({ rawValue: [60, now], encoding: { kind: 'interval', field } });
  });
});

describe('the recorded range is never cut to the axis (200 generated ranges on a scatter)', () => {
  it('one end moved by n steps lands at the value its thumb says; the other exactly as recorded', () => {
    let seed = 11;
    const next = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let run = 0; run < 200; run++) {
      // an axis 8.5 – 41.5; a range with at least one end past it, on either side
      const a = Math.round((next() * 200 - 80) * 10) / 10;
      const b = Math.round((a + 1 + next() * 100) * 10) / 10;
      if (a >= 8.5 && b <= 41.5) continue;
      const onEmit = vi.fn();
      const { container, unmount } = render(<VizScatter viewId="v" data={ROWS} width={W} height={H} selection={own('x', [a, b])} onEmit={onEmit} />);
      const k = next() < 0.5 ? 0 : 1;
      const moved = thumb(container, k === 0 ? 'x-from' : 'x-to');
      const steps = 1 + Math.floor(next() * 3);
      // the far end moves inwards, the near end outwards: neither can pass the other
      press(moved, k === 0 ? 'ArrowLeft' : 'ArrowRight', steps);
      const [value] = said(moved);
      press(moved, 'Enter');
      expect(onEmit).toHaveBeenCalledTimes(1);
      const landed = onEmit.mock.calls[0]![0].rawValue as [number, number];
      expect(landed[1 - k]).toBe(k === 0 ? b : a);
      const end = landed[k]!;
      // an end that stayed past the plot lands as said; one that came onto it lands as the completion reads it
      if (end < 8.5 || end > 41.5) expect(end).toBe(value);
      else expect(Math.abs(end - value)).toBeLessThan(0.33);
      unmount();
    }
  });
});

describe('a window: a range past it is past the drawn axis', () => {
  it('a scatter showing x 0 – 15 and a range 20 – 30: thumbs at its edge, the marker, a key moves it in data units', () => {
    const onEmit = vi.fn();
    const { container } = render(<VizScatter viewId="v" data={ROWS} width={W} height={H} window={{ x: [0, 15] }} selection={own('x', [20, 30])} onEmit={onEmit} />);
    expect(container.querySelector('.vzf-brush-beyond')!.getAttribute('data-continues')).toBe('high');
    const from = thumb(container, 'x-from');
    press(from, 'ArrowLeft');
    // one step is a hundredth of the window's 15, said to the step's own decimal place
    expect(said(from)).toEqual([19.8, '19.8, beyond the drawn axis']);
    press(from, 'Enter');
    expect(onEmit).toHaveBeenCalledWith({ rawValue: [19.8, 30], encoding: { kind: 'interval', field: 'x' } });
  });
});

describe('a scatter’s box with a side past the plot', () => {
  it('four thumbs, that side’s marker, and a key lands the cell with every end not moved exact', () => {
    const onEmit = vi.fn();
    const { container } = render(<VizScatter viewId="v" data={ROWS} brushAxis="xy" width={W} height={H} selection={cell(['x', 'y'], [[15, 25], [20, 30]])} onEmit={onEmit} />);
    expect(['x-from', 'x-to', 'y-from', 'y-to'].map((which) => thumb(container, which).getAttribute('tabindex'))).toEqual(['0', '0', '0', '0']);
    expect(container.querySelector('rect.vzf-brush')).toBeNull();
    expect(container.querySelector('.vzf-brush-beyond')!.getAttribute('data-continues')).toBe('high');
    const yFrom = thumb(container, 'y-from');
    press(yFrom, 'ArrowDown');
    expect(said(yFrom)[1]).toContain('beyond the drawn axis');
    press(yFrom, 'Enter');
    const [x, y] = onEmit.mock.calls[0]![0].rawValue as [[number, number], [number, number]];
    expect(x).toEqual([15, 25]);
    expect(y[1]).toBe(30);
    expect(y[0]).toBeLessThan(20);
    expect(y[0]).toBeGreaterThan(8);
    // and Delete clears the box with the cleared cell
    onEmit.mockClear();
    press(thumb(container, 'x-from'), 'Delete');
    expect(onEmit).toHaveBeenCalledWith({ rawValue: null, encoding: { kind: 'cell', fields: ['x', 'y'] } });
  });

  it('a preview whose side is moved wholly past the plot draws that side’s marker', () => {
    const { container } = render(<VizScatter viewId="v" data={ROWS} brushAxis="xy" width={W} height={H} selection={cell(['x', 'y'], [[15, 25], [20, 30]])} onEmit={vi.fn()} />);
    press(thumb(container, 'x-from'), 'ArrowRight');
    expect(container.querySelector('.vzf-brush-beyond')).not.toBeNull();
    expect(container.querySelector('rect.vzf-brush')).toBeNull();
  });
});

describe('a key preview past the plot is drawn as going on past it', () => {
  it('a line over numbers: an end moved outwards is drawn cut with a dashed end; a preview wholly past the plot is the marker', () => {
    const { container } = render(<VizLine viewId="v" data={ROWS.map((r) => ({ at: r.x, value: r.y }))} width={W} height={H} selection={own('date', [20, 30])} onEmit={vi.fn()} />);
    const to = thumb(container, 'x-to');
    press(to, 'End');
    expect(container.querySelector('.vzf-brush-cut')).toBeNull();
    cleanup();
    const past = render(<VizLine viewId="v" data={ROWS.map((r) => ({ at: r.x, value: r.y }))} width={W} height={H} selection={own('date', [20, 50])} onEmit={vi.fn()} />);
    press(thumb(past.container, 'x-to'), 'ArrowRight');
    expect(past.container.querySelector('.vzf-brush-cut')!.getAttribute('aria-hidden')).toBe('true');
    expect(past.container.querySelector('.vzf-brush')!.getAttribute('data-continues')).toBe('high');
    cleanup();
    const beyond = render(<VizLine viewId="v" data={ROWS.map((r) => ({ at: r.x, value: r.y }))} width={W} height={H} selection={own('date', [60, 70])} onEmit={vi.fn()} />);
    press(thumb(beyond.container, 'x-to'), 'ArrowRight');
    expect(keysName(beyond.container)).toMatch(/a preview/);
    expect(beyond.container.querySelector('.vzf-brush-beyond')).not.toBeNull();
    expect(beyond.container.querySelector('.vzf-brush-beyond')!.hasAttribute('data-brush')).toBe(false);
  });
});

describe('a key lands a bound in the record’s own type, never a number read back from a pixel', () => {
  it('a line over dates in a recorded window: an end past the window moved a stop lands the data’s own date', () => {
    const data = ['2024-01-01', '2024-02-01', '2024-03-01', '2024-04-01', '2024-05-01'].map((date, i) => ({ date, value: i }));
    const onEmit = vi.fn();
    const { container } = render(<VizLine viewId="v" data={data} width={W} height={H} window={{ x: ['2024-01-01', '2024-02-15'] } as never} selection={own('date', ['2024-01-01', '2024-04-01'])} onEmit={onEmit} />);
    const to = thumb(container, 'x-to');
    press(to, 'ArrowLeft');
    expect(said(to)[1]).toBe(`${said(to)[1].split(',')[0]!}, beyond the drawn axis`);
    press(to, 'Enter');
    // it emitted ["2024-01-01", 1709251200000]: an epoch in a date interval
    expect(onEmit).toHaveBeenCalledWith({ rawValue: ['2024-01-01', '2024-03-01'], encoding: { kind: 'interval', field: 'date' } });
  });

  // 400 generated ranges over six axes, each moved by keys at either end, either way: every landed bound has the
  // type the recorded bounds have (an end the histogram leaves out, `{ exclusive }`, read as its value)
  it('every landed bound has the type of the clause’s other bound: numbers, dates, a logarithm, windows, bucket edges', () => {
    let seed = 7;
    const next = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!;
    const MONTHS = Array.from({ length: 14 }, (_, i) => `${String(2023 + Math.floor((i + 9) / 12))}-${String(((i + 9) % 12) + 1).padStart(2, '0')}-01`);
    const DATED = MONTHS.slice(3, 9).map((date, i) => ({ date, value: i }));
    const number = (lo: number, hi: number) => (): number => Math.round((lo + next() * (hi - lo)) * 10) / 10;
    const month = (): string => pick(MONTHS);
    const AXES: readonly { name: string; field: string; bound: () => unknown; draw: (s: RenderSelection, e: (x: ChartEmission) => void) => JSX.Element }[] = [
      { name: 'scatter', field: 'x', bound: number(-80, 120), draw: (s, e) => <VizScatter viewId="v" data={ROWS} width={W} height={H} selection={s} onEmit={e} /> },
      { name: 'scatter, logarithm', field: 'x', bound: () => Math.round(10 ** (next() * 5 - 1) * 100) / 100, draw: (s, e) => <VizScatter viewId="v" data={[1, 10, 100].map((x, i) => ({ id: String(i), x, y: i }))} domain={{ transform: { x: 'log' } }} width={W} height={H} selection={s} onEmit={e} /> },
      { name: 'scatter, window', field: 'x', bound: number(-20, 60), draw: (s, e) => <VizScatter viewId="v" data={ROWS} window={{ x: [15, 30] }} width={W} height={H} selection={s} onEmit={e} /> },
      { name: 'line over numbers, window', field: 'date', bound: number(-20, 60), draw: (s, e) => <VizLine viewId="v" data={ROWS.map((r) => ({ at: r.x, value: r.y }))} window={{ x: [15, 30] }} width={W} height={H} selection={s} onEmit={e} /> },
      { name: 'line over dates, window', field: 'date', bound: month, draw: (s, e) => <VizLine viewId="v" data={DATED} window={{ x: [MONTHS[4]!, MONTHS[6]!] } as never} width={W} height={H} selection={s} onEmit={e} /> },
      { name: 'histogram over dates', field: 'x', bound: month, draw: (s, e) => <VizHistogram viewId="v" field="x" data={MONTHS.slice(4, 8).map((x0, i) => ({ x0, x1: MONTHS[5 + i]!, count: 1 + i }))} width={W} height={H} selection={s} onEmit={e} /> },
    ];
    const plain = (b: unknown): unknown => (b !== null && typeof b === 'object' && 'exclusive' in b ? (b as { exclusive: unknown }).exclusive : b);
    const landedOn = new Set<string>();
    for (let run = 0; run < 400; run++) {
      const axis = pick(AXES);
      const [a, b] = [axis.bound(), axis.bound()];
      if (a === b) continue;
      const range = (a as number) < (b as number) ? [a, b] : [b, a];
      const onEmit = vi.fn();
      const { container, unmount } = render(axis.draw(own(axis.field, range), onEmit));
      const moved = container.querySelector(`[data-edge="${pick(['x-from', 'x-to'])}"]`);
      if (moved !== null) {
        press(moved, pick(['ArrowLeft', 'ArrowRight']), 1 + Math.floor(next() * 3));
        press(moved, 'Enter');
      }
      for (const [emission] of onEmit.mock.calls as [ChartEmission][]) {
        const value = emission.rawValue as unknown;
        if (!Array.isArray(value)) continue;
        landedOn.add(axis.name);
        expect([typeof plain(value[0]), typeof plain(value[1])]).toEqual([typeof range[0], typeof range[1]]);
      }
      unmount();
    }
    // every axis landed something, so no arm of the check went unasked
    expect([...landedOn].sort()).toEqual(AXES.map((a) => a.name).sort());
  });
});

describe('a key range that covers no bucket lands nothing, keeps its preview and says why', () => {
  it('a histogram 10 – 40 with 50 – 60 in force: an end moved to the last edge (40) covers no bucket', () => {
    const onEmit = vi.fn();
    const { container } = render(<VizHistogram viewId="v" data={BINS} field="x" width={W} height={H} selection={own('x', [50, 60])} onEmit={onEmit} />);
    const from = thumb(container, 'x-from');
    press(from, 'ArrowLeft');
    expect(said(from)[0]).toBe(40);
    press(from, 'Enter');
    expect(onEmit).not.toHaveBeenCalled();
    // the preview stays, where it was moved, to be moved on
    expect(keysName(container)).toMatch(/a preview/);
    expect(said(thumb(container, 'x-from'))[0]).toBe(40);
    // (the region adds a no-break space to a message said twice running, so it is read again)
    expect(document.querySelector('.vzf-live-region')!.textContent!.trim()).toBe('a range selects the buckets it covers — this one covered none, so nothing was selected');
    // one stop on covers the last bucket, and lands it with the far bound as recorded
    press(thumb(container, 'x-from'), 'ArrowLeft');
    press(thumb(container, 'x-from'), 'Enter');
    expect(onEmit).toHaveBeenCalledWith({ rawValue: [30, 60], encoding: { kind: 'interval', field: 'x' } });
  });
});
