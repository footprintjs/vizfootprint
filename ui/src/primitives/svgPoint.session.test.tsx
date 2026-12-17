// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { createPointIndex } from 'vizfootprint/interaction';
import type { ChartEmission } from 'vizfootprint/selection';
import { createSessionView, sessionSource } from '../adapter/index.js';
import { selectionForView } from '../contract/selection.js';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { VizScatter } from '../charts/VizScatter.js';

polyfillPointerEvent();

it('one rotated brush filters the authorized rows once and replays at the marks after resize', async () => {
  const rows = [19, 20, 50, 80, 81].map(x => ({ id: String(x), x, y: 50 }));
  const dashboard = buildDashboard({
    defaultTable: 'data',
    data: { data: { rows, columns: { id: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' } } } },
    actors: { plot: { actor: 'user' }, detail: { actor: 'user' } },
    encodings: [{ viewId: 'plot', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'x', y: 'y' } }],
  });
  const session = dashboard.createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  const emitted: ChartEmission[] = [];
  const onPick = vi.fn();
  const draw = (width: number) => <VizScatter viewId="plot" data={rows} width={width} height={300}
    domain={{ x: [0, 100], y: [0, 100] }}
    selection={selectionForView(store.getState().selections, 'plot')}
    nearby={{ createIndex: createPointIndex, onPick }} onEmit={e => { emitted.push(e); }} />;
  const selected = async () => {
    const result = await session.viewQuery({ table: 'data', viewId: 'detail' });
    if (!result.ok) throw new Error(JSON.stringify(result));
    return result.rows.map(row => row.id);
  };
  await store.refresh();
  const view = render(draw(400));
  try {
    const svg = view.container.querySelector('svg')!;
    svg.getScreenCTM = () => ({ inverse: () => ({ a: 0, b: -1, c: 1, d: 0, e: 0, f: 300 }) }) as DOMMatrix;
    fireEvent.pointerDown(svg, { clientX: 150, clientY: 118 });
    fireEvent.pointerUp(svg, { clientX: 150, clientY: 316 });
    expect(onPick).not.toHaveBeenCalled();
    expect(emitted).toHaveLength(1);
    expect((await store.emit('plot', emitted[0]!, 'brush')).ok).toBe(true);
    expect(store.getState().commits).toHaveLength(1);
    const id = store.getState().commits[0]!.id;
    expect(await selected()).toEqual(['20', '50', '80']);
    expect((await store.emit('plot', { rawValue: null, encoding: { kind: 'interval', field: 'x' } })).ok).toBe(true);
    expect(await selected()).toHaveLength(5);
    expect((await store.seek(id)).ok).toBe(true);
    view.rerender(draw(700));
    expect(await selected()).toEqual(['20', '50', '80']);
    const held = svg.querySelector('rect.vzf-brush[data-brush="in-force"]')!;
    const dots = svg.querySelectorAll('.vzf-dot');
    const left = Number(held.getAttribute('x'));
    expect(left).toBeCloseTo(Number(dots[1]!.getAttribute('cx')));
    expect(left + Number(held.getAttribute('width'))).toBeCloseTo(Number(dots[3]!.getAttribute('cx')));
    expect(emitted).toHaveLength(1);
  } finally {
    view.unmount();
    store.dispose();
    await dashboard.close();
  }
});
