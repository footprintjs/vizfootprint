/** The acts of a person on one map of a network with boxes: one ordinary select each, or none and the reason. */
import { describe, expect, it } from 'vitest';
import type { Row } from '../data/index.js';
import { buildDashboard } from '../def/index.js';
import { mapAt, type NetworkMap } from '../network/map.js';
import { networkOf } from '../network/network.js';
import { networkPicture } from '../network/picture/picture.js';
import type { NetworkMark, NetworkPicture } from '../network/picture/types.js';
import { answered, THINGS, WITH_BOXES } from '../network/shop.fixture.js';
import { treeOf } from '../network/tree.js';
import { bindNetwork, type NetworkBinding, type NetworkGesture } from './bindNetwork.js';
import type { SelectionInfo } from './types.js';

type MapPicture = Omit<NetworkPicture, 'network'> & { readonly network: NetworkMap };
const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const views = { nodes: 'map~things', edges: 'map~asks' };
const LINES = [['till', 'oven'], ['oven', 'shelf'], ['mixer', 'oven'], ['oven', 'mixer'], ['mixer', 'oven'], ['van', 'mixer'], ['door', 'shelf']] as const;

function shop({ rows: things = THINGS as readonly Row[], boxRows = false, keyed = true, lines = LINES as readonly (readonly [unknown, unknown])[], more = {} as Partial<NetworkBinding>, port = undefined as 'dispatch' | undefined } = {}) {
  const rows = things.map((row) => ({ area: null, dept: null, ...row })); // a table's columns are read off its first row
  const asks = lines.map(([from, to], at) => ({ from, to, ...(keyed && { ask: `ask${at}` }) }));
  const columns = { key: 'id', source: 'from', target: 'to', ...(keyed && { edgeKey: 'ask' }) };
  const session = buildDashboard({
    data: { things: { rows, key: 'id', levels: ['area', 'dept'], ...(boxRows && { boxRows }) }, asks: { rows: asks, ...(keyed && { key: 'ask' }) } },
    actors: { map: { actor: 'user' } },
    encodings: [{ viewId: 'map', chartKind: 'network', channels: ['x', 'y'], layers: [
      { layerId: 'things', table: 'things', chartKind: 'point', channels: ['x', 'y'] }, { layerId: 'asks', table: 'asks', chartKind: 'line', channels: ['x', 'y'] },
    ] }],
    capabilities: [{ viewId: 'map', canProbe: true, encodings: ['point', 'interval', 'match', 'cell', 'neighbourhood'] }],
    defaultTable: 'things',
    relations: [
      { from: { table: 'asks', column: 'from' }, to: { table: 'things', column: 'id' }, end: 'source' }, { from: { table: 'asks', column: 'to' }, to: { table: 'things', column: 'id' }, end: 'target' },
    ],
  }).createSession();
  const tree = answered(treeOf(answered(networkOf(rows, asks, columns, { directed: true })), rows, { key: 'id', levels: ['area', 'dept'], boxRows }));
  const act = bindNetwork(port ? { dispatch: (...ask) => session.dispatch(...ask) } : session, { views, columns, ...more });
  const drawn = (...path: unknown[]): MapPicture => {
    const map = answered(mapAt(tree, path));
    return networkPicture(map, map.nodes.map((_, at) => ({ x: at * 100, y: 100 * (at % 3), r: 10 }))) as MapPicture;
  };
  const node = ({ network }: { network: NetworkMap }, key: unknown): NetworkMark => ({ node: network.nodes.findIndex((each) => Object.is(each.key, key)) });
  const last = () => { const { viewId, field, value, cause: { intent } } = session.log.records.at(-1)!; return [viewId, field, value, intent]; };
  return {
    session, drawn, last, act: (gesture: NetworkGesture, picture: NetworkPicture | undefined) => act(gesture, picture, cause),
    acts: () => session.log.records.length,
    press: (picture: MapPicture, key: unknown, add?: true) => act({ kind: 'press', mark: node(picture, key), ...(add && { add }) }, picture, cause),
    node, live: async () => (await session.overview()).activeSelections.map(({ viewId, field, value }) => [viewId, field, value]),
  };
}
const landed = { kind: 'dispatched', result: { ok: true } };

