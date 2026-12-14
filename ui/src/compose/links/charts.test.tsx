// @vitest-environment jsdom
import { fireEvent, render, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VizBar, VizMap, bindRenderer, mapRenderer, barRenderer, emptySelection, createDashboardContext, type GeoFeatureCollection } from '../../index.js';
import { locatePort, type MarkFrame } from '../../contract/locate.js';
import { createRecordLinks } from './index.js';

const geo: GeoFeatureCollection = { type: 'FeatureCollection', features: [
  { type: 'Feature', properties: { name: 'Ras Al Khaimah' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } },
] };
afterEach(cleanup);

it('preserves chart selection while matching aliases and reordered labels by local row identity', () => {
  const links = createRecordLinks();
  const emit = vi.fn();
  const data = [{ category: 'RAK', count: 4, rowIds: ['RK'] }, { category: 'Unlisted', count: 3 }];
  const draw = (flip: boolean) => <>
    <VizBar data={flip ? [data[1]!, { ...data[0]!, category: 'Other spelling' }] : data}
      recordRef={d => links.bind('bar', d.rowIds?.[0])} onEmit={emit}/>
    <VizMap regionField="area" geo={geo} data={[{ region: 'Ras Al Khaimah', value: 4 }]}
      recordRef={name => links.bind('map', name === 'Ras Al Khaimah' ? 'RK' : null)} onEmit={emit}/>
  </>;
  const view = render(draw(false));
  const marked = () => view.container.querySelectorAll('[data-vzf-preview]');
  const path = view.container.querySelector('path')!;
  fireEvent.pointerEnter(path);
  expect(marked()).toHaveLength(2);
  view.rerender(draw(true));
  expect(marked()).toHaveLength(0);
  const next = view.getByRole('button', { name: /Other spelling/ });
  next.setAttribute('aria-label', 'localized');
  fireEvent.pointerEnter(next.parentElement!);
  expect(marked()).toHaveLength(2);
  expect(emit).not.toHaveBeenCalled();
  fireEvent.keyDown(next, { key: 'Enter' });
  expect(emit).toHaveBeenCalledTimes(1);
  view.unmount();
  expect(links.point('map', 'RK')).toBe(false);
});

it('links grouped subslots by their separate typed keys and keeps the mark reader mounted', () => {
  const links = createRecordLinks();
  const attach = vi.fn(() => vi.fn());
  const view = render(<VizBar data={[{ category: 'A', group: 'x', count: 3 }, { category: 'A', group: 'y', count: 12 }]}
    groupField="unit" markScreen={{ attach }} recordRef={d => links.bind('group', String(d.group))}/>);
  expect(attach).toHaveBeenCalledTimes(1);
  expect(links.point('group', 'y')).toBe(true);
  expect(view.container.querySelector('[data-vzf-preview]')?.getAttribute('aria-label')).toContain('A, y');
  view.unmount();
});

it.each([true, false])('bridges a planar map and a category renderer with includeValues=%s', includeValues => {
  const links = createRecordLinks();
  const dashboardContext = createDashboardContext({ includeValues });
  const callbacks = { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() };
  let read: (() => MarkFrame | undefined) | undefined;
  const attach = vi.fn((current: () => MarkFrame | undefined) => {
    read = current;
    return () => {};
  });
  const port = locatePort();
  const locate = vi.spyOn(port, 'attach');
  const renderer = mapRenderer({
    geo, coordinates: 'planar', recordRef: name => links.bind('map', name),
    screen: { attach }, locate: port,
  });
  const bar = barRenderer({ recordRef: d => links.bind('chart', d.category) });
  const div = () => document.body.appendChild(document.createElement('div'));
  const left = div(), right = div();
  const a = bindRenderer(renderer, left, { viewId: 'map', dashboardContext, callbacks });
  const b = bindRenderer(bar, right, { viewId: 'bars', dashboardContext, callbacks });
  if (!a.ok || !b.ok) throw Error('bind failed');
  try {
    const state = {
      rows: [{ id: '0', region: 'Ras Al Khaimah', count: 4, value: 4 }],
      encodings: { region: 'region', category: 'region' },
      selection: emptySelection('map'), hover: null, size: { width: 500, height: 320 }, theme: {},
    };
    a.view.update(state);
    b.view.update({ ...state, selection: emptySelection('bars') });
    expect(attach).toHaveBeenCalledTimes(includeValues ? 1 : 0);
    expect(locate).toHaveBeenCalledOnce();
    expect(links.point('map', 'Ras Al Khaimah')).toBe(true);
    expect(right.querySelectorAll('[data-vzf-preview]')).toHaveLength(1);
    expect(callbacks.emit).not.toHaveBeenCalled();
    if (includeValues) {
      expect(dashboardContext.read().charts[0]?.details?.coordinates).toEqual('planar');
      expect(read?.()).toMatchObject({
        marks: [{ label: 'Ras Al Khaimah', measure: 4, outline: 'none' }], omitted: 0,
      });
    } else {
      expect(read).toBeUndefined();
    }
  } finally {
    a.view.unmount();
    b.view.unmount();
    left.remove();
    right.remove();
  }
  expect(read?.()).toBeUndefined();
  expect(links.point('map', 'Ras Al Khaimah')).toBe(false);
});
