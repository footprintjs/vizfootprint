// @vitest-environment jsdom
/** What the chart shows on one map: what other charts filter out, what a box says, and what stands there when there is no map to draw. */
import type { ComponentProps } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { layered } from 'vizfootprint/analysis';
import type { Row } from 'vizfootprint/data';
import { buildDashboardAsync } from 'vizfootprint/def';
import type { SourceAdapter } from 'vizfootprint/source';
import { ASKS, PLACES, REQUEST, openShop, settled, shopDef, VIEWS } from '../../adapter/shop.fixture.js';
import { networkInside } from '../../adapter/networkInside.js';
import { createSessionView, sessionSource } from '../../adapter/sessionView.js';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { boxNode } from '../networkBox/boxNode.js';
import { autoLayout, networkMaps, VizNetwork, type NetworkEdge, type NetworkNode } from '../VizNetwork.js';
import { drawShop } from './inside.fixture.js';
import { AROUND } from './MapFrame.js';

polyfillPointerEvent();
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
afterEach(() => { cleanup(); document.body.innerHTML = ''; vi.restoreAllMocks(); });

const without = (...gone: readonly string[]) => (table: string, rows: readonly Row[]) => rows.filter((row) => !gone.includes(String(row[table === 'places' ? 'place' : 'ask'])));
/** The shop with places that come from outside. `land` brings other rows in. */
async function fromOutside(first: readonly Row[], asks: object, boxRows = false) {
  let [rows, version] = [first, 1];
  const carrier: SourceAdapter = { via: 'http', open: async () => ({
    capabilities: { live: false, pushdown: false as const }, close: async () => {},
    snapshot: async () => ({ rows: rows.map((row) => ({ ...row })), version: `v${version}`, retrievedAt: 'now' }),
  }) };
  const source = { format: 'rows', via: 'http', at: 'https://example.test/places' };
  const def = shopDef({ places: { source, key: 'place', levels: ['area', 'dept'], boxRows } as never, asks: asks as never });
  const dash = await buildDashboardAsync(def, { sources: [carrier] });
  const session = dash.createSession({ as: 'user' });
  const view = createSessionView(sessionSource(session), { as: 'user' });
  const shop = await drawShop({ def, on: { session, view }, rows: (table, all) => (table === 'places' ? rows : all) });
  return { shop, land: (next: readonly Row[]) => shop.settle(async () => { rows = next; version += 1; await dash.refresh(['places']); await view.refresh(); }) };
}
const refusal = (el: Element) => el.querySelector('.vzf-chart-refusal')?.textContent;

describe('what other charts filter out', () => {
  it('is dimmed and never leaves the map: a node by its row, a box when nothing in it is kept, a line by its rows', async () => {
    const shop = await drawShop({ rows: without('oven', 'mixer', 'door') });
    expect([shop.marks(), shop.dim()]).toEqual([['front', 'back', 'van'], []]); // the till and the shelf are kept
    await shop.press('back');
    expect([shop.marks(), shop.dim()]).toEqual([['bakery', 'store', 'front', 'van'], ['bakery']]);
    await shop.press('bakery');
    // a node whose row the host did not pass on is drawn by its key
    expect([shop.marks(), shop.dim(), shop.markOf('oven').textContent]).toEqual([['oven', 'mixer', 'front', 'store'], ['oven', 'mixer'], 'oven']);
    expect(shop.el.querySelectorAll('[data-edge] .vzf-dim')).toHaveLength(3);
  });

  it('dims a line when none of the rows it stands for is kept', async () => {
    const dimLines = (shop: Awaited<ReturnType<typeof drawShop>>) => [...shop.el.querySelectorAll('[data-edge]')].map((line) => line.querySelector('.vzf-dim') !== null);
    expect(dimLines(await drawShop({ rows: without('ask0') }))).toEqual([false, false]);
    expect(dimLines(await drawShop({ rows: without('ask0', 'ask1') }))).toEqual([true, false]);
  });

  it('is judged by the clause that reaches the layer, on the rows the host has', async () => {
    const def = shopDef();
    const shop = await drawShop({ def: { ...def, links: [{ source: 'faults~rows', kind: 'point', target: 'map~places', response: 'filter' }] } as never });
    await shop.settle(async () => {
      expect(await shop.session.dispatch({ verb: 'select', viewId: 'faults~rows', field: 'place', value: 'oven', cause: { requestedBy: 'user', computedBy: 'user', intent: 'test' } })).toMatchObject({ ok: true });
      await shop.view.refresh();
    });
    expect([shop.marks(), shop.dim()]).toEqual([['front', 'back', 'van'], ['front', 'van']]);
  });
});

