/**
 * THE HOVER FIXTURE, THE REAL WAY: a declared dashboard over one KEYED table
 * (so the session's own row ids are the `id` cells), the store, the session's
 * row door per view and per layer, the frame door for the stack, and the HOST'S
 * side of the transform-ownership rule — it groups the rows into bars and bins
 * and lists each mark's row ids, because a chart never counts.
 *
 * Six rows. Every mark below is pinned by these numbers:
 *
 * | row | region | t | v | s |   line bucket   | bar   | bin     |
 * |-----|--------|---|---|---|-----------------|-------|---------|
 * | r1  | East   | 0 | 1 | a | a@0 (with r2)   | East  | 0–2     |
 * | r2  | East   | 0 | 3 | a | a@0 (with r1)   | East  | 0–2     |
 * | r3  | East   | 2 | 2 | a | a@2             | East  | 2–4     |
 * | r4  | West   | 3 | 5 | b | b@3             | West  | 2–4     |
 * | r5  | West   | 6 | 4 | b | b@6             | West  | 4–6     |
 * | r6  | North  | 4 | 6 | b | b@4             | North | 4–6     |
 *
 * Test-only (`*.coverage.helpers.*` is outside the coverage gate, like the
 * other helpers in this folder).
 */
import { renderFieldLabelsOn } from '../charts/fieldLabels.js';
import { vi, type Mock } from 'vitest';
import { buildDashboard } from 'vizfootprint/agent';
import { equalWidthBins } from 'vizfootprint/data';
import { createSessionView, frameFor, layerRowsFor, sessionSource } from '../adapter/index.js';
import { layerAddress } from './index.js';
import { barRenderer, histogramRenderer, lineRenderer, scatterRenderer } from './renderers.js';
import { RENDERER_PROTOCOL_VERSION, type MountedRenderer, type RenderLayer, type RenderRow, type RenderState, type Renderer, type RendererCallbacks, type ResolvedChannel } from './types.js';
import { emptySelection } from './selection.js';

export const ROWS: readonly Record<string, unknown>[] = [
  { id: 'r1', region: 'East', t: 0, v: 1, s: 'a' },
  { id: 'r2', region: 'East', t: 0, v: 3, s: 'a' },
  { id: 'r3', region: 'East', t: 2, v: 2, s: 'a' },
  { id: 'r4', region: 'West', t: 3, v: 5, s: 'b' },
  { id: 'r5', region: 'West', t: 6, v: 4, s: 'b' },
  { id: 'r6', region: 'North', t: 4, v: 6, s: 'b' },
];
const REGIONS = ['East', 'West', 'North'];
export const SIZE = { width: 480, height: 320 };
const COLUMNS = { id: { type: 'string', role: 'identifier' }, region: { type: 'string', role: 'dimension' }, t: { type: 'number', role: 'measure' }, v: { type: 'number', role: 'measure' }, s: { type: 'string', role: 'dimension' } };
const POINT_LAYERS = [
  { layerId: 'pts', table: 'd', chartKind: 'point', channels: ['x', 'y'], initial: { x: 't', y: 'v' } },
  { layerId: 'trend', table: 'd', chartKind: 'line', channels: ['x', 'y'], initial: { x: 't', y: 'v' } },
];

/** The dashboard, its session and the store a host reads it through. `typed` declares the column types; otherwise the rows are untyped inline rows. */
export async function openDashboard(typed: boolean) {
  const session = buildDashboard({
    meta: { title: 'hover' },
    data: { d: { rows: ROWS as Record<string, unknown>[], key: 'id', ...(typed ? { columns: COLUMNS } : {}) } },
    defaultTable: 'd',
    actors: { scatter: { actor: 'user' }, line: { actor: 'user' }, bars: { actor: 'user' }, hist: { actor: 'user' }, stack: { actor: 'user' } },
    encodings: [
      { viewId: 'scatter', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 't', y: 'v' } },
      { viewId: 'line', chartKind: 'line', channels: ['x', 'y', 'color'], initial: { x: 't', y: 'v', color: 's' } },
      { viewId: 'bars', chartKind: 'bar', channels: ['category'], initial: { category: 'region' } },
      { viewId: 'hist', chartKind: 'histogram', channels: ['x'], initial: { x: 't' } },
      { viewId: 'stack', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 't', y: 'v' }, layers: POINT_LAYERS },
    ],
  } as never).createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  await store.refresh();
  return { session, store };
}

type Session = Awaited<ReturnType<typeof openDashboard>>['session'];

/** One view's rows through the session's one row door, each with the row id the session minted for it. */
async function idRows(session: Session, address: string): Promise<readonly { readonly row: RenderRow; readonly id: string }[]> {
  const answer = await layerRowsFor(session, address);
  if (!answer.ok) throw new Error(answer.rejected);
  return answer.rows.map((row, i) => ({ row, id: answer.rowIds[i]! }));
}

