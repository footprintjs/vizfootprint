/**
 * `time.notJudged` from the wire into the screen's state (`./notJudged.ts`):
 * a list, entry by entry, own data only, nothing guessed — through both hosts'
 * paths (`mapPollState` for a polled server, `createSessionView` over a real
 * session) and against hostile shapes.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboardAsync, type DashboardDef, type SourceAdapter } from 'vizfootprint/def';
import { createSessionView, mapPollState, sessionSource } from './sessionView.js';
import { notJudgedOf } from './notJudged.js';

const ENTRY = { table: 'sales', reason: 'data-replaced' } as const;

describe('notJudgedOf: what it carries and what it drops', () => {
  it.each([
    ['a list of whole entries', [ENTRY, { table: 'other', reason: 'version-unknown' }], { notJudged: [ENTRY, { table: 'other', reason: 'version-unknown' }] }],
    ['absent', undefined, {}],
    ['not a list (an object keyed by table)', { sales: 'data-replaced' }, {}],
    ['an empty list: absent, never []', [], {}],
    ['a reason this build does not know', [{ table: 'sales', reason: 'limit' }], { notJudgedReports: [{ table: 'sales', reason: 'unstated' }] }],
    ['an unfamiliar reason with no printable value', [{ table: 'sales', reason: {} }], { notJudgedReports: [{ table: 'sales', reason: 'unstated' }] }],
    ['a table that is not a string', [{ table: 7, reason: 'data-replaced' }], {}],
    ['entries that are not objects', [null, 'sales', 3], {}],
    ['one good entry among bad ones', [null, { table: 'sales' }, ENTRY], { notJudged: [ENTRY] }],
    ['extra fields are not carried', [{ ...ENTRY, rows: 4 }], { notJudged: [ENTRY] }],
    ['a table named `__proto__` is a value, never a key', [{ table: '__proto__', reason: 'data-replaced' }], { notJudged: [{ table: '__proto__', reason: 'data-replaced' }] }],
  ])('%s', (_name, raw, expected) => {
    expect(notJudgedOf(raw)).toEqual(expected);
  });

  it('reads own fields only: an inherited table or reason, or a `__proto__` key parsed from JSON, is not data', () => {
    const inherited = Object.create({ table: 'sales', reason: 'data-replaced' }) as object;
    expect(notJudgedOf([inherited])).toEqual({});
    const parsed = JSON.parse('[{"__proto__": {"table": "sales", "reason": "data-replaced"}}]') as unknown;
    expect(notJudgedOf(parsed)).toEqual({});
    expect(({} as Record<string, unknown>)['table']).toBeUndefined(); // nothing reached Object.prototype
  });
});

describe('both hosts carry it into the state', () => {
  it('a polled server: `notJudged` beside `viewingPast`; absent when the wire carries none', () => {
    const base = { records: [], cursor: null, head: null };
    expect(mapPollState({ ...base, viewingPast: true, notJudged: [ENTRY] }).notJudged).toEqual([ENTRY]);
    expect('notJudged' in mapPollState(base)).toBe(false);
    const mixed = mapPollState({ ...base, notJudged: [{ table: 'stock', reason: 'constructor' }, ENTRY] });
    expect(mixed.notJudged).toEqual([ENTRY]);
    expect(mixed.notJudgedReports).toEqual([{ table: 'stock', reason: 'unstated' }, ENTRY]);
    expect(JSON.stringify(mixed)).not.toContain('constructor');
  });

  it('an in-process session: a replaced past position reaches the state; the head does not', async () => {
    let current = { rows: [{ id: 'a', region: 'North', units: 5 }, { id: 'b', region: 'South', units: 10 }], version: 'v1' };
    const carrier: SourceAdapter = {
      via: 'http',
      open: async () => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => ({ rows: current.rows.map((r) => ({ ...r })), version: current.version, retrievedAt: 'now' }), close: async () => {} }),
    };
    const def = {
      meta: { title: 'replaced' },
      data: { sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales' }, key: 'id' } },
      defaultTable: 'sales',
      actors: { bar: { actor: 'user' } },
      encodings: [{ viewId: 'bar', chartKind: 'bar', channels: ['category'], initial: { category: 'region' } }],
    } as unknown as DashboardDef;
    const dash = await buildDashboardAsync(def, { sources: [carrier] });
    const session = dash.createSession();
    const view = createSessionView(sessionSource(session));
    const first = await session.dispatch({ verb: 'select', viewId: 'bar', field: 'region', value: 'North', cause: { requestedBy: 'user', computedBy: 'user', intent: 'north' } });
    await session.dispatch({ verb: 'select', viewId: 'bar', field: 'region', value: 'South', cause: { requestedBy: 'user', computedBy: 'user', intent: 'south' } });
    current = { rows: [{ id: 'c', region: 'North', units: 15 }], version: 'v2' };
    await dash.refresh(['sales']);
    await view.refresh();
    expect('notJudged' in view.getState()).toBe(false);
    session.seek(first.ok ? first.commit!.id : '');
    await view.refresh();
    expect(view.getState()).toMatchObject({ viewingPast: true, notJudged: [ENTRY] });
  });
});
