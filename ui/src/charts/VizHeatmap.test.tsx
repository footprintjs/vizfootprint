// @vitest-environment jsdom
/**
 * `<VizHeatmap>` — the D30 compound-cell chart, composed from the public
 * primitives tier: host-computed 2-D cells render on the shared sequential
 * ramp (zero = the honest neutral, never step 1); a cell click emits ONE
 * cell emission carrying BOTH fields; clicking the selected cell again emits
 * the CLEARED cell — both derived from the addressable fold
 * (`selfSelectedCell`), never local state; cells are keyboard-actionable;
 * both axis labels re-encode (x numeric/date, y category/numeric); date
 * edges ride the ISO rail.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { VizHeatmap, type HeatmapCellDatum } from './VizHeatmap.js';
import { selectionForView, clausePredicate } from '../contract/selection.js';
import { ambiguousSlotNote } from '../primitives/slotValues.js';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ColumnView, SelectionView } from '../adapter/types.js';

afterEach(cleanup);

// two host buckets × two categories; one cell honestly empty
const CELLS: HeatmapCellDatum[] = [
  { x0: 0, x1: 50, y: 'Casual', count: 4 },
  { x0: 50, x1: 100, y: 'Casual', count: 0 },
  { x0: 0, x1: 50, y: 'Formal', count: 1 },
  { x0: 50, x1: 100, y: 'Formal', count: 9 },
];

const COLS: ColumnView[] = [
  { field: 'price', type: 'number' },
  { field: 'date', type: 'date' },
  { field: 'category', type: 'string' },
  { field: 'inStock', type: 'boolean' },
];

function ownSelection(value: unknown): ReturnType<typeof selectionForView> {
  const rows: SelectionView[] = [
    { viewId: 'heatmap', field: 'price × category', kind: 'cell', value, fields: ['price', 'category'] },
  ];
  return selectionForView(rows, 'heatmap');
}

function renderHeatmap(over: Partial<Parameters<typeof VizHeatmap>[0]> = {}) {
  const onEmit = vi.fn<(e: ChartEmission) => void>();
  const utils = render(
    <VizHeatmap viewId="heatmap" data={CELLS} xField="price" yField="category" columns={COLS} onEmit={onEmit} {...over} />,
  );
  return { onEmit, ...utils };
}

describe('rendering — host cells on the shared ramp, honest absence', () => {
  it('draws one rect per cell, colored by the shared seq ramp; row labels + edge ticks show', () => {
    const { container } = renderHeatmap();
    expect(container.querySelectorAll('rect.vzf-heatcell')).toHaveLength(4);
    // the max cell rides the top step; a small one a low step — both via the shared tokens
    const hot = container.querySelector('[data-cell="50|Formal"]')!;
    expect(hot.getAttribute('fill')).toBe('var(--vzf-seq-5)');
    const low = container.querySelector('[data-cell="0|Formal"]')!;
    expect(low.getAttribute('fill')).toBe('var(--vzf-seq-1)');
    // row headers + the bucket-edge ticks
    const text = container.textContent ?? '';
    expect(text).toContain('Casual');
    expect(text).toContain('Formal');
    expect(text).toContain('100'); // the final edge always labels
  });

  it('a ZERO-count cell wears the honest neutral (never ramp step 1) + the no-rows tooltip', () => {
    const { container } = renderHeatmap();
    const empty = container.querySelector('[data-cell="50|Casual"]')!;
    expect(empty.getAttribute('fill')).toBe('var(--vzf-map-empty, var(--vzf-surface-2))');
    expect(empty.getAttribute('class') ?? '').toContain('vzf-heatcell-empty');
    expect(empty.querySelector('title')!.textContent).toContain('no rows under the current selection');
  });

  it('an all-zero heatmap replaces the legend range with the honest absence line', () => {
    const { container } = renderHeatmap({ data: CELLS.map((c) => ({ ...c, count: 0 })) });
    expect(container.textContent).toContain('no rows under the current selection');
    // and still renders every (neutral) cell — dim, never hide
    expect(container.querySelectorAll('rect.vzf-heatcell-empty')).toHaveLength(4);
  });

  it('ISO-date x edges position by epoch and label by day (the shared date rail)', () => {
    const dateCells: HeatmapCellDatum[] = [
      { x0: '2026-05-01', x1: '2026-05-15', y: 'Casual', count: 2 },
      { x0: '2026-05-15', x1: '2026-05-29', y: 'Casual', count: 3 },
    ];
    const { container } = renderHeatmap({ data: dateCells, xField: 'date' });
    expect(container.querySelectorAll('rect.vzf-heatcell')).toHaveLength(2);
    expect(container.textContent).toContain('2026-05-29');
  });

  it('SPARSE host data: a missing (bucket, category) combination renders as the honest zero cell', () => {
    // three of the four combinations supplied — the grid still draws all four
    const sparse = CELLS.filter((c) => !(c.x0 === 50 && c.y === 'Formal'));
    const { container } = renderHeatmap({ data: sparse });
    expect(container.querySelectorAll('rect.vzf-heatcell')).toHaveLength(4);
    const missing = container.querySelector('[data-cell="50|Formal"]')!;
    expect(missing.getAttribute('fill')).toBe('var(--vzf-map-empty, var(--vzf-surface-2))');
  });

  it('a custom className rides the svg (the shared chart-class contract)', () => {
    const { container } = renderHeatmap({ className: 'my-heat' });
    expect(container.querySelector('svg.vzf-heatmap.my-heat')).not.toBeNull();
  });

  it('x edge ticks thin at a narrow width and a stepped label colliding with the final edge drops', () => {
    // 8 buckets at width 200 (the tight gutter): fit=3 → step=3 → the i=6
    // label sits within 44px of the final-edge label and is dropped (the
    // VizHistogram discipline)
    const many: HeatmapCellDatum[] = Array.from({ length: 8 }, (_, i) => ({
      x0: i * 10,
      x1: (i + 1) * 10,
      y: 'Casual',
      count: i + 1,
    }));
    const { container } = renderHeatmap({ data: many, width: 200 });
    const ticks = [...container.querySelectorAll('text.vzf-tick')].map((t) => t.textContent);
    expect(ticks).toContain('0'); // the first stepped edge
    expect(ticks).toContain('80'); // the final edge always shows
    expect(ticks).not.toContain('60'); // the collider (i=6) was dropped, not the final edge
  });

  it('a squeezed cockpit cell tightens the row-label gutter and truncates honestly (full name stays on the cell aria)', () => {
    const { container } = renderHeatmap({ width: 200 });
    const rowLabels = [...container.querySelectorAll('text.vzf-heat-row')].map((t) => t.textContent);
    expect(rowLabels).toContain('Casu…'); // truncated in the tight gutter
    expect(rowLabels).not.toContain('Casual');
    // the full name is never lost — it rides every cell's aria-label
    expect(container.querySelector('[data-cell="0|Casual"]')!.getAttribute('aria-label')).toContain('category Casual');
    // a roomy cell shows the full label
    const { container: wide } = renderHeatmap({ width: 420 });
    expect([...wide.querySelectorAll('text.vzf-heat-row')].map((t) => t.textContent)).toContain('Casual');
  });

  it('an unparseable date edge SKIPS its bucket (never guessed); empty data renders an empty plot', () => {
    const junk: HeatmapCellDatum[] = [
      { x0: 'not-a-date', x1: 'also-not', y: 'Casual', count: 2 },
      { x0: '2026-05-01', x1: '2026-05-15', y: 'Casual', count: 3 },
    ];
    const { container } = renderHeatmap({ data: junk, xField: 'date' });
    expect(container.querySelectorAll('rect.vzf-heatcell')).toHaveLength(1); // the junk bucket is gone
    const { container: empty } = renderHeatmap({ data: [] });
    expect(empty.querySelectorAll('rect.vzf-heatcell')).toHaveLength(0);
    expect(empty.querySelector('svg.vzf-heatmap')).not.toBeNull(); // frame + axes still draw
  });
});

describe('the D30 cell gesture — one click, one compound emission', () => {
  it('a cell click emits ONE cell emission carrying BOTH fields and the bucket as the bins count it: its top edge left out', () => {
    const { container, onEmit } = renderHeatmap();
    fireEvent.click(container.querySelector('[data-cell="0|Casual"]')!);
    expect(onEmit).toHaveBeenCalledTimes(1);
    expect(onEmit.mock.calls[0]![0]).toEqual({
      rawValue: [[0, { exclusive: 50 }], 'Casual'],
      encoding: { kind: 'cell', fields: ['price', 'category'] },
    });
  });

  it('the selected cell (from the fold, not local state) wears the outline; clicking it AGAIN clears', () => {
    const { container, onEmit } = renderHeatmap({ selection: ownSelection([[0, { exclusive: 50 }], 'Casual']) });
    const selected = container.querySelector('[data-cell="0|Casual"]')!;
    expect(selected.getAttribute('class') ?? '').toContain('vzf-selected');
    expect(selected.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(selected);
    expect(onEmit.mock.calls[0]![0]).toEqual({ rawValue: null, encoding: { kind: 'cell', fields: ['price', 'category'] } });
  });

  it('the LAST column keeps its top edge, which it counts: [x0, x1], the same bytes as before', () => {
    const { container, onEmit } = renderHeatmap();
    fireEvent.click(container.querySelector('[data-cell="50|Casual"]')!);
    expect(JSON.stringify(onEmit.mock.calls[0]![0])).toBe('{"rawValue":[[50,100],"Casual"],"encoding":{"kind":"cell","fields":["price","category"]}}');
  });

  it('a cell held as the old closed range is outlined, by position, but is not pressed: a press lands the bucket, never a clear', () => {
    const { container, onEmit } = renderHeatmap({ selection: ownSelection([[0, 50], 'Casual']) });
    const cell = container.querySelector('[data-cell="0|Casual"]')!;
    expect(cell.getAttribute('class') ?? '').toContain('vzf-selected');
    expect(cell.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(cell);
    expect(onEmit.mock.calls[0]![0]).toEqual({ rawValue: [[0, { exclusive: 50 }], 'Casual'], encoding: { kind: 'cell', fields: ['price', 'category'] } });
  });

  it('the same x side on another row is not this cell', () => {
    const { container } = renderHeatmap({ selection: ownSelection([[0, { exclusive: 50 }], 'Casual']) });
    const other = container.querySelector('[data-cell="0|Formal"]')!;
    expect(other.getAttribute('class') ?? '').not.toContain('vzf-selected');
    expect(other.getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
  });

  it('clicking a DIFFERENT cell while one is selected selects the new cell (last-wins, no clear)', () => {
    const { container, onEmit } = renderHeatmap({ selection: ownSelection([[0, { exclusive: 50 }], 'Casual']) });
    fireEvent.click(container.querySelector('[data-cell="50|Formal"]')!);
    expect(onEmit.mock.calls[0]![0]).toEqual({
      rawValue: [[50, 100], 'Formal'],
      encoding: { kind: 'cell', fields: ['price', 'category'] },
    });
  });

  it('a date-edge cell emits the ISO string interval side (the honest string pair, no numeric cast)', () => {
    const dateCells: HeatmapCellDatum[] = [{ x0: '2026-05-01', x1: '2026-05-15', y: 'Casual', count: 2 }];
    const { container, onEmit } = renderHeatmap({ data: dateCells, xField: 'date' });
    fireEvent.click(container.querySelector('[data-cell="2026-05-01|Casual"]')!);
    expect(onEmit.mock.calls[0]![0]).toEqual({
      rawValue: [['2026-05-01', '2026-05-15'], 'Casual'],
      encoding: { kind: 'cell', fields: ['date', 'category'] },
    });
  });

  it('cells are keyboard-actionable: focusable, Enter selects (the shared keyActivates)', () => {
    const { container, onEmit } = renderHeatmap();
    const cell = container.querySelector('[data-cell="0|Formal"]')!;
    expect(cell.getAttribute('role')).toBe('button');
    expect(cell.getAttribute('tabindex')).toBe('0');
    fireEvent.keyDown(cell, { key: 'Enter' });
    expect(onEmit.mock.calls[0]![0]).toEqual({
      rawValue: [[0, { exclusive: 50 }], 'Formal'],
      encoding: { kind: 'cell', fields: ['price', 'category'] },
    });
  });

  it('no onEmit handler → a click is a safe no-op (display-only mount)', () => {
    const { container } = renderHeatmap({ onEmit: undefined });
    expect(() => fireEvent.click(container.querySelector('[data-cell="0|Casual"]')!)).not.toThrow();
  });
});

describe('the re-encode affordances — both axes, honestly restricted', () => {
  it('x axis: the built-in picker disables a string column with the numeric/date reason', () => {
    const { container, getByText } = renderHeatmap();
    fireEvent.click(container.querySelector('[data-axis-channel="x"]')!);
    const catOption = document.querySelector('[data-vzf-modal="encoding-picker"] [data-field="category"]') as HTMLButtonElement;
    expect(catOption.disabled).toBe(true);
    expect(catOption.title).toContain('numeric or date');
    void getByText;
  });

  it('y axis: string and number columns encode; boolean/date are disabled with the category reason', () => {
    const onReencode = vi.fn();
    const { container } = renderHeatmap({ onReencode });
    fireEvent.click(container.querySelector('[data-axis-channel="y"]')!);
    const boolOption = document.querySelector('[data-vzf-modal="encoding-picker"] [data-field="inStock"]') as HTMLButtonElement;
    expect(boolOption.disabled).toBe(true);
    expect(boolOption.title).toContain('category (string) or numeric');
    const dateOption = document.querySelector('[data-vzf-modal="encoding-picker"] [data-field="date"]') as HTMLButtonElement;
    expect(dateOption.disabled).toBe(true);
    // picking category fires the reencode verb through the chart's callback
    fireEvent.click(document.querySelector('[data-vzf-modal="encoding-picker"] [data-field="category"]')!);
    expect(onReencode).toHaveBeenCalledWith('heatmap', 'y', 'category');
  });

  it('contract mode: an axis click asks the HOST (reencodeRequest) and the built-in picker never opens', () => {
    const onReencodeRequest = vi.fn();
    const { container } = renderHeatmap({ onReencodeRequest });
    fireEvent.click(container.querySelector('[data-axis-channel="y"]')!);
    expect(onReencodeRequest).toHaveBeenCalledWith('y');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe('the accessible name (the prose plane\'s altShort)', () => {
  it('takes ariaLabel over its own construction line', () => {
    const { container } = renderHeatmap({ ariaLabel: 'Cases by report state' });
    expect(container.querySelector('[role="group"]')!.getAttribute('aria-label')).toBe('Cases by report state'); // a group: its marks are buttons, and must stay reachable
  });
});

describe('A SLOT IS A NAME FOR A VALUE — the y side of a cell is a BAND', () => {
  /**
   * The x side of a cell already travels honestly: bucket EDGES ride as the numbers or ISO strings
   * they are. The y side is a band label, `String(cell)` like every other band's, and its clause used
   * to carry the label — so a heatmap whose rows are a boolean column landed `"true"` against cells
   * holding `true`: a commit on the record that keeps no row. The value comes from the rows now,
   * through the one owner every band chart asks (`../primitives/slotValues.ts`).
   */
  const BOOLEAN_ROWS: HeatmapCellDatum[] = [
    { x0: 0, x1: 50, y: 'true', yCell: true, count: 4 },
    { x0: 50, x1: 100, y: 'true', yCell: true, count: 2 },
    { x0: 0, x1: 50, y: 'false', yCell: false, count: 1 },
    { x0: 50, x1: 100, y: 'false', yCell: false, count: 9 },
  ];
  const ROWS = [{ price: 10, inStock: true }, { price: 70, inStock: false }];

  it('a cell click lands the ROW\'s own value on the y side, and the rows narrow to that pair', () => {
    const onEmit = vi.fn<(e: ChartEmission) => void>();
    const { container } = render(<VizHeatmap viewId="heatmap" data={BOOLEAN_ROWS} xField="price" yField="inStock" onEmit={onEmit} />);
    fireEvent.click(container.querySelector('[data-cell="0|true"]')!);
    expect(onEmit).toHaveBeenCalledWith({ rawValue: [[0, { exclusive: 50 }], true], encoding: { kind: 'cell', fields: ['price', 'inStock'] } });
    const keeps = clausePredicate('cell', 'price × inStock', [[0, { exclusive: 50 }], true], ['price', 'inStock']);
    expect(ROWS.filter(keeps)).toEqual([{ price: 10, inStock: true }]);
    // the clause it used to land keeps NOTHING
    expect(ROWS.filter(clausePredicate('cell', 'price × inStock', [[0, 50], 'true'], ['price', 'inStock']))).toEqual([]);
  });

  it('the OUTLINE and the click-again release read the same value — a landed cell holds the row\'s own, so a comparison against the label would never match the chart\'s own clause', () => {
    const onEmit = vi.fn<(e: ChartEmission) => void>();
    const selection = selectionForView([{ viewId: 'heatmap', field: 'price × inStock', kind: 'cell', value: [[0, { exclusive: 50 }], true], fields: ['price', 'inStock'] }], 'heatmap');
    const { container } = render(<VizHeatmap viewId="heatmap" data={BOOLEAN_ROWS} xField="price" yField="inStock" selection={selection} onEmit={onEmit} />);
    expect(container.querySelectorAll('rect.vzf-heatcell.vzf-selected')).toHaveLength(1);
    fireEvent.click(container.querySelector('[data-cell="0|true"]')!);
    expect(onEmit).toHaveBeenCalledWith({ rawValue: null, encoding: { kind: 'cell', fields: ['price', 'inStock'] } });
  });

  it('a row label naming TWO values is refused by name, and nothing it draws is ever outlined — a cell clause holds one value per side', () => {
    const onEmit = vi.fn<(e: ChartEmission) => void>();
    const mixed: HeatmapCellDatum[] = [
      { x0: 0, x1: 50, y: '1', yCell: 1, count: 4 },
      { x0: 50, x1: 100, y: '1', yCell: '1', count: 2 },
    ];
    // a live cell is held, so the outline reader has to judge the label too — and it declines
    const selection = selectionForView([{ viewId: 'heatmap', field: 'price × resnum', kind: 'cell', value: [[0, 50], 1], fields: ['price', 'resnum'] }], 'heatmap');
    const { container } = render(<VizHeatmap viewId="heatmap" data={mixed} xField="price" yField="resnum" selection={selection} onEmit={onEmit} />);
    expect(container.querySelectorAll('rect.vzf-heatcell.vzf-selected')).toHaveLength(0);
    fireEvent.click(container.querySelector('[data-cell="0|1"]')!);
    expect(onEmit).not.toHaveBeenCalled();
    expect(document.querySelector('.vzf-live-region')!.textContent!.trim()).toBe(ambiguousSlotNote('1', [1, '1']));
  });

  it('BYTE IDENTITY: a heatmap whose rows are a STRING column is untouched, cells or no cells', () => {
    const withCell = vi.fn<(e: ChartEmission) => void>();
    const a = render(<VizHeatmap viewId="heatmap" data={CELLS.map((c) => ({ ...c, yCell: c.y }))} xField="price" yField="category" onEmit={withCell} />);
    fireEvent.click(a.container.querySelector('[data-cell="0|Casual"]')!);
    cleanup();
    const withoutCell = vi.fn<(e: ChartEmission) => void>();
    const b = render(<VizHeatmap viewId="heatmap" data={CELLS} xField="price" yField="category" onEmit={withoutCell} />);
    fireEvent.click(b.container.querySelector('[data-cell="0|Casual"]')!);
    expect(JSON.stringify(withCell.mock.calls[0]![0])).toBe(JSON.stringify(withoutCell.mock.calls[0]![0]));
    expect(withCell.mock.calls[0]![0]).toEqual({ rawValue: [[0, { exclusive: 50 }], 'Casual'], encoding: { kind: 'cell', fields: ['price', 'category'] } });
  });
});

