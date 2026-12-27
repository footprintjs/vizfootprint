import { describe, expect, it, vi } from 'vitest';
import { buildDashboardAsync } from 'vizfootprint/def';
import type { SourceAdapter } from 'vizfootprint/source';
import type { ViewQuery, ViewQueryResult } from 'vizfootprint/session';
import { networkInside, type NetworkInsideRequest } from './networkInside.js';
import { createSessionView, sessionSource, type SessionView } from './sessionView.js';
import { ASKS, CAUSE, doing, mapIn, openShop, PLACES, REQUEST, settled, shopDef, VIEWS } from './shop.fixture.js';
import type { SessionViewState } from './types.js';
import { allCalculations } from 'vizfootprint/calculations';

type Query = (query?: ViewQuery) => Promise<ViewQueryResult>;
/** A shop whose reads are counted and may be held back or answered otherwise. */
function watched(shop = openShop(), more: Partial<NetworkInsideRequest> = {}) {
  const asked: ViewQuery[] = [];
  let through: (query: ViewQuery, read: () => Promise<ViewQueryResult>) => Promise<ViewQueryResult> = (_, read) => read();
  const session = {
    commits: shop.session.commits.bind(shop.session) as never,
    viewQuery: ((query = {}) => { asked.push(query); return through(query, () => shop.session.viewQuery(query)); }) as Query,
  };
  const inside = networkInside(session, shop.view, { ...REQUEST, ...more });
  return { ...shop, inside, asked, answerBy(by: typeof through) { through = by; }, fresh: () => networkInside(shop.session, shop.view, { ...REQUEST, ...more }) };
}
const keys = (state: Awaited<ReturnType<typeof mapIn>>) => state.map.nodes.map(({ key, beside }) => (beside ? `${String(key)} beside` : key));

