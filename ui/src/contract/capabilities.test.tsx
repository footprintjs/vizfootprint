// @vitest-environment jsdom
/**
 * THE CAPABILITY-HONESTY LAW, pinned (see this folder's README.md): a
 * capability flag is `true` only when the BOUND renderer actually delivers
 * that behaviour THROUGH the contract — not when the chart underneath could
 * deliver it if a host wired it by hand.
 *
 * Each test below is one half of a declaration: what the flag says, and what
 * the mount does when a host pushes the state the flag is about. They fail
 * together, which is the point — a future edit that flips a flag without
 * wiring the behaviour (or wires behaviour without flipping the flag) is
 * caught here rather than by a user who believed the claim.
 */
import { frameDomains } from 'vizfootprint/def';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { fireEvent } from '@testing-library/dom';
import { act } from '@testing-library/react';
import {
  barRenderer,
  boxPlotRenderer,
  heatmapRenderer,
  histogramRenderer,
  lineRenderer,
  mapRenderer,
  networkRenderer,
  scatterRenderer,
  tableRenderer,
} from './renderers.js';
import { emptySelection, selfSelectedSet, bindRenderer, LAYER_MARKER, layerAddress, splitLayerAddress, holdsLayerMarker, type BoundRenderer } from './index.js';
import { layeredRenderer } from './layered.fixture.js';
import { selectedSet, inSet, markClass, useBrightPredicate, matchEmission, toggleInSetEmission, clickEmission } from '../primitives/index.js';
import {
  RENDERER_PROTOCOL_VERSION,
  type MountedRenderer,
  type Renderer,
  type RendererCallbacks,
  type RenderRow,
  type RenderSelection,
  type RenderState,
} from './types.js';
import { idNames } from '../primitives/idNames.js';

afterEach(() => {
  document.body.innerHTML = '';
});

function callbacks(): RendererCallbacks {
  return { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() };
}

function mounted(renderer: Renderer, cbs: RendererCallbacks = callbacks()): { el: HTMLElement; m: MountedRenderer; cbs: RendererCallbacks } {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const m = renderer.mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: cbs });
  return { el, m, cbs };
}

/** A LIVE highlight clause from another view — Layer 4's "dim them, keep them" response. */
function highlightFromOther(): RenderSelection {
  return {
    clauses: new Map([
      [
        'other',
        {
          kind: 'point' as const,
          field: 'region',
          value: 'North',
          response: 'highlight' as const,
          predicate: (row: RenderRow) => row['region'] === 'North',
        },
      ],
    ]),
    resolve: 'intersect',
    selfClauseId: 'v',
  };
}

function state(rows: readonly RenderRow[], selection: RenderSelection = emptySelection('v'), encodings: Readonly<Record<string, string>> = {}): RenderState {
  return { rows, encodings, selection, hover: null, theme: {}, size: { width: 400, height: 300 } };
}

// ── canHighlight — the bar, the chart with no rows on screen to dim ───────────

describe('canHighlight is a promise about the BOUND renderer (the bar)', () => {
  const ROWS: RenderRow[] = [
    { category: 'A', count: 10, bright: 4, region: 'North' },
    { category: 'B', count: 6, bright: 0, region: 'South' },
  ];

  it('with no highlightCountField: declares FALSE — and under a live highlight clause draws neither a dim nor an overlay', () => {
    const { el, m } = mounted(barRenderer());
    expect(m.hello.capabilities.canHighlight).toBe(false);
    m.update(state(ROWS, highlightFromOther()));
    // the declaration and the behaviour agree: an aggregate chart has no rows to
    // dim, and with no field named the count on the rows is not read at all
    expect(el.querySelectorAll('.vzf-dim')).toHaveLength(0);
    expect(el.querySelectorAll('[class^="vzf-share"]')).toHaveLength(0);
    expect(el.querySelectorAll('rect.vzf-barrect')).toHaveLength(2);
    m.unmount();
  });

  it('with highlightCountField: declares TRUE — and draws the host-aggregated highlighted part solid over each muted total', () => {
    const { el, m } = mounted(barRenderer({ highlightCountField: 'bright' }));
    expect(m.hello.capabilities.canHighlight).toBe(true);
    m.update(state(ROWS, highlightFromOther()));
    expect(el.querySelectorAll('rect.vzf-share-context')).toHaveLength(2);
    // the part is drawn to scale: 4 of 10 is four tenths of its bar; 0 of 6 is known, and has no solid part
    const parts = el.querySelectorAll('rect.vzf-share-part');
    expect(parts).toHaveLength(1);
    const base = Number(el.querySelectorAll('rect.vzf-barrect')[0]!.getAttribute('height'));
    expect(Number(parts[0]!.getAttribute('height'))).toBeCloseTo(base * 0.4, 9);
    expect([...el.querySelectorAll('text.vzf-barval')].map((t) => t.textContent)).toEqual(['4 of 10', '0 of 6']);
    m.unmount();
  });

  it('rows that carry nothing on the named field draw an ORDINARY chart: an absent highlight stays an absence, never a bar of zeros', () => {
    const { el, m } = mounted(barRenderer({ highlightCountField: 'bright' }));
    m.update(state([{ category: 'A', count: 10 }, { category: 'B', count: 6, bright: null }]));
    expect(el.querySelectorAll('[class^="vzf-share"]')).toHaveLength(0);
    expect([...el.querySelectorAll('text.vzf-barval')].map((t) => t.textContent)).toEqual(['10', '6']);
    m.unmount();
  });

  it('the table declares TRUE and really dims — the other half of the same law', () => {
    const { el, m } = mounted(tableRenderer({ columns: ['id', 'region'] }));
    expect(m.hello.capabilities.canHighlight).toBe(true);
    m.update(state([{ id: 'a', region: 'North' }, { id: 'b', region: 'South' }], highlightFromOther()));
    expect(el.querySelectorAll('tr.vzf-dim')).toHaveLength(1); // the row the clause excludes, dimmed not hidden
    m.unmount();
  });
});