describe('the last column is read off its edges, never off the host\'s order', () => {
  const ASCENDING: HeatmapCellDatum[] = [0, 50, 100, 150].flatMap((x0) => (['p', 'q'] as const).map((y) => ({ x0, x1: x0 + 50, y, count: 1 })));
  const ORDERS = {
    ascending: ASCENDING,
    descending: [...ASCENDING].reverse(),
    shuffled: [ASCENDING[4]!, ASCENDING[7]!, ASCENDING[0]!, ASCENDING[2]!, ASCENDING[6]!, ASCENDING[1]!, ASCENDING[5]!, ASCENDING[3]!],
  };
  const pressEach = (data: HeatmapCellDatum[]): unknown[] => {
    const onEmit = vi.fn<(e: ChartEmission) => void>();
    const { container } = render(<VizHeatmap viewId="heatmap" data={data} xField="price" yField="category" onEmit={onEmit} />);
    for (const x0 of [0, 50, 100, 150]) fireEvent.click(container.querySelector(`[data-cell="${x0}|q"]`)!);
    cleanup();
    return onEmit.mock.calls.map(([e]) => e.rawValue);
  };
  it.each(Object.keys(ORDERS))('cells given %s land the same range for every column, the column with the highest edges closed', (order) => {
    expect(pressEach(ORDERS[order as keyof typeof ORDERS])).toEqual([
      [[0, { exclusive: 50 }], 'q'],
      [[50, { exclusive: 100 }], 'q'],
      [[100, { exclusive: 150 }], 'q'],
      [[150, 200], 'q'],
    ]);
  });
});

