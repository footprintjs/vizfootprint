/**
 * GOING INSIDE A BOX IS A PICK, on one small shop, with no drawing: the acts a
 * gesture gives are ordinary selects, and after each one the map is read from
 * the record alone. The faults are a second table that follows through its
 * relation. The same walk is then made by the assistant's tool, on a copy of
 * the definition that went through JSON, and by replaying the record.
 */
import { describe, expect, it } from 'vitest';
import { vizAsTools } from '../agent/index.js';
import type { Cause } from '../cause/index.js';
import { clauseFromWire, type Row } from '../data/index.js';
import { buildDashboard, type DashboardDef } from '../def/index.js';
import { pickOfMap, pickOfMark, pickToGoUp, type MapPick } from '../network/gestures.js';
import { mapAt, type NetworkMap } from '../network/map.js';
import { networkOf } from '../network/network.js';
import { mapOfPick } from '../network/pick.js';
import { treeOf } from '../network/tree.js';

const PLACES = [
  { place: 'front', area: 'front', dept: null, name: 'Front of house' },
  { place: 'back', area: 'back', dept: null, name: 'Back of house' },
  { place: 'sales', area: 'front', dept: 'sales', name: 'Sales' },
  { place: 'store', area: 'back', dept: 'store', name: 'Store room' },
  { place: 'bakery', area: 'back', dept: 'bakery', name: 'Bakery' },
  { place: 'till', area: 'front', dept: 'sales', name: 'Till' },
  { place: 'oven', area: 'back', dept: 'bakery', name: 'Oven' },
  { place: 'mixer', area: 'back', dept: 'bakery', name: 'Mixer' },
  { place: 'shelf', area: 'back', dept: 'store', name: 'Shelf' },
];
const ASKS = [['till', 'oven'], ['till', 'shelf'], ['oven', 'shelf'], ['mixer', 'oven']].map(([source, target], at) => ({ ask: `ask${at}`, source, target }));
const FAULTS = [['f1', 'oven'], ['f2', 'oven'], ['f3', 'till'], ['f4', 'shelf'], ['f5', 'mixer']].map(([fault, place]) => ({ fault, place }));

const shop = (places: readonly Row[] = PLACES): DashboardDef => ({
  data: {
    places: { rows: places, key: 'place', levels: ['area', 'dept'], boxRows: true },
    asks: { rows: ASKS, key: 'ask' },
    faults: { rows: FAULTS, key: 'fault' },
  },
  relations: [
    { from: { table: 'asks', column: 'source' }, to: { table: 'places', column: 'place' }, end: 'source' },
    { from: { table: 'asks', column: 'target' }, to: { table: 'places', column: 'place' }, end: 'target' },
    { from: { table: 'faults', column: 'place' }, to: { table: 'places', column: 'place' } },
  ],
  actors: { map: { actor: 'user' }, faults: { actor: 'user' } },
  capabilities: [{ viewId: 'map', canProbe: true, encodings: ['point', 'match', 'neighbourhood'] }],
  encodings: [
    { viewId: 'map', chartKind: 'network', channels: ['key'], layers: [
      { layerId: 'places', table: 'places', chartKind: 'network', channels: ['key'], initial: { key: 'place' } },
      { layerId: 'asks', table: 'asks', chartKind: 'network', channels: ['source', 'target'], initial: { source: 'source', target: 'target' } },
    ] },
    { viewId: 'faults', chartKind: 'table', channels: ['x'], layers: [{ layerId: 'rows', table: 'faults', chartKind: 'table', channels: ['x'], initial: { x: 'place' } }] },
  ],
  defaultTable: 'places',
});
const LAYER = 'map~places';
const by: Cause = { requestedBy: 'user', computedBy: 'user' };
const open = (def = shop()) => buildDashboard(def).createSession({ as: 'user' });
type Session = ReturnType<typeof open>;

/** The map a person is on, read from the record and the rows and from nothing else. */
async function mapNow(s: Session): Promise<{ tree: Exclude<ReturnType<typeof treeOf>, { rejected: string }>; map: NetworkMap; reason?: string }> {
  const read = async (table: string, columns: string[]) => {
    const answer = await s.viewQuery({ viewId: null, table, columns, limit: 100 });
    if (!answer.ok) throw new Error(answer.rejected);
    return answer.rows;
  };
  const { key, levels, boxRows } = (await s.overview()).tables.find(({ name }) => name === 'places')!;
  const places = await read('places', [key!, ...levels!]);
  const network = networkOf(places, await read('asks', ['source', 'target']), { key: key!, source: 'source', target: 'target' }, { directed: true });
  const tree = 'rejected' in network ? network : treeOf(network, places, { key: key!, levels: levels!, boxRows });
  if ('rejected' in tree) throw new Error(tree.rejected);
  const pick = (await s.overview()).activeSelections.find(({ viewId }) => viewId === LAYER);
  const { path, reason } = mapOfPick(tree, pick === undefined ? null : clauseFromWire(pick.kind, pick.field, pick.value, pick.fields));
  const map = mapAt(tree, path);
  if ('rejected' in map) throw new Error(map.rejected);
  return { tree, map, ...(reason && { reason }) };
}
const faultsOf = async (s: Session) => {
  const answer = await s.viewQuery({ viewId: 'faults~rows' });
  return answer.ok ? answer.rows.map(({ fault }) => fault) : answer.rejected;
};
const stand = async (s: Session) => ({ path: (await mapNow(s)).map.path, faults: await faultsOf(s), acts: s.log.records.length });