describe('networkInside', () => {
  it('is not there yet, then the first map, and never the one for the other', async () => {
    const { inside, view, asked } = watched();
    expect(inside.getState()).toEqual({ status: 'loading' }); // the view has not answered
    expect(asked).toEqual([]);
    await view.refresh();
    expect(inside.getState()).toEqual({ status: 'loading' }); // the rows have not
    const now = await mapIn(inside);
    expect(keys(now)).toEqual(['front', 'back', 'van']);
    expect(now.columns).toEqual({ key: 'place', source: 'from', target: 'to', edgeKey: 'ask' });
    expect(now.reason).toBeUndefined();
    // the key and the levels are the session's own word, and nobody's clause is on the read
    expect(asked).toEqual([
      { viewId: null, table: 'places', columns: ['place', 'area', 'dept'], limit: 100000 },
      { viewId: null, table: 'asks', columns: ['from', 'to'], limit: 100000 },
    ]);
  });

  it('follows the pick with no read of its own, and gives the same object while nothing changed', async () => {
    const { inside, view, pick, asked, session } = watched();
    await view.refresh();
    const first = await mapIn(inside);
    const told = vi.fn();
    const stop = inside.subscribe(told);
    await pick('area', 'back');
    expect(told).toHaveBeenCalled();
    expect((await mapIn(inside)).map.path).toEqual(['back']);
    await pick('dept', 'bakery');
    expect(keys(await mapIn(inside))).toEqual(['oven', 'mixer', 'front beside', 'store beside']);
    await pick('place', 'oven');
    const chosen = inside.getState();
    expect((await mapIn(inside)).map.path).toEqual(['back', 'bakery']);
    // a filter elsewhere moves no box, and the answer is the very same one
    await session.dispatch({ verb: 'select', viewId: 'faults~rows', field: 'fault', value: 'f3', cause: { ...CAUSE, intent: 'test' } });
    await view.refresh();
    expect(inside.getState()).toBe(chosen);
    await pick('place', null);
    expect((await mapIn(inside)).map).toBe(first.map);
    expect(asked).toHaveLength(2);
    stop();
    told.mockClear();
    await pick('area', 'front');
    expect(told).not.toHaveBeenCalled();
  });

  it('reads again for a column a pick names, once, and is not there yet meanwhile', async () => {
    const { inside, view, pick, asked } = watched();
    await view.refresh();
    await mapIn(inside);
    await pick('size', 3);
    expect(inside.getState()).toEqual({ status: 'loading' });
    expect((await mapIn(inside)).map.path).toEqual(['back', 'bakery']);
    expect(asked.slice(2).map(({ table, columns }) => [table, columns])).toEqual([['places', ['place', 'area', 'dept', 'size']], ['asks', ['from', 'to']]]);
    await pick('size', 2);
    expect((await mapIn(inside)).map.path).toEqual([]);
    await pick('area', 'back');
    await pick('size', 1);
    expect(asked).toHaveLength(4);
  });

  it('keeps every column it has read, whichever a pick names next', async () => {
    const { inside, view, pick, asked } = watched(openShop(shopDef({ places: { rows: PLACES.map((row, at) => ({ ...row, wing: at })), key: 'place', levels: ['area', 'dept'] } as never })));
    await view.refresh();
    await mapIn(inside);
    for (const [column, value] of [['size', 3], ['wing', 2], ['size', 2]] as const) {
      await pick(column, value);
      await mapIn(inside);
    }
    expect(asked.map(({ columns }) => columns!.length)).toEqual([3, 2, 4, 2, 5, 2]);
  });

  it('keeps the answer that holds more columns when one with fewer comes later', async () => {
    const { inside, view, pick, asked, answerBy } = watched();
    const held: (() => void)[] = [];
    answerBy(async (_, read) => { const answer = await read(); await new Promise<void>((resolve) => { held.push(resolve); }); return answer; });
    await view.refresh();
    await vi.waitFor(() => { expect(held).toHaveLength(2); });
    await pick('size', 3);
    await vi.waitFor(() => { expect(held).toHaveLength(4); });
    held.slice(2).forEach((go) => { go(); });
    const now = await mapIn(inside);
    expect(now.map.path).toEqual(['back', 'bakery']);
    held.slice(0, 2).forEach((go) => { go(); });
    await new Promise((resolve) => { setTimeout(resolve, 5); });
    expect(inside.getState()).toBe(now);
    expect(asked).toHaveLength(4);
  });

  it('says why a pick shows the first map', async () => {
    const { inside, view, pick } = watched();
    await view.refresh();
    await pick('dept', 'garden');
    expect(await mapIn(inside)).toMatchObject({ reason: 'gone', map: { path: [] } });
    await pick('area', 'back');
    expect((await mapIn(inside)).reason).toBeUndefined();
  });

  it('says the same to a reader made fresh at any step of the record', async () => {
    const shop = watched();
    const { inside, view, session, pick, fresh, asked } = shop;
    await view.refresh();
    const steps: [string, readonly unknown[]][] = [];
    for (const [field, value] of [['area', 'back'], ['dept', 'bakery'], ['place', 'oven'], ['area', 'front'], ['place', ['oven', 'shelf']], ['area', null]] as const) {
      const id = await pick(field, value);
      steps.push([id, (await mapIn(inside)).map.path]);
    }
    expect(steps.map(([, path]) => path)).toEqual([['back'], ['back', 'bakery'], ['back', 'bakery'], ['front'], ['back'], []]);
    for (const [id, path] of [...steps].reverse()) {
      session.seek(id);
      await view.refresh();
      const lived = await mapIn(inside), other = await mapIn(fresh());
      expect(lived.map.path).toEqual(path);
      expect(JSON.stringify(other)).toBe(JSON.stringify(lived));
    }
    expect(asked).toHaveLength(2); // stepping back over picks reads nothing either
  });
});

