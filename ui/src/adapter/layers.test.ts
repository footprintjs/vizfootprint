// @vitest-environment node
/**
 * Layers on the adapter (protocol 1.2): `ViewView.layers` is PROJECTED from
 * `overview.views[].layers` (Law 1 — the key stays absent where the wire
 * carries none), the poll mapper drops what is malformed without inventing,
 * and `layerRowsFor` is the ONE door for a layer's rows — the session
 * resolves the table from the address, the host never spells it.
 */
import { describe, it, expect } from 'vitest';
import { layerAddress } from 'vizfootprint/def';
import { mapPollState, type RawPollState } from './sessionView.js';
import { boundField } from '../charts/binding.js';
import { layerRowsFor } from './layerRows.js';
import { buildNetworkFixture, EDGES, NETWORK_RELATIONS, NODES } from './network.fixture.js';
import { buildDashboard } from 'vizfootprint/agent';
import { createSessionView, sessionSource } from './sessionView.js';

describe('ViewView.layers — projected, never derived', () => {
  it('over a REAL two-table session the view carries its two layers, each with ITS table, in declared order', async () => {
    const { view } = await buildNetworkFixture();
    const net = view.getState().views.find((v) => v.viewId === 'net')!;
    // the DECLARED facts (the plane's per-layer verdicts are pinned in their own block below)
    expect(net.layers!.map(({ fits, ...declared }) => declared)).toEqual([
      { layerId: 'nodes', table: 'nodes', chartKind: 'point', channels: ['x', 'y', 'size', 'color'], initial: { size: 'size', color: 'group' }, label: 'Diseases' },
      { layerId: 'edges', table: 'edges', chartKind: 'line', channels: ['x', 'y', 'size'], initial: { size: 'weight' } },
    ]);
  });

  it('a plain view has NO layers key — byte-identical to the adapter before layers existed', async () => {
    const dashboard = buildDashboard({
      meta: { title: 'plain' },
      data: { data: { rows: [{ a: 1 }] } },
      actors: { bar: { actor: 'user' } },
      encodings: [{ viewId: 'bar', chartKind: 'bar', channels: ['category'], initial: { category: 'a' } }],
      defaultTable: 'data',
    });
    const view = createSessionView(sessionSource(dashboard.createSession({ as: 'user' })), { as: 'user' });
    await view.refresh();
    const bar = view.getState().views[0]!;
    expect('layers' in bar).toBe(false);
    expect(JSON.stringify(view.getState().views)).not.toContain('layers');
  });

  it('the poll mapper keeps well-formed layers, drops malformed rows, and never invents a list', () => {
    const raw = {
      records: [],
      views: [
        {
          viewId: 'net',
          actor: 'user',
          layers: [
            { layerId: 'nodes', table: 'nodes', chartKind: 'point', channels: ['x', 7, 'y'], label: 'Diseases' },
            { layerId: 'edges', table: 'edges', chartKind: 'line', channels: ['x'], label: 3 },
            { layerId: 'ghost', chartKind: 'line', channels: [] }, // no table — not a layer
            { layerId: 'bad', table: 'edges', chartKind: 'line', channels: 'x' },
            'nonsense',
            null,
          ],
        },
        { viewId: 'odd', actor: 'user', layers: 'not a list' },
        { viewId: 'plain', actor: 'user' },
      ],
      cursor: null,
      head: null,
    } as unknown as RawPollState;
    const state = mapPollState(raw);
    expect(state.views.find((v) => v.viewId === 'net')!.layers).toEqual([
      { layerId: 'nodes', table: 'nodes', chartKind: 'point', channels: ['x', 'y'], label: 'Diseases' },
      { layerId: 'edges', table: 'edges', chartKind: 'line', channels: ['x'] },
    ]);
    expect(state.views.find((v) => v.viewId === 'odd')!.layers).toEqual([]);
    expect('layers' in state.views.find((v) => v.viewId === 'plain')!).toBe(false);
  });

  it("the poll mapper keeps a resolution that names one of the two MODES and drops the rest — a dropped one lands on the library's own default", () => {
    const raw = {
      records: [],
      views: [
        {
          viewId: 'net',
          actor: 'user',
          frame: {
            x: { mode: 'shared', basis: 'table' },
            color: { mode: 'independent', guide: 'per-layer' },
            y: { mode: 'fixed' }, // not one of the two words — dropped, so `y` takes the shared default
            size: 'shared',
            r: null,
          },
        },
        { viewId: 'odd', actor: 'user', frame: 'shared' },
        { viewId: 'listy', actor: 'user', frame: [] },
        { viewId: 'nulled', actor: 'user', frame: null },
        { viewId: 'plain', actor: 'user' },
      ],
      cursor: null,
      head: null,
    } as unknown as RawPollState;
    const state = mapPollState(raw);
    expect(state.views.find((v) => v.viewId === 'net')!.frame).toEqual({ x: { mode: 'shared', basis: 'table' }, color: { mode: 'independent', guide: 'per-layer' } });
    for (const viewId of ['odd', 'listy', 'nulled']) expect(state.views.find((v) => v.viewId === viewId)!.frame).toEqual({});
    // and a view the wire says nothing about carries no key at all
    expect('frame' in state.views.find((v) => v.viewId === 'plain')!).toBe(false);
  });

  /**
   * THE SECOND ARM: AN AXIS ALONE. A view with NO LAYERS may not carry `mode`
   * — the def door refuses it there by name — so its whole frame declaration is
   * the axis keys, and a mapper that kept only the mode arm dropped every one of
   * them. The scar and the measurement are in `./README.md`.
   */
  it('keeps a LAYERLESS entry — no mode, one or more axis keys — and still drops one that declares nothing', () => {
    const raw = {
      records: [],
      views: [
        {
          viewId: 'rama',
          actor: 'user',
          frame: {
            x: { zeroGuide: true },
            y: { transform: 'log', bounds: [1, 1000], domain: 'union', basis: 'rows', guide: 'merged', zero: false },
            size: {}, // no mode and nothing of the axis's own: it resolves nothing and declares nothing
            color: { legendary: true }, // …and nor does a key the axis does not have
          },
        },
      ],
      cursor: null,
      head: null,
    } as unknown as RawPollState;
    expect(mapPollState(raw).views[0]!.frame).toEqual({
      x: { zeroGuide: true },
      y: { transform: 'log', bounds: [1, 1000], domain: 'union', basis: 'rows', guide: 'merged', zero: false },
    });
  });

  it('EVERY axis key on its own reaches the reader — one at a time, so none of them can be the one that is dropped', () => {
    const only = (decl: unknown): unknown =>
      mapPollState({ records: [], views: [{ viewId: 'v', actor: 'user', frame: { x: decl } }], cursor: null, head: null } as unknown as RawPollState).views[0]!.frame;
    for (const decl of [{ domain: 'union' }, { basis: 'table' }, { guide: 'per-layer' }, { zero: true }, { transform: 'log' }, { zeroGuide: true }, { bounds: [-180, 180] }]) {
      expect(only(decl)).toEqual({ x: decl });
    }
  });

  it('over a REAL layerless session the axis declaration reaches `getState().views[].frame` — the consumer s own measurement', async () => {
    const dashboard = buildDashboard({
      meta: { title: 'rama' },
      data: { residues: { rows: [{ phi: -60, psi: -45 }, { phi: 55, psi: 45 }] } },
      actors: { rama: { actor: 'user' } },
      encodings: [{ viewId: 'rama', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'phi', y: 'psi' }, frame: { x: { zeroGuide: true, bounds: [-180, 180] }, y: { zeroGuide: true, bounds: [-180, 180] } } }],
      defaultTable: 'residues',
    });
    const view = createSessionView(sessionSource(dashboard.createSession({ as: 'user' })), { as: 'user' });
    await view.refresh();
    // …and it is the DECLARATION, byte for byte — words and the one declared pair, never the fold's numbers
    expect(view.getState().views[0]!.frame).toEqual({
      x: { zeroGuide: true, bounds: [-180, 180] },
      y: { zeroGuide: true, bounds: [-180, 180] },
    });
  });

  it('a LAYERED frame is byte-identical to what it projected before the second arm existed', () => {
    const layered = { x: { mode: 'shared', basis: 'table', transform: 'log', zeroGuide: true, bounds: [1, 1000] }, color: { mode: 'independent', guide: 'per-layer' } };
    const state = mapPollState({ records: [], views: [{ viewId: 'net', actor: 'user', frame: layered }], cursor: null, head: null } as unknown as RawPollState);
    expect(state.views[0]!.frame).toEqual(layered);
    // and a malformed mode is still dropped rather than read as an axis — `mode` was TYPED here, and a
    // resolution nobody can read is not a declaration of anything
    const bad = mapPollState({ records: [], views: [{ viewId: 'net', actor: 'user', frame: { y: { mode: 'fixed', zeroGuide: true } } }], cursor: null, head: null } as unknown as RawPollState);
    expect(bad.views[0]!.frame).toEqual({});
  });
});