describe('a press on a map', () => {
  it('opens a box by its level column, here and beside, and the same press twice makes one act', async () => {
    const { drawn, press, last, acts } = shop();
    const first = drawn();
    const twice = await Promise.all([press(first, 'back'), press(first, 'back')]);
    expect(twice).toMatchObject([landed, { kind: 'miss' }]);
    expect(last()).toEqual(['map~things', 'area', 'back', 'Open a box']);
    expect(acts()).toBe(1);
    expect(await press(drawn('back'), 'bakery')).toMatchObject(landed);
    expect(last()).toEqual(['map~things', 'dept', 'bakery', 'Open a box']);
    expect(await press(drawn('back', 'bakery'), 'store')).toMatchObject(landed); // a box beside
    expect(last()).toEqual(['map~things', 'dept', 'store', 'Open a box']);
    // Shift opens a box as a press without it does
    expect(await press(drawn('back'), 'bakery', true)).toMatchObject(landed);
    expect(last()).toEqual(['map~things', 'dept', 'bakery', 'Open a box']);
  });

  it('opens the one box that the pick leaves out', async () => {
    const { drawn, press, last, session } = shop();
    await session.dispatch({ verb: 'select', viewId: views.nodes, field: 'area', values: ['back'], exclude: true, cause: { ...cause, intent: 'test' } });
    expect(await press(drawn(), 'back')).toMatchObject(landed);
    expect(last()).toEqual(['map~things', 'area', 'back', 'Open a box']);
  });

  it('chooses a node, and lets it go to the map it is on: the map stays', async () => {
    const { drawn, press, last, live } = shop();
    await press(drawn('back'), 'bakery');
    const here = drawn('back', 'bakery');
    await press(here, 'oven');
    expect(last()).toEqual(['map~things', 'id', 'oven', 'Select a node']);
    await press(here, 'oven');
    expect(last()).toEqual(['map~things', 'dept', 'bakery', 'Let go of the selected node']);
    // on the first map there is no box to stay in, so it is an ordinary clear
    await press(drawn(), 'van');
    await press(drawn(), 'van');
    expect(last()).toEqual(['map~things', 'id', null, 'Let go of the selected node']);
    expect(await live()).toEqual([]);
  });

  it('goes to the map of a node beside with it chosen, once', async () => {
    const { drawn, press, last, acts } = shop();
    const here = drawn('back', 'bakery');
    expect(here.network.nodes[here.nodes.findIndex(({ key }) => key === 'van')]!.beside).toBe(true);
    await Promise.all([press(here, 'van'), press(here, 'van')]);
    expect(last()).toEqual(['map~things', 'id', 'van', 'Select a node']);
    expect(acts()).toBe(1);
  });

  it('adds nodes and takes them out with Shift, and the last one leaves the map open', async () => {
    const { drawn, press, last } = shop();
    await press(drawn('back'), 'bakery');
    const here = drawn('back', 'bakery');
    await press(here, 'oven', true);
    expect(last()).toEqual(['map~things', 'id', { values: ['oven'] }, 'Select a node']);
    await press(here, 'van', true);
    expect(last()).toEqual(['map~things', 'id', { values: ['oven', 'van'] }, 'Add a node to the selection']);
    await press(here, 'van', true);
    await press(here, 'oven', true);
    expect(last()).toEqual(['map~things', 'dept', 'bakery', 'Let go of the selected node']);
  });

  it('chooses a box with nothing inside by its key, and never opens it', async () => {
    const { drawn, press, last } = shop({ rows: WITH_BOXES, boxRows: true });
    await press(drawn('back'), 'office');
    expect(last()).toEqual(['map~things', 'id', 'office', 'Select a node']);
    await press(drawn('back'), 'office');
    expect(last()).toEqual(['map~things', 'area', 'back', 'Let go of the selected node']);
  });

  it('records nothing for a box no pick can open and a key read as empty, and says why', async () => {
    const { drawn, press, acts } = shop({ rows: [{ id: 'a', area: 'back', dept: 'support' }, { id: 'b', area: 'front', dept: 'support' }, { id: Number.NaN }], lines: [] });
    expect(await press(drawn('back'), 'support')).toEqual({ kind: 'refused', sentence: 'a pick of the text "support" in column "dept" names another box too (the text "front", the text "support"), so it cannot open this one; give each of these boxes its own value in "dept". Nothing was recorded.' });
    expect(await press(drawn(), Number.NaN)).toMatchObject({ kind: 'refused', sentence: expect.stringContaining('is read as an empty cell') });
    expect(acts()).toBe(0);
  });

  it('is judged against the map it was made on, also when another is open by its turn', async () => {
    const { drawn, press, last } = shop();
    const back = drawn('back');
    const [, second] = await Promise.all([press(drawn(), 'front'), press(back, 'store')]);
    expect(second).toMatchObject(landed);
    expect(last()).toEqual(['map~things', 'dept', 'store', 'Open a box']);
  });
});