// ── canLayer (protocol 1.2) — one frame, several tables, and the frame is whole or refused ──

describe('canLayer is a promise about the BOUND renderer (protocol 1.2)', () => {
  const LAYERS = [
    { layerId: 'edges', table: 'edges', rows: [{ source: 'flu', target: 'cold', weight: 5 }], encodings: { size: 'weight' } },
    { layerId: 'nodes', table: 'nodes', rows: [{ id: 'flu', group: 'viral' }, { id: 'cold', group: 'viral' }], encodings: { color: 'group' } },
  ] as const;

  it('the protocol this build speaks is 2.3: the outbound arrangement gesture of 2.0, the notes of a view (2.1), the rows hovered in part (2.2) and the declared field labels (2.3) on the render state', () => {
    expect(RENDERER_PROTOCOL_VERSION).toBe('2.3');
    const frame = frameDomains([{layerId:'a',channels:{x:{type:'date',values:['2026-04-02T01:00:00Z','2026-04-01T20:00:00-05:00']}}}]);
    expect(frame.x).toMatchObject({dateOrder:{compared:2,conflicted:2}});
  });

  it('declares TRUE — and a layered frame pushed through the bind draws BOTH layers, each under its own table', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const cbs = callbacks();
    const res = bindRenderer(layeredRenderer(), el, { viewId: 'net', callbacks: cbs }); // no layers bound — no bundles
    if (!res.ok) throw new Error('bind failed');
    expect(res.view.capabilities.canLayer).toBe(true);
    // a plain frame draws no layer at all
    expect(res.view.update(state([{ id: 'flu' }]))).toEqual({ ok: true });
    expect(el.querySelectorAll('div.layer')).toHaveLength(0);
    expect(res.view.update({ ...state([{ id: 'flu' }]), layers: LAYERS })).toEqual({ ok: true });
    const drawn = [...el.querySelectorAll('div.layer')].map((d) => `${(d as HTMLElement).dataset['layer']}:${(d as HTMLElement).dataset['table']}`);
    expect(drawn).toEqual(['edges:edges', 'nodes:nodes']);
    expect(el.querySelectorAll('button[data-layer="nodes"]')).toHaveLength(2);
    // a layer mark with no bundle bound speaks to nobody — never through the view's own callbacks
    fireEvent.click(el.querySelector('button[data-layer="nodes"]')!);
    expect(cbs.emit).not.toHaveBeenCalled();
    res.view.unmount();
  });

  // ── the frame (protocol 1.5) — one optional field a renderer may read or decline ──

  it('a 1.4 renderer IGNORES the frame: the same frame with and without it draws byte-identically, and update still answers ok', () => {
    // `layeredRenderer` (the pure-DOM fixture) reads `layers` and knows nothing of `frame` — which is
    // exactly the 1.4 renderer this law is about: a minor only ADDS, so the field costs it nothing.
    const el = document.createElement('div');
    document.body.appendChild(el);
    const res = bindRenderer(layeredRenderer(), el, { viewId: 'net', callbacks: callbacks() });
    if (!res.ok) throw new Error('bind failed');
    const frame = { ...state([{ id: 'flu' }]), layers: LAYERS };
    expect(res.view.update(frame)).toEqual({ ok: true });
    const without = el.innerHTML;
    // the SAME frame, now carrying the folded scales the def asked for
    expect(
      res.view.update({
        ...frame,
        frame: {
          size: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, 5] },
          group: { mode: 'independent', guide: 'per-layer' },
        },
      }),
    ).toEqual({ ok: true });
    expect(el.innerHTML).toBe(without);
    res.view.unmount();
  });

  it('a 1.5 renderer IGNORES the logarithmic axis: the same frame with and without `transform`/`excluded` draws byte-identically (protocol 1.6)', () => {
    // `layeredRenderer` reads `layers` and knows nothing of a curve — exactly the 1.5 renderer this
    // law is about. The two keys ride on `ResolvedChannel`, the LIBRARY's own shape, so they cost a
    // renderer that does not read them nothing at all: it draws the linear axis it always drew.
    const el = document.createElement('div');
    document.body.appendChild(el);
    const res = bindRenderer(layeredRenderer(), el, { viewId: 'net', callbacks: callbacks() });
    if (!res.ok) throw new Error('bind failed');
    const frame = { ...state([{ id: 'flu' }]), layers: LAYERS };
    expect(
      res.view.update({
        ...frame,
        frame: { size: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [1, 5] } },
      }),
    ).toEqual({ ok: true });
    const linear = el.innerHTML;
    expect(
      res.view.update({
        ...frame,
        frame: {
          size: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [1, 5], transform: 'log', excluded: 2 },
          group: { mode: 'independent', guide: 'per-layer', transform: 'log' },
        },
      }),
    ).toEqual({ ok: true });
    expect(el.innerHTML).toBe(linear);
    res.view.unmount();
  });

  it('a 1.6 renderer IGNORES `narrowed`: the same selection with and without it binds and draws byte-identically (protocol 1.7)', () => {
    // The bar reads the selection through `brightPredicate`/`selfSelectedSet` and knows nothing of
    // `narrowed` — exactly the 1.6 renderer this law is about. Its hello is pinned to 1.6 here so the
    // bind itself is the proof: same major, binds; and the field costs it nothing at all.
    const sixteen = (r: Renderer): Renderer => ({
      mount(el, handshake) {
        const m = r.mount(el, handshake);
        return { ...m, hello: { ...m.hello, protocolVersion: '1.6' } };
      },
    });
    const el = document.createElement('div');
    document.body.appendChild(el);
    const res = bindRenderer(sixteen(barRenderer()), el, { viewId: 'v', callbacks: callbacks(), hostProtocolVersion: '1.12' });
    if (!res.ok) throw new Error('bind failed');
    expect(res.view.protocolVersion).toBe('1.6');
    const rows: RenderRow[] = [{ category: 'A', count: 10, region: 'North' }, { category: 'B', count: 6, region: 'South' }];
    const plain = highlightFromOther();
    expect(res.view.update(state(rows, plain))).toEqual({ ok: true });
    const drawn = el.innerHTML;
    const other = plain.clauses.get('other')!;
    const narrowed: RenderSelection = {
      ...plain,
      clauses: new Map([['other', { ...other, narrowed: { column: 'region', reason: 'table "bars" has no column "region" — a sentence about a column these rows do not have is not a claim about these rows' } }]]),
    };
    expect(res.view.update(state(rows, narrowed))).toEqual({ ok: true });
    expect(el.innerHTML).toBe(drawn);
    res.view.unmount();
  });

  it('a 1.7 renderer IGNORES `layer.selection`: the same layered frame with and without the per-layer folds binds and draws byte-identically (protocol 1.8)', () => {
    // `layeredRenderer` (the pure-DOM fixture) reads `layers` and knows nothing of a fold per
    // layer — exactly the 1.7 renderer this law is about. Its hello is pinned to 1.7 here so the
    // bind itself is the proof: same major, binds; and the key costs it nothing at all.
    const seventeen = (r: Renderer): Renderer => ({
      mount(el, handshake) {
        const m = r.mount(el, handshake);
        return { ...m, hello: { ...m.hello, protocolVersion: '1.7' } };
      },
    });
    const el = document.createElement('div');
    document.body.appendChild(el);
    const res = bindRenderer(seventeen(layeredRenderer()), el, { viewId: 'net', callbacks: callbacks(), hostProtocolVersion: '1.12' });
    if (!res.ok) throw new Error('bind failed');
    expect(res.view.protocolVersion).toBe('1.7');
    const frame = { ...state([{ id: 'flu' }], highlightFromOther()), layers: LAYERS };
    expect(res.view.update(frame)).toEqual({ ok: true });
    const drawn = el.innerHTML;
    // the SAME frame, each layer now carrying the fold at its own address
    const folded = LAYERS.map((layer) => ({ ...layer, selection: { ...highlightFromOther(), selfClauseId: layerAddress('net', layer.layerId) } }));
    expect(res.view.update({ ...frame, layers: folded })).toEqual({ ok: true });
    expect(el.innerHTML).toBe(drawn);
    res.view.unmount();
  });

  it('a 1.8 renderer IGNORES `via`: the same selection with and without it binds and draws byte-identically (protocol 1.9)', () => {
    // The bar reads the selection through `brightPredicate`/`selfSelectedSet` and knows nothing of
    // `via` — exactly the 1.8 renderer this law is about. Its hello is pinned to 1.8 here so the
    // bind itself is the proof: same major, binds; and the key costs it nothing at all. The clause
    // beside the key is the SAME match either way — a travelled clause is one the session already
    // re-phrased, so the field only says how it got there (and `from`, the clause the source made).
    const eighteen = (r: Renderer): Renderer => ({
      mount(el, handshake) {
        const m = r.mount(el, handshake);
        return { ...m, hello: { ...m.hello, protocolVersion: '1.8' } };
      },
    });
    const el = document.createElement('div');
    document.body.appendChild(el);
    const res = bindRenderer(eighteen(barRenderer()), el, { viewId: 'v', callbacks: callbacks(), hostProtocolVersion: '1.12' });
    if (!res.ok) throw new Error('bind failed');
    expect(res.view.protocolVersion).toBe('1.8');
    const rows: RenderRow[] = [{ category: 'A', count: 10, region: 'North' }, { category: 'B', count: 6, region: 'South' }];
    const plain = highlightFromOther();
    expect(res.view.update(state(rows, plain))).toEqual({ ok: true });
    const drawn = el.innerHTML;
    const other = plain.clauses.get('other')!;
    const travelled: RenderSelection = {
      ...plain,
      clauses: new Map([
        ['other', { ...other, via: { path: [{ from: { table: 'regions', column: 'code' }, to: { table: 'bars', column: 'region' } }], label: 'the region a bar stands in', rows: 3, from: { kind: 'point', field: 'code', value: 'N' } } }],
      ]),
    };
    expect(res.view.update(state(rows, travelled))).toEqual({ ok: true });
    expect(el.innerHTML).toBe(drawn);
    res.view.unmount();
  });

  it('none of the eight first-party renderers declares canLayer — and a layered frame at each is refused whole, the mount untouched', () => {
    const factories: readonly (readonly [string, Renderer])[] = [
      ['scatter', scatterRenderer()],
      ['line', lineRenderer()],
      ['bar', barRenderer()],
      ['map', mapRenderer({ geo: { type: 'FeatureCollection', features: [] } })],
      ['table', tableRenderer({ columns: ['id'] })],
      ['histogram', histogramRenderer()],
      ['heatmap', heatmapRenderer()],
      ['boxplot', boxPlotRenderer()],
    ];
    for (const [name, renderer] of factories) {
      const el = document.createElement('div');
      document.body.appendChild(el);
      const res = bindRenderer(renderer, el, { viewId: name, callbacks: callbacks() });
      if (!res.ok) throw new Error(`${name}: bind failed`);
      expect(`${name}: ${String('canLayer' in res.view.capabilities)}`).toBe(`${name}: false`);
      const outcome = res.view.update({ ...state([{ id: 'a', x: 1, y: 2 }]), layers: LAYERS });
      expect(`${name}: ${outcome.ok ? 'drawn' : outcome.gap.code}`).toBe(`${name}: layers-unsupported`);
      expect(`${name}: ${el.childElementCount}`).toBe(`${name}: 0`); // whole or nothing — never one table drawn as if it were two
      res.view.unmount();
    }
  });

  it('a renderer that DRAWS layers but declares nothing is refused too — the flag is the promise, not the ability', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const res = bindRenderer(layeredRenderer({ canLayer: false }), el, { viewId: 'net', callbacks: callbacks() });
    if (!res.ok) throw new Error('bind failed');
    expect('canLayer' in res.view.capabilities).toBe(false);
    const outcome = res.view.update({ ...state([{ id: 'flu' }]), layers: LAYERS });
    expect(outcome.ok).toBe(false);
    expect(el.childElementCount).toBe(0);
    res.view.unmount();
  });

  it('the address helpers ship from the contract barrel, re-exported from the library and never respelled', () => {
    expect(LAYER_MARKER).toBe('~');
    expect(layerAddress('net', 'edges')).toBe(`net${LAYER_MARKER}edges`);
    expect(splitLayerAddress(layerAddress('net', 'edges'))).toEqual({ viewId: 'net', layerId: 'edges' });
    expect(splitLayerAddress('net')).toEqual({ viewId: 'net' });
    expect([holdsLayerMarker('net'), holdsLayerMarker(layerAddress('net', 'edges'))]).toEqual([false, true]);
  });
});

