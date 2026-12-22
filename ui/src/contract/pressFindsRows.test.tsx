// @vitest-environment jsdom
/**
 * A PRESS FINDS THE ROWS BEHIND ITS MARK, for every first-party chart that takes one and every kind of plain key.
 * Each chart is drawn over the same generated rows and pressed through a real session. The recorded act is then
 * read back the way a saved record is, and must keep exactly the pressed mark's rows. The mark must look selected,
 * and a second press must release it. A chart that sends a key's text instead of the key fails here on numbers.
 *
 * | not in this list        | why                                                                            |
 * |-------------------------|--------------------------------------------------------------------------------|
 * | `VizDense`              | it hands its host text ids and never a value; the host says what they name      |
 * | `compose`, infographics | they hand back the record key they were given; the host sends the act           |
 * | the histogram           | it selects a range of a number axis, never one key                              |
 * | the sheet               | it hands over the key cell itself (`sheet/grid/useGridKeys.ts`)                 |
 * | Studio's matrix         | pressed on a number and a boolean in `studio/src/conversation`                  |
 * | the Vega-Lite bridge    | Vega hands over the row's own cell, and the bridge sends it as it is            |
 */
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { act, fireEvent } from '@testing-library/react';
import { buildDashboard, layerAddress } from 'vizfootprint/def';
import { clauseFromWire, matchesClause } from 'vizfootprint/data';
import { createPointIndex } from 'vizfootprint/interaction';
import type { ChartEmission } from 'vizfootprint/selection';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { VizBar } from '../charts/VizBar.js';
import { VizLine } from '../charts/VizLine.js';
import type { GeoFeatureCollection } from '../charts/VizMap.js';
import { polyfillPointerEvent } from './pointerEvent.coverage.helpers.js';
import { selectionForView } from './selection.js';
import {
  barRenderer, boxPlotRenderer, heatmapRenderer, layeredRenderer, lineRenderer, mapRenderer, networkRenderer, reactRenderer, scatterRenderer, tableRenderer,
} from './renderers.js';
import { RENDERER_PROTOCOL_VERSION, type Renderer, type RendererCallbacks, type RenderLayer, type RenderState } from './types.js';

type Key = string | number | boolean | Date;
interface Row { readonly id: string; readonly key: Key; readonly x: number; readonly y: number }

polyfillPointerEvent();
const SIZE = { width: 480, height: 320 };
let mounts: { unmount(): void }[] = [];
afterEach(() => {
  act(() => mounts.forEach(mounted => mounted.unmount()));
  mounts = [];
  document.body.replaceChildren();
});

/** A seeded generator, so a failure names the same rows on every run. */
function numbersFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
const SEED = 20261221;

/** The kinds of key, each with its own maker. A set of keys holds one kind, as a column does. */
const KINDS: Readonly<Record<string, (next: () => number) => readonly Key[]>> = {
  text: next => ['oak', '7', `tree ${Math.floor(next() * 100)}`],
  numbers: next => [1 + Math.floor(next() * 50), 100 + Math.floor(next() * 900), 2026],
  zero: next => [0, 1 + Math.floor(next() * 9), 10 + Math.floor(next() * 9)],
  negative: next => [-1 - Math.floor(next() * 50), -100 - Math.floor(next() * 900), -5000],
  'very large': () => [1e21, 2.5e21, 4e300],
  fractional: next => [0.5 + Math.floor(next() * 9), Math.floor(next() * 9) + 0.125, 1e-7],
  booleans: () => [true, false],
  dates: next => [new Date(Date.UTC(2026, 2, 1)), new Date(Date.UTC(2026, 2, 2, 9, 30, 0, Math.floor(next() * 1000))), new Date(Date.UTC(1999, 11, 31, 23, 59, 59, 999))],
};
/** One key, whichever object holds a date. */
const same = (a: Key, b: Key) => a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;
/** The key as another row holds it: rows read from a file never share a `Date` object. */
const again = (key: Key): Key => key instanceof Date ? new Date(key) : key;

