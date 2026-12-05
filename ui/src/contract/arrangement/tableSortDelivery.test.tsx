// @vitest-environment jsdom
import { act, fireEvent, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint';
import { openOrderedHistory } from 'vizfootprint/session';
import { createSessionView, sessionSource } from '../../adapter/index.js';
import { bindRenderer, emptySelection, tableRenderer } from '../index.js';
import type { RendererArrangement, RendererCallbacks } from '../types.js';

const rows = [{ id: 'b' }, { id: 'a' }];
const asc = '[{"field":"id","dir":"asc"}]';
const desc = '[{"field":"id","dir":"desc"}]';

function setup(onArrange?: RendererCallbacks['onArrange']) {
  const session = buildDashboard({ actors: {}, data: { items: { rows } } }).createSession();
  const history = openOrderedHistory(session, { stream: 'headers', generation: 'one', dataRevision: 'one' });
  const store = createSessionView(sessionSource(session));
  const el = document.createElement('div');
  const result = bindRenderer(tableRenderer({ columns: ['id'] }), el, {
    viewId: 'items', callbacks: { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn(), onArrange },
  });
  if (!result.ok) throw Error(result.gap.detail);
  const view = result.view;
  return {
    el, history,
    header: () => within(el).getByRole('columnheader'),
    async draw(settledSortRequests?: number) {
      const { layouts } = await session.overview();
      act(() => { view.update({ rows, selection: emptySelection(), encodings: {}, hover: null,
        size: { width: 400, height: 240 }, theme: {}, arrangement: layouts?.['table:items'] ?? {}, settledSortRequests }); });
    },
    refuse: (change: RendererArrangement) => store.setLayoutNote({ scope: 'table:items', prop: change.property, value: change.value, words: ' ' }),
    async write(change: RendererArrangement) {
      expect(await store.setLayoutNote({ scope: 'table:items', prop: change.property, value: change.value, words: 'Sort items' }))
        .toEqual({ ok: true });
    },
    close() { act(() => view.unmount()); store.dispose(); },
  };
}

it('advances rapid gestures while painting only the order received from the host', async () => {
  const requests: RendererArrangement[] = [];
  const host = setup(change => { requests.push(change); });
  try {
    await host.draw();
    fireEvent.click(host.header());
    fireEvent.keyDown(host.header(), { key: 'Enter' });
    expect(requests.map(r => r.value)).toEqual([asc, desc]);
    expect(host.header().getAttribute('aria-sort')).toBe('none');
    expect(host.history.length).toBe(0);
    await host.write(requests[0]!);
    await host.draw();
    expect(host.header().getAttribute('aria-sort')).toBe('ascending');
    fireEvent.keyDown(host.header(), { key: ' ' });
    expect(requests[2]).toEqual({ property: 'sort', value: '' });
    await host.write(requests[1]!);
    await host.write(requests[2]!);
    await host.draw();
    expect(host.header().getAttribute('aria-sort')).toBe('none');
    expect(host.history.length).toBe(3);
    for (const [i, value] of [asc, desc, ''].entries()) {
      expect(host.history.at(i)).toMatchObject({ by: 'user', viewId: 'layout:table:items', field: 'sort', value });
    }
  } finally { host.close(); }
});

// Asc + desc before a frame: the first lands; the second either lands or is refused.
// An intermediate frame retires only the first. A final frame retires both in either case.
it.each([true, false])('cycles from the settled batch frame after a refused second write: %s', async (refused) => {
  const requests: RendererArrangement[] = [];
  const host = setup(request => { requests.push(request); });
  try {
    await host.draw(0);
    fireEvent.click(host.header());
    fireEvent.keyDown(host.header(), { key: 'Enter' });
    expect(requests.map(r => r.value)).toEqual([asc, desc]);
    await host.write(requests[0]!);
    if (refused) expect(await host.refuse(requests[1]!)).toMatchObject({ ok: false });
    else await host.write(requests[1]!);
    await host.draw(2);
    expect(host.header().getAttribute('aria-sort')).toBe(refused ? 'ascending' : 'descending');
    expect(host.history.length).toBe(refused ? 1 : 2);
    fireEvent.keyDown(host.header(), { key: ' ' });
    expect(requests[2]!.value).toBe(refused ? desc : '');
    await host.write(requests[2]!);
    await host.draw(3);
    expect(host.header().getAttribute('aria-sort')).toBe(refused ? 'descending' : 'none');
    expect(host.history.length).toBe(refused ? 2 : 3);
  } finally { host.close(); }
});

it('retains later requests across repeated intermediate frames, including an unchanged frame', async () => {
  const requests: RendererArrangement[] = [];
  const host = setup(request => { requests.push(request); });
  try {
    await host.draw(0);
    fireEvent.click(host.header());
    await host.draw(0);
    fireEvent.keyDown(host.header(), { key: 'Enter' });
    await host.write(requests[0]!);
    await host.draw(1);
    await host.draw(1);
    expect(host.header().getAttribute('aria-sort')).toBe('ascending');
    fireEvent.keyDown(host.header(), { key: ' ' });
    expect(requests.map(r => r.value)).toEqual([asc, desc, '']);
  } finally { host.close(); }
});

it('starts again from the authoritative order when the host declines and redraws', async () => {
  const writer = vi.fn();
  const host = setup(writer);
  try {
    await host.draw();
    fireEvent.click(host.header());
    await host.draw();
    fireEvent.click(host.header());
    expect(writer.mock.calls).toEqual([[{ property: 'sort', value: asc }], [{ property: 'sort', value: asc }]]);
    expect(host.history.length).toBe(0);
  } finally { host.close(); }
});

it('exposes the saved direction and column name without offering an inert header action', async () => {
  const host = setup();
  try {
    await host.write({ property: 'sort', value: asc });
    await host.draw();
    const th = within(host.el).getByRole('columnheader', { name: 'id' });
    expect(th.getAttribute('aria-sort')).toBe('ascending');
    expect(th.tabIndex).toBe(-1);
    expect(within(host.el).getByRole('table').getAttribute('aria-label')).not.toMatch(/click a header|sortable/i);
    expect(host.el.querySelector('tbody td')?.textContent).toBe('a');
    fireEvent.click(th);
    expect(fireEvent.keyDown(th, { key: 'Enter' })).toBe(true);
    expect(th.getAttribute('aria-sort')).toBe('ascending');
    expect(host.history.length).toBe(1);
  } finally { host.close(); }
});