describe('when nobody can say', () => {
  const refusal = async (shop: ReturnType<typeof watched>) => {
    await shop.view.refresh();
    const now = await settled(shop.inside);
    return now.status === 'refused' ? now.rejected : now.status;
  };

  it('refuses a layer or a table that is not here, and one with no key or no levels', async () => {
    expect(await refusal(watched(undefined, { views: { ...VIEWS, nodes: 'plan~places' } }))).toBe('no layer "plan~places" is on this dashboard');
    expect(await refusal(watched(openShop(shopDef({ places: { rows: PLACES, key: 'place' } })))))
      .toBe('table "places" declares no levels, so nothing says which box a row is in; add levels to the table, or draw it with networkOf');
    expect(await refusal(watched(openShop({ ...shopDef({ places: { rows: PLACES } }), relations: [] })))).toContain('declares no key');
    const shop = openShop();
    const partial = { ...shop.view, getState: () => ({ ...shop.view.getState(), tables: shop.view.getState().tables?.filter(({ name }) => name !== 'asks') }) } as SessionView;
    const inside = networkInside(shop.session, partial, REQUEST);
    await shop.view.refresh();
    expect(inside.getState()).toEqual({ status: 'refused', rejected: 'table "asks" is not here at this step' });
  });

  it('takes the ends and the direction the relations declare, and what a host gives before them', async () => {
    const made = async (request: Partial<NetworkInsideRequest>, def = shopDef()) => {
      const { session, view } = openShop(def);
      await view.refresh();
      const now = await settled(networkInside(session, view, { views: VIEWS, ...request }));
      return now.status === 'ready' ? [now.columns.source, now.columns.target, now.map.directed] : now.rejected;
    };
    const silent = { ...shopDef(), relations: shopDef().relations!.map(({ end: _, ...relation }) => relation) } as ReturnType<typeof shopDef>;
    expect(await made({})).toEqual(['from', 'to', true]);
    expect(await made({ directed: false })).toEqual(['from', 'to', false]);
    expect(await made({ columns: { source: 'from', target: 'to' } })).toEqual(['from', 'to', true]);
    // the other way round nothing declares these two, so no direction is guessed
    expect(await made({ columns: { source: 'to', target: 'from' } })).toEqual(['to', 'from', false]);
    expect(await made({ columns: { source: 'from', target: 'from' } })).toEqual(['from', 'from', false]);
    expect(await made({ columns: { source: 'to', target: 'from' }, directed: true })).toEqual(['to', 'from', true]);
    expect(await made({ columns: { source: 'from', target: 'to' } }, silent)).toEqual(['from', 'to', false]);
    expect(await made({}, silent)).toBe('nothing says which two columns of "asks" name the ends of an edge; declare `end: \'source\'` and `end: \'target\'` on its relations to "places", or pass `columns`');
  });

  it('hands on what the session refuses, keeps saying it, and asks again at the next change', async () => {
    const shop = watched();
    shop.answerBy(async ({ table }, read) => (table === 'asks' ? { ok: false, reason: 'engine', rejected: 'the engine is busy' } as ViewQueryResult : read()));
    expect(await refusal(shop)).toBe('the engine is busy');
    expect(shop.asked).toHaveLength(2);
    shop.answerBy((_, read) => read());
    await shop.pick('area', 'back');
    expect((await vi.waitFor(async () => { const now = await mapIn(shop.inside); return now; })).map.path).toEqual(['back']);
    expect(shop.asked).toHaveLength(4);
  });

  it('says what went wrong when a read fails', async () => {
    const shop = watched();
    shop.answerBy(() => Promise.reject(new Error('the line is down')));
    expect(await refusal(shop)).toBe('the line is down');
    const other = watched();
    other.answerBy(() => Promise.reject('no line')); // eslint-disable-line prefer-promise-reject-errors
    expect(await refusal(other)).toBe('no line');
  });

  it('refuses a table with more rows than one read gives, and a larger limit is the way out', async () => {
    expect(await refusal(watched(undefined, { limit: 5 }))).toBe('table "places" has 6 rows and one read gives 5; pass a larger `limit`');
    expect(await refusal(watched(undefined, { limit: 6 }))).toBe('ready');
    const many = openShop(shopDef({ asks: { rows: [...ASKS, ...ASKS.map((row) => ({ ...row, ask: `${String(row['ask'])} again` }))], key: 'ask' } }));
    expect(await refusal(watched(many, { limit: 6 }))).toBe('table "asks" has 10 rows and one read gives 6; pass a larger `limit`');
  });

  it('hands on what makes no network and no boxes, and does not ask again for it', async () => {
    const twice = watched(openShop(shopDef({ places: { rows: [...PLACES, PLACES[0]!], key: 'place', levels: ['area', 'dept'] } })));
    expect(await refusal(twice)).toContain('two node rows hold the text "door"');
    await twice.pick('area', 'back');
    expect(twice.asked).toHaveLength(2);
    expect(await refusal(watched(openShop(shopDef({ places: { rows: PLACES.map((row) => ({ ...row, area: [1] })), key: 'place', levels: ['area', 'dept'] } }))))).toContain('column "area" holds');
  });

  it('takes the ends of a table with no key, and says a pick of a column no row has names no place', async () => {
    const shop = watched(openShop(shopDef({ asks: { rows: ASKS } })));
    expect(await refusal(shop)).toBe('ready');
    expect((await mapIn(shop.inside)).columns).toEqual({ key: 'place', source: 'from', target: 'to' });
    const state = shop.view.getState();
    const odd = { ...state, selections: [{ viewId: VIEWS.nodes, kind: 'point', field: 'colour', value: 'red' }] } as SessionViewState;
    const inside = networkInside(shop.session, { getState: () => odd, subscribe: () => () => undefined }, REQUEST);
    expect(await mapIn(inside)).toMatchObject({ reason: 'no-place' });
  });
});