const box = (at: number) => [[at, 0], [at + 1, 0], [at + 1, 1], [at, 1], [at, 0]] as const;
const shapes = (keys: readonly Key[]): GeoFeatureCollection => ({
  type: 'FeatureCollection',
  features: keys.map((key, at) => ({ type: 'Feature', properties: { name: key }, geometry: { type: 'Polygon', coordinates: [box(at * 2)] } })),
});
const component = (draw: (state: RenderState, emit: (emission: ChartEmission) => void) => ReactElement): Renderer => reactRenderer({
  capabilities: { canBrush: false, canPointSelect: true, canHighlight: false, canReencode: false, canPanZoom: false, emissionKinds: ['point', 'match'] },
  render: (state, handshake) => draw(state, handshake.callbacks.emit),
});

interface Chart {
  readonly name: string;
  readonly kind: string;
  /** The channels the view binds, for the session and for the drawing alike. */
  readonly channels: Readonly<Record<string, string>>;
  readonly renderer: (keys: readonly Key[]) => Renderer;
  /** What the host hands the chart: the rows as they are, or one row for each key. */
  readonly rows?: (rows: readonly Row[], keys: readonly Key[]) => readonly object[];
  /** One row for each key: the key is the row's own id. */
  readonly unique?: true;
  /** Shift adds a second mark. */
  readonly sets?: true;
  /** The chart is one layer of a frame: its act lands under the layer's own address. */
  readonly layer?: string;
  /** The pick is drawn as a ring round the mark, and a second press keeps it: this chart clears by its own control. */
  readonly ringed?: true;
  /** The press lands on the plot where the mark is, not on the mark. */
  readonly tap?: true;
  /** The kinds of key it takes, when not every kind. */
  readonly kinds?: readonly string[];
  readonly marks: (el: HTMLElement) => readonly Element[];
  /** The name a mark is drawn under. */
  readonly nameOf: (mark: Element) => string | null;
}

