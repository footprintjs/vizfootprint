// @vitest-environment jsdom
/**
 * THE MOVE ONTO THE LAYER PORT CHANGES NO MARKUP.
 *
 * Each case below is drawn and its markup (and, for a hello, its capabilities)
 * is fingerprinted: sha-256 and byte length, kept in `__snapshots__`. The
 * fingerprints were CAPTURED ON MAIN (4.10.0, before the port existed), in a
 * commit of their own, so the equality after the move is proven, not asserted.
 * A fingerprint is enough to prove equality; to see a difference, draw the
 * case on both commits and compare the markup.
 *
 * | case                                   | door                     | today (main)                 | after the move   |
 * |----------------------------------------|--------------------------|------------------------------|------------------|
 * | each of the five kinds alone           | its single-mark renderer | drawn on its own extents     | the same bytes   |
 * | each kind alone, hover on              | its single-mark renderer | hovered marks outlined       | the same bytes   |
 * | each kind alone, a declared y          | its single-mark renderer | a stack of one (`plainView`) | the same bytes   |
 * | a scatter with a warning, list / badge | single-mark renderer     | the warning collection       | the same bytes (the badge's button since marked `data-vzf-disclosure=""`, 23 bytes, re-captured) |
 * | a plain view a layer law refuses       | single-mark renderer     | refused in words             | the same words   |
 * | each kind as one layer, no frame       | `layeredRenderer`        | drawn on its own extents     | the same bytes   |
 * | each kind as one layer, merged frame   | `layeredRenderer`        | drawn on the frame's scales  | the same bytes   |
 * | bar + line on one band; line + point on one run; two bars on one band | `layeredRenderer` | one frame | the same bytes |
 * | the two-axis figure (bar left, line right) | `layeredRenderer`    | two scales, the sentence     | re-captured for F2's measured caption span and wrapping styles (+81 bytes) |
 * | a stack, hover on                      | `layeredRenderer`        | hovered marks outlined       | the same bytes   |
 * | a stack with a warning, list / badge   | `layeredRenderer`        | the warning collection       | the same bytes (the badge's marker as above, re-captured) |
 * | a line with a series key and selection | `layeredRenderer`        | the key beside the plot      | the same bytes   |
 * | every stack refusal (17 sentences)     | `layeredRenderer`        | refused in words             | the same words   |
 * | the hello of a frame per mark and spec | `layeredRenderer`        | capabilities from the specs  | the same flags   |
 * | bar + line and line + point, typed and untyped inline rows | buildDashboard → store → frameFor → `layeredRenderer` | one frame | the same bytes |
 *
 * Every brushing chart draws its keyboard brush edges since the keyboard path (`.vzf-brush-keys`); the
 * markup is fingerprinted with them removed (`withoutBrushEdges`), so these pins still prove the rest; and
 * a root that holds those controls is a `group`, not an `img` (an image's children are presentational), so the scatter's and the line's fingerprints were taken again; with that one attribute put back to `img` they are the earlier ones.
 * The brush's own markup is pinned in `../../primitives/brushKeys.test.tsx`.
 * A scatter and a line on a run of numbers draw the window's keyboard control since a person's zoom
 * (`.vzf-window-keys-group`); the markup is fingerprinted with it removed too (`withoutWindowKeys`), and
 * its own markup is pinned in `../../charts/window/windowGestures.test.tsx`.
 * Every chart marks the places that name a column (`data-vzf="axis-title"`, `"legend"`, with `data-field`) since a
 * look at a whole column can be shown; the markup is fingerprinted with those attributes removed
 * (`withoutColumnHooks`), and the hooks are pinned in `../../pointer/columnLook.charts.test.tsx`.
 * An id is fingerprinted as a name (`idNames`): the warning badge names its list with React's `useId`, whose
 * value is a count of every `useId` mounted before it, so the two badge pins were taken again with the
 * name written `id-1`; with the name they held put back (`:ri:` and `:r1d:`) they are the earlier pins.
 */