// ── the network — the FIRST first-party renderer that layers, flag by flag ────

describe('the node-link declares canLayer, and every one of its flags has its other half', () => {
  const NET_NODES: RenderRow[] = [
    { id: 'flu', x: 0, y: 0, region: 'North' },
    { id: 'cold', x: 10, y: 4, region: 'South' },
  ];
  const NET_LAYERS = [
    { layerId: 'edges', table: 'edges', rows: [{ source: 'flu', target: 'cold', source_x: 0, source_y: 0, target_x: 10, target_y: 4 }], encodings: { sourceX: 'source_x', sourceY: 'source_y', targetX: 'target_x', targetY: 'target_y' } },
    { layerId: 'nodes', table: 'nodes', rows: NET_NODES, encodings: { x: 'x', y: 'y', key: 'id' } },
  ] as const;

  /** Bind it the way a 1.2 host does: one callback bundle per layer, keyed by the ADDRESS the library mints. */
  function bound(): { el: HTMLElement; view: BoundRenderer; cbs: RendererCallbacks; perLayer: Map<string, RendererCallbacks> } {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const cbs = callbacks();
    const perLayer = new Map<string, RendererCallbacks>([
      [layerAddress('net', 'edges'), callbacks()],
      [layerAddress('net', 'nodes'), callbacks()],
    ]);
    const res = bindRenderer(networkRenderer(), el, {
      viewId: 'net',
      callbacks: cbs,
      layers: { layerIds: ['edges', 'nodes'], callbacksFor: (address) => perLayer.get(address)! },
    });
    if (!res.ok) throw new Error('bind failed');
    return { el, view: res.view, cbs, perLayer };
  }

  it('canLayer TRUE — a layered frame is accepted whole and BOTH tables are on screen, links under nodes', () => {
    const { el, view } = bound();
    expect(view.capabilities.canLayer).toBe(true);
    expect(view.update({ ...state(NET_NODES), layers: NET_LAYERS })).toEqual({ ok: true });
    expect([...el.querySelectorAll('svg > g')].map((g) => g.getAttribute('class'))).toEqual(['vzf-net-links', 'vzf-net-nodes']);
    expect(el.querySelectorAll('g.vzf-net-links line')).toHaveLength(1);
    expect(el.querySelectorAll('g.vzf-net-nodes circle')).toHaveLength(2);
    view.unmount();
  });

  it('canPointSelect TRUE — a node click emits, through the NODES layer\'s bundle and no other', () => {
    const { el, view, cbs, perLayer } = bound();
    view.update({ ...state(NET_NODES), layers: NET_LAYERS });
    fireEvent.click(el.querySelector('circle[data-node="flu"]')!);
    expect(perLayer.get(layerAddress('net', 'nodes'))!.emit).toHaveBeenCalledWith({ rawValue: 'flu', encoding: { kind: 'point', field: 'id' } });
    expect(perLayer.get(layerAddress('net', 'edges'))!.emit).not.toHaveBeenCalled();
    expect(cbs.emit).not.toHaveBeenCalled();
    view.unmount();
  });

  it('the match kind is declared AND spoken — a shift-click promotes the point to this view\'s own set', () => {
    const { el, view, perLayer } = bound();
    expect(view.capabilities.emissionKinds).toEqual(['point', 'match', 'neighbourhood']);
    view.update({ ...state(NET_NODES), layers: NET_LAYERS });
    fireEvent.click(el.querySelector('circle[data-node="cold"]')!, { shiftKey: true });
    expect(perLayer.get(layerAddress('net', 'nodes'))!.emit).toHaveBeenCalledWith({ rawValue: { values: ['cold'] }, encoding: { kind: 'match', field: 'id' } });
    view.unmount();
  });

  it('the neighbourhood kind is declared AND spoken — an alt-click asks the WALK, through the EDGES layer\'s bundle and no other', () => {
    const { el, view, cbs, perLayer } = bound();
    expect(view.capabilities.emissionKinds).toContain('neighbourhood');
    view.update({ ...state(NET_NODES), layers: NET_LAYERS });
    fireEvent.click(el.querySelector('circle[data-node="flu"]')!, { altKey: true });
    // the ASK is the seed on an endpoint column of the EDGES table — never a set, and never the nodes' key
    expect(perLayer.get(layerAddress('net', 'edges'))!.emit).toHaveBeenCalledWith({ rawValue: 'flu', encoding: { kind: 'neighbourhood', field: 'source' } });
    expect(perLayer.get(layerAddress('net', 'nodes'))!.emit).not.toHaveBeenCalled();
    expect(cbs.emit).not.toHaveBeenCalled();
    view.unmount();
  });

  it('the same modifier on the KEYBOARD asks the same walk — one gesture, two affordances', () => {
    const { el, view, perLayer } = bound();
    view.update({ ...state(NET_NODES), layers: NET_LAYERS });
    fireEvent.keyDown(el.querySelector('circle[data-node="cold"]')!, { key: 'Enter', altKey: true });
    expect(perLayer.get(layerAddress('net', 'edges'))!.emit).toHaveBeenCalledWith({ rawValue: 'cold', encoding: { kind: 'neighbourhood', field: 'source' } });
    view.unmount();
  });

  it('a frame with NO edges layer has no walk to offer, and the modifier is not a gesture: the alt-click selects', () => {
    const { el, view, cbs, perLayer } = bound();
    // nodes only — nothing to walk, so the node's own voice speaks a plain point
    view.update({ ...state(NET_NODES), layers: [NET_LAYERS[1]] });
    fireEvent.click(el.querySelector('circle[data-node="flu"]')!, { altKey: true });
    expect(perLayer.get(layerAddress('net', 'nodes'))!.emit).toHaveBeenCalledWith({ rawValue: 'flu', encoding: { kind: 'point', field: 'id' } });
    expect(perLayer.get(layerAddress('net', 'edges'))!.emit).not.toHaveBeenCalled();
    expect(cbs.emit).not.toHaveBeenCalled();
    view.unmount();
  });

  it('canHighlight TRUE — under a live clause from another view the failing node dims, and is never hidden', () => {
    const { el, view } = bound();
    expect(view.capabilities.canHighlight).toBe(true);
    view.update({ ...state(NET_NODES, highlightFromOther()), layers: NET_LAYERS });
    expect([...el.querySelectorAll('circle.vzf-dim')].map((c) => c.getAttribute('data-node'))).toEqual(['cold']);
    expect(el.querySelectorAll('g.vzf-net-nodes circle')).toHaveLength(2); // dim, never hide
    view.unmount();
  });

  it('canBrush FALSE and canReencode FALSE — and the mount grows neither a brush overlay nor an axis affordance', () => {
    const { el, view } = bound();
    expect([view.capabilities.canBrush, view.capabilities.canReencode]).toEqual([false, false]);
    view.update({ ...state(NET_NODES), layers: NET_LAYERS });
    expect(el.querySelectorAll('rect.vzf-brush')).toHaveLength(0);
    expect(el.querySelectorAll('g.vzf-axis-group')).toHaveLength(0);
    view.unmount();
  });

  it('canPanZoom FALSE — a host-driven navigate files the typed gap instead of pretending it was recorded', () => {
    const { view } = bound();
    expect(view.capabilities.canPanZoom).toBe(false);
    const outcome = view.navigate({ x: [0, 1] });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) throw new Error('unreachable');
    expect(outcome.gap.code).toBe('navigate-unsupported');
    view.unmount();
  });
});

