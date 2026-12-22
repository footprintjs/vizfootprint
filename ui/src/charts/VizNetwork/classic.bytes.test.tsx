// @vitest-environment jsdom
/**
 * A NETWORK THAT USES NO NEW PART RENDERS BYTE FOR BYTE AS IN 11.2.0.
 *
 * The networks and prop mixes below were run against 11.2.0 (tag `v11.2.0`, its built files), and each SHA-256 is of
 * what came out there: the markup after every gesture, what each gesture emitted, and what the assistant reads. To see
 * the bytes behind a hash, print what is hashed. A date key without a caption is drawn as its local text, which another
 * time zone writes another way, so that text is spelled as its moment before it is hashed.
 */
import { createHash } from 'node:crypto';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createDashboardContext, DashboardContextProvider, networkRenderer, RENDERER_PROTOCOL_VERSION, selectionForView, VizNetwork,
  type NetworkEdge, type NetworkNode, type RenderLayer, type SelectionView, type VizNetworkProps,
} from 'vizfootprint/ui';

const CHART_SHA256: readonly string[] = [
  'ec790fc32b87036b3b63c2cd9f24f43af919a125c586d1679cc1f2969fce60fc',
  '86e018bd9ddba01c6fddad332a7976c6be0739c0a5e127db28b161115a4aaf4c',
  'ae301d1d222d5fd8b260a6ac57259300eb138385da26eef690615e96b4d57392',
  '3425add7e7c93f459b38fe9d17597c60cbbaa1404f84eaa95fee86d3bdebaad6',
  '0174b498a5cb534d588aeb47f5e46256c88d51a8997b974df37f3ef5f0eee7b1',
  '0352d6718d87f409621bd4342389ec8a11e362b48beea11160f173914da54014',
];
const RENDERER_SHA256: readonly string[] = [
  'a8be2e3294ba66c2c848f18dfa9caf3e34183a09acfd282d07773f4fe74f73b7',
  'ea3589ad5e7d6a1fe1b94c86cbc8cf084eb82c0bfcf928b4b9f39f8e1a89a024',
  'da5ce134b1cfa4d0d5be04242a01228103c90078ee103859ec66b00b8f9fb8d2',
  'c5cdd50977c550d2600db67b1b5a509d8cad0d5bc1974b4c7c87afb32e70bde9',
  '8168168e058da5839e8b714e7339f96c4eef714b557cac9f509e310a74264246',
  '0c9c0e9c96f890ab2b8a56f3d507967320da783caa3c031e5e295a0ee5cfec3d',
];
const [CASES, GROUP] = [240, 40];

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(cleanup);

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');
/** JSON in which a missing value, a date and `"1"` beside `1` stay different. */
const spelled = (value: unknown): string => JSON.stringify(value, function (this: Record<string, unknown>, key, v: unknown) {
  const held = this[key];
  if (held instanceof Date) return `date:${Number.isNaN(held.getTime()) ? 'invalid' : held.toISOString()}`;
  if (held instanceof Map) return [...held];
  return v === undefined ? 'undefined' : typeof v === 'number' && !Number.isFinite(v) ? String(v) : v;
});

function chance(seed: number) {
  let state = seed;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (n: number): number => Math.floor(next() * n);
  return { upTo, pick: <T,>(list: readonly T[]): T => list[upTo(list.length)]!, maybe: (share = 0.5): boolean => next() < share };
}
type Chance = ReturnType<typeof chance>;

const KEYS: Readonly<Record<string, readonly unknown[]>> = {
  text: ['flour', 'water', 'dough', 'bread', '', '7', 'a "quoted" <name>'],
  number: [1, 2, 3, 0, 40, 5.5, -6],
  date: ['2026-03-01', '2026-03-02', '2026-03-03', '2026-04-01', '2026-05-01', '2026-06-01', '2026-07-01'].map((day) => new Date(day)),
  mixed: ['1', 1, true, false, null, undefined, new Date(NaN)],
};
/** The local text of every date key, in the time zone of this run, as its moment. */
const zoneless = (text: string): string => KEYS['date']!.reduce<string>((said, date) => said.replaceAll(String(date), `local text of ${(date as Date).toISOString()}`), text);
const GROUPS = ['raw', 'baked', '', undefined];
const place = (c: Chance): number => (c.maybe(0.05) ? NaN : c.upTo(12) - 4);

/** Two tables, the edge rows with a key of their own and the ends' places, some of them off the frame or missing. */
function tables(c: Chance) {
  const keys = KEYS[c.pick(['text', 'text', 'number', 'date', 'mixed'])]!.slice(0, c.upTo(8));
  const items = keys.map((item) => ({ item, x: place(c), y: place(c), group: c.pick(GROUPS), stock: c.upTo(9) }));
  const ends = [...items, { item: 'elsewhere', x: 14, y: -9 }];
  const steps = Array.from({ length: c.upTo(items.length * 2 + 1) }, (_, step) => {
    const from = c.pick(ends), to = c.maybe(0.15) ? from : c.pick(ends);
    return { step, uses: from.item, makes: to.item, uses_x: from.x, uses_y: from.y, makes_x: to.x, makes_y: c.maybe(0.04) ? undefined : to.y, minutes: c.upTo(60) };
  });
  return { items, steps };
}
type Tables = ReturnType<typeof tables>;

