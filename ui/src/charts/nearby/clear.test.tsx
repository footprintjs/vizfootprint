// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { createPointIndex } from 'vizfootprint/interaction';
import { linkedDef, SALES } from '../../../../src/session/rowCount.fixture.js';
import { createSessionView, sessionSource, useViewInteractions } from '../../adapter/index.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { VizScatter } from '../VizScatter.js';

polyfillPointerEvent();
afterEach(cleanup);

const rows = SALES.map(row => ({ ...row, units: 50, price: 50 }));
const data = rows.map(row => ({ id: row.id, x: row.units, y: row.price, rowIds: [row.id], row }));
const props = { data, labelField: 'id', xField: 'units', yField: 'price', width: 500, height: 300,
  domain: { x: [0, 100], y: [0, 100] } as const };

async function mount(record: boolean) {
  const session = buildDashboard(linkedDef(rows)).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  const onPick = vi.fn();
  const observer = { createIndex: createPointIndex, onPick, maxDistance: Infinity };
  function Board() {
    const { chart, clear } = useViewInteractions(view, 'A', {
      nearby: record ? { ...observer, field: 'id' } : undefined,
    });
    return <>
      <VizScatter {...props} {...chart} nearby={chart.nearby ?? observer} />
      <button type="button" onClick={() => void clear()}>Clear selection</button>
    </>;
  }
  const app = render(<Board />);
  const svg = app.container.querySelector('svg')!;
  const dot = svg.querySelector('.vzf-dot')!;
  const near = { pointerId: 1, clientX: Number(dot.getAttribute('cx')) + 5, clientY: Number(dot.getAttribute('cy')) };
  const press = (dx = 0) => act(async () => {
    fireEvent.pointerDown(svg, near);
    fireEvent.pointerUp(svg, { ...near, clientX: near.clientX + dx });
  });
  return { app, session, view, svg, press, onPick };
}

it.each(['Delete', 'Backspace'])('clears a confirmed row selection with %s even when every tap hits', async key => {
  const { app, session, view, svg, press, onPick } = await mount(true);
  expect(svg.querySelectorAll('.vzf-dot')).toHaveLength(rows.length);
  expect(svg.querySelectorAll('.vzf-point-label').length).toBeLessThan(rows.length);
  await press();
  const ids = rows.map(row => row.id);
  expect(onPick.mock.calls).toEqual([[{ markIds: ids, rowIds: ids }]]);
  expect(view.getState().selections[0]).toMatchObject({ field: 'id', value: { values: ids } });
  const control = app.getByRole('slider', { name: /Select by nearest.*Delete clears/ });
  fireEvent.focus(control);
  for (const event of [{ repeat: true }, { shiftKey: true }, { ctrlKey: true }]) {
    fireEvent.keyDown(control, { key, ...event });
  }
  expect(session.log.records).toHaveLength(1);
  await act(async () => { fireEvent.keyDown(control, { key }); });
  expect(view.getState().selections).toEqual([]);
  expect(session.log.records).toHaveLength(2);
  expect(onPick).toHaveBeenCalledOnce();
  expect(svg.querySelector('circle[r="6"]')).toBeNull();
  app.unmount();
  view.dispose();
});

it('an observer hit leaves the range in force until the host clear button is pressed', async () => {
  const { app, session, view, press, onPick } = await mount(false);
  await press(40);
  const active = view.getState().selections;
  expect(active[0]).toMatchObject({ field: 'units', kind: 'interval' });
  await press();
  expect(onPick).toHaveBeenCalledOnce();
  expect(view.getState().selections).toEqual(active);
  expect(session.log.records).toHaveLength(1);
  await act(async () => { fireEvent.click(app.getByRole('button', { name: 'Clear selection' })); });
  expect(view.getState().selections).toEqual([]);
  expect(session.log.records).toHaveLength(2);
  app.unmount();
  view.dispose();
});