describe('a line on a map', () => {
  it('is chosen by its key in the edge layer, and the pick of the nodes stays', async () => {
    const { drawn, press, act, last, live } = shop();
    await press(drawn('back'), 'bakery');
    const here = drawn('back', 'bakery');
    const edge = here.network.edges.findIndex(({ key }) => key === 'ask2');
    await act({ kind: 'press', mark: { edge } }, here);
    expect(last()).toEqual(['map~asks', 'ask', 'ask2', 'Select an edge']);
    expect(await live()).toEqual([['map~things', 'dept', 'bakery'], ['map~asks', 'ask', 'ask2']]);
    await act({ kind: 'press', mark: { edge } }, here);
    expect(await live()).toEqual([['map~things', 'dept', 'bakery']]);
  });

  it('records nothing when it stands for others, and never takes the names of two boxes for the ends of a row', async () => {
    const { drawn, act, acts } = shop({ rows: WITH_BOXES, boxRows: true, keyed: false, lines: [['till', 'oven'], ['door', 'shelf'], ['front', 'back']] });
    const first = drawn();
    const at = (n: number) => first.network.edges.findIndex(({ rows }) => (rows?.length ?? 0) === n);
    expect(await act({ kind: 'press', mark: { edge: at(2) } }, first)).toEqual({ kind: 'refused', sentence: 'This line stands for 2 lines from deeper inside, so it cannot be selected. Open a box it ends at to see where they go. Nothing was recorded.' });
    const back = drawn('back');
    expect(await act({ kind: 'press', mark: { edge: 0 }, add: true }, back)).toMatchObject({ kind: 'refused', sentence: expect.stringContaining('stands for 1 line from deeper inside') });
    expect(acts()).toBe(0);
    // the row that names the two boxes is one line of its own, and says it is alone
    expect(await act({ kind: 'press', mark: { edge: at(0) } }, first)).toMatchObject(landed);
    expect(await act({ kind: 'press', mark: { edge: at(0) } }, first)).toMatchObject(landed);
    expect(acts()).toBe(2);
  });

  it('says of an edge without a key how many rows it takes, and counts no line that stands for others', async () => {
    const { drawn, act, last } = shop({ rows: WITH_BOXES, boxRows: true, keyed: false, lines: [['till', 'oven'], ['front', 'back']] });
    const first = drawn();
    await act({ kind: 'press', mark: { edge: first.network.edges.findIndex(({ rows }) => !rows) } }, first);
    expect(last()[3]).toBe('Select every edge from one node to another · 1 drawn');
  });
});

describe('letting go and going up', () => {
  it('lets a chosen line go first, then what is chosen here, and then there is nothing to do', async () => {
    for (const gesture of [{ kind: 'press' }, { kind: 'clear' }] as const) {
      const { drawn, press, act, last, acts } = shop();
      await press(drawn('back'), 'bakery');
      const here = drawn('back', 'bakery');
      await press(here, 'oven');
      await act({ kind: 'press', mark: { edge: here.network.edges.findIndex(({ key }) => key === 'ask2') } }, here);
      await act(gesture, here);
      expect(last()).toEqual(['map~asks', 'ask', null, 'Let go of the selected edges']);
      await act(gesture, here);
      expect(last()).toEqual(['map~things', 'dept', 'bakery', 'Let go of what is selected on this map']);
      expect(await act(gesture, here)).toEqual({ kind: 'miss' });
      expect(acts()).toBe(5);
    }
  });

  it('clears a pick on the first map, and both layers from a button that has no picture', async () => {
    const { drawn, press, act, last, live } = shop();
    await press(drawn(), 'van');
    await act({ kind: 'press' }, drawn());
    expect(last()).toEqual(['map~things', 'id', null, 'Let go of what is selected on this map']);
    expect(await act({ kind: 'press' }, drawn())).toEqual({ kind: 'miss' });
    await press(drawn(), 'back');
    await act({ kind: 'press', mark: { edge: 1 } }, drawn('back', 'bakery'));
    expect(await act({ kind: 'clear' }, undefined)).toMatchObject(landed);
    expect(await live()).toEqual([]);
  });

  it('opens the map of a step of the path, once, and leaves a chosen line alone', async () => {
    const { drawn, press, act, last, acts, live } = shop();
    const here = drawn('back', 'bakery');
    await press(here, 'oven');
    await act({ kind: 'press', mark: { edge: here.network.edges.findIndex(({ key }) => key === 'ask2') } }, here);
    const step = (path: readonly unknown[]) => act({ kind: 'open', path }, here);
    expect(await Promise.all([step(['back']), step(['back'])])).toMatchObject([landed, { kind: 'miss' }]);
    expect(last()).toEqual(['map~things', 'area', 'back', 'Open a map']);
    expect(await Promise.all([step([]), step([])])).toMatchObject([landed, { kind: 'miss' }]);
    expect(last()).toEqual(['map~things', 'area', null, 'Open the first map']);
    expect(acts()).toBe(4);
    expect(await live()).toEqual([['map~asks', 'ask', 'ask2']]);
  });

  it('lets a pick of any other kind go too, also one that shows the first map for a reason', async () => {
    const { drawn, act, session, live } = shop();
    for (const pick of [{ field: 'dept', value: 'garden' }, { field: 'id', values: ['van', 'door'] }, { field: 'area', values: ['back'], exclude: true }]) {
      await session.dispatch({ verb: 'select', viewId: views.nodes, ...pick, cause: { ...cause, intent: 'from elsewhere' } } as never);
      expect(await act({ kind: 'open', path: [] }, drawn())).toMatchObject(landed);
      expect(await live()).toEqual([]);
    }
  });
});