const all = (selector: string) => (el: HTMLElement) => [...el.querySelectorAll(selector)];
const data = (name: string) => (mark: Element) => mark.getAttribute(name);
/** One row for each key, holding what the stock adapters read. */
const perKey = (rows: readonly Row[], keys: readonly Key[]) => keys.map(key => {
  const own = rows.filter(row => same(row.key, key));
  return { key: again(key), count: own.length, value: own.length, x0: 0, x1: 10, y: key, q1: 1, median: 2, q3: 3, whiskerLo: 0, whiskerHi: 4 };
});
const barName = (mark: Element) => /^select (.*) \(/.exec(mark.getAttribute('aria-label')!)?.[1] ?? null;
const legendEntries = (el: HTMLElement) => all('.vzf-key-hit')(el).map(hit => hit.parentElement!);
const bars = { kind: 'bar', channels: { x: 'key', y: 'y' }, marks: all('.vzf-barrect'), nameOf: barName, sets: true } as const;
const region = { kind: 'map', channels: { region: 'key' }, marks: all('[data-region]'), nameOf: data('data-region'), sets: true } as const;

const CHARTS: readonly Chart[] = [
  { ...bars, name: 'bar', renderer: () => barRenderer(), rows: perKey },
  { ...bars, name: 'bar from raw rows', renderer: () => component((state, onEmit) => <VizBar data={state.rows} x="key" y="y" aggregate="sum" selection={state.selection} onEmit={onEmit} {...SIZE} />) },
  { ...bars, name: 'bar layer on a frame', layer: 'own', renderer: () => layeredRenderer({ layers: { own: { kind: 'bar' } } }), rows: perKey },
  { name: 'line on a band', kind: 'line', channels: { x: 'key', y: 'y' }, tap: true, marks: all('.vzf-line-dot'), nameOf: mark => mark.querySelector('title')!.textContent,
    renderer: () => component((state, onEmit) => <VizLine dateField="key" valueField="y" selection={state.selection} onEmit={onEmit} {...SIZE}
      data={state.rows.map(row => ({ category: String(row['key']), cell: row['key'], value: row['count'] as number }))} />), rows: perKey },
  { name: 'box plot', kind: 'box', channels: { x: 'key', y: 'y' }, renderer: () => boxPlotRenderer({ categoryField: 'key' }), rows: perKey, marks: all('.vzf-box-hit'), nameOf: data('data-box') },
  { name: 'heatmap', kind: 'heatmap', channels: { x: 'x', y: 'key' }, renderer: () => heatmapRenderer(), rows: perKey, marks: all('[data-cell]'), nameOf: mark => mark.getAttribute('data-cell')!.slice(2) },
  { ...region, name: 'map', renderer: keys => mapRenderer({ geo: shapes(keys) }), rows: perKey },
  { name: 'table', kind: 'table', channels: { x: 'x' }, unique: true, sets: true, renderer: () => tableRenderer({ columns: ['key', 'x'], idField: 'key' }), marks: all('.vzf-table-row'), nameOf: mark => mark.querySelector('td')!.textContent },
  { name: 'network', kind: 'network', channels: { x: 'x', y: 'y', key: 'key' }, unique: true, sets: true, renderer: () => networkRenderer(), marks: all('[data-node]'), nameOf: data('data-node') },
  { name: 'scatter legend', kind: 'scatter', channels: { x: 'x', y: 'y', color: 'key' }, renderer: () => scatterRenderer({ selectGroups: true }), marks: legendEntries, nameOf: mark => mark.querySelector('.vzf-tick')!.textContent },
  // a line's key offers no press for a series whose value is a date (`charts/lineSelection/identity.ts`), so there is no act to check
  { name: 'line legend', kind: 'line', channels: { x: 'x', y: 'y', color: 'key' }, renderer: () => lineRenderer({ selectSeries: true }), kinds: Object.keys(KINDS).filter(kind => kind !== 'dates'), marks: legendEntries, nameOf: mark => mark.querySelector('.vzf-tick')!.textContent },
  // a pick by nearness takes text, and numbers that are exact as row ids; it says so for any other (`charts/nearby`)
  { name: 'scatter pick', kind: 'scatter', channels: { x: 'x', y: 'y' }, unique: true, ringed: true, tap: true, kinds: ['text', 'numbers', 'zero', 'negative', 'fractional'],
    renderer: () => scatterRenderer({ idField: 'key', nearby: { createIndex: createPointIndex, field: 'key', maxDistance: 20, k: 1 } }), marks: all('circle.vzf-dot'), nameOf: mark => mark.querySelector('title')!.textContent },
];

/** One chart on one page, wired to a real session the way a host wires it. */
async function open(chart: Chart, rows: readonly Row[], keys: readonly Key[]) {
  const bound = { channels: Object.keys(chart.channels), initial: chart.channels };
  const address = chart.layer === undefined ? 'chart' : layerAddress('chart', chart.layer);
  const session = buildDashboard({
    data: { trees: { rows: rows.map(row => ({ ...row })), key: chart.unique ? 'key' : 'id' } },
    defaultTable: 'trees',
    actors: { chart: { actor: 'user' } },
    encodings: [{ viewId: 'chart', chartKind: chart.kind, ...(chart.layer === undefined ? bound : { channels: ['x', 'y'], layers: [{ layerId: chart.layer, table: 'trees', chartKind: chart.kind, ...bound }] }) }],
    capabilities: [{ viewId: 'chart', canProbe: true, encodings: ['point', 'match', 'cell'] }],
  } as never).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  let answer: Promise<unknown> | undefined;
  const callbacks: RendererCallbacks = { emit: emission => void (answer = view.emit(address, emission)), hover() {}, navigate() {}, reencodeRequest() {} };
  const el = document.body.appendChild(document.createElement('div'));
  let mounted!: ReturnType<Renderer['mount']>;
  act(() => void (mounted = chart.renderer(keys).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'chart', callbacks, ...(chart.layer === undefined ? {} : { layers: { [chart.layer]: callbacks } }) })));
  mounts.push(mounted);
  const drawn = (chart.rows?.(rows, keys) ?? rows) as RenderState['rows'];
  const paint = (selections = view.getState().selections) => {
    const part = { rows: drawn, encodings: chart.channels, selection: selectionForView(selections, address) };
    act(() => mounted.update({ ...part, hover: null, theme: {}, size: SIZE, ...(chart.layer === undefined ? {} : { layers: [{ layerId: chart.layer, table: 'trees', ...part }] }) }));
  };
  paint();
  const mark = (key: Key) => {
    const named = chart.marks(el).filter(one => chart.nameOf(one)?.startsWith(String(key)));
    expect(named, `one mark for ${String(key)}`).toHaveLength(1);
    return named[0]!;
  };
  return {
    async press(key: Key, init?: MouseEventInit) {
      answer = undefined;
      const pressed = mark(key);
      await act(async () => {
        if (!chart.tap) return void fireEvent.click(pressed, init);
        const at = { clientX: Number(pressed.getAttribute('cx')), clientY: Number(pressed.getAttribute('cy')), pointerId: 1, button: 0 };
        fireEvent.pointerDown(pressed, at);
        fireEvent.pointerUp(pressed, at);
      });
      expect(await answer, `the act for ${JSON.stringify(key)}`).toMatchObject({ ok: true });
      await act(async () => view.refresh());
      paint();
      return session.log.records.at(-1)!;
    },
    /** Draw the selection as a saved record gives it back: a date is ISO text there. */
    reopen: () => paint(JSON.parse(JSON.stringify(view.getState().selections)) as ReturnType<typeof view.getState>['selections']),
    /** The keys whose marks look selected. A chart that holds a set says it in the outline and to a screen reader, and the two agree. */
    lit: () => {
      if (chart.ringed) return keys.filter(key => el.querySelector(`circle[r="6"][cx="${mark(key).getAttribute('cx')}"]:not([class])`) !== null);
      const spoken = keys.filter(key => (mark(key).getAttribute('aria-pressed') ?? mark(key).getAttribute('aria-selected')) === 'true');
      const outlined = keys.filter(key => /vzf-selected/.test(mark(key).getAttribute('class') ?? ''));
      if (chart.sets) expect(outlined, 'the outline says what is spoken').toEqual(spoken);
      return keys.filter(key => spoken.includes(key) || outlined.includes(key));
    },
  };
}