describe('what is selected and is inside a closed box, or under a line', () => {
  const cause = { requestedBy: 'agent', computedBy: 'agent', intent: 'test' } as const;
  type Shop = Awaited<ReturnType<typeof drawShop>>;
  const select = (shop: Shop, act: object) => shop.settle(async () => {
    expect(await shop.session.dispatch({ verb: 'select', cause, ...act } as never)).toMatchObject({ ok: true });
    await shop.view.refresh();
  });
  /** The open map, its marks and its lines that are drawn as selected, and those drawn as left out. */
  const marked = (shop: Shop) => [shop.el.querySelector('nav [aria-current]')!.textContent, shop.chosen(), [...shop.el.querySelectorAll('[data-edge]')].flatMap((line, at) => (line.querySelector('.vzf-selected') ? [at] : [])), shop.el.querySelectorAll('.vzf-excluded').length];

  it('marks that box and that line, as their words say, and no press lets it go there', async () => {
    const shop = await drawShop();
    await shop.pick('place', ['till', 'oven']);
    expect(marked(shop)).toEqual(['All', ['front', 'back'], [], 0]);
    expect(shop.over(shop.placeOf('back'))).toBe('back, 2 inside, press to open. 2 lines in, 0 out. 1 selected inside.');
    await shop.pick('place', ['oven', 'van']);
    expect(marked(shop)).toEqual(['All', ['back', 'van'], [], 0]);
    await select(shop, { viewId: 'map~asks', field: 'ask', value: 'ask1' });
    expect(marked(shop)).toEqual(['All', ['back', 'van'], [0], 0]);
    expect(shop.over(shop.middleOf(0))).toBe('front to back, stands for 2 lines. 1 of them selected.');
    await select(shop, { viewId: 'map~asks', field: 'ask', value: 'ask4' });
    expect(marked(shop)).toEqual(['All', ['back', 'van'], [1], 0]);
    // an edge between two things of one box is under no line, and the path names it
    await select(shop, { viewId: 'map~asks', field: 'ask', value: 'ask3' });
    expect([marked(shop), shop.el.querySelector('nav p')!.textContent]).toEqual([['All', ['back', 'van'], [], 0], 'The edge from mixer to oven is still selected. Let go']);
    // one map in the box is marked again, and in the bakery the two and the edge between them are marks of their own
    await shop.pick('place', ['oven', 'shelf']);
    expect(marked(shop)).toEqual(['back', ['bakery', 'store'], [], 0]);
    await shop.pick('place', ['oven', 'mixer']);
    const own = shop.map().edges.findIndex(({ row, rows }) => !rows && row === 3);
    expect(marked(shop)).toEqual(['bakery', ['oven', 'mixer'], [own], 0]);
  });

  it('draws nothing as selected for a list that is left out, whatever column it names: nobody picked all the others', async () => {
    const shop = await drawShop();
    const places = [['place', 'till'], ['dept', 'bakery'], ['size', 2]], asks = [['ask', 'ask0'], ['from', 'oven'], ['to', 'oven']];
    for (const [field, value] of places) {
      await select(shop, { viewId: 'map~places', field, values: [value], exclude: true });
      expect([field, ...marked(shop)]).toEqual([field, 'All', [], [], 0]);
    }
    for (const [field, value] of asks) {
      await select(shop, { viewId: 'map~asks', field, values: [value], exclude: true });
      expect([field, ...marked(shop)]).toEqual([field, 'All', [], [], 0]);
    }
    // and inside, a thing and a line of its own are marked no more than the box they stand in
    await shop.press('back');
    await shop.press('store');
    await select(shop, { viewId: 'map~places', field: 'dept', values: ['bakery'], exclude: true });
    expect(marked(shop).slice(1)).toEqual([[], [], 0]);
  });
});

const boxed = { places: { rows: [...PLACES, { place: 'bakery', area: 'back', dept: 'bakery', size: 9, name: 'The bakery', state: 'open' }].map((row) => ({ name: null, state: null, ...row })), key: 'place', levels: ['area', 'dept'], boxRows: true } };