describe('what a map does not take', () => {
  it('records no walk and no area, and says so', async () => {
    const { drawn, act, acts, node } = shop();
    const here = drawn('back', 'bakery');
    for (const key of ['oven', 'store']) expect(await act({ kind: 'walk', mark: node(here, key) }, here)).toEqual({ kind: 'refused', sentence: 'A walk cannot start on a map of boxes. Nothing was recorded.' });
    expect(await act({ kind: 'area', region: { mode: 'box', box: { left: -20, top: -20, right: 900, bottom: 900 } } }, here)).toEqual({ kind: 'refused', sentence: 'An area cannot be drawn on a map of boxes. Press one node or box. Nothing was recorded.' });
    expect(acts()).toBe(0);
  });

  it('reads no boxes into a network a page made itself, whatever its fields are called', async () => {
    for (const keyed of [true, false]) {
      const { drawn, act, last } = shop({ keyed });
      const { network: { whole }, ...first } = drawn();
      const nodes = whole.nodes.map((node, at) => ({ ...node, node: at, x: at * 100, y: 0, r: 10, edgeCount: 1 }));
      const edges = whole.edges.map((edge, at) => ({ ...edge, rows: 7, edge: at, path: '', middle: { x: 0, y: 0 } }));
      const network = { ...whole, path: 'by hand', edges };
      for (const picture of [{ ...first, nodes, edges, network }, { ...first, nodes, edges }] as unknown as NetworkPicture[]) {
        expect(await act({ kind: 'press', mark: { edge: 0 } }, picture)).toMatchObject(landed);
        expect(last()[3]).toBe(keyed ? 'Select an edge' : 'Select every edge from one node to another · 1 drawn');
        expect(await act({ kind: 'press', mark: { node: 0 } }, picture)).toMatchObject(landed);
        expect(last()).toEqual(['map~things', 'id', 'door', 'Select a node']);
        expect(await act({ kind: 'clear' }, picture)).toMatchObject(landed);
      }
    }
  });

  it('opens no map where the network has no boxes', async () => {
    const { act, acts } = shop();
    const flat = networkPicture(answered(networkOf(THINGS, [], { key: 'id', source: 'from', target: 'to' })), THINGS.map((_, at) => ({ x: at * 50, y: 0, r: 5 })));
    expect(await act({ kind: 'open', path: [] }, flat)).toEqual({ kind: 'miss' });
    expect(await act({ kind: 'open', path: [] }, undefined)).toEqual({ kind: 'miss' });
    expect(acts()).toBe(0);
  });
});

describe('a host that has only dispatch', () => {
  it('says what is selected itself, or selects again', async () => {
    let selected: readonly SelectionInfo[] = [{ viewId: views.nodes, kind: 'point', field: 'area', value: 'back' }];
    const told = shop({ port: 'dispatch', more: { selections: () => selected } });
    expect(await told.press(told.drawn(), 'back')).toEqual({ kind: 'miss' });
    selected = [];
    expect(await told.act({ kind: 'open', path: [] }, told.drawn('back'))).toEqual({ kind: 'miss' });
    const silent = shop({ port: 'dispatch' });
    await silent.press(silent.drawn(), 'back');
    await silent.press(silent.drawn(), 'back');
    expect(silent.acts()).toBe(2);
    // nobody can say whether a step is selected, so the first step still goes to the first map
    expect(await silent.act({ kind: 'open', path: [] }, silent.drawn('back'))).toMatchObject(landed);
    expect(await silent.live()).toEqual([]);
  });
});
