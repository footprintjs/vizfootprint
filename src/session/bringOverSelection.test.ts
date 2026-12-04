/**
 * Recorded selection carried onto a path with a live selection on the same view
 * Case                         | Before                 | After
 * Match clear                  | Throws reading values  | Clears the receiving view
 * Include / exclude / empty set| Reapplies the match    | Same values and polarity
 * Neighbourhood clear          | Throws reading seed    | Clears the same endpoint pair
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, layerAddress } from '../def/index.js';
import { makeNetworkDef, NETWORK_RELATIONS } from '../def/network.fixture.js';

const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const rows = [{ group: 'a' }, { group: 'b' }, { group: 'c' }];

describe.each(['declared', 'inferred'] as const)('bringOver with %s column types', (columns) => {
  it.each([
    { name: 'clear', value: null, kept: ['a', 'b', 'c'] },
    { name: 'include', value: { values: ['a', 'c'] }, kept: ['a', 'c'] },
    { name: 'exclude', value: { values: ['a'], exclude: true }, kept: ['b', 'c'] },
    { name: 'empty include', value: { values: [] }, kept: [] },
  ])('carries the recorded $name onto the receiving path', async ({ value, kept }) => {
    const s = buildDashboard({
      meta: { title: 'Groups' },
      data: { data: { rows, ...(columns === 'declared' ? { columns: { group: { role: 'dimension' } } } : {}) } },
      actors: { groups: { actor: 'user', label: 'Groups' } },
      defaultTable: 'data',
    }).createSession();
    const select = { verb: 'select', viewId: 'groups', field: 'group', cause } as const;
    const first = await s.dispatch({ ...select, values: ['b'] });
    const source = await s.dispatch({ ...select, ...(value ?? { values: null }) });
    if (!first.ok || !source.ok || !first.commit || !source.commit) throw new Error('Fixture selections must land');
    expect(s.newPathAt(first.commit.id, 'receiving').ok).toBe(true);
    expect(await s.selectedRows()).toEqual([{ group: 'b' }]);

    const result = await s.bringOver(source.commit.id);
    expect(result).toMatchObject({
      ok: true,
      recipe: { apply: 'selection', kind: 'match', value },
      commit: {
        parent: first.commit.id, viewId: 'groups', field: 'group', kind: 'match', value,
        cause: { replayedFrom: source.commit.id },
      },
    });
    expect(s.log.records).toHaveLength(3);
    expect((await s.selectedRows()).map(row => row.group)).toEqual(kept);
    const active = (await s.overview()).activeSelections;
    if (value === null) expect(active).toEqual([]);
    else expect(active).toMatchObject([{ kind: 'match', value }]);
  });
});

it('carries a cleared neighbourhood with its original endpoint pair', async () => {
  const s = buildDashboard(makeNetworkDef(undefined, {
    relations: NETWORK_RELATIONS,
    capabilities: [{ viewId: 'net', canProbe: true, encodings: ['neighbourhood'] }],
  })).createSession();
  const select = { verb: 'select', viewId: layerAddress('net', 'edges'), field: 'source', cause } as const;
  const walk = await s.dispatch({ ...select, seed: 'cold' });
  const clear = await s.dispatch({ ...select, seed: null });
  if (!walk.ok || !clear.ok || !walk.commit || !clear.commit) throw new Error('Fixture walk and clear must land');
  expect(s.newPathAt(walk.commit.id, 'receiving').ok).toBe(true);
  expect((await s.overview()).activeSelections).toMatchObject([{ kind: 'neighbourhood' }]);

  expect(await s.bringOver(clear.commit.id)).toMatchObject({ ok: true, commit: {
    parent: walk.commit.id, kind: 'neighbourhood', fields: ['source', 'target'], value: null,
    cause: { replayedFrom: clear.commit.id },
  } });
  expect((await s.overview()).activeSelections).toEqual([]);
});