describe('what a box says', () => {
  const nodeChannels = { label: 'name', status: 'state', badge: 'size' };

  it('is its name and how many are inside, and what its own row adds when one describes it', async () => {
    const shop = await drawShop({ def: shopDef(boxed), nodeChannels });
    const texts = (id: string) => [...shop.markOf(id).querySelectorAll('text')].map((line) => line.textContent!.replace(/[\u2066-\u2069]/g, ''));
    expect(texts('back')).toEqual(['back', '2']);
    await shop.press('back');
    expect(texts('bakery')).toEqual(['The bakery', 'open', '9']);
    expect(shop.over(shop.placeOf('bakery'))).toBe('The bakery · open · 9, 2 inside, press to open. 1 line in, 1 out.');
    expect(shop.over(shop.placeOf('store'))).toBe('store, 1 inside, press to open. 3 lines in, 0 out.');
    expect(shop.over(shop.placeOf('van'))).toContain('· click to select or let go');
    await shop.press('bakery');
    expect(shop.path()).toEqual(['All', 'back', 'The bakery']);
  });

  it('shows how many are inside where no badge is bound, or no row describes the box', async () => {
    const badge = (shop: Awaited<ReturnType<typeof drawShop>>, id: string) => [...shop.markOf(id).querySelectorAll('text')].at(-1)!.textContent!.replace(/[\u2066-\u2069]/g, '');
    const bound = await drawShop({ def: shopDef(boxed), nodeChannels: { badge: 'size' } });
    const unbound = await drawShop({ def: shopDef(boxed) });
    for (const shop of [bound, unbound]) await shop.pick('area', 'back');
    expect([badge(bound, 'bakery'), badge(bound, 'store'), badge(unbound, 'bakery'), badge(unbound, 'store')]).toEqual(['9', '1', '2', '1']);
  });

  it('has the name of a row in its path only when that row describes this very box', async () => {
    // a node that bears the key of the box it is in
    const node = { place: 'back', area: 'back', dept: null, size: 1, name: 'The back door' };
    const named = PLACES.map((row) => ({ name: null, ...row }));
    const one = await drawShop({ def: shopDef({ places: { rows: [...named, node], key: 'place', levels: ['area', 'dept'] } }), nodeChannels: { label: 'name' } });
    await one.pick('area', 'back');
    expect([one.path(), one.markOf('back').textContent]).toEqual([['All', 'back'], expect.stringContaining('The back door')]);
    // and a box that bears the key of the box around it, which has no row of its own
    const inner = { ...node, dept: 'back', name: 'The inner room' };
    const two = await drawShop({ def: shopDef({ places: { rows: [...named, inner, { ...node, place: 'safe', dept: 'back', name: null }], key: 'place', levels: ['area', 'dept'], boxRows: true } }), nodeChannels: { label: 'name' } });
    await two.pick('area', 'back');
    expect([two.path(), two.markOf('back').textContent]).toEqual([['All', 'back'], expect.stringContaining('The inner room')]);
  });

  it('has the name of its row on the map, inside it and in the path, also where a deeper level cell holds no value', async () => {
    const named = PLACES.map((row) => ({ name: null, ...row }));
    for (const [nothing, first] of [[null, false], ['', false], [NaN, false], [new Date(NaN), false], [null, true]] as const) {
      const row = { place: 'back', area: 'back', dept: nothing, size: 1, name: 'The back' };
      const rows = first ? [row, ...named] : [...named, row];
      const shop = await drawShop({ def: shopDef({ places: { rows, key: 'place', levels: ['area', 'dept'], boxRows: true } }), nodeChannels: { label: 'name' } });
      expect(shop.markOf('back').textContent).toContain('The back');
      await shop.press('back');
      expect([shop.path(), shop.said()]).toEqual([['All', 'The back'], expect.stringMatching(/^The back\. /)]);
      cleanup();
    }
  });

  it('is a circle without a box to draw it, and a line of one row says that a press selects it', async () => {
    const shop = await drawShop({ renderer: { node: undefined } });
    expect(shop.over(shop.placeOf('back'))).toBe('back, 2 inside, press to open. 2 lines in, 0 out.');
    await shop.pick('dept', 'bakery');
    expect([shop.markOf('oven').querySelectorAll('circle').length, shop.lines()]).toEqual([1, 3]);
    const said = [0, 1, 2].map((at) => shop.over(shop.middleOf(at)));
    expect(said.filter((words) => words!.endsWith(' · click to select or let go'))).toEqual([expect.stringContaining('mixer to oven')]);
  });

  it('has a line down each side when it holds something, and none when a row describes a box with nothing in it', async () => {
    const empty = { places: { ...boxed.places, rows: [{ place: 'cellar', area: 'cellar', dept: null, size: 0, name: null, state: null }, ...boxed.places.rows] } };
    const shop = await drawShop({ def: shopDef(empty) });
    const sides = (id: string) => shop.markOf(id).querySelector('.vzf-net-box-sides') !== null;
    expect(['cellar', 'back', 'van'].map(sides)).toEqual([false, true, false]);
    // it opens nothing: a press chooses it by its key
    await shop.press('cellar');
    expect([shop.path(), shop.chosen(), shop.sent.at(-1)!.emission]).toEqual([['All'], ['cellar'], { rawValue: 'cellar', encoding: { kind: 'point', field: 'place' } }]);
  });

  it('is told from a node of the same key', async () => {
    const rows = [...PLACES, { place: 'back', area: null, dept: null, size: 1 }];
    const shop = await drawShop({ def: shopDef({ places: { rows, key: 'place', levels: ['area', 'dept'] } }) });
    expect(shop.marks()).toEqual(['front', 'back·', 'van', 'back']);
    await shop.press('back');
    expect([shop.path(), shop.chosen()]).toEqual([['All'], ['back']]);
    await shop.press('back·');
    expect(shop.path()).toEqual(['All', 'back']);
  });

  it('is a plain line where one stands for others, whatever the host draws for an edge', async () => {
    const edge = vi.fn(() => <circle className="mine" r={2} />);
    const shop = await drawShop({ renderer: { edge } });
    expect(shop.el.querySelectorAll('.mine')).toHaveLength(0);
    await shop.pick('dept', 'bakery');
    expect(shop.el.querySelectorAll('.mine')).toHaveLength(1);
    expect(edge.mock.calls.every((given) => (given as unknown as readonly [{ readonly edge: NetworkEdge }])[0].edge.row!['ask'] === 'ask3')).toBe(true);
  });

  it('offers the assistant no walk, which a flat network does', async () => {
    const { session, view } = openShop();
    await view.refresh();
    const maps = networkMaps(session, view, { views: VIEWS });
    await settled(maps as never);
    const seen = [undefined, maps.getState()].map((state) => {
      const context = createDashboardContext();
      render(<DashboardContextProvider context={context}><Bare {...(state && { maps: state })} walk={{ field: 'from', emit: () => {} }} onEmit={() => {}} /></DashboardContextProvider>);
      const { charts } = context.read() as unknown as { readonly charts: readonly { readonly actions: readonly string[] }[] };
      cleanup();
      return charts[0]!.actions;
    });
    expect(seen).toEqual([['hover', 'select', 'walk'], ['hover', 'select']]);
    maps.dispose();
  });

  it('leads a line around a mark that stands in its way', async () => {
    const row = autoLayout({ name: 'row', place: ({ nodes }) => nodes.map((_, at) => ({ x: at * 300, y: 0 })) });
    const shop = await drawShop({ def: shopDef({ asks: { rows: [{ ask: 'long', from: 'till', to: 'van' }], key: 'ask' } as never }), renderer: { layout: row } });
    expect(shop.marks()).toEqual(['front', 'back', 'van']);
    const across = shop.placeOf('back').clientY;
    const heights = shop.el.querySelector('[data-edge] path')!.getAttribute('d')!.match(/-?[\d.]+/g)!.map(Number).filter((_, at) => at % 2 === 1);
    expect(Math.max(...heights.map((y) => Math.abs(y - across)))).toBeGreaterThan(20);
  });

  it('reaches the assistant without a name when values are hidden, and a box from values is no hovered key', async () => {
    const { session, view } = openShop();
    await view.refresh();
    await session.dispatch({ verb: 'select', viewId: VIEWS.nodes, field: 'dept', value: 'bakery', cause: { requestedBy: 'user', computedBy: 'user', intent: 'test' } });
    await view.refresh();
    const maps = networkMaps(session, view, { views: VIEWS });
    await settled(maps as never);
    for (const includeValues of [true, false]) {
      const context = createDashboardContext({ includeValues, hoverKeys: false });
      render(<DashboardContextProvider context={context}><Bare maps={maps.getState()} /></DashboardContextProvider>);
      const seen = JSON.stringify(context.read());
      expect(seen.includes('back / bakery')).toBe(includeValues);
      expect(seen).toContain('edgeRows');
      cleanup();
    }
    maps.dispose();
  });
});

