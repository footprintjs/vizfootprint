import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { makeRng } from '../fdr/rng.js';
import { networkOf, type Network } from '../network/network.js';
import { networkPicture } from '../network/picture/picture.js';
import type { NetworkPicture } from '../network/picture/types.js';
import { bindNetwork, type NetworkAnswer, type NetworkBinding, type NetworkGesture } from './bindNetwork.js';
import type { SelectionInfo } from './types.js';

const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const columns = { key: 'item', source: 'uses', target: 'makes', edgeKey: 'step' };
const views = { nodes: 'recipe~items', edges: 'recipe~steps' };
type Ends = readonly (readonly [number, number])[];
const ENDS: Ends = [[0, 1], [0, 1], [1, 2], [1, 0], [2, 2]];
const day = (n: number) => new Date(Date.UTC(2026, 2, n));

/** A small bakery whose keys are made by `keyOf`, drawn in one row, and its session. */
function bakery(keyOf: (i: number) => unknown, { ends = ENDS, count = 3, directed = true, keyed = true, stepOf = keyOf, more = {} as Partial<NetworkBinding> } = {}) {
  const items = Array.from({ length: count }, (_, i) => ({ item: keyOf(i), at: i }));
  const steps = ends.map(([from, to], i) => ({ uses: keyOf(from), makes: keyOf(to), at: i, ...(keyed && { step: stepOf(i) }) }));
  const named = keyed ? columns : { key: 'item', source: 'uses', target: 'makes' };
  const network = networkOf(items, steps, named, { directed }) as Network;
  const picture = networkPicture(network, items.map((_, i) => ({ x: i * 100, y: 0, r: 10 })));
  const session = buildDashboard({
    data: { items: { rows: items, key: 'item' }, steps: { rows: steps } },
    actors: { recipe: { actor: 'user' }, list: { actor: 'user' } },
    encodings: [{ viewId: 'recipe', chartKind: 'network', channels: ['x', 'y'], layers: [
      { layerId: 'items', table: 'items', chartKind: 'point', channels: ['x', 'y'] },
      { layerId: 'steps', table: 'steps', chartKind: 'line', channels: ['x', 'y'] },
    ] }],
    capabilities: [{ viewId: 'recipe', canProbe: true, encodings: ['point', 'interval', 'match', 'cell', 'neighbourhood'] }],
    defaultTable: 'items',
    relations: [
      { from: { table: 'steps', column: 'uses' }, to: { table: 'items', column: 'item' }, ...(directed && { end: 'source' as const }) },
      { from: { table: 'steps', column: 'makes' }, to: { table: 'items', column: 'item' }, ...(directed && { end: 'target' as const }) },
    ],
  }).createSession();
  const act = bindNetwork(session, { views, columns: named, ...more });
  const rowsOf = async (table: string) => (await session.selectedRows(table)).map((row) => row.at);
  const live = async () => (await session.overview()).activeSelections.map(({ viewId, kind, value }) => ({ viewId, kind, value }));
  const last = () => session.log.records.at(-1)!;
  return { picture, session, act: (gesture: NetworkGesture, drawn: NetworkPicture | undefined = picture) => act(gesture, drawn, cause), rowsOf, live, last };
}
const landed = (answer: NetworkAnswer) => { expect(answer).toMatchObject({ kind: 'dispatched', result: { ok: true } }); };

const KEYS: Readonly<Record<string, (i: number) => unknown>> = {
  text: (i) => `item ${i}`, digits: String, numbers: (i) => i, dates: (i) => day(i + 1),
};