describe('layerRowsFor — the one door for a layer\'s rows', () => {
  it('answers the edges layer from ITS table under its address — no table spelled by the host', async () => {
    const { session } = await buildNetworkFixture();
    const edges = await layerRowsFor(session, layerAddress('net', 'edges'));
    expect(edges.ok && [edges.columns, edges.rows, edges.count]).toEqual([['source', 'target', 'weight'], EDGES, EDGES.length]);
    const nodes = await layerRowsFor(session, layerAddress('net', 'nodes'), { columns: ['group'], limit: 2 });
    expect(nodes.ok && [nodes.columns, nodes.key, nodes.rows.length, nodes.count]).toEqual([['group', 'id'], 'id', 2, NODES.length]);
  });

  it('a layer the map does not declare comes back as the session\'s own refusal', async () => {
    const { session } = await buildNetworkFixture();
    const ghost = await layerRowsFor(session, layerAddress('net', 'ghost'));
    expect(ghost.ok === false && ghost.reason).toBe('unknown-view');
  });

  it('the window rides through and only the clauses reaching the layer narrow it', async () => {
    const { session, view } = await buildNetworkFixture();
    await view.emit(layerAddress('net', 'edges'), { rawValue: 5, encoding: { kind: 'point', field: 'weight' } });
    // the edges layer's OWN clause does not narrow its own rows; the nodes are a sibling with no default edge — untouched
    const edges = await layerRowsFor(session, layerAddress('net', 'edges'));
    expect(edges.ok && [edges.count, edges.clauses]).toEqual([EDGES.length, []]);
    const nodes = await layerRowsFor(session, layerAddress('net', 'nodes'), { offset: 1 });
    expect(nodes.ok && [nodes.count, nodes.start, nodes.rows.length, nodes.clauses]).toEqual([NODES.length, 1, NODES.length - 1, []]);
    // a synchronous fake serves too — the door is structural
    const sync = await layerRowsFor({ viewQuery: () => ({ ok: false as const, reason: 'engine' as const, rejected: 'no' }) }, 'x');
    expect(sync).toEqual({ ok: false, reason: 'engine', rejected: 'no' });
  });
});

