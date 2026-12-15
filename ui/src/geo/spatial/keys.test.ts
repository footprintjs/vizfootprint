import { expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource } from '../../adapter/index.js';
import { spatialKeySelection, type SpatialGeometry, type SpatialKeyLayer, type SpatialRequest } from './index.js';

const area: SpatialRequest = {
  coordinates: 'planar', predicate: 'intersects', layers: ['routes'], shape: { kind: 'box', bounds: [0, 0, 2, 2] },
};
const kept = { key: 'a', geometry: { type: 'LineString', coordinates: [[-1, 1], [3, 1]] } } as const;
const other = { key: 'b', geometry: { type: 'Point', coordinates: [3, 3] } } as const;
const ring = [[0, 0], [1, 1], [1, 0]] as const;
const layer: SpatialKeyLayer = { id: 'routes', field: 'rid', complete: true, records: [kept, other] };
const select = (records: SpatialKeyLayer['records']) => spatialKeySelection(area, { ...layer, records });

it('lands a typed match in one real session step and leaves that selection intact on no match', async () => {
  const session = buildDashboard({
    meta: { title: 'Synthetic routes' },
    data: { routes: { rows: [{ rid: 'a' }, { rid: 'b' }], key: 'rid' } }, defaultTable: 'routes',
    actors: { routes: { actor: 'user' }, bars: { actor: 'user' } },
    links: [{ source: 'routes', kind: 'match', target: 'bars', response: 'filter' }],
  }).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  const request = select(layer.records);
  if (!request.ok) throw Error(request.reason);
  expect(request.count).toBe(1);
  expect((await view.emit('routes', request.emission)).ok).toBe(true);
  expect(select([other])).toEqual({ ok: false, reason: 'no-matches' });
  expect(select([])).toEqual({ ok: false, reason: 'no-matches' });
  expect(session.log.records).toHaveLength(1);
  expect(await session.viewQuery({ viewId: 'bars' })).toMatchObject({ ok: true, count: 1, rows: [{ rid: 'a' }] });
  view.dispose();
});

it('emits each key once in source order, preserving the input types and refusing partial or ambiguous data', () => {
  expect(select([kept, other, { key: 3, geometry: { type: 'Polygon', coordinates: [ring] } },
    { key: '02', geometry: { type: 'MultiPolygon', coordinates: [[ring]] } }])).toEqual({
    ok: true, count: 3, emission: { encoding: { kind: 'match', field: 'rid' }, rawValue: { values: ['a', 3, '02'] } },
  });
  for (const layers of [[], ['elsewhere'], ['routes', 'second']]) {
    expect(spatialKeySelection({ ...area, layers }, layer).ok).toBe(false);
  }
  for (const malformed of [null, { field: ' ' }, { complete: false }, { records: undefined }]) {
    expect(spatialKeySelection(area, (malformed && { ...layer, ...malformed }) as SpatialKeyLayer).ok).toBe(false);
  }
  for (const key of [null, NaN, 1n, '', ' '.repeat(257), 'a']) {
    expect(select([kept, { ...other, key: key as string }]).ok).toBe(false);
  }
  expect(select([{ ...kept, key: 1 }, { ...other, key: '1' }]).ok).toBe(false);
  expect(select([kept, { key: 'missing', geometry: null as unknown as SpatialGeometry }]).ok).toBe(false);
});

it('refuses excess keys and excess positions instead of handing off a partial match', async () => {
  const records = Array.from({ length: 8192 }, (_, key) => ({ key, geometry: { type: 'Point', coordinates: [1, 1] } as const }));
  expect(select([...records, other]).ok).toBe(false);
  expect(select([...records.slice(1), kept]).ok).toBe(false);
  const selected = select(records);
  if (!selected.ok) throw Error(selected.reason);
  expect(selected.count).toBe(8192);
  const session = buildDashboard({
    meta: { title: 'Synthetic sites' },
    data: { routes: { rows: records.map(({ key }) => ({ rid: key })), key: 'rid' } }, defaultTable: 'routes',
    actors: { routes: { actor: 'user' }, bars: { actor: 'user' } },
    links: [{ source: 'routes', kind: 'match', target: 'bars', response: 'filter' }],
  }).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  expect(await view.emit('routes', selected.emission)).toMatchObject({ ok: true });
  expect(session.log.records[0]!.value).toEqual({ values: records.map(r => r.key) });
  expect(await session.viewQuery({ viewId: 'bars' })).toMatchObject({ ok: true, count: 8192 });
  view.dispose();
});