const NODES: readonly NetworkNode[] = PLACES.map((row) => ({ id: String(row['place']), x: NaN, y: NaN, row }));
const EDGES: readonly NetworkEdge[] = ASKS.map((row) => ({ source: String(row['from']), target: String(row['to']), sx: NaN, sy: NaN, tx: NaN, ty: NaN, row }));
/** The chart by itself, as a page without a renderer writes it. */
const Bare = (props: Partial<ComponentProps<typeof VizNetwork>>) => <VizNetwork viewId="map" keyField="place" nodes={NODES} edges={EDGES} directed node={boxNode()} layout={autoLayout(layered)} {...props} />;

describe('when there is no map to draw', () => {
  it('the drawing is empty while rows load, and its element, the focus and the path stay', async () => {
    const shop = await drawShop();
    const svg = shop.svg();
    await shop.settle(() => svg.focus());
    await shop.press('back');
    // a pick on a column nobody read yet asks for more rows
    let seen: unknown;
    const stop = shop.maps.subscribe(() => {
      if (shop.maps.getState().status === 'loading') seen = true;
    });
    const reads: (() => void)[] = [];
    const read = shop.session.viewQuery.bind(shop.session);
    vi.spyOn(shop.session, 'viewQuery').mockImplementation(async (query) => { if (query?.viewId === null) await new Promise<void>((go) => { reads.push(go); }); return read(query); });
    await act(async () => {
      await shop.session.dispatch({ verb: 'select', viewId: VIEWS.nodes, field: 'size', value: 2, cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'test' } });
      await shop.view.refresh();
      await vi.waitFor(() => expect(reads.length).toBeGreaterThan(0));
    });
    expect([seen, shop.marks(), refusal(shop.el), shop.path(), shop.svg() === svg, document.activeElement === svg]).toEqual([true, [], 'The map is loading.', ['All', 'back'], true, true]);
    await shop.settle(() => { for (const go of reads) go(); });
    expect([shop.marks(), refusal(shop.el), shop.svg() === svg, document.activeElement === svg]).toEqual([['front', 'back', 'van'], undefined, true, true]);
    stop();
  });

  it('it says why, never one flat map: a table without levels, a layout with no places, too much on one map', async () => {
    const plain = await drawShop({ def: shopDef({ places: { rows: PLACES, key: 'place' } }) });
    expect([refusal(plain.el), plain.marks(), plain.path()]).toEqual(['this network cannot be drawn: table "places" declares no levels, so nothing says which box a row is in; add levels to the table, or draw it with networkOf', [], []]);
    // a path stays, because the way out of a map that cannot be drawn is up
    let tired = false;
    const inside = await drawShop({ renderer: { layout: autoLayout({ name: 'picky', place: ({ nodes }) => { if (tired) throw new Error('not today'); return nodes.map((_, at) => ({ x: at * 300, y: 0 })); } }) } });
    await inside.press('back');
    tired = true;
    await inside.press('bakery');
    expect([refusal(inside.el), inside.path(), inside.marks()]).toEqual([expect.stringContaining('not today'), ['All', 'back', 'bakery'], []]);
    tired = false;
    await inside.pressStep('back');
    expect(inside.marks()).toEqual(['bakery', 'store', 'front', 'van']);
    const many = await drawShop({ def: shopDef({ places: { rows: Array.from({ length: 1001 }, (_, at) => ({ place: `p${at}`, area: 'front', dept: null })), key: 'place', levels: ['area', 'dept'] }, asks: { rows: [], key: 'ask' } } as never) });
    expect(many.marks()).toEqual(['front']); // all rows are more than one drawing holds, and this map is not
    await many.press('front');
    expect([refusal(many.el), many.path()]).toEqual(['this network cannot be drawn: this map has 1,001 nodes and boxes, past the 1,000 one drawing shows; go up and open another box, or give the table one more level', ['All', 'front']]);
    const busy = await drawShop({ def: shopDef({ asks: { rows: Array.from({ length: 4001 }, (_, at) => ({ ask: `a${at}`, from: 'oven', to: 'mixer' })), key: 'ask' } } as never) });
    await busy.pick('dept', 'bakery');
    expect(refusal(busy.el)).toBe('this network cannot be drawn: this map has 4,001 lines, past the 4,000 one drawing shows; go up and open another box, or give the table one more level');
  });

  it('or nobody handed over what draws one, and the words say what to write', async () => {
    const { session, view } = openShop();
    await view.refresh();
    const bare = networkInside(session, view, REQUEST), maps = networkMaps(session, view, { views: VIEWS });
    const why = async (props: object) => { const { container } = render(<Bare maps={maps.getState()} {...props} />); const words = refusal(container); cleanup(); return words; };
    // @ts-expect-error the state of `networkInside` brings nothing to draw with
    void (<Bare maps={bare.getState()} />);
    expect(await why({ maps: bare.getState() })).toBe('this network cannot be drawn: its maps are the state of networkMaps(session, view, { views })');
    expect(await why({ layout: undefined })).toBe('this network cannot be drawn: a map of boxes has no positions of its own; add layout: autoLayout(layered)');
    expect(await why({ layout: layered })).toBe('this network cannot be drawn: write its layout as autoLayout(layered)');
    bare.dispose();
    maps.dispose();
  });
});