/**
 * A LAYER'S BINDINGS ON THE WIRE: `LayerView.initial` is the
 * map the layer declares and draws, and the adapter's fold carries it under
 * the layer's ADDRESS — the same key the library's own fold uses, which is
 * where `boundField` reads it. `LayerView.fits` is the plane's judgement over
 * the LAYER's table, mirrored from `ViewView.fits`.
 */
describe("LayerView.initial / .fits — the layer's bindings and verdicts ride", () => {
  it('over a REAL session each layer carries its declared map and its own verdicts, and the fold is keyed by address', async () => {
    const { view } = await buildNetworkFixture();
    const state = view.getState();
    const [nodes, edges] = state.views.find((v) => v.viewId === 'net')!.layers!;
    expect([nodes!.initial, edges!.initial]).toEqual([{ size: 'size', color: 'group' }, { size: 'weight' }]);
    // the verdicts are the LAYER's table's: no edges column is a candidate for a nodes channel
    expect(Object.keys(nodes!.fits!)).toEqual(['x', 'y', 'size', 'color']);
    expect(nodes!.fits!['color']!.map((f) => f.field)).toEqual(['id', 'size', 'group']);
    expect(edges!.fits!['y']!.find((f) => f.field === 'source')!.because).toBe('"source" is string; the y channel of a line needs a number');
    // and the same maps ride in the fold under `viewId~layerId`, which is what a chart resolves through
    expect(state.encodings[layerAddress('net', 'nodes')]).toEqual({ size: 'size', color: 'group' });
    expect(state.effectiveEncodings![layerAddress('net', 'edges')]).toEqual({ size: 'weight' });
    expect(boundField(state.encodings[layerAddress('net', 'edges')] ?? {}, 'size', 'WRONG')).toBe('weight');
  });

  it('the poll mapper keeps a well-formed map and drops a malformed one ALONE — the layer still names its table and channels', () => {
    const raw = {
      records: [],
      views: [
        {
          viewId: 'net',
          actor: 'user',
          layers: [
            { layerId: 'nodes', table: 'nodes', chartKind: 'point', channels: ['x'], initial: { x: 'size', y: 7 }, fits: { x: [{ field: 'size', ok: true }, { field: 'id', ok: false, because: 'no' }, 'nonsense'] } },
            { layerId: 'edges', table: 'edges', chartKind: 'line', channels: ['x'], initial: 'not a map', fits: 'not a map' },
            { layerId: 'bare', table: 'edges', chartKind: 'line', channels: ['x'], initial: null, fits: null },
            { layerId: 'listy', table: 'edges', chartKind: 'line', channels: ['x'], initial: [], fits: [] },
          ],
        },
      ],
      cursor: null,
      head: null,
    } as unknown as RawPollState;
    const layers = mapPollState(raw).views[0]!.layers!;
    // a non-string field inside the map is dropped, the rest of the map stands
    expect(layers[0]!.initial).toEqual({ x: 'size' });
    expect(layers[0]!.fits).toEqual({ x: [{ field: 'size', ok: true }, { field: 'id', ok: false, because: 'no' }] });
    // a map that is not a map at all is dropped on its own line, and the declared facts survive
    expect(layers[1]).toEqual({ layerId: 'edges', table: 'edges', chartKind: 'line', channels: ['x'] });
    expect(layers[2]).toEqual({ layerId: 'bare', table: 'edges', chartKind: 'line', channels: ['x'] });
    // a LIST is not a map: `initial` is dropped, and an empty verdict map is honest — nothing was judged
    expect(layers[3]).toEqual({ layerId: 'listy', table: 'edges', chartKind: 'line', channels: ['x'], fits: {} });
  });

  it("a thin wire with no top-level `encodings` still folds a layer's axes under its address — and one with no layers is byte-identical", () => {
    const withLayers = {
      records: [],
      views: [
        { viewId: 'net', actor: 'user', encodings: {}, layers: [{ layerId: 'nodes', table: 'nodes', chartKind: 'point', channels: ['size'], initial: { size: 'size' } }, { layerId: 'bare', table: 'edges', chartKind: 'line', channels: ['x'] }] },
        { viewId: 'sheet', actor: 'user', encodings: { x: 'id' } },
      ],
      cursor: null,
      head: null,
    } as unknown as RawPollState;
    expect(mapPollState(withLayers).encodings).toEqual({ sheet: { x: 'id' }, [layerAddress('net', 'nodes')]: { size: 'size' } });
    const plain = { records: [], views: [{ viewId: 'sheet', actor: 'user', encodings: { x: 'id' } }], cursor: null, head: null } as unknown as RawPollState;
    expect(mapPollState(plain).encodings).toEqual({ sheet: { x: 'id' } });
  });

  it('a layer of edges says which way they point, when the relations do', async () => {
    const [from, to] = NETWORK_RELATIONS;
    const ends = { source: 'target', target: 'source', labels: { source: 'the other end', target: 'one end of the tie' } };
    const { session, view } = await buildNetworkFixture({ relations: [{ ...from!, end: 'target' }, { ...to!, end: 'source' }] });
    const [nodes, edges] = view.getState().views[0]!.layers!;
    expect(edges!.ends).toEqual(ends);
    expect(nodes).not.toHaveProperty('ends');
    // a polled wire that serves the relations says the same, and an older one says nothing
    const { views, relations } = await session.overview();
    const wire = (extra: object) => mapPollState({ records: [], views, cursor: null, head: null, ...extra } as unknown as RawPollState).views[0]!.layers![1]!;
    expect(wire({ relations }).ends).toEqual(ends);
    for (const none of [{}, { relations: 'none' }, { relations: [null, {}, { ...relations[0], from: null }, { ...relations[0], to: { table: 'nodes' } }, relations[1]] }]) expect(wire(none)).not.toHaveProperty('ends');
    const { view: undirected } = await buildNetworkFixture({ relations: NETWORK_RELATIONS });
    for (const layer of undirected.getState().views[0]!.layers!) expect(layer).not.toHaveProperty('ends');
  });
});