type Act = Awaited<ReturnType<Awaited<ReturnType<typeof open>>['press']>>;
/** The rows a recorded act keeps, read back from its own text as a saved record is. */
const kept = (act: Act, rows: readonly Row[]) => {
  const saved = JSON.parse(JSON.stringify(act)) as Act;
  const clause = clauseFromWire(saved.kind, saved.field, saved.value, saved.fields);
  return rows.filter(row => matchesClause(row as never, clause)).map(row => row.id);
};
const rowsOf = (rows: readonly Row[], ...keys: readonly Key[]) => rows.filter(row => keys.some(key => same(row.key, key))).map(row => row.id);

describe.each(CHARTS)('$name', chart => {
  it.each(chart.kinds ?? Object.keys(KINDS))('finds the rows of the mark pressed: %s', async kind => {
    const next = numbersFrom(SEED);
    const keys = KINDS[kind]!(next);
    const rows: Row[] = keys.flatMap((key, group) => Array.from({ length: chart.unique ? 1 : 1 + Math.floor(next() * 3) }, (_, at) => (
      { id: `${String(key)} row ${at}`, key: again(key), x: chart.unique ? group : at, y: 1 + Math.floor(next() * 20) })));
    const page = await open(chart, rows, keys);
    for (const key of keys) {
      expect(kept(await page.press(key), rows)).toEqual(rowsOf(rows, key));
      expect(page.lit()).toEqual([key]);
      page.reopen();
      expect(page.lit(), 'read back from a saved record').toEqual([key]);
    }
    if (chart.ringed) return;
    const last = keys.at(-1)!;
    expect((await page.press(last)).value ?? null).toBeNull();
    expect(page.lit()).toEqual([]);
    if (!chart.sets) return;
    const [first, second] = keys as [Key, Key];
    await page.press(first);
    expect(kept(await page.press(second, { shiftKey: true }), rows)).toEqual(rowsOf(rows, first, second));
    expect(page.lit()).toEqual([first, second]);
    expect(kept(await page.press(first, { shiftKey: true }), rows)).toEqual(rowsOf(rows, second));
  });
});

