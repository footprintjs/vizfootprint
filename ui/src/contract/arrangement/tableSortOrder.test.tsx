// @vitest-environment jsdom
/**
 * Case | 4.0.0 | Expected
 * Ascending or descending, mixed values and blanks | table and data window disagree | identical row IDs and stable ties
 * Multiple saved keys | displayed without a sort or explanation | input row order with an accessible explanation
 * Explicit blank placement | silently applied as an ordinary header sort | input row order with an accessible explanation
 * Unreadable saved value | silent source order | input row order with an accessible explanation
 * Recorded sort cleared or replaced | redraw | redraw without the earlier explanation or an extra act
 */
import { act, fireEvent, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint';
import type { SortSpec } from 'vizfootprint/data';
import { openOrderedHistory } from 'vizfootprint/session';
import { createSessionView, sessionSource } from '../../adapter/index.js';
import { bindRenderer, emptySelection, tableRenderer } from '../index.js';

const rows = [
  { id: 'null', cell: null }, { id: 'text', cell: '100' }, { id: 'ten', cell: 10 },
  { id: 'two', cell: 2 }, { id: 'missing' }, { id: 'false', cell: false },
  { id: 'two-again', cell: 2 }, { id: 'empty-string', cell: '' },
];

function openTable(typed = false) {
  const source = typed
    ? { rows, columns: { id: { type: 'string' as const }, cell: { role: 'dimension' as const } } }
    : { rows };
  const dashboard = buildDashboard({ actors: {}, data: { items: source } });
  const session = dashboard.createSession();
  const history = openOrderedHistory(session, { stream: 'sort', generation: 'one', dataRevision: 'one' });
  const store = createSessionView(sessionSource(session));
  const el = document.body.appendChild(document.createElement('div'));
  const emit = vi.fn();
  const binding = bindRenderer(tableRenderer({ columns: ['id', 'cell'] }), el, {
    viewId: 'items', callbacks: { emit, hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() },
  });
  if (!binding.ok) throw Error(binding.gap.detail);
  return {
    el, session, history, emit,
    ids: () => Array.from(el.querySelectorAll<HTMLTableRowElement>('tbody tr')).map(row => row.cells[0]!.textContent),
    async save(value: string) {
      expect(await store.setLayoutNote({ scope: 'table:items', prop: 'sort', value, words: 'Set table order' })).toEqual({ ok: true });
      const arrangement = (await session.overview()).layouts?.['table:items'];
      act(() => binding.view.update({
        rows, selection: emptySelection(), encodings: {}, hover: null,
        size: { width: 480, height: 280 }, theme: {}, arrangement,
      }));
    },
    close() {
      act(() => binding.view.unmount());
      store.dispose();
      el.remove();
    },
  };
}

it.each([
  { dir: 'asc', typed: false }, { dir: 'desc', typed: false },
  { dir: 'asc', typed: true }, { dir: 'desc', typed: true },
] as const)('draws the data window’s $dir mixed-value order (declared columns: $typed)', async ({ dir, typed }) => {
  const table = openTable(typed);
  try {
    const sort: SortSpec[] = [{ field: 'cell', dir }];
    await table.save(JSON.stringify(sort));
    const result = await table.session.viewQuery({ table: 'items', columns: ['id', 'cell'], sort });
    if (!result.ok) throw Error(result.rejected);
    const expected = dir === 'asc'
      ? ['two', 'two-again', 'ten', 'false', 'empty-string', 'text', 'null', 'missing']
      : ['text', 'empty-string', 'false', 'ten', 'two', 'two-again', 'null', 'missing'];
    expect(result.rows.map(row => row.id)).toEqual(expected);
    expect(table.ids()).toEqual(expected);
    expect(within(table.el).getByRole('table').hasAttribute('aria-describedby')).toBe(false);
    fireEvent.click(within(table.el).getByRole('row', { name: 'row two-again' }));
    expect(table.emit).toHaveBeenCalledWith({ rawValue: 'two-again', encoding: { kind: 'point', field: 'id' } });
    expect(table.history.at(0)).toMatchObject({ field: 'sort', value: JSON.stringify(sort) });
    expect(table.history.length).toBe(1);
  } finally { table.close(); }
});

it.each([
  ['multiple keys', '[{"field":"cell","dir":"asc"},{"field":"id","dir":"desc"}]', /multiple sort keys/i],
  ['blanks first', '[{"field":"cell","dir":"asc","absent":"first"}]', /explicit blank placement/i],
  ['blanks last', '[{"field":"cell","dir":"desc","absent":"last"}]', /explicit blank placement/i],
  ['unreadable value', 'other-format', /could not read the saved sort/i],
] as const)('explains a saved order with %s and removes the explanation when cleared', async (_, value, reason) => {
  const table = openTable();
  try {
    await table.save(value);
    const screen = within(table.el);
    const notice = screen.getByText(reason);
    expect(notice.getAttribute('role')).toBe('status');
    expect(screen.getByRole('table', { description: reason })).toBeTruthy();
    expect(table.ids()).toEqual(rows.map(row => row.id));
    expect(screen.getAllByRole('columnheader').every(header => header.getAttribute('aria-sort') === 'none')).toBe(true);
    expect(table.history.at(0)).toMatchObject({ field: 'sort', value });
    await table.save('');
    expect(screen.queryByText(reason)).toBeNull();
    expect(table.ids()).toEqual(rows.map(row => row.id));
    expect(table.history.length).toBe(2);
  } finally { table.close(); }
});
