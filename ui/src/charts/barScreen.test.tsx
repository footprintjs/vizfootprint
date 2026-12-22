// @vitest-environment jsdom
/**
 * Case                                  | Existing chart            | With an explicit screen
 * Field, scale, outline and band order  | drive the drawing         | the same facts answer the read
 * Missing counts and empty frame bands  | leave gaps                | omit absent data, retain real zero
 * Grouped or ambiguous bars             | grouping or shared labels | no individual target guessed
 * New render, refusal, detach           | change the drawing        | the reader tracks the mounted plot
 * Input edited under a mounted chart    | pixels unchanged          | refuse the changed count or category
 * Chart without a screen                | ordinary SVG and locator  | byte-identical with the screen attached
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { locatePort, type BarFrame, type BarScreen } from '../contract/locate.js';
import { selectionForView } from '../contract/selection.js';
import { VizBar } from './VizBar.js';

afterEach(cleanup);

function receiver() {
  let read: () => BarFrame | undefined;
  const detach = vi.fn();
  const attach = vi.fn<BarScreen['attach']>((next) => {
    read = next;
    return detach;
  });
  return { screen: { attach }, read: () => read(), detach };
}

const north = { category: 'North', count: 8, rowIds: ['private-id'] };
const south = { category: 'South', count: 2 };
const data = [north, south];

describe('a bar chart sharing its rendered marks', () => {
  it('reads the resolved channel and the outlined bars in band order, with the exact existing geometry and markup', () => {
    const { screen, read } = receiver();
    const locate = locatePort();
    const props = {
      viewId: 'places', field: 'old', encoding: { category: 'site' }, selected: 'North',
      domain: { categories: ['South', 'West', 'North'] }, data, locate,
    };
    const { container, rerender } = render(<VizBar {...props} />);
    const ordinary = container.innerHTML;
    rerender(<VizBar {...props} screen={screen} />);
    expect(container.innerHTML).toBe(ordinary);
    const svg = container.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 340 }) as DOMRect;
    const frame = read()!;
    expect(frame.element).toBe(svg);
    expect([frame.viewId, frame.field, frame.omitted]).toEqual(['places', 'site', 0]);
    expect(frame.bars).toEqual([
      { label: 'South', measure: 2, outline: 'none' },
      { label: 'North', measure: 8, outline: 'selected' },
    ]);
    const question = { kind: 'mark', mark: { by: 'category', category: 'North', field: 'site' } } as const;
    expect(frame.locate(question)).toMatchObject({ found: true, kind: 'box' });
    expect(frame.locate(question)).toEqual(locate.locate(question));
  });

  it('answers a held date with the outline that is drawn, however the date is written', () => {
    const { screen, read } = receiver();
    const day = new Date('2026-03-01T12:00:00.250Z');
    render(<VizBar viewId="days" field="day" screen={screen} data={[{ category: 'noon', cell: day, count: 3 }, { category: 'later', cell: new Date(0), count: 1 }]}
      selection={selectionForView([{ viewId: 'days', field: 'day', kind: 'point', value: day.toISOString() }], 'days')} />);
    expect(read()!.bars).toEqual([{ label: 'noon', measure: 3, outline: 'selected' }, { label: 'later', measure: 1, outline: 'none' }]);
  });

  it('updates on the same mount, distinguishing excluded, explicitly selected, zero, missing and numeric text', () => {
    const { screen, read } = receiver();
    const selection = selectionForView([{ viewId: 'bar', kind: 'match', field: 'category', value: { values: ['North'], exclude: true } }], 'bar');
    const { rerender } = render(<VizBar data={data} selection={selection} screen={screen} />);
    expect(read()!.bars).toContainEqual({ label: 'North', measure: 8, outline: 'excluded' });
    const next = [
      { category: 'North', count: '0' as unknown as number },
      { category: 'South', count: 1.5 },
      { category: 'Missing', count: null as unknown as number },
      { category: '', count: 4 },
      { category: 'Nonfinite', count: Infinity },
    ];
    rerender(<VizBar data={next} selection={selection} selected="South" screen={screen} />);
    expect(screen.attach).toHaveBeenCalledTimes(1);
    expect(read()!.omitted).toBe(3);
    expect(read()!.bars).toEqual([
      { label: 'North', measure: 0, outline: 'none' },
      { label: 'South', measure: 1.5, outline: 'selected' },
    ]);
  });

  it('refuses an input changed under an unchanged SVG, including through an already acquired locator', () => {
    const { screen, read } = receiver();
    const changed = vi.fn();
    const binding = { ...screen, changed };
    const row = { category: 'East', count: 15 };
    const { rerender } = render(<VizBar data={[row]} screen={binding} />);
    expect(changed).toHaveBeenCalledTimes(1);
    const original = read()!;
    row.count = 30;
    expect(read()).toBeUndefined();
    expect(original.locate({ kind: 'mark', mark: { by: 'category', category: 'East' } })).toMatchObject({ found: false, reason: 'not-drawn' });
    rerender(<VizBar data={[row]} screen={binding} />);
    expect(changed).toHaveBeenCalledTimes(2);
    expect(read()!.bars).toContainEqual({ label: 'East', measure: 30, outline: 'none' });
    row.category = 'West';
    expect(read()).toBeUndefined();
  });

  it('refuses nontext categories and coerced booleans from untyped callers', () => {
    const { screen, read } = receiver();
    const { rerender } = render(<VizBar data={[{ category: 7 as unknown as string, count: 1 }]} screen={screen} />);
    expect(read()!.bars).toBe('unsupported');
    rerender(<VizBar data={[{ category: 'South', count: true as unknown as number }]} screen={screen} />);
    expect(read()!.bars).toBe('unsupported');
  });

  it('returns no frame on a refused plot, recovers and detaches only with its binding', () => {
    const first = receiver();
    const second = receiver();
    const { rerender, unmount } = render(<VizBar data={data} screen={first.screen} width={20} />);
    expect(first.read()).toBeUndefined();
    rerender(<VizBar data={data} screen={first.screen} />);
    expect(first.read()!.bars).toHaveLength(2);
    expect(first.detach).not.toHaveBeenCalled();
    rerender(<VizBar data={data} screen={second.screen} />);
    expect(first.detach).toHaveBeenCalledTimes(1);
    expect(first.read()).toBeUndefined();
    expect(second.read()!.bars).toHaveLength(2);
    unmount();
    expect(second.detach).toHaveBeenCalledTimes(1);
    expect(second.read()).toBeUndefined();
  });

  it('refuses to choose among grouped bars, duplicate inputs, repeated frame positions and mixed cells', () => {
    const { screen, read } = receiver();
    const { rerender } = render(<VizBar data={[{ ...north, group: 'a' }]} groupField="kind" screen={screen} />);
    expect(read()!.bars).toBe('unsupported');
    rerender(<VizBar data={[north, { ...north, count: 4 }]} domain={{ categories: ['North'] }} screen={screen} />);
    expect(read()!.bars).toBe('ambiguous');
    rerender(<VizBar data={[{ category: '7', cell: 7, cells: [7, '7'], count: 3 }]} screen={screen} />);
    expect(read()!.bars).toBe('ambiguous');
    rerender(<VizBar data={[{ category: '7', cell: 7, count: 3 }]} screen={screen} />);
    expect(read()!.bars).toEqual([{ label: '7', measure: 3, outline: 'none' }]);
    // An invalid host domain repeats an SVG group key, which React warns about.
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      rerender(<VizBar data={data} domain={{ categories: ['North', 'North'] }} screen={screen} />);
      expect(read()!.bars).toBe('ambiguous');
    } finally {
      errors.mockRestore();
    }
  });

  it('withholds invalid or out-of-scale bars rather than naming a visible rectangle for them', () => {
    const { screen, read } = receiver();
    const { rerender } = render(<VizBar data={data} domain={{ y: [0, 4] }} screen={screen} />);
    expect(read()!.bars).toBe('unsupported');
    rerender(<VizBar data={[{ category: 'South', count: -1 }]} screen={screen} />);
    expect(read()!.bars).toBe('unsupported');
  });

  it('enforces the bound on supplied data, positions, cells and selections independently, without truncation', () => {
    const { screen, read } = receiver();
    const rows = Array.from({ length: 25 }, (_, i) => ({ category: String(i), count: 1 }));
    const { rerender } = render(<VizBar data={rows.slice(0, 24)} screen={screen} />);
    expect(read()!.bars).toHaveLength(24);
    rerender(<VizBar data={rows} screen={screen} />);
    expect(read()!.bars).toBe('context_too_large');
    rerender(<VizBar data={[]} screen={screen} domain={{ categories: rows.map((r) => r.category) }} />);
    expect(read()!.bars).toBe('context_too_large');
    rerender(<VizBar data={[{ ...north, cells: rows.map((r) => r.category) }]} screen={screen} />);
    expect(read()!.bars).toBe('context_too_large');
    const selection = selectionForView([{ viewId: 'bar', kind: 'match', field: 'category', value: { values: rows.map((r) => r.category) } }], 'bar');
    rerender(<VizBar data={data} selection={selection} screen={screen} />);
    expect(read()!.bars).toBe('context_too_large');
  });
});