import { createHash } from 'node:crypto';
import { withoutBrushEdges } from '../../primitives/brushEdges.coverage.helpers.js';
import { withoutWindowKeys } from '../../charts/window/windowKeys.coverage.helpers.js';
import { withoutColumnHooks } from '../../charts/columnHooks.coverage.helpers.js';
import { idNames } from '../../primitives/idNames.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource } from '../../adapter/sessionView.js';
import { frameFor, type FrameRequest } from '../../adapter/frame.js';
import {
  barRenderer,
  boxPlotRenderer,
  emptySelection,
  histogramRenderer,
  layeredRenderer,
  lineRenderer,
  RENDERER_PROTOCOL_VERSION,
  scatterRenderer,
  type Renderer,
  type RendererCallbacks,
  type RenderLayer,
  type RenderRow,
  type RenderState,
  type ResolvedChannel,
} from '../index.js';

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((f) => f());
  document.body.innerHTML = '';
});

const callbacks = (): RendererCallbacks => ({ emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() });
const shared = (scale: 'quantitative' | 'categorical' | 'temporal', domain: unknown, more: Record<string, unknown> = {}): ResolvedChannel =>
  ({ mode: 'shared', basis: 'table', guide: 'merged', scale, domain, ...more }) as ResolvedChannel;
const independent = (more: Record<string, unknown> = {}): ResolvedChannel => ({ mode: 'independent', guide: 'per-layer', ...more }) as ResolvedChannel;

// ── rows, one set per mark ────────────────────────────────────────────────────

const POINTS: readonly RenderRow[] = [{ id: 'p1', x: 1, y: 3 }, { id: 'p2', x: 2, y: 7 }, { id: 'p3', x: 4, y: 5 }];
const ZERO_POINTS: readonly RenderRow[] = [...POINTS, { id: 'p4', x: 5, y: 0 }];
const LINE: readonly RenderRow[] = [{ id: 'l1', x: 1, y: 2 }, { id: 'l2', x: 2, y: 6 }, { id: 'l3', x: 4, y: 4 }];
const BAND_LINE: readonly RenderRow[] = [{ id: 'l1', k: 'A', y: 20 }, { id: 'l2', k: 'B', y: 60 }];
const SERIES: readonly RenderRow[] = [
  { id: 's1', x: 1, y: 2, region: 'West' }, { id: 's2', x: 3, y: 5, region: 'West' },
  { id: 's3', x: 1, y: 4, region: 'East' }, { id: 's4', x: 3, y: 1, region: 'East' },
];
const BARS: readonly RenderRow[] = [{ k: 'A', count: 40, bright: 10, rowIds: ['r1', 'r2'] }, { k: 'B', count: 90, bright: 30, rowIds: ['r3'] }];
const BARS_TWO: readonly RenderRow[] = [{ k: 'A', count: 20 }, { k: 'C', count: 50 }];
const BINS: readonly RenderRow[] = [{ x0: 0, x1: 10, count: 4, rowIds: ['r1'] }, { x0: 10, x1: 20, count: 9, rowIds: ['r2'] }];
const BOXES: readonly RenderRow[] = [
  { category: 'A', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 5, outliers: [9], count: 4 },
  { category: 'B', q1: 5, median: 6, q3: 7, whiskerLo: 4, whiskerHi: 8, outliers: [], count: 4 },
];

const L = (layerId: string, rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>): RenderLayer => ({ layerId, table: 't', rows, encodings });
const pointLayer = (id = 'p', rows = POINTS): RenderLayer => L(id, rows, { x: 'x', y: 'y' });
const lineLayer = (id = 'l'): RenderLayer => L(id, LINE, { x: 'x', y: 'y' });
const barLayer = (id = 'b', rows = BARS): RenderLayer => L(id, rows, { category: 'k', y: 'count' });
const binLayer = (id = 'h'): RenderLayer => L(id, BINS, { x: 'x0', y: 'count' });
const boxLayer = (id = 'x'): RenderLayer => L(id, BOXES, { x: 'category', y: 'median' });

const RUN = { x: shared('quantitative', [0, 5]), y: shared('quantitative', [0, 10]) };
const BAND = { category: shared('categorical', ['A', 'B']), x: shared('categorical', ['A', 'B']), y: shared('quantitative', [0, 100]) };

// ── drawing ───────────────────────────────────────────────────────────────────

interface Drawn { readonly html: string; readonly hello: string }