// A standalone table keeps its header gesture when the host supplies no arrangement writer.

describe('only the table declares the arrangement capability', () => {
  const factories: readonly (readonly [string, Renderer])[] = [
    ['scatter', scatterRenderer()],
    ['line', lineRenderer()],
    ['bar', barRenderer()],
    ['map', mapRenderer({ geo: { type: 'FeatureCollection', features: [] } })],
    ['table', tableRenderer({ columns: ['id'] })],
    ['histogram', histogramRenderer()],
    ['heatmap', heatmapRenderer()],
    ['boxplot', boxPlotRenderer()],
    ['network', networkRenderer()],
  ];

  it('only the table advertises canArrange', () => {
    for (const [name, renderer] of factories) {
      const { m } = mounted(renderer);
      expect(m.hello.capabilities.canArrange, name).toBe(name === 'table' ? true : undefined);
      m.unmount();
    }
  });

  it('a table with no arrangement writer or recorded layout still sorts locally', () => {
    const cbs = callbacks();
    const { el, m } = mounted(tableRenderer({ columns: ['id', 'n'] }), cbs);
    m.update(state([{ id: 'b', n: 2 }, { id: 'a', n: 1 }]));
    const idsBefore = [...el.querySelectorAll('tbody tr')].map((tr) => tr.getAttribute('aria-label'));
    // act() flushes the component's own state update: the sort lives in React
    // state, not in a host push, so nothing else would settle it
    act(() => {
      fireEvent.click(el.querySelector('th')!);
    });
    const idsAfter = [...el.querySelectorAll('tbody tr')].map((tr) => tr.getAttribute('aria-label'));
    expect(idsBefore).toEqual(['row b', 'row a']);
    expect(idsAfter).toEqual(['row a', 'row b']); // the visible reordering really happens
    // …and nothing left the renderer: no emission, no navigate. The contract
    // makes no claim about it, so nobody can believe it was recorded.
    expect(cbs.emit).not.toHaveBeenCalled();
    expect(cbs.navigate).not.toHaveBeenCalled();
    expect(cbs.reencodeRequest).not.toHaveBeenCalled();
    m.unmount();
  });
});

