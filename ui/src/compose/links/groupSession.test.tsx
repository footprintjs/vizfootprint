// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/agent';
import {
  VizBar, VizHistogram, createDashboardHover, createSessionView, histogramMarks,
  sessionSource, useViewInteractions,
} from '../../index.js';
import { createRecordLinks } from './index.js';

afterEach(cleanup);

it('keeps preview out of history, then uses the same bin membership for one filter and replay', async () => {
  const rows = [{ id: 'a', cost: 0 }, { id: 'b', cost: 5 }, { id: 'c', cost: 10 }];
  const session = buildDashboard({
    data: { orders: { key: 'id', rows } },
    defaultTable: 'orders',
    actors: { sizes: { actor: 'user' }, details: { actor: 'user' } },
    encodings: [
      { viewId: 'sizes', chartKind: 'histogram', channels: ['x'], initial: { x: 'cost' } },
      { viewId: 'details', chartKind: 'bar', channels: ['category'], initial: { category: 'id' } },
    ],
  }).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  const hover = createDashboardHover(), links = createRecordLinks();
  const { marks } = histogramMarks({ rows, encodings: { x: 'cost' }, buckets: 2 });
  let write: Promise<unknown> | undefined;
  function Pair() {
    const source = useViewInteractions(view, 'sizes', { hover });
    const target = useViewInteractions(view, 'details');
    return <>
      <VizHistogram viewId="sizes" data={marks} field="cost" selection={source.selection}
        hover={source.hover} onEmit={e => { write = source.onEmit(e); }}
        recordRef={bin => links.bindGroup('sizes', bin.x0, {
          target: 'details', members: bin.rowIds, count: bin.count,
        })}/>
      <VizBar viewId="details" recordRef={row => links.bind('details', row.category)}
        data={rows.filter(target.keep).map(row => ({ category: row.id, count: row.cost }))}/>
    </>;
  }
  const rendered = render(<Pair/>);
  const bins = rendered.container.querySelectorAll<HTMLElement>('[data-bucket]');
  const visible = () => rendered.container.querySelectorAll('.vzf-barrect').length;
  fireEvent.focusIn(bins[1]!);
  expect(hover.get()).toMatchObject({ table: 'orders', ids: ['b', 'c'] });
  expect(links.point('sizes', 0)).toBe(true);
  expect(hover.get()).toMatchObject({ table: 'orders', ids: ['b', 'c'] });
  links.clear();
  fireEvent.focusOut(bins[1]!);
  expect(hover.get()).toBeNull();
  expect(visible()).toBe(3);
  expect(session.log.records).toHaveLength(0);
  async function press(bin: HTMLElement) {
    await act(async () => {
      fireEvent.keyDown(bin, { key: 'Enter' });
      expect(await write).toMatchObject({ ok: true });
    });
  }
  await press(bins[1]!);
  expect(visible()).toBe(2);
  expect(session.log.records).toHaveLength(1);
  expect(links.point('sizes', 0)).toBe(false);
  expect(links.point('sizes', 5)).toBe(true);
  const first = session.cursor()!;
  await press(bins[0]!);
  expect(visible()).toBe(1);
  expect(links.point('sizes', 5)).toBe(false);
  await act(async () => { await view.seek(first); });
  expect(visible()).toBe(2);
  expect(links.point('sizes', 5)).toBe(true);
  expect(session.log.records).toHaveLength(2);
  expect(session.cursor()).toBe(first);
  links.dispose();
});