/** The host's rows for each plain view: as the session gave them for the point views, and AGGREGATED with their row ids listed for the bars and the bins. */
export async function viewRows(session: Session): Promise<Readonly<Record<'scatter' | 'line' | 'bars' | 'hist', readonly RenderRow[]>>> {
  const scatter = await idRows(session, 'scatter');
  const line = await idRows(session, 'line');
  const bars = await idRows(session, 'bars');
  const hist = await idRows(session, 'hist');
  // the edges are the host's, over every row; a row sits in the bin it opens, the last bin closed
  const edges = equalWidthBins(hist.map((r) => r.row['t'] as number), { buckets: 3 }).bins.map((bin) => ({ x0: Number(bin.x0), x1: Number(bin.x1) }));
  const inBin = (t: number, i: number): boolean => t >= edges[i]!.x0 && (t < edges[i]!.x1 || (i === edges.length - 1 && t <= edges[i]!.x1));
  return {
    scatter: scatter.map((r) => r.row),
    line: line.map((r) => r.row),
    bars: REGIONS.map((region) => {
      const members = bars.filter((r) => r.row['region'] === region);
      return { region, count: members.length, rowIds: members.map((r) => r.id) };
    }),
    hist: edges.map((bin, i) => {
      const members = hist.filter((r) => inBin(r.row['t'] as number, i));
      return { x0: bin.x0, x1: bin.x1, count: members.length, rowIds: members.map((r) => r.id) };
    }),
  };
}

/** The stack's two layers (each through its own address) and the frame door's fold for them. */
export async function stackState(session: Session, store: Awaited<ReturnType<typeof openDashboard>>['store']): Promise<{ readonly layers: readonly RenderLayer[]; readonly frame: Readonly<Record<string, ResolvedChannel>> }> {
  const layers: RenderLayer[] = [];
  // each layer as a host builds it: its rows, and the words declared for what it draws (protocol 2.3)
  for (const l of POINT_LAYERS) layers.push({ layerId: l.layerId, table: 'd', rows: (await idRows(session, layerAddress('stack', l.layerId))).map((r) => r.row), encodings: l.initial, ...renderFieldLabelsOn(store.getState().columns, 'd', l.initial) });
  const view = store.getState().views.find((v) => v.viewId === 'stack')!;
  const frame = await frameFor(session, { viewId: 'stack', layers: POINT_LAYERS.map((l) => ({ layerId: l.layerId, table: 'd', chartKind: l.chartKind, encodings: l.initial })), columns: store.getState().columns, frame: view.frame });
  return { layers, frame };
}

/** A callback bundle whose every verb is a spy, with the given `emit`. */
export function spies(emit: RendererCallbacks['emit'] = vi.fn()): RendererCallbacks & { readonly hover: Mock<RendererCallbacks['hover']>; readonly emit: RendererCallbacks['emit'] } {
  return { emit, hover: vi.fn<RendererCallbacks['hover']>(), reencodeRequest: vi.fn(), navigate: vi.fn() };
}

/** Mount a renderer into a fresh element in the document. */
export function mount(renderer: Renderer, viewId: string, callbacks: RendererCallbacks, layers?: Readonly<Record<string, RendererCallbacks>>): { readonly el: HTMLElement; readonly mounted: MountedRenderer } {
  const el = document.body.appendChild(document.createElement('div'));
  return { el, mounted: renderer.mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId, callbacks, ...(layers === undefined ? {} : { layers }) }) };
}

/** A whole frame for one view, under a given hover. */
export function stateOf(viewId: string, rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>, hover: readonly string[] | null, extra: Partial<RenderState> = {}): RenderState {
  return { rows, encodings, selection: emptySelection(viewId), hover, theme: {}, size: SIZE, ...extra };
}

export const ENCODINGS = {
  scatter: { x: 't', y: 'v' },
  line: { x: 't', y: 'v', color: 's' },
  bars: { category: 'region' },
  hist: { x: 't' },
} as const;

export type Kind = 'scatter' | 'line' | 'bars' | 'hist';
export const RENDERERS: Readonly<Record<Kind, () => Renderer>> = {
  scatter: () => scatterRenderer(),
  line: () => lineRenderer({ selectSeries: true, legend: false }),
  bars: () => barRenderer(),
  hist: () => histogramRenderer(),
};

/** Draw one plain view under a hover, through its factory, over the session's rows (`rowsOf` edits them first). */
export async function drawn(kind: Kind, typed: boolean, hover: readonly string[] | null, rowsOf?: (rows: readonly RenderRow[]) => readonly RenderRow[]) {
  const { session } = await openDashboard(typed);
  const rows = (await viewRows(session))[kind];
  const callbacks = spies();
  const view = mount(RENDERERS[kind](), kind, callbacks);
  const paint = (keys: readonly string[] | null, edit = rowsOf): void => view.mounted.update(stateOf(kind, edit ? edit(rows) : rows, ENCODINGS[kind], keys));
  paint(hover);
  return { ...view, callbacks, paint };
}