// ── framing — the second INBOUND call, and the nine that do not take it ───────

describe('bringing rows into view is a promise about the BOUND renderer (protocol 1.11)', () => {
  const factories: readonly (readonly [string, Renderer])[] = [
    ['scatter', scatterRenderer()],
    ['line', lineRenderer()],
    ['bar', barRenderer()],
    ['map', mapRenderer({ geo: { type: 'FeatureCollection', features: [] } })],
    ['table', tableRenderer({ columns: ['id'] })],
    ['histogram', histogramRenderer()],
    ['heatmap', heatmapRenderer()],
    ['boxplot', boxPlotRenderer()],
    ['network', networkRenderer()],
  ];

  it('not one of the nine declares canBringIntoView, and not one grows a bringIntoView method — a 2D chart draws every row it has', () => {
    for (const [name, renderer] of factories) {
      const { m } = mounted(renderer);
      expect(`${name}: ${String('canBringIntoView' in m.hello.capabilities)}`).toBe(`${name}: false`);
      expect(`${name}: ${String('bringIntoView' in m)}`).toBe(`${name}: false`);
      m.unmount();
    }
  });

  it('…and a host asking any of the nine is refused BY NAME, with the mount untouched — never a silent nothing', () => {
    for (const [name, renderer] of factories) {
      const el = document.createElement('div');
      document.body.appendChild(el);
      const res = bindRenderer(renderer, el, { viewId: name, callbacks: callbacks() });
      if (!res.ok) throw new Error(`${name}: bind failed`);
      res.view.update(state([{ id: 'a', x: 1, y: 2 }]));
      const drawnBefore = el.innerHTML;
      const outcome = res.view.bringIntoView(['a']);
      expect(`${name}: ${outcome.ok ? 'carried' : outcome.gap.code}`).toBe(`${name}: bring-into-view-unsupported`);
      expect(`${name}: ${String(el.innerHTML === drawnBefore)}`).toBe(`${name}: true`);
      res.view.unmount();
    }
  });

  it('a 1.10 renderer is byte-identical under 1.11: the same frame draws the same bytes whether or not the host ever asks to frame rows', () => {
    const rows = [{ id: 'a', x: 1, y: 2 }, { id: 'b', x: 3, y: 4 }];
    const draw = (ask: boolean): string => {
      const el = document.createElement('div');
      document.body.appendChild(el);
      const res = bindRenderer(scatterRenderer(), el, { viewId: 'scatter', callbacks: callbacks() });
      if (!res.ok) throw new Error('bind failed');
      res.view.update(state(rows));
      if (ask) res.view.bringIntoView(['b']); // refused — and a refusal must not repaint
      res.view.update(state(rows));
      const html = el.innerHTML;
      res.view.unmount();
      return html;
    };
    expect(idNames(draw(true))).toBe(idNames(draw(false)));
  });

  it('a renderer that DECLARES it delivers it: the ask arrives with the host\'s rows, again on a repeat, and no outbound verb is spoken', () => {
    const framed: (readonly string[])[] = [];
    const framer: Renderer = {
      mount(el) {
        (el as HTMLElement).textContent = 'structure';
        return {
          hello: {
            protocolVersion: RENDERER_PROTOCOL_VERSION,
            capabilities: { canBrush: false, canPointSelect: true, canHighlight: true, canReencode: false, canPanZoom: false, emissionKinds: ['point'], canBringIntoView: true },
          },
          update: () => {},
          bringIntoView: (keys) => framed.push(keys),
          unmount: () => { (el as HTMLElement).textContent = ''; },
        };
      },
    };
    const cbs = callbacks();
    const el = document.createElement('div');
    document.body.appendChild(el);
    const res = bindRenderer(framer, el, { viewId: 'structure3d', callbacks: cbs });
    if (!res.ok) throw new Error('bind failed');
    expect([res.view.bringIntoView(['A:57']).ok, res.view.bringIntoView(['A:57']).ok, res.view.bringIntoView([]).ok]).toEqual([true, true, true]);
    expect(framed).toEqual([['A:57'], ['A:57'], []]);
    // the declaration and the behaviour, failing together — and the law beside
    // them: a framing caused by a clause reaches no recording rail
    expect(res.view.capabilities.canBringIntoView).toBe(true);
    expect(cbs.navigate).not.toHaveBeenCalled();
    expect(cbs.emit).not.toHaveBeenCalled();
    res.view.unmount();
  });
});