const select = async (s: Session, pick: MapPick | { refused: string } | undefined) => {
  if (pick === undefined || 'refused' in pick) throw new Error('nothing to pick');
  const landed = await s.dispatch({ verb: 'select', viewId: LAYER, ...pick, cause: by });
  if (!landed.ok) throw new Error(landed.rejection.detail);
  return landed.commit!.id;
};
const press = async (s: Session, key: unknown) => {
  const { tree, map } = await mapNow(s);
  return select(s, pickOfMark(tree, map.nodes.find((node) => node.key === key)!));
};

const ALL = ['f1', 'f2', 'f3', 'f4', 'f5'];

describe('a walk through the shop', () => {
  it('is one act a step, the map is always the one the person is on, and the faults follow', async () => {
    const s = open();
    expect(await stand(s)).toEqual({ path: [], faults: ALL, acts: 0 });
    await press(s, 'back');
    expect(await stand(s)).toEqual({ path: ['back'], faults: ['f1', 'f2', 'f4', 'f5'], acts: 1 });
    await press(s, 'bakery');
    expect(await stand(s)).toEqual({ path: ['back', 'bakery'], faults: ['f1', 'f2', 'f5'], acts: 2 });
    const chosen = await press(s, 'oven');
    expect(await stand(s)).toEqual({ path: ['back', 'bakery'], faults: ['f1', 'f2'], acts: 3 });
    // the two places beside the Bakery are the first box on the way that does not hold it
    expect((await mapNow(s)).map.nodes.filter(({ beside }) => beside).map(({ key }) => key)).toEqual(['front', 'store']);
    const jumped = await press(s, 'front');
    expect(await stand(s)).toEqual({ path: ['front'], faults: ['f3'], acts: 4 });

    s.seek(chosen);
    expect(await stand(s)).toMatchObject({ path: ['back', 'bakery'], faults: ['f1', 'f2'] });
    s.seek(jumped);
    expect((await s.undo(jumped)).ok).toBe(true);
    expect(await stand(s)).toEqual({ path: ['back', 'bakery'], faults: ['f1', 'f2'], acts: 5 });

    // let the oven go, then out, one map at a time
    await select(s, pickOfMap((await mapNow(s)).tree, ['back', 'bakery']));
    expect(await stand(s)).toEqual({ path: ['back', 'bakery'], faults: ['f1', 'f2', 'f5'], acts: 6 });
    for (const [path, faults, acts] of [[['back'], ['f1', 'f2', 'f4', 'f5'], 7], [[], ALL, 8]] as const) {
      const { tree, map } = await mapNow(s);
      await select(s, pickToGoUp(tree, map.path));
      expect(await stand(s)).toEqual({ path, faults, acts });
    }
  });

  it('is made by the assistant with the select its menu describes', async () => {
    const s = open();
    const port = vizAsTools(s);
    const dispatch = port.tools().find(({ name }) => name === 'viz.dispatch')!;
    expect(dispatch.description).toContain('to open a box, select its value on its level column');
    const here = (await port.call('viz.whats_here')) as { tables: { name: string }[] };
    expect(here.tables.find(({ name }) => name === 'places')).toMatchObject({ key: 'place', levels: ['area', 'dept'], boxRows: true });
    const ask = async (field: string, value: unknown) => {
      expect(await port.call('viz.dispatch', { verb: 'select', viewId: LAYER, field, value })).toMatchObject({ ok: true });
      return (await mapNow(s)).map.path;
    };
    expect(await ask('area', 'back')).toEqual(['back']);
    expect(await ask('dept', 'bakery')).toEqual(['back', 'bakery']);
    expect(await ask('area', 'back')).toEqual(['back']);
    expect(await ask('area', null)).toEqual([]);
  });

  it('shows the first map and says why when the pick names nothing here, and a walk names the places it reached', async () => {
    const s = open();
    await select(s, { field: 'dept', value: 'garden' });
    expect(await mapNow(s)).toMatchObject({ reason: 'gone', map: { path: [] } });
    await select(s, { field: 'name', value: 'Oven' });
    expect(await mapNow(s)).toMatchObject({ reason: 'no-place', map: { path: [] } });
    await s.dispatch({ verb: 'select', viewId: LAYER, field: 'place', values: ['bakery', 'store'], exclude: true, cause: by });
    expect((await mapNow(s)).map.path).toEqual([]);
    await s.dispatch({ verb: 'select', viewId: LAYER, field: 'place', values: ['oven', 'shelf'], cause: by });
    expect((await mapNow(s)).map.path).toEqual(['back']);
    // a pick on the first map is let go by one act too, whatever kind it was
    await select(s, pickOfMap((await mapNow(s)).tree, []));
    expect(await stand(s)).toMatchObject({ path: [], faults: ALL });
  });
});

