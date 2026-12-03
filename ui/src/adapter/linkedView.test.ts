/**
 * `reaches`, `released` and `rowCount` RIDE THE WIRE AS THE SESSION STATES
 * THEM, or not at all (`linkedView.ts`). Read by `narrowedForOf`'s rule: an
 * entry is carried when its required half is whole, a malformed optional half
 * only drops itself, nothing left = no key. Every field is an own property of
 * what the wire carried, so a `__proto__` key is data that is not read.
 *
 * | case                                                   | today              | after                                  |
 * |--------------------------------------------------------|--------------------|----------------------------------------|
 * | a whole `reaches` entry (`held`, `label` or neither)   | dropped by the map | carried as-is                          |
 * | an entry missing a chart, a response or a way in       | dropped            | dropped                                |
 * | a word the session never says (`response: 'zoom'`)    | dropped            | dropped                                |
 * | a malformed `held` or `label`                          | dropped            | the entry, without that half           |
 * | `reaches` not a list, or nothing whole                 | dropped            | no key                                 |
 * | `released` with strings and non-strings               | dropped            | the strings; no key when none          |
 * | `rowCount` a whole number ≥ 0 (0 included)            | dropped            | carried                                |
 * | `rowCount` negative, fractional, unsafe, a string, NaN | dropped            | no key                                 |
 * | a field only on the prototype, or a `__proto__` key    | —                  | not read                               |
 * | the in-process host over a real session                | no keys            | the session's own keys, both lists     |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, mapPollState, sessionSource, type RawPollState } from './sessionView.js';
import { reachesOf, releasedOf, rowCountOf } from './linkedView.js';
import { linkedDef, person } from '../../../src/session/rowCount.fixture.js';

const DIRECT = { view: 'B', response: 'filter', how: 'direct', label: 'Regions' };
const HELD = { view: 'D', response: 'filter', how: 'direct', held: 'leave' };

describe('reachesOf: entry by entry, each only when whole', () => {
  it('a whole entry is carried as-is; half an entry, or a word the session never says, is dropped', () => {
    expect(reachesOf({ reaches: [DIRECT, HELD, { view: 'C', response: 'highlight', how: 'narrowed' }] })).toEqual({ reaches: [DIRECT, HELD, { view: 'C', response: 'highlight', how: 'narrowed' }] });
    expect(reachesOf({ reaches: [{ response: 'filter', how: 'direct' }, { view: 'B', how: 'direct' }, { view: 'B', response: 'filter' }, { view: 'B', response: 'zoom', how: 'direct' }, { view: 7, response: 'filter', how: 'direct' }, 'B', null, DIRECT] })).toEqual({ reaches: [DIRECT] });
  });

  it('a malformed `held` or `label` drops only itself', () => {
    expect(reachesOf({ reaches: [{ ...DIRECT, label: 7 }, { ...HELD, held: 'showAll' }] })).toEqual({ reaches: [{ view: 'B', response: 'filter', how: 'direct' }, { view: 'D', response: 'filter', how: 'direct' }] });
  });

  it('not a list, or nothing whole: no key', () => {
    for (const row of [{}, { reaches: DIRECT }, { reaches: 'B' }, { reaches: [] }, { reaches: [{ view: 'B' }] }, null, 'row']) expect(reachesOf(row), JSON.stringify(row)).toEqual({});
  });

  it('only own fields are read: a `__proto__` key off the wire and an inherited field are not data', () => {
    const wire = JSON.parse('{"reaches":[{"__proto__":{"view":"B","response":"filter","how":"direct"}},{"view":"C","response":"filter","how":"direct","__proto__":{"label":"from the prototype"}}]}') as unknown;
    expect(reachesOf(wire)).toEqual({ reaches: [{ view: 'C', response: 'filter', how: 'direct' }] });
    expect(reachesOf(Object.create({ reaches: [DIRECT] }))).toEqual({});
    expect(({} as Record<string, unknown>)['view']).toBeUndefined(); // nothing reached the shared prototype
  });
});

describe('releasedOf and rowCountOf', () => {
  it('`released`: the strings of the list; no key when none is a string, or it is not a list', () => {
    expect(releasedOf({ released: ['B', 7, null, 'C'] })).toEqual({ released: ['B', 'C'] });
    for (const row of [{}, { released: [] }, { released: [7] }, { released: 'B' }]) expect(releasedOf(row)).toEqual({});
  });

  it('`rowCount`: a whole number at or above zero, 0 included; anything else is no key', () => {
    expect(rowCountOf({ rowCount: 7 })).toEqual({ rowCount: 7 });
    expect(rowCountOf({ rowCount: 0 })).toEqual({ rowCount: 0 });
    for (const rowCount of [-1, 1.5, '7', Number.NaN, Number.POSITIVE_INFINITY, null, 1e300, 2 ** 53]) expect(rowCountOf({ rowCount }), String(rowCount)).toEqual({});
    expect(rowCountOf({ rowCount: Number.MAX_SAFE_INTEGER })).toEqual({ rowCount: Number.MAX_SAFE_INTEGER });
    expect(rowCountOf(JSON.parse('{"__proto__":{"rowCount":3}}'))).toEqual({});
  });
});

describe('both hosts carry the keys through the one mapper', () => {
  it('the polled host: `views[].rowCount`, a live row\'s `reaches`, a cleared row\'s `released`', () => {
    const raw = {
      defaultTable: 'sales', records: [], analyses: [], columns: {}, gaps: [], branches: [], bookmarks: [], cursor: null, head: null, cursorTests: 0, viewingPast: false,
      fdr: { procedure: 'LORD++', alpha: 0.05, tests: 0, discoveries: 0, wealth: 0, ledger: [] },
      views: [{ viewId: 'A', actor: 'user' }, { viewId: 'B', actor: 'user', rowCount: 7 }, { viewId: 'C', actor: 'user', rowCount: -1 }],
      activeSelections: [{ viewId: 'A', field: 'units', kind: 'interval', value: [10, 40], reaches: [DIRECT] }],
      clearedSelections: [{ viewId: 'B', field: 'region', kind: 'point', value: 'North', clearedBy: 's3', reaches: [HELD], released: ['C'] }],
    } as unknown as RawPollState;
    const s = mapPollState(raw);
    expect(s.views.map((v) => [v.viewId, v.rowCount])).toEqual([['A', undefined], ['B', 7], ['C', undefined]]);
    expect('rowCount' in s.views[0]!).toBe(false);
    expect(s.selections[0]!.reaches).toEqual([DIRECT]);
    expect('released' in s.selections[0]!).toBe(false);
    expect(s.cleared![0]).toMatchObject({ reaches: [HELD], released: ['C'] });
  });

  it('the in-process host over a real session: the session\'s own keys, unchanged; `rowCount` only where the host\'s own overview asked for it', async () => {
    const session = buildDashboard(linkedDef()).createSession();
    await session.dispatch({ verb: 'select', viewId: 'B', field: 'region', value: 'North', cause: person() });
    await session.dispatch({ verb: 'filter', viewId: 'A', field: 'units', range: [10, 40], cause: person() });
    await session.dispatch({ verb: 'select', viewId: 'B', field: 'region', value: null, cause: person() });
    const overview = await session.overview({ rowCounts: true });
    // the adapter does not ask (no component reads the count): a plain host carries no `rowCount`…
    const plain = createSessionView(sessionSource(session), { as: 'user' });
    await plain.refresh();
    expect(plain.getState().views.some((v) => 'rowCount' in v)).toBe(false);
    plain.dispose();
    // …and a host whose own overview asks hands it through as the session states it
    const asking = Object.create(session, { overview: { value: (options?: Parameters<typeof session.overview>[0]) => session.overview({ ...options, rowCounts: true }) } }) as typeof session;
    const view = createSessionView(sessionSource(asking), { as: 'user' });
    await view.refresh();
    const state = view.getState();
    expect(state.views.map((v) => [v.viewId, v.rowCount])).toEqual(overview.views.map((v) => [v.viewId, v.rowCount]));
    expect(state.views.find((v) => v.viewId === 'D')!.rowCount).toBe(3);
    expect(state.selections.find((x) => x.viewId === 'A')!.reaches).toEqual(overview.activeSelections.find((x) => x.viewId === 'A')!.reaches);
    const cleared = state.cleared!.find((c) => c.viewId === 'B')!;
    const served = overview.clearedSelections.find((c) => c.viewId === 'B')!;
    expect([cleared.reaches, cleared.released]).toEqual([served.reaches, served.released]);
    expect(cleared.released).toEqual(['C']);
    view.dispose();
  });
});