// ── hover — declared, spoken by some, and deliberately unflagged ──────────────

describe('hover is the channel that records nothing (so it carries no capability)', () => {
  it('a renderer with no hover concept (the table) stays silent, and none claims a canHover flag', () => {
    const cbs = callbacks();
    const { el, m } = mounted(tableRenderer({ columns: ['id'] }), cbs);
    m.update(state([{ id: 'a' }]));
    fireEvent.mouseOver(el.querySelector('tbody tr')!);
    fireEvent.mouseOut(el.querySelector('tbody tr')!);
    expect(cbs.hover).not.toHaveBeenCalled();
    expect('canHover' in m.hello.capabilities).toBe(false);
    m.unmount();
  });

  it('a host may push RenderState.hover at any renderer: it is drawn as decoration or ignored, never a crash and never a claim', () => {
    const { el, m } = mounted(scatterRenderer());
    m.update({ ...state([{ id: 'a', x: 1, y: 2 }]), hover: ['a'] });
    expect(el.querySelectorAll('circle.vzf-dot')).toHaveLength(1);
    expect(el.querySelectorAll('circle.vzf-dot[data-hovered="all"]')).toHaveLength(1);
    m.update({ ...state([{ id: 'a', x: 1, y: 2 }]), hover: null });
    expect(el.querySelectorAll('circle.vzf-dot')).toHaveLength(1);
    expect(el.querySelectorAll('[data-hovered]')).toHaveLength(0);
    m.unmount();
  });
});

