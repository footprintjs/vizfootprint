// @vitest-environment jsdom
// Case                        | Before          | After
// Click, Enter, Space         | local order     | asc, desc, clear with one act each
// Change column, fresh mount  | lost on reopen  | exact field and direction restored
// Selecting a row             | point emission  | same emission, no arrangement
import { act, fireEvent, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint';
import { openOrderedHistory, restoreOrderedHistory } from 'vizfootprint/session';
import { createSessionView, sessionSource } from '../../adapter/index.js';
import { bindRenderer, emptySelection, tableRenderer } from '../index.js';
import type { RendererCallbacks } from '../types.js';

const rows = [{ id: 'b', units: 1 }, { id: 'a', units: 2 }];
const identity = { stream: 'items', generation: 'one', dataRevision: 'one' };

const cases = [
  { label: 'inline rows', items: { rows } },
  { label: 'declared columns', items: { rows, columns: { id: { type: 'string' as const }, units: { type: 'number' as const } } } },
];

it.each(cases)('records each header gesture and restores its order with $label', async ({ items }) => {
  const create = () => buildDashboard({ actors: {}, data: { items } }).createSession();
  const session = create();
  const history = openOrderedHistory(session, identity);
  const store = createSessionView(sessionSource(session));
  const pending: Promise<unknown>[] = [];
  const callbacks: RendererCallbacks = {
    emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn(),
    onArrange: ({ property, value }) => {
      pending.push(store.setLayoutNote({ scope: 'table:items', prop: property, value, words: 'Sort items' }));
    },
  };
  function mount() {
    const el = document.createElement('div');
    const result = bindRenderer(tableRenderer({ columns: ['id', 'units'] }), el, { viewId: 'items', callbacks });
    if (!result.ok) throw Error(result.gap.detail);
    return { el, view: result.view };
  }
  let table = mount();
  async function draw(viewSession: typeof session) {
    const overview = await viewSession.overview();
    await act(async () => { table.view.update({
      rows, selection: emptySelection(), encodings: {}, hover: null, size: { width: 400, height: 240 },
      theme: {}, arrangement: overview.layouts?.['table:items'] ?? {},
    }); });
  }
  try {
    await draw(session);
    for (const [i, [field, gesture, dir, first]] of ([
      ['id', 'click', 'ascending', 'a'], ['id', 'Enter', 'descending', 'b'],
      ['id', ' ', 'none', 'b'], ['units', 'click', 'ascending', 'b'],
      ['id', 'Enter', 'ascending', 'a'],
    ] as const).entries()) {
      const header = within(table.el).getByRole('columnheader', { name: 'sort by ' + field });
      if (gesture === 'click') fireEvent.click(header);
      else fireEvent.keyDown(header, { key: gesture });
      await Promise.all(pending.splice(0));
      expect(history.length).toBe(i + 1);
      const value = dir === 'none' ? '' : JSON.stringify([{ field, dir: dir === 'ascending' ? 'asc' : 'desc' }]);
      expect(history.at(i)).toMatchObject({ by: 'user', viewId: 'layout:table:items', field: 'sort', value });
      await draw(session);
      expect(header.getAttribute('aria-sort')).toBe(dir);
      expect(table.el.querySelector('tbody td')?.textContent).toBe(first);
    }
    fireEvent.click(within(table.el).getByRole('row', { name: 'row a' }));
    expect(callbacks.emit).toHaveBeenCalledTimes(1);
    expect(history.length).toBe(5);
    await act(async () => table.view.unmount());
    const checkpoint = await history.checkpoint();
    const cold = await restoreOrderedHistory(create, identity, checkpoint.body, checkpoint.sha256);
    table = mount();
    await draw(cold.session);
    expect(within(table.el).getByRole('columnheader', { name: 'sort by id' }).getAttribute('aria-sort')).toBe('ascending');
    expect(table.el.querySelector('tbody td')?.textContent).toBe('a');
    expect(cold.at(4)).toEqual(history.at(4));
    expect(cold.length).toBe(5);
    expect(pending).toHaveLength(0);
  } finally {
    await act(async () => table.view.unmount());
  }
});