function draw(renderer: Renderer, state: Partial<RenderState>, layerIds: readonly string[] = []): Drawn {
  const el = document.createElement('div');
  document.body.append(el);
  const mounted = renderer.mount(el, {
    protocolVersion: RENDERER_PROTOCOL_VERSION,
    viewId: 'v',
    callbacks: callbacks(),
    ...(layerIds.length === 0 ? {} : { layers: Object.fromEntries(layerIds.map((id) => [id, callbacks()])) }),
  });
  cleanups.push(() => mounted.unmount());
  mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 420, height: 300 }, ...state });
  return { html: withoutBrushEdges(withoutWindowKeys(withoutColumnHooks(el))), hello: JSON.stringify(mounted.hello) };
}

type Spec = Readonly<Record<string, unknown>> & { readonly kind: string };
function stack(specs: Readonly<Record<string, Spec>>, layers: readonly RenderLayer[], frame?: Readonly<Record<string, ResolvedChannel>>, more: Partial<RenderState> & { readonly placement?: 'list' | 'badge' } = {}): Drawn {
  const { placement, ...state } = more;
  const renderer = layeredRenderer({ layers: specs as never, ...(placement === undefined ? {} : { warningPlacement: placement }) });
  return draw(renderer, { ...state, layers, ...(frame === undefined ? {} : { frame }) }, layers.map((l) => l.layerId));
}

const fingerprint = (text: string): string => `${createHash('sha256').update(text).digest('hex')} · ${String(text.length)} bytes`;

// ── the cases ─────────────────────────────────────────────────────────────────

/** A case: its name, how it is drawn, and words its markup must hold (a refusal's, a warning's), so a case cannot quietly stop being the case it names. */
type Case = readonly [name: string, drawn: () => Drawn, holds?: string];

const PLAIN: readonly Case[] = [
  ['scatter alone', () => draw(scatterRenderer(), { rows: POINTS, encodings: { x: 'x', y: 'y' } })],
  ['scatter alone, hover on', () => draw(scatterRenderer(), { rows: POINTS, encodings: { x: 'x', y: 'y' }, hover: ['p2'] })],
  ['scatter alone, a declared y', () => draw(scatterRenderer(), { rows: POINTS, encodings: { x: 'x', y: 'y' }, frame: { y: shared('quantitative', [0, 10]) } })],
  ['line alone', () => draw(lineRenderer(), { rows: LINE, encodings: { x: 'x', y: 'y' } })],
  ['line alone, hover on', () => draw(lineRenderer(), { rows: LINE, encodings: { x: 'x', y: 'y' }, hover: ['l2'] })],
  ['line alone, a declared y', () => draw(lineRenderer(), { rows: LINE, encodings: { x: 'x', y: 'y' }, frame: { y: shared('quantitative', [0, 10]) } })],
  ['bar alone, a highlighted part', () => draw(barRenderer({ highlightCountField: 'bright' }), { rows: BARS, encodings: { category: 'k', y: 'count' } })],
  ['bar alone, hover on', () => draw(barRenderer(), { rows: BARS, encodings: { category: 'k', y: 'count' }, hover: ['r1'] })],
  ['bar alone, a declared y', () => draw(barRenderer(), { rows: BARS, encodings: { category: 'k', y: 'count' }, frame: { y: shared('quantitative', [0, 100]) } })],
  ['histogram alone', () => draw(histogramRenderer(), { rows: BINS, encodings: { x: 'x0', y: 'count' } })],
  ['histogram alone, hover on', () => draw(histogramRenderer(), { rows: BINS, encodings: { x: 'x0', y: 'count' }, hover: ['r2'] })],
  ['histogram alone, a declared y', () => draw(histogramRenderer(), { rows: BINS, encodings: { x: 'x0', y: 'count' }, frame: { y: shared('quantitative', [0, 10]) } })],
  ['boxplot alone', () => draw(boxPlotRenderer(), { rows: BOXES, encodings: { x: 'category', y: 'median' } })],
  ['boxplot alone, a declared y', () => draw(boxPlotRenderer(), { rows: BOXES, encodings: { x: 'category', y: 'median' }, frame: { y: shared('quantitative', [0, 10]) } })],
  ['scatter alone, a warning as a list', () => draw(scatterRenderer(), { rows: ZERO_POINTS, encodings: { x: 'x', y: 'y' }, frame: { y: shared('quantitative', [1, 10], { transform: 'log' }) } }), 'no place for zero'],
  ['scatter alone, a warning as a badge', () => draw(scatterRenderer({ warningPlacement: 'badge' }), { rows: ZERO_POINTS, encodings: { x: 'x', y: 'y' }, frame: { y: shared('quantitative', [1, 10], { transform: 'log' }) } }), 'no place for zero'],
  ['scatter alone on a band', () => draw(scatterRenderer(), { rows: BAND_LINE, encodings: { x: 'k', y: 'y' }, frame: { x: shared('categorical', ['A', 'B']) } }), 'is a point on a band'],
  ['bar alone, bounds on its band', () => draw(barRenderer(), { rows: BARS, encodings: { category: 'k', y: 'count' }, frame: { category: shared('categorical', ['A', 'B'], { bounds: [0, 1] }) } }), 'is a band'],
  ['boxplot alone, a logarithmic y', () => draw(boxPlotRenderer(), { rows: BOXES, encodings: { x: 'category', y: 'median' }, frame: { y: shared('quantitative', [1, 10], { transform: 'log' }) } }), 'log'],
];