/** A chain of nodes: each key is tied to the next. `endpoint` is how the edges spell a key. */
async function openChain(keys: readonly Key[], endpoint = (key: Key) => key) {
  const nodes = keys.map((id, at) => ({ id, x: at, y: at % 2 }));
  const ties = nodes.slice(1).map((node, at) => ({ source: again(endpoint(nodes[at]!.id)), target: again(endpoint(node.id)), sx: at, sy: at % 2, tx: node.x, ty: node.y }));
  const layers: readonly RenderLayer[] = [
    { layerId: 'edges', table: 'edges', rows: ties, encodings: { source: 'source', target: 'target', sourceX: 'sx', sourceY: 'sy', targetX: 'tx', targetY: 'ty' } },
    { layerId: 'nodes', table: 'nodes', rows: nodes, encodings: { x: 'x', y: 'y', key: 'id' } },
  ];
  const session = buildDashboard({
    data: { nodes: { rows: nodes, key: 'id' }, edges: { rows: ties } },
    defaultTable: 'nodes',
    relations: ['source', 'target'].map(column => ({ from: { table: 'edges', column }, to: { table: 'nodes', column: 'id' } })),
    actors: { net: { actor: 'user' } },
    encodings: [{ viewId: 'net', chartKind: 'network', channels: ['x', 'y'], layers: [
      { layerId: 'edges', table: 'edges', chartKind: 'line', channels: ['x', 'y'], initial: {} },
      { layerId: 'nodes', table: 'nodes', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'x', y: 'y' } },
    ] }],
    capabilities: [{ viewId: 'net', canProbe: true, encodings: ['point', 'match', 'neighbourhood'] }],
  } as never).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  let answer: Promise<unknown> | undefined;
  const voice = (address: string): RendererCallbacks => ({ emit: emission => void (answer = view.emit(address, emission)), hover() {}, navigate() {}, reencodeRequest() {} });
  const el = document.body.appendChild(document.createElement('div'));
  let mounted!: ReturnType<Renderer['mount']>;
  act(() => void (mounted = networkRenderer().mount(el, {
    protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'net', callbacks: voice('net'), layers: { nodes: voice(layerAddress('net', 'nodes')), edges: voice(layerAddress('net', 'edges')) },
  })));
  mounts.push(mounted);
  const paint = (selections = view.getState().selections) => {
    act(() => mounted.update({
      rows: nodes, encodings: {}, selection: selectionForView(selections, 'net'), hover: null, theme: {}, size: SIZE,
      layers: layers.map(layer => ({ ...layer, selection: selectionForView(selections, layerAddress('net', layer.layerId)) })),
    }));
  };
  paint();
  const node = (key: Key) => el.querySelector(`[data-node="${String(key)}"]`)!;
  return {
    ties,
    async walkFrom(key: Key) {
      answer = undefined;
      await act(async () => { fireEvent.click(node(key), { altKey: true }); });
      expect(await answer, `the walk from ${JSON.stringify(key)}`).toMatchObject({ ok: true });
      await act(async () => view.refresh());
      paint();
      return session.log.records.at(-1)!;
    },
    /** Draw the walk as a saved record gives it back: a date is ISO text there. */
    reopen: () => paint(JSON.parse(JSON.stringify(view.getState().selections)) as ReturnType<typeof view.getState>['selections']),
    ask: (walk: string) => {
      const picker = el.querySelector('select')!;
      act(() => void fireEvent.change(picker, { target: { value: [...picker.options].find(option => option.text === walk)!.value } }));
    },
    bright: () => keys.filter(key => !node(key).classList.contains('vzf-dim')),
  };
}

/** A key as a walk records it, live as in a saved session: a date is its ISO text. */
const recorded = (key: Key): Key => (key instanceof Date ? key.toISOString() : key);

