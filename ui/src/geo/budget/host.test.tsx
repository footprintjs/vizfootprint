// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/agent';
import { createSessionView, sessionSource, type GeoFeatureCollection } from '../../index.js';
import { pointEmission } from '../../primitives/index.js';
import { GeoMap, type BoundaryOverflow, type MapScene } from '../index.js';

afterEach(cleanup);

const rows = [{ id: 'a', region: 'A', value: 4 }, { id: 'b', region: 'B', value: 2 }];
const geo: GeoFeatureCollection = { type: 'FeatureCollection', features: rows.map(({ region }, i) => ({
  type: 'Feature', properties: { name: region },
  geometry: { type: 'Polygon', coordinates: [[[i, 0], [i + 1, 0], [i + 1, 1], [i, 0]]] },
})) };

it('hands off a whole map on overflow, preserves the selection and never uses a host for a small map', async () => {
  const session = buildDashboard({
    meta: { title: 'Areas' }, data: { counts: { key: 'id', rows } }, defaultTable: 'counts',
    actors: { map: { actor: 'user' } },
    encodings: [{ viewId: 'map', chartKind: 'map', channels: ['region'], initial: { region: 'region' } }],
  }).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  expect(await view.emit('map', pointEmission('region', 'B'))).toMatchObject({ ok: true });
  const before = session.cursor();
  const scene = { geo, view, viewId: 'map', regionField: 'region', data: rows };
  const budget = { maxVertices: 5 };
  const host = vi.fn((supplied: MapScene, limit: BoundaryOverflow) =>
    <p>{supplied.width} px · {supplied.geo.features.length} features · {limit.atLeast} positions</p>);
  const page = render(<GeoMap {...scene} budget={budget}/>);
  expect(page.getByRole('status').textContent).toMatch(/5 vertices/);
  expect(page.container.querySelector('svg')).toBeNull();

  for (const width of [320, 680]) {
    page.rerender(<GeoMap {...scene} budget={budget} width={width} renderLarge={host}/>);
    expect(page.container.textContent).toBe(`${width} px · 2 features · 8 positions`);
    expect(page.container.querySelector('svg')).toBeNull();
  }
  expect(host.mock.calls[0]![0].view).toBe(view);
  expect(host.mock.calls[0]![0].data).toBe(rows);
  expect(host.mock.calls[0]![0].geo).toBe(geo);

  page.rerender(<GeoMap {...scene} budget={{ maxVertices: -1 }} renderLarge={host}/>);
  expect(page.getByRole('status').textContent).toMatch(/Invalid/);
  const crowd: GeoFeatureCollection = { type: 'FeatureCollection', features: Array.from({ length: 1201 }, () => geo.features[0]!) };
  page.rerender(<GeoMap {...scene} geo={crowd} budget={{ maxFeatures: 1200 }}/>);
  expect(page.getByRole('status').textContent).toBe('Map exceeds the SVG limit of 1,200 features. A large map renderer is required.');
  page.rerender(<GeoMap {...scene} budget={{ maxVertices: 8 }} renderLarge={host}/>);
  expect(page.container.querySelectorAll('[data-region]')).toHaveLength(2);
  expect(page.container.querySelector('[data-region="B"]')?.getAttribute('aria-pressed')).toBe('true');
  expect(session.cursor()).toBe(before);
  expect(session.log.records).toHaveLength(1);
  expect(host).toHaveBeenCalledTimes(2);
});