describe('a host that brings less', () => {
  it('marks without a row are known by their id and their two ends, and lines with the same ends stay two', async () => {
    const twice = [...ASKS, { ask: 'again', from: 'mixer', to: 'oven' }];
    const { session, view, pick } = openShop(shopDef({ asks: { rows: twice, key: 'ask' } } as never));
    await view.refresh();
    const maps = networkMaps(session, view, { views: VIEWS });
    await pick('dept', 'bakery');
    await settled(maps as never);
    const named = PLACES.map(({ place: id }): NetworkNode => ({ id: String(id), x: NaN, y: NaN, label: `the ${String(id)}` }));
    const ends = twice.map(({ from, to }, at): NetworkEdge => ({ source: String(from), target: String(to), sx: NaN, sy: NaN, tx: NaN, ty: NaN, label: `ask ${at}` }));
    const { container } = render(<Bare maps={maps.getState()} nodes={named} edges={ends} showEdgeLabels />);
    expect(container.querySelector('[data-node="oven"]')!.textContent).toContain('the oven');
    expect([...container.querySelectorAll('.vzf-net-edge-label')].map((caption) => caption.textContent)).toEqual(['ask 3', 'ask 5']);
    maps.dispose();
  });

  it('an edge that is left out is the one that fades, also beside one with the same ends and no key', async () => {
    const twice = [...ASKS.filter(({ ask }) => ask === 'ask3'), { ask: null, from: 'mixer', to: 'oven' }];
    for (const [left, dim] of [['ask3', [true, false]], [null, [false, true]]] as const) {
      const shop = await drawShop({ def: shopDef({ asks: { rows: twice, key: 'ask' } as never }), rows: (table, all) => (table === 'asks' ? all.filter(({ ask }) => ask !== left) : all) });
      await shop.pick('dept', 'bakery');
      const lines = [...shop.el.querySelectorAll('[data-edge]')];
      expect([left, lines.map((line) => line.querySelector('.vzf-dim') !== null)]).toEqual([left, dim]);
      cleanup();
    }
  });

  it('rows without the key are found by what their marks say: nothing fades that is there, and what was left out does', async () => {
    const cut = <Mark extends { readonly row?: object }>(marks: readonly Mark[], ...columns: readonly string[]) => marks.map((mark) => ({ ...mark, row: Object.fromEntries(Object.entries(mark.row!).filter(([column]) => !columns.includes(column))) }) as Mark);
    const { session, view, pick } = openShop();
    await view.refresh();
    const maps = networkMaps(session, view, { views: VIEWS });
    await pick('dept', 'bakery');
    await settled(maps as never);
    const faded = (nodes: readonly NetworkNode[], edges: readonly NetworkEdge[]) => {
      const { container } = render(<Bare maps={maps.getState()} nodes={nodes} edges={edges} />);
      const [marks, lines] = ['[data-node]', '[data-edge]'].map((each) => [...container.querySelectorAll(each)].map((mark) => mark.querySelector('.vzf-dim') !== null));
      cleanup();
      return [marks, lines];
    };
    const none = [[false, false, false, false], [false, false, false]];
    expect(faded(NODES, EDGES)).toEqual(none);
    expect(faded(NODES, cut(EDGES, 'ask'))).toEqual(none);
    expect(faded(NODES, cut(EDGES, 'ask', 'from', 'to'))).toEqual(none);
    expect(faded(cut(NODES, 'place'), EDGES)).toEqual(none);
    // the mixer and its one line, which is drawn last
    expect(faded(NODES, cut(EDGES.filter(({ source }) => source !== 'mixer'), 'ask'))).toEqual([none[0], [false, false, true]]);
    expect(faded(cut(NODES.filter(({ id }) => id !== 'mixer'), 'place'), EDGES)).toEqual([[false, true, false, false], [false, false, true]]);
    maps.dispose();
  });

  it('and so does the renderer, with a press for the edges and without one', async () => {
    for (const edgeKeyField of ['ask', undefined]) {
      const shop = await drawShop({ renderer: { edgeKeyField }, rows: (table, all) => (table === 'asks' ? all.map(({ from, to }): Row => ({ from, to })) : all) });
      expect([shop.lines(), shop.el.querySelectorAll('.vzf-dim').length]).toEqual([2, 0]);
      cleanup();
    }
  });

  it('tells the style file the whole height it is given, with a legend and without one', async () => {
    for (const renderer of [{}, { kinds: {} }]) {
      const shop = await drawShop({ size: { width: 560, height: 420 }, renderer, ...('kinds' in renderer && { edgeChannels: { kind: 'ask' } }) });
      const { style } = shop.el.querySelector<HTMLElement>('.vzf-net-maps')!;
      expect([shop.el.querySelectorAll('.vzf-net-kinds').length, style.cssText]).toEqual(['kinds' in renderer ? 1 : 0, '--vzf-net-height: 420px;']);
      cleanup();
    }
  });

  it('a node the layout has no place for is not drawn, and the chart says so', async () => {
    const shop = await drawShop({ renderer: { layout: autoLayout({ name: 'short', place: ({ nodes }) => nodes.map((_, at) => (at === 1 ? null : { x: at * 300, y: 0 })) }) } });
    expect(shop.marks()).toEqual(['front', 'van']);
    expect(shop.el.querySelector('.vzf-net-notes')!.textContent).toContain('1 node');
  });
});