describe('bindNetwork', () => {
  for (const [kind, keyOf] of Object.entries(KEYS)) {
    it(`finds the rows of a press, an area and a walk on ${kind} keys, and lets a second press go`, async () => {
      const { act, rowsOf, live, last } = bakery(keyOf);
      landed(await act({ kind: 'press', mark: { node: 0 } }));
      expect([last().kind, last().field, last().value, last().viewId]).toEqual(['point', 'item', keyOf(0), 'recipe~items']);
      expect(await rowsOf('items')).toEqual([0]);
      landed(await act({ kind: 'press', mark: { node: 0 } }));
      expect(await live()).toEqual([]);

      landed(await act({ kind: 'press', mark: { edge: 1 } }));
      expect([last().kind, last().field, last().value]).toEqual(['point', 'step', keyOf(1)]);
      expect(await rowsOf('steps')).toEqual([1]);
      landed(await act({ kind: 'press', mark: { edge: 1, from: 'target' } }));
      expect(await live()).toEqual([]);

      landed(await act({ kind: 'area', region: { mode: 'box', box: { left: 50, top: -20, right: 250, bottom: 20 } } }));
      expect([last().kind, last().value, last().cause.intent]).toEqual(['match', { values: [keyOf(1), keyOf(2)] }, 'Select by box · 2 marks · 2 rows']);
      expect(await rowsOf('items')).toEqual([1, 2]);
      // one of several is narrowed to, and then let go
      landed(await act({ kind: 'press', mark: { node: 2 } }));
      expect(await rowsOf('items')).toEqual([2]);
      landed(await act({ kind: 'press', mark: { node: 2 } }));

      landed(await act({ kind: 'walk', mark: { node: 1 }, walk: { derivation: 'downstream' } }));
      expect(last().value).toMatchObject({ derivation: 'downstream' });
      expect(await rowsOf('steps')).toEqual([0, 1, 2, 3, 4]);
      landed(await act({ kind: 'walk', mark: { node: 1 }, walk: { derivation: 'downstream' } }));
      expect(await live()).toEqual([]);
    });
  }

  it('sends true and false as they are', async () => {
    const { act, rowsOf, last } = bakery((i) => i === 0, { count: 2, ends: [[0, 1]] });
    landed(await act({ kind: 'press', mark: { node: 1 } }));
    expect(last().value).toBe(false);
    expect(await rowsOf('items')).toEqual([1]);
    landed(await act({ kind: 'area', region: { mode: 'lasso', vertices: [{ x: -20, y: -20 }, { x: 20, y: -20 }, { x: 0, y: 20 }] } }));
    expect(last().value).toEqual({ values: [true] });
    expect(await rowsOf('items')).toEqual([0]);
    // an area that held one node is that node, so a press on it lets go
    landed(await act({ kind: 'press', mark: { node: 0 } }));
    expect(last()).toMatchObject({ kind: 'match', value: null, cause: { intent: 'Let go of the selected node' } });
  });

  for (const [kind, keyOf] of Object.entries(KEYS)) {
    it(`adds to what is selected and takes out of it, one mark at a time, on ${kind} keys`, async () => {
      const { act, rowsOf, live, last, session } = bakery(keyOf);
      const add = (mark: { node: number } | { edge: number }) => act({ kind: 'press', mark, add: true });
      const step = () => [last().kind, last().value, last().cause.intent];
      landed(await act({ kind: 'press', mark: { node: 0 } }));
      landed(await add({ node: 2 }));
      expect(step()).toEqual(['match', { values: [keyOf(0), keyOf(2)] }, 'Add a node to the selection']);
      expect(await rowsOf('items')).toEqual([0, 2]);
      landed(await add({ node: 0 }));
      expect(step()).toEqual(['match', { values: [keyOf(2)] }, 'Take a node out of the selection']);
      expect(await rowsOf('items')).toEqual([2]);
      landed(await add({ node: 2 })); // the last one leaving is the ordinary clear
      expect(step()).toEqual(['match', null, 'Let go of the selected node']);
      expect(await live()).toEqual([]);

      landed(await add({ edge: 1 }));
      expect(step()).toEqual(['match', { values: [keyOf(1)] }, 'Select an edge']);
      landed(await add({ edge: 3 }));
      expect(await rowsOf('steps')).toEqual([1, 3]);
      expect(session.gaps()).toEqual([]);
    });
  }

  it('lets a pressed point go when it is pressed again to add', async () => {
    const { act, live, last } = bakery(KEYS.text!);
    landed(await act({ kind: 'press', mark: { node: 0 } }));
    landed(await act({ kind: 'press', mark: { node: 0 }, add: true }));
    expect(last()).toMatchObject({ kind: 'point', value: null });
    expect(await live()).toEqual([]);
  });

  it('keeps a set that leaves nodes out a set that leaves nodes out, as the charts do', async () => {
    const { act, session, rowsOf, last, live } = bakery(KEYS.text!);
    const leaveOut = (...values: readonly string[]) => session.dispatch({ verb: 'select', viewId: 'recipe~items', field: 'item', values, exclude: true, cause: { ...cause, intent: 'from elsewhere' } });
    await leaveOut('item 0');
    landed(await act({ kind: 'press', mark: { node: 2 }, add: true }));
    expect([last().value, last().cause.intent]).toEqual([{ values: ['item 0', 'item 2'], exclude: true }, 'Leave out a node']);
    expect(await rowsOf('items')).toEqual([1]);
    landed(await act({ kind: 'press', mark: { node: 0 }, add: true }));
    expect([last().value, last().cause.intent]).toEqual([{ values: ['item 2'], exclude: true }, 'Take back a node']);
    landed(await act({ kind: 'press', mark: { node: 2 } })); // a plain press on a node left out takes it back too
    expect([last().value, last().cause.intent]).toEqual([null, 'Take back a node']);
    expect(await live()).toEqual([]);
    await leaveOut('item 0');
    landed(await act({ kind: 'press', mark: { node: 1 } }));
    expect(await rowsOf('items')).toEqual([1]);
  });

  it('keeps what is selected when a press that adds finds nothing', async () => {
    const { act, live } = bakery(KEYS.text!);
    landed(await act({ kind: 'press', mark: { node: 0 } }));
    expect(await act({ kind: 'press', add: true })).toEqual({ kind: 'miss' });
    expect(await live()).toHaveLength(1);
  });

  it('takes an edge without a key alone, also when the press adds', async () => {
    const { act, live } = bakery(KEYS.numbers!, { keyed: false });
    landed(await act({ kind: 'press', mark: { edge: 0 } }));
    landed(await act({ kind: 'press', mark: { edge: 2 }, add: true }));
    expect(await live()).toMatchObject([{ kind: 'cell', value: [1, 2] }]);
    landed(await act({ kind: 'press', mark: { edge: 2 }, add: true }));
    expect(await live()).toEqual([]);
  });

  it('starts a new set over a selection in another column, and tells a host with no selections of one value', async () => {
    const { act, session, picture, last } = bakery(KEYS.numbers!);
    await session.dispatch({ verb: 'select', viewId: views.nodes, field: 'at', values: [0, 1], cause: { ...cause, intent: 'from elsewhere' } });
    landed(await act({ kind: 'press', mark: { node: 2 }, add: true }));
    expect(last()).toMatchObject({ field: 'item', value: { values: [2] } });
    const blind = bindNetwork({ dispatch: session.dispatch.bind(session) }, { views, columns });
    landed(await blind({ kind: 'press', mark: { node: 1 }, add: true }, picture, cause));
    expect(last().value).toEqual({ values: [1] });
  });

  it('takes every edge between two ends when the table has no key, and says so', async () => {
    const { act, rowsOf, live, last } = bakery(KEYS.numbers!, { keyed: false });
    landed(await act({ kind: 'press', mark: { edge: 1 } }));
    expect(last()).toMatchObject({ kind: 'cell', fields: ['uses', 'makes'], value: [0, 1], cause: { intent: 'Select every edge from one node to another · 2 drawn' } });
    expect(await rowsOf('steps')).toEqual([0, 1]);
    landed(await act({ kind: 'press', mark: { edge: 0 } })); // the other line of the two is chosen as well
    expect(await live()).toEqual([]);
    landed(await act({ kind: 'press', mark: { edge: 3 } }));
    expect(await rowsOf('steps')).toEqual([3]);
    landed(await act({ kind: 'press', mark: { edge: 4 } }));
    expect(last().cause.intent).toBe('Select every edge from one node to another · 1 drawn');
    expect(await rowsOf('steps')).toEqual([4]);
  });

  it('takes the ends of an edge whose key cell is empty', async () => {
    const { act, last } = bakery(KEYS.text!, { stepOf: (i) => (i === 0 ? null : i) });
    landed(await act({ kind: 'press', mark: { edge: 0 } }));
    expect(last()).toMatchObject({ kind: 'cell', value: ['item 0', 'item 1'] });
    landed(await act({ kind: 'press', mark: { edge: 1 } })); // a key names one of the two, so this is another question
    expect(last()).toMatchObject({ kind: 'point', value: 1 });
  });

  it('says which edges a pair of ends leaves out where there is no direction', async () => {
    const { act, last } = bakery(KEYS.text!, { directed: false, keyed: false });
    landed(await act({ kind: 'press', mark: { edge: 3 } }));
    expect(last().cause.intent).toBe('Select every edge from one node to another · 1 drawn · not the 2 whose rows name them the other way round');
    landed(await act({ kind: 'press', mark: { edge: 4 } }));
    expect(last().cause.intent).toBe('Select every edge from one node to another · 1 drawn');
  });

  it('asks another walk from the same node instead of letting go', async () => {
    const { act, live, last, session } = bakery(KEYS.text!);
    const walks = [undefined, { derivation: 'ego', hops: 2 }, { derivation: 'path', to: 'item 1' }, { derivation: 'path', to: 'item 2' }, { derivation: 'component' }, { derivation: 'upstream' }] as const;
    for (const walk of walks) {
      landed(await act({ kind: 'walk', mark: { node: 0 }, ...(walk && { walk }) }));
      expect(await live(), String(walk?.derivation)).toHaveLength(1);
      expect(last().cause.intent).toBe(`Walk from a node · ${walk?.derivation ?? 'ego'}`);
    }
    landed(await act({ kind: 'walk', mark: { node: 1 }, walk: { derivation: 'upstream' } }));
    expect(await live()).toHaveLength(1);
    for (const walk of [{ derivation: 'ego', hops: 1 }, { derivation: 'path', to: 'item 2' }, { derivation: 'component' }] as const) {
      landed(await act({ kind: 'walk', mark: { node: 0 }, walk }));
      landed(await act({ kind: 'walk', mark: { node: 0 }, walk }));
      expect(await live(), walk.derivation).toEqual([]);
    }
    expect(last()).toMatchObject({ kind: 'neighbourhood', value: null, cause: { intent: 'Let go of the walk' } });
    // an edge is no place to walk from: it is picked, as a press picks it
    landed(await act({ kind: 'walk', mark: { edge: 0 } }));
    expect(last().kind).toBe('point');
    expect(session.gaps()).toEqual([]);
  });

  it('clears both layers in one act, and asks for nothing when nothing is selected', async () => {
    const { act, live, session } = bakery(KEYS.numbers!);
    expect(await act({ kind: 'clear' })).toEqual({ kind: 'miss' });
    expect(await act({ kind: 'press' })).toEqual({ kind: 'miss' });
    landed(await act({ kind: 'press', mark: { node: 0 } }));
    landed(await act({ kind: 'press', mark: { edge: 0 } }));
    expect(await live()).toHaveLength(2);
    const before = session.log.records.length;
    landed(await act({ kind: 'press', mark: undefined }));
    expect([session.log.records.length - before, await live()]).toEqual([1, []]);
    landed(await act({ kind: 'press', mark: { node: 0 } }));
    landed(await act({ kind: 'clear' })); // one in force is one ordinary clear
    expect(await live()).toEqual([]);
    expect(session.gaps()).toEqual([]);
  });

  it('clears a view of its own and leaves another view alone', async () => {
    const { session, act, live } = bakery(KEYS.numbers!);
    expect(await session.dispatch({ verb: 'select', viewId: 'list', field: 'at', value: 1, cause: { ...cause, intent: 'elsewhere' } })).toMatchObject({ ok: true });
    expect(await act({ kind: 'clear' })).toEqual({ kind: 'miss' });
    landed(await act({ kind: 'press', mark: { node: 0 } }));
    landed(await act({ kind: 'clear' }));
    expect((await live()).map(({ viewId }) => viewId)).toEqual(['list']);
  });

  it('records nothing for a mark that is not drawn, an empty area, and a drawing with no picture or no edge layer', async () => {
    const { act, session } = bakery(KEYS.text!);
    expect(await act({ kind: 'press', mark: { node: 9 } })).toEqual({ kind: 'miss' });
    expect(await act({ kind: 'press', mark: { edge: 9 } })).toEqual({ kind: 'miss' });
    expect(await act({ kind: 'area', region: { mode: 'box', box: { left: 20, top: 0, right: 30, bottom: 9 } } })).toEqual({ kind: 'miss' });
    expect(await act({ kind: 'area', region: { mode: 'box', box: { left: NaN, top: 0, right: 30, bottom: 9 } } })).toEqual({ kind: 'invalid' });
    const withoutPicture = bindNetwork(session, { views, columns });
    for (const gesture of [{ kind: 'press', mark: { node: 0 } }, { kind: 'walk', mark: { node: 0 } }, { kind: 'area', region: { mode: 'radius', center: { x: 0, y: 0 }, radius: 9 } }, { kind: 'clear' }] as const) expect(await withoutPicture(gesture, undefined, cause)).toEqual({ kind: 'miss' });
    const nodesOnly = bakery(KEYS.text!, { more: { views: { nodes: views.nodes } } });
    expect(await nodesOnly.act({ kind: 'press', mark: { edge: 0 } })).toEqual({ kind: 'unavailable' });
    expect(await nodesOnly.act({ kind: 'walk', mark: { node: 0 } })).toEqual({ kind: 'unavailable' });
    landed(await nodesOnly.act({ kind: 'press', mark: { node: 0 } }));
    landed(await nodesOnly.act({ kind: 'clear' }));
    expect(session.log.records).toEqual([]);
    expect(session.gaps()).toEqual([]);
  });

  it('hands back a refusal as the session says it', async () => {
    const { act, session } = bakery(KEYS.text!, { directed: false });
    const answer = await act({ kind: 'walk', mark: { node: 0 }, walk: { derivation: 'upstream' } });
    expect(answer).toMatchObject({ kind: 'dispatched', result: { ok: false } });
    expect(session.log.records).toEqual([]);
  });

  it('takes gestures one after the other: a quick second press lets go, and a failed one holds nothing up', async () => {
    const { act, session, live } = bakery(KEYS.numbers!);
    const answers = await Promise.all([0, 0, 1].map((node) => act({ kind: 'press', mark: { node } })));
    answers.forEach(landed);
    expect(session.log.records.map(({ value }) => value)).toEqual([0, null, 1]);
    expect(await live()).toMatchObject([{ value: 1 }]);

    let fail = true;
    const port = { dispatch: (...args: Parameters<typeof session.dispatch>) => (fail ? Promise.reject(new Error('offline')) : session.dispatch(...args)) };
    const { picture } = bakery(KEYS.numbers!);
    const through = bindNetwork(port, { views, columns });
    await expect(through({ kind: 'press', mark: { node: 0 } }, picture, cause)).rejects.toThrow('offline');
    fail = false;
    landed(await through({ kind: 'press', mark: { node: 0 } }, picture, cause));
  });

  it('records the node that was pressed, whatever is drawn when its turn comes', async () => {
    const { act, session, picture, live } = bakery(KEYS.text!);
    const first = act({ kind: 'press', mark: { node: 0 } });
    const pressed = act({ kind: 'press', mark: { node: 2 } });
    // the same nodes in another order: position 2 holds another key there
    const next: NetworkPicture = { ...picture, nodes: picture.nodes.map((n) => ({ ...n, key: `item ${2 - n.node}` })) };
    const after = act({ kind: 'press', mark: { node: 2 } }, next);
    for (const answer of [first, pressed, after]) landed(await answer);
    expect(session.log.records.map(({ value }) => value)).toEqual(['item 0', 'item 2', 'item 0']);
    // a button of the host lets go without a picture
    landed(await bindNetwork(session, { views, columns })({ kind: 'clear' }, undefined, cause));
    expect(await live()).toEqual([]);
  });

  it('asks a host that has only dispatch what is selected', async () => {
    const { session, picture } = bakery(KEYS.dates!);
    const port = { dispatch: session.dispatch.bind(session) };
    const blind = bindNetwork(port, { views, columns });
    landed(await blind({ kind: 'press', mark: { node: 0 } }, picture, cause));
    landed(await blind({ kind: 'press', mark: { node: 0 } }, picture, cause));
    expect((await session.overview()).activeSelections).toHaveLength(1); // it cannot know, so it selects again
    let known: readonly SelectionInfo[] = (await session.overview()).activeSelections;
    const told = bindNetwork(port, { views, columns, selections: () => known });
    landed(await told({ kind: 'press', mark: { node: 0 } }, picture, cause));
    known = (await session.overview()).activeSelections;
    expect(known).toEqual([]);
    expect(await told({ kind: 'clear' }, undefined, cause)).toEqual({ kind: 'miss' });
    expect(await blind({ kind: 'clear' }, undefined, cause)).toMatchObject({ kind: 'dispatched', result: { ok: false } }); // the session says there is nothing
  });

  it('lets go only of the same question', async () => {
    const { session, act, live } = bakery(KEYS.numbers!, { keyed: false });
    const say = { ...cause, intent: 'from elsewhere' };
    const select = async (more: object) => expect(await session.dispatch({ verb: 'select', cause: say, ...more } as Parameters<typeof session.dispatch>[0])).toMatchObject({ ok: true });
    // this node in another column, and this node among others, are not a press on it
    for (const other of [{ field: 'at', value: 0 }, { field: 'item', values: [0, 1] }]) {
      await select({ viewId: views.nodes, ...other });
      landed(await act({ kind: 'press', mark: { node: 0 } }));
      expect(await live()).toEqual([{ viewId: views.nodes, kind: 'point', value: 0 }]);
    }
    expect(await session.dispatch({ verb: 'filter', viewId: views.nodes, field: 'item', range: [0, 0], cause: say })).toMatchObject({ ok: true });
    landed(await act({ kind: 'press', mark: { node: 0 } }));
    expect(await live()).toEqual([{ viewId: views.nodes, kind: 'point', value: 0 }]);
    for (const other of [{ fields: ['uses', 'at'], values: [0, 0] }, { fields: ['at', 'makes'], values: [0, 1] }, { fields: ['uses', 'makes'], values: [[0, 0], 1] }, { fields: ['uses', 'makes'], values: [1, 0] }, { field: 'uses', seed: 0 }]) {
      await select({ viewId: views.edges, ...other });
      landed(await act({ kind: 'press', mark: { edge: 0 } }));
      expect((await live())[1]).toEqual({ viewId: views.edges, kind: 'cell', value: [0, 1] });
    }
    // the same two ends, named the other way about, are the same question
    await select({ viewId: views.edges, fields: ['makes', 'uses'], values: [1, 0] });
    landed(await act({ kind: 'press', mark: { edge: 0 } }));
    expect(await live()).toHaveLength(1);
    landed(await act({ kind: 'press', mark: { edge: 0 } }));
    landed(await act({ kind: 'walk', mark: { node: 0 } })); // a pair of ends in force is not this walk
    expect((await live())[1]).toMatchObject({ kind: 'neighbourhood' });
  });

  it('for every kind of key: a gesture finds exactly the rows of what it was made on, live and replayed', async () => {
    const rng = makeRng(20261223);
    const whole = (below: number) => Math.floor(rng.next() * below);
    for (const [kind, keyOf] of Object.entries(KEYS)) {
      for (let round = 0; round < 12; round += 1) {
        const count = 1 + whole(6);
        const ends = Array.from({ length: 1 + whole(8) }, () => [whole(count), whole(count)] as const);
        const keyed = whole(2) === 0;
        const { act, session, rowsOf, picture, live } = bakery(keyOf, { count, ends, directed: whole(2) === 0, keyed });
        for (let press = 0; press < 5; press += 1) {
          const before = await live();
          if (whole(2) === 0) {
            const node = whole(count);
            landed(await act({ kind: 'press', mark: { node } }));
            const held = before.find(({ viewId }) => viewId === views.nodes);
            expect(await rowsOf('items'), kind).toEqual(held && String(held.value) === String(keyOf(node)) ? Array.from({ length: count }, (_, i) => i) : [node]);
          } else if (picture.edges.length) {
            await act({ kind: 'clear' });
            const { edge, source, target } = picture.edges[whole(picture.edges.length)]!;
            landed(await act({ kind: 'press', mark: { edge } }));
            const covered = ends.flatMap(([from, to], at) => ((keyed ? at === edge : from === source && to === target) ? [at] : []));
            expect(await rowsOf('steps'), kind).toEqual(covered);
          }
        }
        const again = bakery(keyOf, { count, ends, keyed }).session;
        await again.replay(session.log.records);
        expect(await again.selectedRows('steps')).toEqual(await session.selectedRows('steps'));
        expect(session.gaps()).toEqual([]);
      }
    }
  });
});
