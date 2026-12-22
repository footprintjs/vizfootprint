// @vitest-environment jsdom
/**
 * A PRESSED HEATMAP CELL SELECTS THE ROWS IT COUNTS.
 *
 * A host counts a cell the canonical way (`VizHeatmap`'s header): one
 * `equalWidthBins` over every row's x fixes the columns, one `recountBins` per
 * category counts each row in exactly one column by the bin rule (`[x0, x1)`,
 * the last column `[x0, x1]`). A press used to land the closed `[x0, x1]` on
 * the x side, so it also took the rows on a column's top edge, which the next
 * column counts. It lands `binRange` now: the rows a press keeps are the rows
 * its cell counts, for every cell of every generated table.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { binLocator, equalWidthBins, recountBins } from 'vizfootprint/data';
import { buildDashboard } from 'vizfootprint/def';
import type { ChartEmission } from 'vizfootprint/selection';
import { actSentence, openOrderedHistory } from 'vizfootprint/session';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { keepPredicate, selectionForView } from '../contract/selection.js';
import { chipWords } from '../panels/SelectionChips.js';
import { VizHeatmap, type HeatmapCellDatum } from './VizHeatmap.js';

afterEach(cleanup);

/** A seeded generator (mulberry32), so a failing table is named by its seed. */
function generator(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CATEGORIES = ['a', 'b', 'c'] as const;

describe('each cell\'s press keeps exactly the rows that cell counts', () => {
  // the host's cells in edge order, reversed, and shuffled by the seed: which column is last is read off its edges
  const ORDERS = ['ascending', 'descending', 'shuffled'] as const;
  it.each(ORDERS)('generated whole numbers on both sides, cells given %s (300 seeds)', (order) => {
    for (let seed = 1; seed <= 300; seed++) {
      const next = generator(seed);
      const span = 1 + Math.floor(next() * 30);
      const rows = Array.from({ length: 1 + Math.floor(next() * 40) }, (_, i) => ({
        id: `r${String(i)}`,
        x: Math.floor(next() * span) - 10,
        y: CATEGORIES[Math.floor(next() * CATEGORIES.length)]!,
      }));
      const bins = equalWidthBins(rows.map((r) => r.x), { buckets: 1 + Math.floor(next() * 8) });
      const at = binLocator(bins);
      // the host's cells: the shared columns, recounted per category
      const counted: HeatmapCellDatum[] = CATEGORIES.flatMap((y) => recountBins(bins, rows.filter((r) => r.y === y).map((r) => r.x)).bins.map((b) => ({ x0: b.x0, x1: b.x1, y, count: b.count })));
      const cells = order === 'ascending' ? counted : order === 'descending' ? [...counted].reverse() : counted.map((c) => [next(), c] as const).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
      const emitted: ChartEmission[] = [];
      const { container } = render(<VizHeatmap data={cells} xField="x" yField="y" onEmit={(e) => emitted.push(e)} />);
      for (const cell of cells) {
        const column = bins.bins.findIndex((b) => b.x0 === cell.x0);
        // the rows this cell counts, by the one counting rule
        const counted = rows.filter((r) => r.y === cell.y && at(r.x) === column).map((r) => r.id);
        expect(counted).toHaveLength(cell.count);
        fireEvent.keyDown(container.querySelector(`[data-cell="${String(cell.x0)}|${cell.y}"]`)!, { key: 'Enter' });
        const pressed = emitted.at(-1)!.rawValue;
        const keep = keepPredicate(selectionForView([{ viewId: 'other', field: 'x × y', kind: 'cell', value: pressed, fields: ['x', 'y'] }], 'heatmap'));
        expect(rows.filter(keep).map((r) => r.id), `${order}, seed ${String(seed)}, column ${String(column)} of ${String(bins.bins.length)}, row ${cell.y}: ${JSON.stringify(pressed)}`).toEqual(counted);
      }
      cleanup();
    }
  });
});

describe('a press through a real session', () => {
  const ROWS = [
    { id: 'a', price: 0, category: 'Formal' },
    { id: 'b', price: 50, category: 'Formal' },
    { id: 'c', price: 50, category: 'Casual' },
    { id: 'd', price: 100, category: 'Formal' },
  ];
  it('a middle column lands its bucket with the top edge left out; the record, the chip and the sentence say it; a second press clears it', async () => {
    const session = buildDashboard({
      data: { d: { rows: ROWS, key: 'id' } },
      defaultTable: 'd',
      actors: { heatmap: { actor: 'user', label: 'Price by kind' } },
      encodings: [{ viewId: 'heatmap', chartKind: 'heatmap', channels: ['x', 'y'], initial: { x: 'price', y: 'category' } }],
    }).createSession();
    const history = openOrderedHistory(session, { stream: 'heatmap', generation: 'one', dataRevision: 'rows' });
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    const bins = equalWidthBins(ROWS.map((r) => r.price), { buckets: 2 });
    const cells = ['Formal', 'Casual'].flatMap((y) => recountBins(bins, ROWS.filter((r) => r.category === y).map((r) => r.price)).bins.map((b) => ({ x0: b.x0, x1: b.x1, y, count: b.count })));
    const draw = () => <VizHeatmap viewId="heatmap" data={cells} xField="price" yField="category" selection={selectionForView(view.getState().selections, 'heatmap')} onEmit={(e) => void view.emit('heatmap', e)} />;
    const press = async (cell: string) => {
      await act(async () => {
        fireEvent.click(document.querySelector(`[data-cell="${cell}"]`)!);
      });
      await act(async () => {
        await view.refresh();
      });
    };
    const mounted = render(draw());
    await press('0|Formal');
    const record = session.log.records.at(-1)!;
    expect([record.kind, record.fields, record.value, record.predicateSQL]).toEqual(['cell', ['price', 'category'], [[0, { exclusive: 50 }], 'Formal'], `((("price" >= 0) AND ("price" < 50)) AND ("category" IN ('Formal')))`]);
    // the row on the top edge (b, 50) is the next column's: the press keeps only what its cell counts
    expect(ROWS.filter(keepPredicate(selectionForView(view.getState().selections, 'other'))).map((r) => r.id)).toEqual(['a']);
    expect(chipWords(view.getState().selections.find((s) => s.viewId === 'heatmap')!)).toBe('price at least 0, less than 50 and category = Formal');
    expect(actSentence(history.at(history.length - 1) as never)).toBe('user: price at least 0, less than 50 and category = Formal');
    // the cell in force is outlined, and a press on it clears the cell
    mounted.rerender(draw());
    expect(document.querySelector('[data-cell="0|Formal"]')!.getAttribute('aria-pressed')).toBe('true');
    await press('0|Formal');
    expect(session.log.records.at(-1)!.value).toBeNull();
    // the last column keeps its top edge: today's bytes
    mounted.rerender(draw());
    await press('50|Formal');
    expect(session.log.records.at(-1)!.value).toEqual([[50, 100], 'Formal']);
    expect(ROWS.filter(keepPredicate(selectionForView(view.getState().selections, 'other'))).map((r) => r.id)).toEqual(['b', 'd']);
  });
});

it('knows a row held as a plain day, and a second press releases it', () => {
  const sent: unknown[] = [];
  const cells = [0, 1].map((n) => ({ x0: 0, x1: 10, y: `day ${String(n)}`, yCell: new Date(n * 86_400_000), count: 1 }));
  const draw = (value: unknown) => <VizHeatmap viewId="heat" xField="x" yField="day" data={cells} onEmit={(e) => sent.push(e.rawValue)}
    selection={selectionForView([{ viewId: 'heat', field: 'x', fields: ['x', 'day'], kind: 'cell', value } as never], 'heat')} />;
  const { rerender } = render(draw(null));
  const pressed = () => [...document.querySelectorAll('[data-cell]')].map((cell) => cell.getAttribute('aria-pressed'));
  fireEvent.click(document.querySelector('[data-cell="0|day 1"]')!);
  const [across] = sent[0] as [unknown, unknown];
  rerender(draw([across, '1970-01-02']));
  expect(pressed()).toEqual(['false', 'true']);
  fireEvent.click(document.querySelector('[data-cell="0|day 1"]')!);
  expect(sent[1]).toBeNull();
});