describe('a cell in force is always drawn; only the cell its press would clear says so', () => {
  const GRID: HeatmapCellDatum[] = [50, 100, 150].flatMap((x0) => (['p', 'q'] as const).map((y) => ({ x0, x1: x0 + 50, y, count: 2 })));
  const held = (value: unknown) => render(
    <VizHeatmap viewId="heatmap" data={GRID} xField="price" yField="category" onEmit={vi.fn()}
      selection={selectionForView([{ viewId: 'heatmap', field: 'price × category', kind: 'cell', value, fields: ['price', 'category'] }], 'heatmap')} />,
  );
  const look = (container: HTMLElement, cell: string) => {
    const el = container.querySelector(`[data-cell="${cell}"]`)!;
    return { outlined: (el.getAttribute('class') ?? '').includes('vzf-selected'), pressed: el.getAttribute('aria-pressed'), says: el.querySelector('title')!.textContent!.split(' · ').at(-1) };
  };

  it('a closed range in force on a middle column (an old record, an agent\'s act): outlined, says select, and its press lands the bucket', () => {
    const onEmit = vi.fn<(e: ChartEmission) => void>();
    const { container } = render(
      <VizHeatmap viewId="heatmap" data={GRID} xField="price" yField="category" onEmit={onEmit}
        selection={selectionForView([{ viewId: 'heatmap', field: 'price × category', kind: 'cell', value: [[100, 150], 'q'], fields: ['price', 'category'] }], 'heatmap')} />,
    );
    expect(look(container, '100|q')).toEqual({ outlined: true, pressed: 'false', says: 'click to select' });
    fireEvent.click(container.querySelector('[data-cell="100|q"]')!);
    expect(onEmit).toHaveBeenCalledWith({ rawValue: [[100, { exclusive: 150 }], 'q'], encoding: { kind: 'cell', fields: ['price', 'category'] } });
  });

  it('the cell its press lands: outlined, says clear, and is pressed', () => {
    const { container } = held([[100, { exclusive: 150 }], 'q']);
    expect(look(container, '100|q')).toEqual({ outlined: true, pressed: 'true', says: 'click to clear' });
    expect(look(container, '100|p')).toEqual({ outlined: false, pressed: 'false', says: 'click to select' });
    expect(look(container, '150|q').outlined).toBe(false);
  });

  it('a range wider than one column: every covered cell of that row is outlined, none says clear', () => {
    const { container } = held([[50, { exclusive: 200 }], 'q']);
    for (const x0 of [50, 100, 150]) expect(look(container, `${x0}|q`)).toEqual({ outlined: true, pressed: 'false', says: 'click to select' });
    for (const x0 of [50, 100, 150]) expect(look(container, `${x0}|p`).outlined).toBe(false);
  });

  it('a date range in force is placed by its days: the column it covers is outlined', () => {
    const days: HeatmapCellDatum[] = [
      { x0: '2026-05-01', x1: '2026-05-15', y: 'q', count: 2 },
      { x0: '2026-05-15', x1: '2026-05-29', y: 'q', count: 3 },
    ];
    const { container } = render(
      <VizHeatmap viewId="heatmap" data={days} xField="date" yField="category" onEmit={vi.fn()}
        selection={selectionForView([{ viewId: 'heatmap', field: 'date × category', kind: 'cell', value: [['2026-05-01', { exclusive: '2026-05-15' }], 'q'], fields: ['date', 'category'] }], 'heatmap')} />,
    );
    expect(look(container, '2026-05-01|q')).toEqual({ outlined: true, pressed: 'true', says: 'click to clear' });
    expect(look(container, '2026-05-15|q').outlined).toBe(false);
  });

  it('a range that cannot be placed, or a point on the x side, outlines nothing', () => {
    for (const value of [[[100, null], 'q'], [[Number.NaN, 150], 'q'], [120, 'q']]) {
      const { container } = held(value);
      expect(container.querySelectorAll('.vzf-selected')).toHaveLength(0);
      cleanup();
    }
  });
});