/** Up to three selections that reach the chart: another view's, the nodes' own, and one on the edges. */
function selections(c: Chance, { items, steps }: Tables): SelectionView[] {
  const key = () => (items.length ? c.pick(items).item : 'flour') ?? 'flour';
  const rows: SelectionView[] = [];
  if (c.maybe(0.4)) rows.push({ viewId: 'shelf', field: 'group', kind: 'point', value: c.pick(['raw', 'baked']) });
  if (c.maybe(0.3)) rows.push({ viewId: 'clock', field: 'minutes', kind: 'interval', value: [10, 40] } as SelectionView);
  if (c.maybe(0.5)) rows.push(c.maybe() ? { viewId: 'recipe~items', field: 'item', kind: 'point', value: key() }
    : { viewId: 'recipe~items', field: 'item', kind: 'match', value: { values: [key(), key()], ...(c.maybe() ? { exclude: true } : {}) } } as SelectionView);
  if (c.maybe(0.5)) {
    const seed = key(), derivation = c.pick(['ego', 'component', 'path', 'upstream', 'other']);
    rows.push(c.maybe(0.3) && steps.length ? { viewId: 'recipe~steps', field: 'step', kind: 'point', value: c.pick(steps).step }
      : { viewId: 'recipe~steps', field: 'uses and makes', fields: ['uses', 'makes'], kind: 'neighbourhood', value: { seed: c.maybe(0.1) ? null : seed, derivation, hops: c.pick([1, 2]), ids: [seed, key()], ...(derivation === 'path' ? { to: key() } : {}) } } as unknown as SelectionView);
  }
  return rows;
}

const PRESSES = [{}, {}, { shiftKey: true }, { altKey: true }, { altKey: true }, { metaKey: true }, { ctrlKey: true }];
/** One gesture on one node: over it, onto it with the keyboard, or a press with any of the modifiers. */
function gesture(c: Chance, box: HTMLElement): string {
  const nodes = [...box.querySelectorAll('[data-node]')];
  if (nodes.length === 0) return 'nothing to press';
  const at = c.upTo(nodes.length), node = nodes[at]!, mod = c.pick(PRESSES);
  const kind = c.pick(['mouseOver', 'mouseOut', 'focus', 'blur', 'click', 'click', 'click', 'keyDown'] as const);
  fireEvent[kind](node, kind === 'keyDown' ? { key: c.pick(['Enter', ' ', 'a', 'ArrowRight']), ...mod } : mod);
  return `${kind} ${at} ${JSON.stringify(mod)}`;
}

/** What one mounted case gives, from its first render through six gestures. */
function follow(c: Chance, box: HTMLElement, emitted: readonly unknown[]): string[] {
  const said = [box.innerHTML];
  for (let i = 0; i < 6; i++) said.push(gesture(c, box), box.innerHTML);
  return [...said, spelled(emitted)];
}

function chartCase(seed: number): string {
  const c = chance(seed), t = tables(c), rows = selections(c, t), emitted: unknown[] = [];
  const nodes = t.items.map((row): NetworkNode => ({
    id: row.item instanceof Date && !Number.isNaN(row.item.getTime()) ? row.item.toISOString().slice(0, 10) : String(row.item),
    ...(c.maybe(0.8) ? { cell: row.item } : {}), x: row.x, y: row.y,
    ...(c.maybe(0.3) ? { label: c.pick(['Flour', ' ', 'A long name for one thing']) } : {}), ...(row.group === undefined ? {} : { category: row.group }), ...(c.maybe(0.8) ? { row } : {}),
  }));
  const idOf = (key: unknown): string => (key instanceof Date && !Number.isNaN(key.getTime()) ? key.toISOString().slice(0, 10) : String(key));
  const edges = t.steps.map((row): NetworkEdge => ({
    source: idOf(row.uses), target: idOf(row.makes), sx: row.uses_x, sy: row.uses_y, tx: row.makes_x, ty: row.makes_y ?? NaN,
    ...(c.maybe(0.4) ? { label: c.pick(['mix', '', 'bake slowly']) } : {}), ...(c.maybe(0.8) ? { row } : {}),
  }));
  const question = c.pick<NonNullable<VizNetworkProps['walk']>['question']>([undefined, { derivation: 'ego' }, { derivation: 'ego', hops: 2 }, { derivation: 'path' }, { derivation: 'component' }, { derivation: 'upstream' }, { derivation: 'downstream' }]);
  const props: VizNetworkProps = {
    nodes, edges, keyField: 'item',
    ...(c.maybe(0.8) ? { viewId: 'recipe~items' } : {}), ...(c.maybe(0.2) ? { ariaLabel: 'What goes into what' } : {}), ...(c.maybe(0.2) ? { className: 'wide' } : {}),
    ...(c.maybe(0.8) ? { selection: selectionForView(rows, 'recipe~items') } : {}), ...(c.maybe(0.5) ? { edgeSelection: selectionForView(rows, 'recipe~steps') } : {}),
    ...(c.maybe(0.9) ? { onEmit: (e) => emitted.push(['nodes', e]) } : {}),
    ...(c.maybe(0.7) ? { walk: { field: 'uses', emit: (e) => emitted.push(['edges', e]), ...(question ? { question } : {}), ...(c.maybe(0.3) ? { keyOf: (n: NetworkNode) => `as ${n.id}` } : {}) } } : {}),
    ...(c.maybe(0.5) ? { width: c.pick([200, 640]), height: c.pick([90, 300]) } : {}),
    ...(c.maybe(0.4) ? { showNodeLabels: true } : {}), ...(c.maybe(0.4) ? { showEdgeLabels: c.maybe(0.8) } : {}),
    ...(c.maybe(0.3) ? { colorOfNode: (n) => (n.category === 'raw' ? 'teal' : undefined) } : {}), ...(c.maybe(0.3) ? { colorOfEdge: (e) => (e.source === e.target ? 'teal' : undefined) } : {}),
    ...(c.maybe(0.3) ? { edgeDashOf: (e) => (e.label ? '4 2' : undefined) } : {}), ...(c.maybe(0.4) ? { nodeRadius: c.pick([1, 9, 16, 40, NaN]) } : {}),
    ...(c.maybe(0.2) ? { domain: { x: [-10, 20], ...(c.maybe() ? { y: [0, 5] } : {}) } as NonNullable<VizNetworkProps['domain']> } : {}),
  };
  const context = createDashboardContext({ includeValues: c.maybe(0.8), hoverKeys: true });
  const { container, unmount } = render(<DashboardContextProvider context={context} cursor={0} dataVersion="spring"><VizNetwork {...props} /></DashboardContextProvider>);
  const said = [...follow(c, container, emitted), spelled(context.read())].join('\n');
  unmount();
  return said;
}