describe('a pick that opens no box', () => {
  it('has no place when the one row it keeps has no key: the row is in the table, and it is still selected', async () => {
    const s = open(shop([...PLACES, { place: null, area: 'back', dept: 'garden', name: 'Hose' }]));
    await select(s, { field: 'dept', value: 'garden' });
    const answer = await s.viewQuery({ viewId: null, table: 'places' });
    expect(answer.ok && answer.rows.filter(({ dept }) => dept === 'garden')).toHaveLength(1);
    expect(await mapNow(s)).toMatchObject({ reason: 'no-place', map: { path: [] } });
  });

  it('is what a press on a short date text would be beside that date, so the press is refused and the date opens', async () => {
    const places = [{ place: 'a', area: new Date('2026-05-01'), dept: null }, { place: 'b', area: '2026-05-01', dept: null }];
    const s = open(shop(places));
    const { tree, map } = await mapNow(s);
    expect(pickOfMark(tree, map.nodes[1]!)).toMatchObject({ refused: expect.stringContaining('names another box too') });
    await select(s, { field: 'area', value: '2026-05-01' });
    expect((await mapNow(s)).map.path).toEqual([]);
    await select(s, pickOfMark(tree, map.nodes[0]!));
    expect((await mapNow(s)).map.path).toEqual([new Date('2026-05-01')]);
  });
});

describe('the record and the definition', () => {
  it('go through JSON and give the same maps, act by act', async () => {
    const s = open();
    for (const key of ['back', 'bakery', 'oven', 'front']) await press(s, key);
    const copy = open(JSON.parse(JSON.stringify(shop())) as DashboardDef);
    /** What the map holds now, without the questions it answers: each map has functions of its own for those. */
    const held = async (of: typeof s) => Object.fromEntries(Object.entries((await mapNow(of)).map).filter(([, part]) => typeof part !== 'function'));
    expect((await copy.replay(JSON.parse(JSON.stringify(s.log.records)) as typeof s.log.records)).ok).toBe(true);
    for (const [at, record] of s.log.records.entries()) {
      s.seek(record.id);
      copy.seek(copy.log.records[at]!.id);
      expect(await held(copy)).toEqual(await held(s));
      expect(await faultsOf(copy)).toEqual(await faultsOf(s));
    }
  });

  it('open boxes named by a number, true or false, and a date, also after the record was saved', async () => {
    const day = (n: number) => new Date(Date.UTC(2026, 4, n));
    const places = [
      { place: 1, area: 7, dept: true },
      { place: 2, area: 7, dept: false },
      { place: 3, area: '7', dept: day(1) },
      { place: 4, area: '7', dept: day(2) },
    ];
    const def = shop(places);
    const s = open({ ...def, data: { ...def.data, places: { rows: places, key: 'place', levels: ['area', 'dept'] } } });
    const seen: unknown[] = [];
    for (const walk of [[7, true, 1], [7, false], ['7', day(2), 4]]) {
      for (const key of walk) {
        const { tree, map } = await mapNow(s);
        await select(s, pickOfMark(tree, map.nodes.find((node) => (key instanceof Date ? Number(node.key) === key.getTime() : node.key === key))!));
        seen.push((await mapNow(s)).map.path);
      }
      await select(s, pickOfMap((await mapNow(s)).tree, []));
    }
    expect(seen).toEqual([[7], [7, true], [7, true], [7], [7, false], ['7'], ['7', day(2)], ['7', day(2)]]);
    const copy = open({ ...def, data: { ...def.data, places: { rows: places, key: 'place', levels: ['area', 'dept'] } } });
    expect((await copy.replay(JSON.parse(JSON.stringify(s.log.records)) as typeof s.log.records)).ok).toBe(true);
    const opened = copy.log.records.filter(({ value }) => value !== null);
    for (const [at, { id }] of opened.entries()) {
      copy.seek(id);
      expect((await mapNow(copy)).map.path).toEqual(seen[at]);
    }
  });
});
