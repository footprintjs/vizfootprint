// @vitest-environment jsdom
/**
 * THE TABLE DRAWS A RECORDED SORT, and its header says it.
 *
 * | case                                                   | answer                                                       |
 * |--------------------------------------------------------|--------------------------------------------------------------|
 * | an order of two keys                                   | rows in that order; aria-sort on the first key only; both arrows; the order in words |
 * | one key                                                | aria-sort says it; no order line (as before)                 |
 * | a later key no row carries                             | source order, and the notice                                 |
 * | a header click on an order of several keys             | asks for that one column                                     |
 * | `RenderState.sort` (the session's typed sort)          | drawn whole over the arrangement; `null` is source order; the note is said |
 * | a person's header click, recorded through `setSort`    | one sort act; a replay draws the same order                  |
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint';
import { createSessionView, sessionSource } from '../../adapter/index.js';
import { bindRenderer, emptySelection, tableRenderer } from '../../contract/index.js';
import type { RenderState, RendererCallbacks } from '../../contract/types.js';
import { VizTable, type TableRow } from '../VizTable.js';

afterEach(cleanup);

const ROWS: TableRow[] = [
  { id: 'r0', kind: 'Home', price: 40 },
  { id: 'r1', kind: 'Office', price: 120 },
  { id: 'r2', kind: 'Home', price: 8 },
  { id: 'r3', kind: 'Office', price: null },
  { id: 'r4', kind: 'Home', price: 75 },
];
const COLUMNS = ['id', 'kind', 'price'];
const ids = () => screen.getAllByRole('row').slice(1).map((row) => row.querySelector('td')!.textContent);
const header = (field: string) => screen.getByRole('columnheader', { name: `sort by ${field}` });

describe('an order of several keys', () => {
  it('draws the rows in that order, says it, and puts aria-sort on the first key only', () => {
    render(<VizTable data={ROWS} columns={COLUMNS} sort={[{ field: 'kind', dir: 'desc' }, { field: 'price', dir: 'asc', absent: 'first' }]} onSortChange={vi.fn()} />);
    expect(ids()).toEqual(['r3', 'r1', 'r2', 'r0', 'r4']);
    expect(header('kind').getAttribute('aria-sort')).toBe('descending');
    expect(header('price').getAttribute('aria-sort')).toBe('none');
    expect(header('kind').textContent).toContain('▼');
    expect(header('price').textContent).toContain('▲');
    expect(header('id').textContent).not.toMatch(/[▲▼]/);
    const words = 'rows sorted by kind, highest first, missing last, then by price, lowest first, missing first';
    expect(screen.getByText(words).id).toBeTruthy();
    expect(screen.getByRole('table').getAttribute('aria-describedby')).toBe(screen.getByText(words).id);
  });

  it('names the columns by their labels in the words', () => {
    render(<VizTable data={ROWS} columns={COLUMNS} labels={{ price: 'Price' }} sort={[{ field: 'kind', dir: 'asc' }, { field: 'price', dir: 'desc' }]} />);
    expect(screen.getByText('rows sorted by kind, lowest first, missing last, then by Price, highest first, missing last')).toBeTruthy();
    expect(ids()).toEqual(['r4', 'r0', 'r2', 'r1', 'r3']);
  });

  it('isolates a right-to-left column name with no label in its own direction, once', () => {
    const rows = ROWS.map((r) => ({ ...r, '\u05de\u05d7\u05d9\u05e8': r.price }));
    render(<VizTable data={rows} columns={[...COLUMNS, '\u05de\u05d7\u05d9\u05e8']} sort={[{ field: 'kind', dir: 'asc' }, { field: '\u05de\u05d7\u05d9\u05e8', dir: 'desc' }]} />);
    expect(screen.getByText('rows sorted by kind, lowest first, missing last, then by \u2068\u05de\u05d7\u05d9\u05e8\u2069, highest first, missing last')).toBeTruthy();
  });

  it('isolates a right-to-left label in its own direction', () => {
    render(<VizTable data={ROWS} columns={COLUMNS} labels={{ price: 'מחיר' }} sort={[{ field: 'kind', dir: 'asc' }, { field: 'price', dir: 'desc' }]} />);
    expect(screen.getByText('rows sorted by kind, lowest first, missing last, then by ⁨מחיר⁩, highest first, missing last')).toBeTruthy();
  });

  it('one key is said by its header, as before: no order line', () => {
    render(<VizTable data={ROWS} columns={COLUMNS} sort={[{ field: 'price', dir: 'desc' }]} />);
    expect(ids()).toEqual(['r1', 'r4', 'r0', 'r2', 'r3']);
    expect(screen.getByRole('table').getAttribute('aria-describedby')).toBeNull();
    expect(screen.queryByText(/rows sorted/)).toBeNull();
  });

  it('an empty order is source order', () => {
    render(<VizTable data={ROWS} columns={COLUMNS} sort={[]} />);
    expect(ids()).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
  });

  it('a later key no row carries leaves source order and says why', () => {
    render(<VizTable data={ROWS} columns={COLUMNS} sort={[{ field: 'price', dir: 'asc' }, { field: 'weight', dir: 'asc' }]} onSortChange={vi.fn()} />);
    expect(ids()).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
    expect(screen.getByRole('status').textContent).toBe('The supplied rows do not carry the saved sort field. Rows are shown in the supplied order.');
    expect(header('price').getAttribute('aria-sort')).toBe('none');
  });

  it('a header click asks for that one column: the first key turns, another column starts ascending', () => {
    const onSortChange = vi.fn();
    const sort = [{ field: 'kind', dir: 'asc' }, { field: 'price', dir: 'desc' }] as const;
    const { rerender } = render(<VizTable data={ROWS} columns={COLUMNS} sort={sort} onSortChange={onSortChange} settledSortRequests={0} />);
    fireEvent.click(header('kind'));
    expect(onSortChange).toHaveBeenLastCalledWith({ field: 'kind', dir: 'desc' });
    rerender(<VizTable data={ROWS} columns={COLUMNS} sort={sort} onSortChange={onSortChange} settledSortRequests={1} />);
    fireEvent.click(header('price'));
    expect(onSortChange).toHaveBeenLastCalledWith({ field: 'price', dir: 'asc' });
  });

  it('without a settled count, a frame drawing the asked key closes the request, and a frame of several keys answers none', () => {
    const onSortChange = vi.fn();
    const two = [{ field: 'kind', dir: 'asc' }, { field: 'price', dir: 'desc' }] as const;
    const { rerender } = render(<VizTable data={ROWS} columns={COLUMNS} sort={two} onSortChange={onSortChange} />);
    fireEvent.click(header('price'));
    expect(onSortChange).toHaveBeenLastCalledWith({ field: 'price', dir: 'asc' });
    // the host has not drawn it yet: an order of two keys answers no one-key request, so the next click goes on from it
    rerender(<VizTable data={ROWS} columns={COLUMNS} sort={[...two]} onSortChange={onSortChange} />);
    fireEvent.click(header('price'));
    expect(onSortChange).toHaveBeenLastCalledWith({ field: 'price', dir: 'asc' });
    rerender(<VizTable data={ROWS} columns={COLUMNS} sort={{ field: 'price', dir: 'asc' }} onSortChange={onSortChange} />);
    fireEvent.click(header('price'));
    expect(onSortChange).toHaveBeenLastCalledWith({ field: 'price', dir: 'desc' });
  });
});

describe('the table renderer reads the session’s sort', () => {
  const callbacks = (): RendererCallbacks => ({ emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn(), onArrange: vi.fn() });
  const frame = (extra: Partial<RenderState>): RenderState => ({
    rows: ROWS, selection: emptySelection(), encodings: {}, hover: null, size: { width: 400, height: 240 }, theme: {}, ...extra,
  });
  function mount(cb: RendererCallbacks) {
    const el = document.createElement('div');
    document.body.append(el);
    const bound = bindRenderer(tableRenderer({ columns: COLUMNS }), el, { viewId: 'table', callbacks: cb });
    if (!bound.ok) throw Error(bound.gap.detail);
    return { el, view: bound.view };
  }

  it('draws `sort` whole over the arrangement, says the note, and reports a header click the same way', async () => {
    const cb = callbacks();
    const t = mount(cb);
    const sort = [{ field: 'kind', dir: 'asc', absent: 'last' }, { field: 'price', dir: 'desc', absent: 'last' }] as const;
    await act(async () => t.view.update(frame({ sort, arrangement: { sort: '[{"field":"id","dir":"desc"}]' } })));
    expect([...t.el.querySelectorAll('tbody tr')].map((r) => r.querySelector('td')!.textContent)).toEqual(['r4', 'r0', 'r2', 'r1', 'r3']);
    fireEvent.click(within(t.el).getByRole('columnheader', { name: 'sort by id' }));
    expect(cb.onArrange).toHaveBeenCalledWith({ property: 'sort', value: '[{"field":"id","dir":"asc"}]' });
    await act(async () => t.view.update(frame({ sort: null, sortNote: 'the sort recorded for this view is not one it can take', arrangement: { sort: '[{"field":"id","dir":"desc"}]' } })));
    expect([...t.el.querySelectorAll('tbody tr')].map((r) => r.querySelector('td')!.textContent)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
    expect(within(t.el).getByText('the sort recorded for this view is not one it can take').getAttribute('role')).toBe('status');
    await act(async () => t.view.unmount());
  });

  it('a frame without `sort` still reads the arrangement', async () => {
    const t = mount(callbacks());
    await act(async () => t.view.update(frame({ arrangement: { sort: '[{"field":"id","dir":"desc"}]' } })));
    expect(t.el.querySelector('tbody td')!.textContent).toBe('r4');
    await act(async () => t.view.unmount());
  });

  it('a person’s header click recorded through `setSort` is one sort act, and a replay draws the same order', async () => {
    const create = () => buildDashboard({ meta: { title: 'sort' }, actors: { table: { actor: 'user', label: 'Items' } }, data: { data: { rows: ROWS } }, defaultTable: 'data' }).createSession({ as: 'user' });
    const session = create();
    const store = createSessionView(sessionSource(session), { as: 'user' });
    await store.refresh();
    const pending: Promise<unknown>[] = [];
    const cb: RendererCallbacks = {
      ...callbacks(),
      onArrange: ({ value }) => {
        const asked = value === '' ? [] : (JSON.parse(value) as { field: string; dir: 'asc' | 'desc' }[]);
        pending.push(store.setSort('table', asked));
      },
    };
    const t = mount(cb);
    const draw = async (from = store) => {
      const view = from.getState().views.find((v) => v.viewId === 'table')!;
      await act(async () => t.view.update(frame({ sort: view.sort ?? null, ...(view.sortNote !== undefined ? { sortNote: view.sortNote } : {}) })));
    };
    await draw();
    fireEvent.click(within(t.el).getByRole('columnheader', { name: 'sort by price' }));
    await Promise.all(pending.splice(0));
    await draw();
    expect(session.log.records.map((r) => [r.viewId, r.value, r.cause.intent])).toEqual([
      ['layout:sort:table', '[{"field":"price","dir":"asc","absent":"last"}]', 'sorted "Items" by price, lowest first, missing last'],
    ]);
    expect(within(t.el).getByRole('columnheader', { name: 'sort by price' }).getAttribute('aria-sort')).toBe('ascending');
    expect(t.el.querySelector('tbody td')!.textContent).toBe('r2');
    await act(async () => t.view.unmount());

    const replayed = create();
    expect((await replayed.replay(session.log.records)).ok).toBe(true);
    const again = createSessionView(sessionSource(replayed), { as: 'user' });
    await again.refresh();
    const t2 = mount(callbacks());
    const view = again.getState().views.find((v) => v.viewId === 'table')!;
    await act(async () => t2.view.update(frame({ sort: view.sort ?? null })));
    expect(within(t2.el).getByRole('columnheader', { name: 'sort by price' }).getAttribute('aria-sort')).toBe('ascending');
    expect([...t2.el.querySelectorAll('tbody tr')].map((r) => r.querySelector('td')!.textContent)).toEqual(['r2', 'r0', 'r4', 'r1', 'r3']);
    await act(async () => t2.view.unmount());
  });
});