/** The two tables as the two layers of a frame. An edge layer may bind any mix of its channels, a `key` among them. */
function rendererCase(seed: number): string {
  const c = chance(seed), t = tables(c), rows = selections(c, t), emitted: unknown[] = [];
  const places = Object.entries({ sourceX: 'uses_x', sourceY: 'uses_y', targetX: 'makes_x', targetY: 'makes_y' }).filter(() => c.maybe(0.95));
  const own = c.maybe(0.8);
  const layers: RenderLayer[] = [
    { layerId: 'steps', table: 'steps', rows: t.steps, encodings: { ...Object.fromEntries(places), ...(c.maybe(0.9) ? { source: 'uses', target: 'makes' } : {}), ...(c.maybe(0.4) ? { key: 'step' } : {}) }, ...(own ? { selection: selectionForView(rows, 'recipe~steps') } : {}) },
    { layerId: 'items', table: 'items', rows: t.items, encodings: { x: 'x', y: 'y', ...(c.maybe(0.9) ? { key: 'item' } : {}), ...(c.maybe() ? { color: 'group' } : {}) }, ...(own ? { selection: selectionForView(rows, 'recipe~items') } : {}) },
  ];
  const kept = c.pick([layers, layers, layers, layers, [...layers].reverse(), layers.slice(1), layers.slice(0, 1), [...layers, layers[0]!], undefined]);
  const voice = (who: string) => ({ emit: (e: unknown) => emitted.push([who, e]), hover: () => {}, navigate: () => {}, reencodeRequest: () => {} });
  const box = document.body.appendChild(document.createElement('div'));
  const callbacks = voice('view') as never;
  const mounted = networkRenderer(c.maybe(0.3) ? { keyField: 'item' } : {}).mount(box, {
    protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'recipe', callbacks,
    ...(c.maybe(0.9) ? { layers: { steps: voice('steps'), items: voice('items') } as never } : {}),
  });
  const state = { rows: t.items, encodings: { key: 'item' }, selection: selectionForView(rows, 'recipe~items'), hover: null, theme: {}, size: c.pick([{ width: 420, height: 340 }, { width: 260, height: 500 }]), ...(kept ? { layers: kept } : {}) };
  act(() => mounted.update(state));
  const said = [spelled(mounted.hello.capabilities), box.innerHTML];
  const picker = box.querySelector('select');
  if (picker) { fireEvent.change(picker, { target: { value: String(c.upTo(picker.options.length)) } }); said.push(picker.innerHTML); }
  said.push(...follow(c, box, emitted));
  act(() => mounted.unmount());
  box.remove();
  return said.join('\n');
}

/** One hash for each group of cases, so a difference says where to look. */
const hashes = (from: number, run: (seed: number) => string): string[] =>
  Array.from({ length: CASES / GROUP }, (_, group) => sha256(zoneless(Array.from({ length: GROUP }, (_, i) => run(from + group * GROUP + i)).join('\n\n'))));

describe('a network that uses no new part', () => {
  it('draws, sends and describes what the chart of 11.2.0 did', () => {
    expect(hashes(1, chartCase)).toEqual(CHART_SHA256);
  });
  it('draws and sends what the renderer of 11.2.0 did', () => {
    expect(hashes(5001, rendererCase)).toEqual(RENDERER_SHA256);
  });
});