// ── the barrels — a law nobody can apply is a law nobody obeys ────────────────

describe('the SET-1 surface is reachable from the barrels', () => {
  it('selfSelectedSet ships from the contract barrel beside its three siblings', () => {
    const sel: RenderSelection = {
      clauses: new Map([['v', { kind: 'match' as const, field: 'category', value: { values: ['A', 'B'] }, predicate: () => true }]]),
      resolve: 'intersect',
      selfClauseId: 'v',
    };
    expect(selfSelectedSet(sel)).toEqual({ values: ['A', 'B'], exclude: false });
  });

  it('the chart-side SET-1 helpers ship from the primitives barrel', () => {
    const set = selectedSet(undefined, undefined);
    expect(set).toEqual({ values: [], exclude: false });
    expect(inSet('A', { values: ['A'], exclude: false })).toBe(true);
    expect(markClass('A', { values: ['A'], exclude: true })).toBe(' vzf-excluded');
    expect(typeof useBrightPredicate).toBe('function');
    expect(matchEmission('category', ['A'])).toEqual({ rawValue: { values: ['A'] }, encoding: { kind: 'match', field: 'category' } });
    expect(toggleInSetEmission('category', 'B', { values: ['A'], exclude: false })).toEqual({ rawValue: { values: ['A', 'B'] }, encoding: { kind: 'match', field: 'category' } });
    expect(clickEmission('category', 'A', { values: [], exclude: false })).toEqual({ rawValue: 'A', encoding: { kind: 'point', field: 'category' } });
  });
});