const KINDS = [
  ['point', () => pointLayer(), RUN],
  ['line', () => lineLayer(), RUN],
  ['bar', () => barLayer(), { category: BAND.category, y: BAND.y }],
  ['histogram', () => binLayer(), { x: shared('quantitative', [0, 20]), y: shared('quantitative', [0, 10]) }],
  ['boxplot', () => boxLayer(), { x: BAND.x, y: shared('quantitative', [0, 10]) }],
] as const;

const ALONE: readonly Case[] = KINDS.flatMap(([kind, layer, frame]): Case[] => [
  [`one ${kind} layer, no frame`, () => { const l = layer(); return stack({ [l.layerId]: { kind } }, [l]); }],
  [`one ${kind} layer, a merged frame`, () => { const l = layer(); return stack({ [l.layerId]: { kind } }, [l], frame as Readonly<Record<string, ResolvedChannel>>); }],
]);

const STACKS: readonly Case[] = [
  ['bar + line on one band', () => stack({ b: { kind: 'bar' }, l: { kind: 'line' } }, [barLayer(), L('l', BAND_LINE, { x: 'k', y: 'y' })], BAND)],
  ['line + point on one run', () => stack({ l: { kind: 'line' }, p: { kind: 'point' } }, [lineLayer(), pointLayer()], RUN)],
  ['two bars on one band', () => stack({ b: { kind: 'bar' }, c: { kind: 'bar' } }, [barLayer(), barLayer('c', BARS_TWO)], { category: shared('categorical', ['A', 'B', 'C']), y: shared('quantitative', [0, 100]) })],
  ['the two-axis figure', () => stack({ b: { kind: 'bar' }, l: { kind: 'line' } }, [barLayer(), L('l', BAND_LINE, { x: 'k', y: 'y' })], { category: BAND.category, x: BAND.x, y: independent() }), 'left is count, right is y; heights are not comparable across them'],
  ['a stack, hover on', () => stack({ l: { kind: 'line' }, p: { kind: 'point' } }, [lineLayer(), pointLayer()], RUN, { hover: ['p1', 'l3'] })],
  ['a stack with a warning as a list', () => stack({ l: { kind: 'line' }, p: { kind: 'point' } }, [lineLayer(), pointLayer('p', ZERO_POINTS)], { x: RUN.x, y: shared('quantitative', [1, 10], { transform: 'log' }) }), 'no place for zero'],
  ['a stack with a warning as a badge', () => stack({ l: { kind: 'line' }, p: { kind: 'point' } }, [lineLayer(), pointLayer('p', ZERO_POINTS)], { x: RUN.x, y: shared('quantitative', [1, 10], { transform: 'log' }) }, { placement: 'badge' }), 'no place for zero'],
  ['a line with a series key and selection', () => stack({ s: { kind: 'line', legend: ['West', 'East'], selectSeries: true, colorOf: (n: string | undefined) => (n === 'West' ? 'red' : 'blue') } }, [L('s', SERIES, { x: 'x', y: 'y', color: 'region' })], RUN)],
  ['a bar layer with a highlighted part', () => stack({ b: { kind: 'bar', highlightCountField: 'bright' } }, [barLayer()], { category: BAND.category, y: BAND.y })],
];

