import { expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { createPointIndex } from '../interaction/index.js';
import { bindMarkPicker } from './bindMarkPicker.js';

const data = [{ id: 'a', rowIds: ['a'], x: 10, y: 1 }, { id: 'b', rowIds: ['b'], x: 12, y: 1 }];
const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const config = { viewId: 'chart', field: 'id', read: () => data, createIndex: createPointIndex };

it('uses the normal dispatch, history and authorization for mark IDs, taps and regions', async () => {
  const dashboard = buildDashboard({
    data: { items: { rows: data.map(({ id }) => ({ id })), key: 'id' } },
    actors: { chart: { actor: 'user' } },
  });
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
  const refused = bindMarkPicker(session, { ...config, field: 'absent' });
  expect(await refused('b', cause)).toMatchObject({ kind: 'dispatched', result: { ok: false } });
  expect(session.log.records).toHaveLength(3);
});
