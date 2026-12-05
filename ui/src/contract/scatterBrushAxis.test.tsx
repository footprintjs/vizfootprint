// @vitest-environment jsdom
/**
 * Case | Released scatter | With the requested brush axis
 * omitted or explicit x | horizontal interval, vertical motion clears | same
 * y, drag either direction | clear on x | one ordered range on the bound y field
 * y, tap after a drag | clear on x | clear on y and remove the band
 * canceled y drag | x tap handling | no selection or clear
 * y on a point layer | follows x | same y gesture at the owning layer
 * Bounds come from the two plotted rows at their actual SVG positions.
 */
import { expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource, viewFrameFor, type ViewFrameRequest } from '../adapter/index.js';
import { emptySelection, layeredRenderer, scatterRenderer, RENDERER_PROTOCOL_VERSION } from './index.js';
import { polyfillPointerEvent } from './pointerEvent.coverage.helpers.js';

polyfillPointerEvent();

it.each([
  { axis: undefined, reverse: false, layered: false, typed: false },
  { axis: 'x', reverse: true, layered: false, typed: true },
  { axis: 'y', reverse: false, layered: false, typed: true },
  { axis: 'y', reverse: true, layered: false, typed: false },
  { axis: 'y', reverse: false, layered: true, typed: false },
] as const)('brushes $axis in data space (reverse=$reverse, layered=$layered, typed=$typed)', async ({ axis, reverse, layered, typed }) => {
  const rows = [{ units: 10, price: 5 }, { units: 20, price: 8 }];
  const encodings = { x: 'units', y: 'price' };
  const columns = { units: { type: 'number' as const }, price: { type: 'number' as const } };
  const spec = { layerId: 'points', table: 'data', chartKind: 'point', channels: ['x', 'y'], initial: encodings };
  const dashboard = buildDashboard({ defaultTable: 'data', data: { data: { rows, ...(typed ? { columns } : {}) } },
    actors: { view: { actor: 'user' } }, encodings: [{ viewId: 'view', chartKind: 'scatter', channels: ['x','y'], initial: encodings,
      ...(layered ? { layers: [spec] } : {}) }] });
  const session = dashboard.createSession();
  const store = createSessionView(sessionSource(session));
  const options = axis === undefined ? {} : { brushAxis: axis };
  const renderer = layered ? layeredRenderer({ layers: { points: { kind: 'point', ...options } } }) : scatterRenderer(options);
  const el = document.createElement('div');
  const emit = vi.fn();
  const mounted = renderer.mount(el, { viewId: 'view', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit, hover() {}, navigate() {}, reencodeRequest() {} } });
  try {
    await store.refresh();
    const state = store.getState();
    const query = await session.viewQuery({ viewId: 'view', table: 'data' });
    expect(query.ok).toBe(true);
    if (!query.ok) throw Error(JSON.stringify(query));
    const frame = await viewFrameFor(session, { viewId: 'view', table: 'data', chartKind: 'scatter',
      encodings, columns: state.columns as ViewFrameRequest['columns'] });
    mounted.update({ rows: query.rows, encodings, frame, selection: emptySelection('view'), hover: null,
      size: { width: 400, height: 300 }, theme: {}, ...(layered ? { layers: [{...spec, rows:query.rows, encodings}] } : {}) });
    const svg = el.querySelector<SVGSVGElement>('svg.vzf-scatter')!;
    // A layer may be letterboxed. Its actual SVG transform maps clientY to chart units.
    if (layered) Object.defineProperty(svg, 'getScreenCTM', { value: () => ({
      inverse: () => ({ transformPoint: ({ y }: { y: number }) => ({ y: (y - 40) / 2 }) }),
    }) });
    if (reverse && axis === 'y') vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 40, width: 800, height: 600,
    } as DOMRect);
    const scaled = layered || (reverse && axis === 'y');
    const points = [...svg.querySelectorAll('circle.vzf-dot')];
    const vertical = axis === 'y';
    const position = (circle: Element) => ({
      clientX: vertical ? 200 : Number(circle.getAttribute('cx')),
      clientY: vertical ? Number(circle.getAttribute('cy')) * (scaled ? 2 : 1) + (scaled ? 40 : 0) : 120, pointerId: 1,
    });
    const start = position(points[reverse ? 1 : 0]!);
    const finish = position(points[reverse ? 0 : 1]!);
    if (vertical) {
      fireEvent.pointerDown(svg, start);
      fireEvent.pointerMove(svg, finish);
      fireEvent.pointerCancel(svg, finish);
      expect(emit).not.toHaveBeenCalled();
      expect(svg.querySelector('.vzf-brush')).toBeNull();
    }
    fireEvent.pointerDown(svg, start);
    fireEvent.pointerMove(svg, finish);
    const band = svg.querySelector('rect.vzf-brush')!;
    expect(Number(band.getAttribute(vertical ? 'height' : 'width'))).toBeCloseTo(vertical ? Math.abs(start.clientY - finish.clientY) / (scaled ? 2 : 1) : Math.abs(start.clientX - finish.clientX));
    fireEvent.pointerUp(svg, finish);
    const encoding = { kind: 'interval', field: vertical ? 'price' : 'units' };
    expect(emit).toHaveBeenCalledTimes(1);
    const body = emit.mock.calls[0]![0];
    expect(body.encoding).toEqual(encoding);
    const values = vertical ? [5, 8] : [10, 20];
    expect(body.rawValue[0]).toBeCloseTo(values[0]!);
    expect(body.rawValue[1]).toBeCloseTo(values[1]!);
    expect((await store.emit(layered ? 'view~points' : 'view', body)).ok).toBe(true);
    fireEvent.pointerDown(svg, finish);
    fireEvent.pointerUp(svg, finish);
    expect(emit).toHaveBeenCalledTimes(2);
    expect(emit.mock.calls[1]![0]).toEqual({rawValue: null, encoding});
    expect(svg.querySelector('.vzf-brush')).toBeNull();
  } finally { mounted.unmount(); store.dispose(); await dashboard.close(); }
});