describe('the moment a read belongs to', () => {
  /** A shop whose places come from outside. `land` brings other rows in. */
  async function arriving(growing: boolean, first = PLACES, boxRows = false) {
    let current = { rows: first, version: 1 };
    const carrier: SourceAdapter = {
      via: 'http',
      open: async () => ({
        capabilities: { live: false, pushdown: false as const },
        snapshot: async () => ({ rows: current.rows.map((row) => ({ ...row })), version: `v${current.version}`, retrievedAt: 'now' }),
        close: async () => {},
      }),
    };
    const source = { format: 'rows', via: 'http', at: 'https://example.test/places', ...(growing && { arrival: 'growing' }) };
    const dash = await buildDashboardAsync(shopDef({ places: { source, key: 'place', levels: ['area', 'dept'], boxRows } as never }), { analyses: allCalculations, sources: [carrier] });
    const session = dash.createSession({ as: 'user' });
    const view = createSessionView(sessionSource(session), { as: 'user' });
    const shop = watched({ session, view, ...doing(session, view) });
    await view.refresh();
    return {
      ...shop,
      async land(rows: typeof PLACES) {
        current = { rows, version: current.version + 1 };
        await dash.refresh(['places']);
      },
    };
  }

  it('reads again when other rows came, and shows no map of the old ones meanwhile', async () => {
    const { inside, view, pick, land, asked } = await arriving(false);
    await pick('dept', 'store');
    expect((await mapIn(inside)).map.path).toEqual(['back', 'store']);
    await land(PLACES.filter(({ dept }) => dept !== 'store'));
    await view.refresh();
    expect(inside.getState().status).toBe('loading');
    // the last row inside the open box went away, and the box with it
    expect(await mapIn(inside)).toMatchObject({ reason: 'gone', map: { path: [] } });
    expect(asked).toHaveLength(4);
  });

  it('keeps an empty map open where the box has a row of its own', async () => {
    const boxes = [{ place: 'front', area: 'front', dept: null, size: 0 }, { place: 'back', area: 'back', dept: null, size: 0 }, { place: 'store', area: 'back', dept: 'store', size: 0 }];
    const { inside, view, pick, land } = await arriving(false, [...boxes, ...PLACES], true);
    await pick('dept', 'store');
    expect(keys(await mapIn(inside))).toContain('shelf');
    await land([...boxes, ...PLACES.filter(({ place }) => place !== 'shelf')]);
    await view.refresh();
    const now = await mapIn(inside);
    expect(now.reason).toBeUndefined();
    expect(now.map.path).toEqual(['back', 'store']);
    expect(now.map.nodes).toEqual([]);
  });

  it('shows an earlier step the rows it had then, where a source only grows', async () => {
    const { inside, session, view, pick, land } = await arriving(true, PLACES.slice(0, 4));
    const early = await pick('area', 'back');
    expect(keys(await mapIn(inside))).toEqual(['bakery', 'front beside']);
    await land(PLACES);
    await pick('area', 'back');
    expect(keys(await mapIn(inside))).toEqual(['bakery', 'store', 'front beside', 'van beside']);
    session.seek(early);
    await view.refresh();
    expect(keys(await mapIn(inside))).toEqual(['bakery', 'front beside']);
  });

  it('reads nothing for a pick after a growing source grew: the last step shows the rows of now', async () => {
    const { inside, view, pick, land, asked } = await arriving(true, PLACES.slice(0, 4));
    await pick('area', 'back');
    await mapIn(inside);
    await land(PLACES);
    await view.refresh();
    await mapIn(inside);
    const reads = asked.length;
    await pick('area', 'front');
    expect(keys(await mapIn(inside))).toContain('back beside');
    expect(asked).toHaveLength(reads);
  });

  it('drops an answer that comes late, for rows that are gone', async () => {
    const { inside, view, land, asked, answerBy } = await arriving(false);
    await mapIn(inside);
    const held: (() => void)[] = [];
    answerBy(async (_, read) => { const answer = await read(); await new Promise<void>((resolve) => { held.push(resolve); }); return answer; });
    await land(PLACES.slice(0, 2));
    await view.refresh();
    await vi.waitFor(() => { expect(held).toHaveLength(2); });
    await land(PLACES.slice(0, 3));
    await view.refresh();
    await vi.waitFor(() => { expect(held).toHaveLength(4); });
    held.slice(2).forEach((go) => { go(); });
    const now = await mapIn(inside);
    expect(now.map.nodes.map(({ box }) => box?.inside)).toEqual([2, 1]);
    held.slice(0, 2).forEach((go) => { go(); });
    await new Promise((resolve) => { setTimeout(resolve, 5); });
    expect(inside.getState()).toBe(now);
    expect(asked).toHaveLength(6);
  });

  it('does not take rows for a step the view has yet to show, nor rows of another version', async () => {
    const { inside, session, view } = await arriving(false);
    await mapIn(inside);
    let shown = view.getState();
    let tell = (): void => undefined;
    let off: Partial<ViewQueryResult & { ok: true }> = {};
    const other = networkInside({ viewQuery: async (query) => ({ ...await session.viewQuery(query), ...off }) as ViewQueryResult }, { getState: () => shown, subscribe: (listener) => { tell = listener; return () => undefined; } }, REQUEST);
    for (const [answers, status] of [[{ cursor: 'c99' }, 'loading'], [{ version: 'v9' }, 'loading'], [{ ok: false, reason: 'version-moved', rejected: 'ask again' }, 'loading'], [{}, 'ready']] as const) {
      off = answers as typeof off;
      shown = { ...shown };
      tell();
      await new Promise((resolve) => { setTimeout(resolve, 5); });
      expect(other.getState().status).toBe(status);
    }
  });

  it('reads again after an analysis landed, and hears nothing once it is disposed of', async () => {
    const { inside, view, session, pick, asked } = watched();
    await view.refresh();
    await mapIn(inside);
    expect(await view.addColumn('double', 'size * 2', { table: 'places' })).toEqual({ ok: true });
    await pick('double', 6);
    expect((await mapIn(inside)).map.path).toEqual(['back', 'bakery']);
    const reads = asked.length;
    expect(asked.at(-2)!.columns).toEqual(['place', 'area', 'dept', 'double']);
    // at the analysis itself nothing is picked, and the rows are the same
    session.seek(session.log.records[0]!.id);
    await view.refresh();
    expect((await mapIn(inside)).map.path).toEqual([]);
    expect(asked).toHaveLength(reads);
    const told = vi.fn();
    inside.subscribe(told);
    inside.dispose();
    await pick('size', 3); // a column it has not read
    expect(told).not.toHaveBeenCalled();
    expect(asked).toHaveLength(reads);
  });

  it('tells the others when one listener throws, and nobody any more once one of them disposes of it', async () => {
    const host = vi.fn();
    vi.stubGlobal('reportError', host);
    try {
      const { inside, view, pick } = watched();
      const wrong = new Error('no canvas');
      const seen: string[] = [];
      inside.subscribe(() => { throw wrong; });
      inside.subscribe(() => { seen.push(inside.getState().status); });
      await view.refresh();
      await mapIn(inside);
      expect(seen).toContain('ready'); // also when the rows arrive, long after the view changed
      expect(host.mock.calls.length).toBe(seen.length);
      expect(host).toHaveBeenLastCalledWith(wrong);
      const [before, after] = [vi.fn(() => { inside.dispose(); }), vi.fn()];
      inside.subscribe(before);
      inside.subscribe(after);
      await pick('area', 'back');
      expect(before).toHaveBeenCalledTimes(1);
      expect(after).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps quiet about rows that arrive after it was disposed of, and drops a read when the network left the screen', async () => {
    const { session, view } = openShop();
    await view.refresh();
    const gone = networkInside(session, view, REQUEST);
    const told = vi.fn();
    gone.subscribe(told);
    gone.dispose();
    let shown = view.getState();
    let tell = (): void => undefined;
    const left = networkInside(session, { getState: () => shown, subscribe: (listener) => { tell = listener; return () => undefined; } }, REQUEST);
    shown = { ...shown, views: [] };
    tell();
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(told).not.toHaveBeenCalled();
    expect(left.getState()).toMatchObject({ status: 'refused' });
    shown = view.getState();
    expect(left.getState()).toEqual({ status: 'loading' }); // what was read meanwhile was not kept
    tell();
    expect((await mapIn(left)).map.path).toEqual([]);
  });
});