const REFUSED: readonly Case[] = [
  ['no layers', () => stack({}, []), 'carried no layers'],
  ['a layer with no spec', () => stack({}, [lineLayer()]), 'no mark was named'],
  ['a map layer', () => stack({ l: { kind: 'map' } }, [lineLayer()]), 'owns its own frame'],
  ['a run over bands', () => stack({ b: { kind: 'bar' }, l: { kind: 'line' } }, [barLayer(), lineLayer()], { category: BAND.category, x: RUN.x, y: BAND.y }), 'draws its x as a run'],
  ['a histogram run over bands', () => stack({ b: { kind: 'bar' }, h: { kind: 'histogram' } }, [barLayer(), binLayer()], { category: BAND.category, y: BAND.y }), 'its bins sit on a number'],
  ['a point on a band', () => stack({ p: { kind: 'point' } }, [L('p', BAND_LINE, { x: 'k', y: 'y' })], { x: BAND.x, y: BAND.y }), 'is a point on a band'],
  ['a box plot on a shared band', () => stack({ b: { kind: 'bar' }, x: { kind: 'boxplot' } }, [barLayer(), boxLayer()], { category: BAND.category, x: BAND.x, y: BAND.y }), 'is a box plot on a shared band'],
  ['a logarithmic y under bars', () => stack({ b: { kind: 'bar' } }, [barLayer()], { category: BAND.category, y: shared('quantitative', [1, 100], { transform: 'log' }) }), 'log'],
  ['a logarithmic y under a histogram', () => stack({ h: { kind: 'histogram' } }, [binLayer()], { x: shared('quantitative', [0, 20]), y: shared('quantitative', [1, 10], { transform: 'log' }) }), 'log'],
  ['a split line with its default legend', () => stack({ s: { kind: 'line' } }, [L('s', SERIES, { x: 'x', y: 'y', color: 'region' })], RUN), 'split into 2 series'],
  ['a count with no y beside a line', () => stack({ b: { kind: 'bar' }, l: { kind: 'line' } }, [L('b', BARS, { category: 'k' }), L('l', BAND_LINE, { x: 'k', y: 'y' })], BAND)],
  ['a count and a line below zero', () => stack({ b: { kind: 'bar' }, l: { kind: 'line' } }, [barLayer(), L('l', BAND_LINE, { x: 'k', y: 'y' })], { ...BAND, y: shared('quantitative', [-20, 100]) }), 'reaches below zero'],
  ['bounds a count cannot stand on', () => stack({ b: { kind: 'bar' } }, [barLayer()], { category: BAND.category, y: shared('quantitative', [0, 100], { bounds: [40, 100] }) })],
  ['a third own y', () => stack({ a: { kind: 'line' }, b: { kind: 'line' }, c: { kind: 'line' } }, [lineLayer('a'), lineLayer('b'), lineLayer('c')], { x: RUN.x, y: independent() }), 'no third'],
  ['a bar on the second scale', () => stack({ l: { kind: 'line' }, b: { kind: 'bar' } }, [L('l', BAND_LINE, { x: 'k', y: 'y' }), barLayer()], { category: BAND.category, x: BAND.x, y: independent() }), 'already takes the first scale'],
  ['a histogram with a y of its own', () => stack({ h: { kind: 'histogram' }, l: { kind: 'line' } }, [binLayer(), lineLayer()], { x: shared('quantitative', [0, 20]), y: independent() }), 'takes neither side'],
  ['a histogram whose bins are categories', () => stack({ h: { kind: 'histogram' } }, [binLayer()], { x: shared('categorical', ['0', '10']) })],
  ['a zero line under bars', () => stack({ b: { kind: 'bar' } }, [barLayer()], { category: BAND.category, y: shared('quantitative', [0, 100], { zeroGuide: true }) })],
  ['an x left to the layers', () => stack({ a: { kind: 'line' }, b: { kind: 'line' } }, [lineLayer('a'), lineLayer('b')], { x: independent(), y: RUN.y }), 'one frame has one x'],
];

const ALL_FIVE: Readonly<Record<string, Spec>> = { l: { kind: 'line' }, p: { kind: 'point' }, b: { kind: 'bar' }, h: { kind: 'histogram' }, x: { kind: 'boxplot' } };
const HELLOS: readonly Case[] = [
  ...Object.entries(ALL_FIVE).map(([id, spec]): Case => [`the hello of a ${spec.kind} frame`, () => stack({ [id]: spec }, [])]),
  ['the hello of a frame of all five', () => stack(ALL_FIVE, [])],
  ['the hello of a bar frame with a highlighted part', () => stack({ b: { kind: 'bar', highlightCountField: 'bright' } }, [])],
  ['the hello of a histogram frame with a highlighted part', () => stack({ h: { kind: 'histogram', highlightCountField: 'bright' } }, [])],
  ['the hello of a line frame that selects series', () => stack({ l: { kind: 'line', selectSeries: true } }, [])],
  ['the hello of a frame naming a map', () => stack({ m: { kind: 'map' }, l: { kind: 'line' } }, [])],
];

