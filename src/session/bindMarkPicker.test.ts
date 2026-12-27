import { expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { createPointIndex } from '../interaction/index.js';
import { bindMarkPicker } from './bindMarkPicker.js';
import { allCalculations } from '../calculations/index.js';

const data = [{ id: 'a', rowIds: ['a'], x: 10, y: 1 }, { id: 'b', rowIds: ['b'], x: 12, y: 1 }];
const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const config = { viewId: 'chart', field: 'id', read: () => data, createIndex: createPointIndex };

it('uses the normal dispatch, history and authorization for mark IDs, taps and regions', async () => {
  const dashboard = buildDashboard({
    data: { items: { rows: data.map(({ id }) => ({ id })), key: 'id' } },
    actors: { chart: { actor: 'user' } },
  }, { analyses: allCalculations });
  const session = dashboard.createSession();
  const pick = bindMarkPicker(session, config);
  expect(await pick('gone', cause)).toEqual({ kind: 'miss' });
  const unknown = bindMarkPicker(session, { ...config, cells: () => undefined });
  expect(await unknown('a', cause)).toEqual({ kind: 'unavailable' });
  expect(session.log.records).toHaveLength(0);
  expect(await pick('a', cause)).toMatchObject({ kind: 'dispatched', result: { ok: true } });
  expect(await pick({ x: 11, y: 1 }, cause)).toMatchObject({
    kind: 'dispatched', result: { ok: true, commit: { value: { values: ['a', 'b'] } } },
  });
  expect(await pick({ mode: 'radius', center: data[1]!, radius: 0 }, cause)).toMatchObject({
    kind: 'dispatched', result: { ok: true, commit: { value: { values: ['b'] } } },
  });
  expect(session.log.records).toHaveLength(3);
  const replay = dashboard.createSession();
  await replay.replay(session.log.records);
  expect((await replay.overview()).activeSelections).toEqual((await session.overview()).activeSelections);
  const absent = bindMarkPicker(session, { ...config, field: 'absent' });
  expect(await absent('b', cause)).toEqual({ kind: 'unavailable' });
  const guarded = dashboard.createSession({ requireOffer: true });
  expect(await bindMarkPicker(guarded, config)('b', cause)).toMatchObject({ kind: 'dispatched', result: { ok: false } });
  expect(guarded.log.records).toHaveLength(0);
  expect(session.log.records).toHaveLength(3);
});

it('refuses a different field even with an identity resolver and declines unkeyed rows', async () => {
  const rows = [{ id: 'a', region: 'b' }, { id: 'b', region: 'a' }];
  const actors = { chart: { actor: 'user' as const } };
  const session = buildDashboard({ data: { items: { rows, key: 'id' } }, actors }, { analyses: allCalculations }).createSession();
  const region = { ...config, field: 'region' };
  for (const wrong of [region, { ...region, idField: 'region', cells: (ids: readonly string[]) => ids },
    { ...config, idField: 'region' }, { ...config, viewId: 'missing' }]) {
    expect(await bindMarkPicker(session, wrong)('a', cause)).toEqual({ kind: 'unavailable' });
  }
  expect(session.log.records).toHaveLength(0);
  expect(session.gaps()).toEqual([]);
  const noKey = buildDashboard({ data: { items: { rows } }, actors }, { analyses: allCalculations }).createSession();
  expect(await bindMarkPicker(noKey, { ...config, idField: 'id' })('a', cause)).toEqual({ kind: 'unavailable' });
  expect(noKey.log.records).toHaveLength(0);
  expect(await bindMarkPicker(session, config)('a', cause)).toMatchObject({ kind: 'dispatched', result: { ok: true } });
  expect(await session.selectedRows()).toEqual([rows[0]]);
});

it('requires an explicit row key when a host supplies only dispatch', async () => {
  const session = buildDashboard({
    data: { items: { rows: [{ ticket: 'a' }], key: 'ticket' } },
    actors: { chart: { actor: 'user' } },
  }, { analyses: allCalculations }).createSession();
  const port = { dispatch: session.dispatch.bind(session) };
  const ticket = { ...config, field: 'ticket' };
  expect(await bindMarkPicker(port, ticket)('a', cause)).toEqual({ kind: 'unavailable' });
  expect(await bindMarkPicker(port, { ...ticket, idField: 'id' })('a', cause)).toEqual({ kind: 'unavailable' });
  expect(await bindMarkPicker(port, { ...ticket, idField: 'ticket' })('a', cause))
    .toMatchObject({ kind: 'dispatched', result: { ok: true } });
  expect(session.log.records).toHaveLength(1);
});

it('reads the layer key and refuses the frame and an aggregate before it exists', async () => {
  const rows = [{ id: 'a', ticket: 'b', x: 1, y: 2 }, { id: 'b', ticket: 'a', x: 2, y: 3 }];
  const session = buildDashboard({
    data: { source: { rows, key: 'id' }, more: { rows, key: 'ticket' } },
    defaultTable: 'source',
    actors: { plot: { actor: 'user' }, chart: { actor: 'user' } },
    analyses: {
      byTicket: { builtin: 'aggregate', table: 'more', name: 'totals', ops: 1, groupBy: ['ticket'],
        measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'y' }] } }] },
    },
    encodings: [
      { viewId: 'plot', chartKind: 'point', channels: ['x', 'y'], layers: [
        { layerId: 'details', table: 'more', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'x', y: 'y' } },
        { layerId: 'summary', table: 'totals', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'total', y: 'total' } },
      ] },
    ],
  }, { analyses: allCalculations }).createSession();
  const layer = { ...config, viewId: 'plot~details' };
  for (const unavailable of [layer, { ...config, viewId: 'plot' }, { ...layer, viewId: 'plot~summary', field: 'ticket' }]) {
    expect(await bindMarkPicker(session, unavailable)('a', cause)).toEqual({ kind: 'unavailable' });
  }
  const pick = bindMarkPicker(session, { ...layer, field: 'ticket' });
  expect(await pick('a', cause)).toMatchObject({ kind: 'dispatched', result: { ok: true } });
  expect(session.log.records).toHaveLength(1);
  expect(await session.selectedRows('more')).toEqual([rows[1]]);
});