describe('what the assistant hears', () => {
  it('names the box under the pointer when a row describes it, and no act where nothing is recorded', async () => {
    const described: readonly Row[] = [...boxed.places.rows, { place: 'back', area: 'back', dept: null, size: 4, name: null, state: null }];
    const { session, view } = openShop(shopDef({ places: { ...boxed.places, rows: described } }));
    await view.refresh();
    const maps = networkMaps(session, view, { views: VIEWS });
    await settled(maps as never);
    const context = createDashboardContext({ includeValues: true, hoverKeys: true });
    const rows = described.map((row): NetworkNode => ({ id: String(row['place']), x: NaN, y: NaN, row }));
    const { container, rerender } = render(<DashboardContextProvider context={context}><Bare maps={maps.getState()} nodes={rows} /></DashboardContextProvider>);
    const read = () => context.read().charts[0]!;
    expect([read().actions, read().hoveredKeys]).toEqual([['hover'], undefined]);
    const at = (id: string) => {
      const [clientX, clientY] = /\((.*),(.*)\)/.exec(container.querySelector(`[data-node="${id}"]`)!.getAttribute('transform')!)!.slice(1).map(Number);
      fireEvent.pointerMove(container.querySelector('svg.vzf-net-picture')!, { clientX, clientY, pointerId: 1, isPrimary: true });
    };
    at('back');
    expect(read().hoveredKeys).toEqual(['back']);
    at('front');
    expect(read().hoveredKeys).toBeUndefined();
    rerender(<DashboardContextProvider context={context}><Bare maps={{ ...maps.getState(), status: 'loading' } as never} nodes={rows} /></DashboardContextProvider>);
    expect(read()).toMatchObject({ unavailable: 'The map is loading.' });
    maps.dispose();
  });
});