describe('the markup each door draws (fingerprints captured on main before the layer port)', () => {
  it.each([...PLAIN, ...ALONE, ...STACKS, ...REFUSED].map(([name, drawn, holds]) => ({ name, drawn, holds })))('$name', ({ drawn, holds }) => {
    const { html } = drawn();
    if (holds !== undefined) expect(html).toContain(holds);
    expect(fingerprint(idNames(html))).toMatchSnapshot();
  });

  it.each(HELLOS.map(([name, drawn]) => ({ name, drawn })))('$name', ({ drawn }) => {
    expect(drawn().hello).toMatchSnapshot();
  });
});

// ── the real path: a definition, a session, its store, the folded frame ────────

interface RealCase {
  readonly name: string;
  readonly rows: readonly Record<string, string | number>[];
  readonly columns: Readonly<Record<string, { readonly type: 'string' | 'number' }>>;
  readonly frame: Readonly<Record<string, { readonly mode: 'shared' }>>;
  readonly layers: readonly { readonly layerId: string; readonly table: string; readonly chartKind: string; readonly channels: readonly string[]; readonly initial: Readonly<Record<string, string>> }[];
}

const BAR_LINE: RealCase = {
  name: 'bar + line',
  rows: [{ k: 'A', count: 40, v: 30 }, { k: 'B', count: 90, v: 70 }],
  columns: { k: { type: 'string' }, count: { type: 'number' }, v: { type: 'number' } },
  frame: { category: { mode: 'shared' }, x: { mode: 'shared' }, y: { mode: 'shared' } },
  layers: [
    { layerId: 'b', table: 'data', chartKind: 'bar', channels: ['category', 'y'], initial: { category: 'k', y: 'count' } },
    { layerId: 'l', table: 'data', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'k', y: 'v' } },
  ],
};
const LINE_POINT: RealCase = {
  name: 'line + point',
  rows: [{ x: 1, y: 3 }, { x: 2, y: 7 }, { x: 4, y: 5 }],
  columns: { x: { type: 'number' }, y: { type: 'number' } },
  frame: { x: { mode: 'shared' }, y: { mode: 'shared' } },
  layers: [
    { layerId: 'l', table: 'data', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'x', y: 'y' } },
    { layerId: 'p', table: 'data', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'x', y: 'y' } },
  ],
};
const REAL = [BAR_LINE, LINE_POINT].flatMap((c) => [true, false].map((typed) => ({ ...c, typed })));

describe('the markup of a stack drawn through the real path', () => {
  it.each(REAL)('$name, typed columns: $typed', async ({ rows, columns, frame, layers, typed }) => {
    const [first] = layers;
    const session = buildDashboard({
      meta: { title: 'Stack' }, defaultTable: 'data', data: { data: { rows: [...rows], ...(typed ? { columns } : {}) } },
      actors: { v: { actor: 'user', label: 'Stack' } },
      encodings: [{ viewId: 'v', chartKind: first!.chartKind, channels: [...first!.channels], initial: first!.initial, frame, layers: layers.map((l) => ({ ...l, channels: [...l.channels] })) }],
    }).createSession({ as: 'user' });
    const store = createSessionView(sessionSource(session), { as: 'user' });
    cleanups.push(() => store.dispose());
    await store.refresh();
    const state = store.getState();
    const stacked = layers.map((layer) => ({ ...layer, channels: [...layer.channels], rows, encodings: layer.initial }));
    const folded = await frameFor(session, { viewId: 'v', columns: state.columns as FrameRequest['columns'], frame: state.views[0]!.frame!, layers: stacked });
    const drawn = stack(Object.fromEntries(layers.map((l) => [l.layerId, { kind: l.chartKind }])), stacked.map((l) => L(l.layerId, rows, l.encodings)), folded);
    expect(drawn.html).toContain('vzf-frame');
    expect(fingerprint(drawn.html)).toMatchSnapshot();
  });
});