describe('a walk on the network', () => {
  it.each(Object.keys(KINDS))('finds the ties and lights the nodes it walked: %s', async kind => {
    const keys = KINDS[kind]!(numbersFrom(SEED));
    const page = await openChain(keys);
    const [first, second] = keys as [Key, Key];
    const last = keys.at(-1)!;
    const tiesKept = (act: Act) => page.ties.filter(tie => matchesClause(tie as never, clauseFromWire(act.kind, act.field, act.value, act.fields)));

    const near = await page.walkFrom(first);
    expect(near.value).toMatchObject({ seed: recorded(first), ids: [first, second].map(recorded) });
    expect(tiesKept(near)).toEqual(page.ties.slice(0, 1));
    expect(page.bright()).toEqual([first, second]);
    expect((await page.walkFrom(first)).value).toBeNull();
    expect(page.bright()).toEqual(keys);

    page.ask('path');
    await page.walkFrom(first);
    const path = await page.walkFrom(last);
    expect(path.value).toMatchObject({ derivation: 'path', seed: recorded(first), to: recorded(last) });
    expect(tiesKept(path)).toEqual(page.ties);
    expect(page.bright()).toEqual(keys);
  });

  it.each(Object.keys(KINDS))('knows the walk again when it is read back from a saved record: %s', async kind => {
    const keys = KINDS[kind]!(numbersFrom(SEED));
    const page = await openChain(keys);
    const [first, second] = keys as [Key, Key];
    await page.walkFrom(first);
    page.reopen();
    expect(page.bright()).toEqual([first, second]);
    expect((await page.walkFrom(first)).value, 'the second alt-click clears').toBeNull();

    page.ask('path');
    await page.walkFrom(first);
    page.reopen();
    const path = await page.walkFrom(keys.at(-1)!);
    expect(path.value).toMatchObject({ derivation: 'path', hops: keys.length - 1, ids: keys.map(recorded) });
    page.reopen();
    expect(page.bright()).toEqual(keys);
    expect((await page.walkFrom(first)).value, 'an alt-click on its start clears the path').toBeNull();
  });

  // A date is one key in any spelling: a table read by DuckDB holds ISO text where another holds `Date` objects.
  const days = [1, 2, 3].map(n => new Date(Date.UTC(2026, 2, n))) as [Date, Date, Date];
  const iso = (key: Key) => new Date(key as string).toISOString();
  it.each<[string, readonly [Key, Key, Key], (key: Key) => Key]>([
    ['dates on the nodes, ISO text on the edges', days, iso],
    ['ISO text on the nodes, dates on the edges', days.map(iso) as [string, string, string], key => new Date(key as string)],
    ['a day on the nodes, the full text on the edges', ['2026-03-01', '2026-03-02', '2026-03-03'], iso],
  ])('walks a date written two ways: %s', async (_name, keys, endpoint) => {
    const page = await openChain(keys, endpoint);
    const ids = keys.map(key => recorded(endpoint(key)));
    for (const reopen of [() => {}, page.reopen]) {
      expect((await page.walkFrom(keys[0])).value).toMatchObject({ seed: ids[0], hops: 1, ids: ids.slice(0, 2) });
      reopen();
      expect(page.bright()).toEqual(keys.slice(0, 2));
      expect((await page.walkFrom(keys[0])).value).toBeNull();
    }
    page.ask('path');
    await page.walkFrom(keys[0]);
    page.reopen();
    expect((await page.walkFrom(keys[2])).value).toMatchObject({ derivation: 'path', hops: 2, to: ids[2], ids });
    expect(page.bright()).toEqual(keys);
  });

  it.each<[string, readonly [Key, Key, Key], (key: Key) => Key]>([
    ['numbers on the nodes, text on the edges', [7, 8, 9], String],
    ['text on the nodes, numbers on the edges', ['7', '8', '9'], Number],
  ])('asks in the spelling the edges hold: %s', async (_name, keys, endpoint) => {
    const page = await openChain(keys, endpoint);
    expect((await page.walkFrom(keys[0])).value).toMatchObject({ seed: endpoint(keys[0]), ids: [endpoint(keys[0]), endpoint(keys[1])] });
    expect(page.bright()).toEqual(keys.slice(0, 2));
    page.ask('path');
    expect((await page.walkFrom(keys[2])).value).toMatchObject({ to: endpoint(keys[2]), ids: keys.map(key => endpoint(key)) });
    expect((await page.walkFrom(keys[0])).value).toBeNull();
  });
});