describe('a chart that records nothing', () => {
  it('promises nothing, and says so when a box or a step of the path is pressed', async () => {
    const { session, view } = openShop();
    await view.refresh();
    const maps = networkMaps(session, view, { views: VIEWS });
    await settled(maps as never);
    const { container } = render(<Bare maps={maps.getState()} />);
    const svg = container.querySelector<SVGSVGElement>('svg.vzf-net-picture')!;
    act(() => svg.focus());
    const said = () => document.querySelector('.vzf-live-region')!.textContent;
    expect(said()).toMatch(/between the boxes and nodes\. front, 2 inside\. 0 lines in, 1 out\.$/);
    expect(container.innerHTML).not.toMatch(/press|click/);
    const over = (clientX: number, clientY: number) => { fireEvent.pointerMove(svg, { clientX, clientY, pointerId: 1, isPrimary: true }); return container.querySelector('g > title')!.textContent; };
    const [x, y] = /\((.*),(.*)\)/.exec(container.querySelector('[data-node="van"]')!.getAttribute('transform')!)!.slice(1).map(Number) as [number, number];
    expect(over(x, y)).toBe('van. 0 lines in, 1 out.');
    const line = container.querySelector('[data-edge] path')!.getAttribute('d')!.match(/-?[\d.]+/g)!.map(Number), [toX, toY] = line.slice(-2) as [number, number];
    expect(over((line[0]! + toX) / 2, (line[1]! + toY) / 2)).toBe('front to back, stands for 2 lines.');
    await act(async () => { svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await new Promise((done) => { setTimeout(done, 0); }); });
    expect(said()).toBe('This chart records nothing, so it stays as it is.');
    maps.dispose();
  });
});

describe('the edge cases of the design', () => {
  const place = (key: unknown, area: unknown, dept: unknown = null) => ({ place: key, area, dept });
  const lines = (...pairs: readonly (readonly [unknown, unknown])[]) => ({ rows: pairs.map(([from, to], at) => ({ ask: `ask${at}`, from, to })), key: 'ask' });
  const notes = (el: Element) => [...el.querySelectorAll('.vzf-group-note')].map((note) => note.textContent).join(' ');

  it('the last row inside an open box goes: an empty map with its path where the box has a row, and else the first map, with words', async () => {
    for (const boxRows of [true, false]) {
      const rows = [place('bakery', 'bakery'), place('oven', 'bakery'), place('door', null)].filter(({ place: key }) => boxRows || key !== 'bakery');
      const { shop, land } = await fromOutside(rows, lines(['door', 'oven']), boxRows);
      await shop.settle(() => shop.svg().focus());
      await shop.pick('area', 'bakery');
      expect(shop.marks()).toEqual(['oven', 'door']);
      await land(rows.filter(({ place: key }) => key !== 'oven'));
      expect([shop.path(), shop.marks()]).toEqual(boxRows ? [['All', 'bakery'], []] : [['All', 'Let go'], ['door']]);
      expect(shop.said()).toContain(boxRows ? 'Nothing inside bakery' : 'bakery is not in the table now.');
    }
  });

  it('a line from a box to something in it is on no map, and one from a node to itself is a loop on its own map alone', async () => {
    const places = { rows: [place('bakery', 'bakery'), place('oven', 'bakery'), place('door', null)], key: 'place', levels: ['area', 'dept'], boxRows: true };
    const shop = await drawShop({ def: shopDef({ places, asks: lines(['bakery', 'oven'], ['oven', 'oven']) } as never) });
    expect([shop.lines(), notes(shop.el)]).toEqual([0, 'Not on this map: 2 edges inside a box here.']);
    await shop.press('bakery');
    expect([shop.lines(), notes(shop.el)]).toEqual([1, 'Not on this map: 1 edge to a box around this map.']);
    expect(shop.map().edges[0]).toMatchObject({ source: 0, target: 0 });
  });

  it('a level value of another type is another box', async () => {
    const places = { rows: [place('oven', 1), place('door', '1')], key: 'place', levels: ['area', 'dept'] };
    const shop = await drawShop({ def: shopDef({ places, asks: lines(['door', 'oven']) } as never) });
    expect(shop.marks()).toEqual(['1', '1·']);
    await shop.press('1·');
    expect(shop.marks()).toEqual(['door', '1']);
    await shop.pick('area', 1);
    expect(shop.marks()).toEqual(['oven', '1']);
  });

  it('a press while the map is changing is judged by the map that was drawn when it began, and a second Enter takes nothing from the first', async () => {
    const shop = await drawShop();
    await shop.settle(() => shop.svg().focus());
    for (const key of ['ArrowRight', 'ArrowRight']) await shop.key(key);
    expect(shop.ringed()).toBe('back');
    await shop.settle(() => { for (const _ of [1, 2]) fireEvent.keyDown(shop.svg(), { key: 'Enter' }); });
    expect([shop.steps(), shop.path(), shop.ringed()]).toEqual([1, ['All', 'back'], 'bakery']);
  });
});

describe('the frame of a map', () => {
  /** A page of 200 by 150 px for the frame, or of another width. jsdom lays nothing out, so this does it as a browser does, one to one. */
  function page(across = 200) {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(across);
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(150);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element): DOMRect {
      const frame = this.closest('.vzf-net-scroll');
      if (!frame) return new DOMRect(0, 0, 0, 0);
      if (frame === this) return new DOMRect(0, 0, across, 150);
      const [, , width, height] = frame.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number);
      return new DOMRect(-frame.scrollLeft, -frame.scrollTop, width, height);
    });
  }
  /** Where the middle of a mark is on that page. */
  const onPage = (shop: Awaited<ReturnType<typeof drawShop>>, id: string) => {
    const frame = shop.el.querySelector('.vzf-net-scroll')!, [x, y] = shop.svg().getAttribute('viewBox')!.split(' ').map(Number) as [number, number];
    const { clientX, clientY } = shop.placeOf(id);
    return { clientX: clientX - x - frame.scrollLeft, clientY: clientY - y - frame.scrollTop };
  };
  const inside = ({ clientX: x, clientY: y }: { readonly clientX: number; readonly clientY: number }) => x > 0 && x < 200 && y > 0 && y < 150;
  const many = Array.from({ length: 60 }, (_, at) => ({ place: `shelf${at}`, area: at % 2 ? 'back' : 'front', dept: null, size: 1 }));
  const wide = shopDef({ places: { rows: many, key: 'place', levels: ['area', 'dept'] } as never, asks: { rows: many.slice(2).map(({ place }, at) => ({ ask: `ask${at}`, from: `shelf${at}`, to: place })), key: 'ask' } as never });

  it('opens each map where the keyboard begins, keeps its place while rows load, and has the keyboard in view after a step', async () => {
    page();
    const shop = await drawShop({ def: wide });
    const frame = shop.el.querySelector('.vzf-net-scroll')!, svg = shop.svg();
    await shop.pressAt(onPage(shop, 'back'));
    const begin = [frame.scrollLeft, frame.scrollTop];
    Object.assign(frame, { scrollLeft: 1234, scrollTop: 321 });
    const size = svg.getAttribute('viewBox');
    // the rows are read again: the map is empty for a moment, and as large as it was
    const again = async () => {
      const { getState } = shop.maps, now = getState();
      const answers = vi.spyOn(shop.maps, 'getState').mockReturnValue({ ...now, status: 'loading' } as never);
      await act(async () => shop.paint());
      expect([shop.marks(), svg.getAttribute('viewBox')]).toEqual([[], size]);
      answers.mockReturnValue(now);
      await act(async () => shop.paint());
      answers.mockImplementation(getState);
      return [shop.marks().length, frame.scrollLeft, frame.scrollTop];
    };
    expect(await again()).toEqual([30, 1234, 321]);
    // another map opens in its own place, in the same element, and going back does too
    await shop.pressStep('All');
    expect([inside(onPage(shop, 'front')), shop.svg()]).toEqual([true, svg]);
    Object.assign(frame, { scrollLeft: 0, scrollTop: 0 });
    await shop.pressAt(onPage(shop, 'back'));
    expect([frame.scrollLeft, frame.scrollTop]).toEqual(begin);
    // by keys: down the map, up, and in again
    await shop.settle(() => svg.focus());
    await shop.key('End');
    expect([frame.scrollLeft, frame.scrollTop]).not.toEqual(begin);
    expect(inside(onPage(shop, shop.ringed()!))).toBe(true);
    await shop.key('ArrowUp', { altKey: true });
    expect([shop.ringed(), inside(onPage(shop, 'back'))]).toEqual(['back', true]);
    await shop.key('Enter');
    expect(inside(onPage(shop, shop.ringed()!))).toBe(true);
    // also when they scrolled away from the mark the keyboard is on
    const on = shop.ringed();
    Object.assign(frame, { scrollLeft: 1000, scrollTop: 0 });
    expect([inside(onPage(shop, on!)), await again(), shop.ringed()]).toEqual([false, [30, 1000, 0], on]);
  });

  it('opens on the left side of a box that is wider than the frame, with the keyboard and without it', async () => {
    page(120); // a box is 168 wide
    const shop = await drawShop({ def: wide });
    const left = (id: string) => onPage(shop, id).clientX - 84;
    expect(left('front')).toBe(AROUND);
    await shop.pick('area', 'back');
    expect([shop.ringed(), left('shelf1')]).toEqual([undefined, AROUND]);
    await shop.settle(() => shop.svg().focus());
    await shop.key('ArrowUp', { altKey: true });
    expect([shop.ringed(), left('back')]).toEqual(['back', AROUND]);
    await shop.key('Enter');
    expect([shop.ringed(), left('shelf1')]).toEqual(['shelf1', AROUND]);
  });

  it('knows a box from a node that holds the same key when rows come', async () => {
    page();
    const rows = [{ place: 'back', area: null, dept: null }, ...many];
    const { shop, land } = await fromOutside(rows, { rows: [], key: 'ask' });
    await shop.settle(() => shop.svg().focus());
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown']) if (shop.ringed() !== 'back·') await shop.key(key);
    expect(shop.ringed()).toBe('back·');
    const frame = shop.el.querySelector('.vzf-net-scroll')!;
    Object.assign(frame, { scrollLeft: 900, scrollTop: 700 });
    await land([...rows]);
    expect([shop.ringed(), frame.scrollLeft, frame.scrollTop]).toEqual(['back·', 900, 700]);
  });
});
