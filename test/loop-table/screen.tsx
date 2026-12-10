/**
 * THE SCREEN, as a host draws it: every part is a real component of `ui/src`, fed from the
 * store's state and from the session's own reads.
 *
 * A chart goes the whole way: `session.viewQuery` (the rows that reach the view) →
 * `viewFrameFor` (its axes) → `selectionForView` (what it holds and what reaches it) →
 * `bindRenderer(...).update(state)` → the DOM. It is mounted ONCE and stays mounted through the
 * act, as on a person's screen, so what a chart keeps for itself (a drag's band, a sort) is on
 * the picture. A panel is the component rendered with the store's state. The answer is one HTML
 * string per part, so two screens can be compared part by part.
 */
import { createElement, type ReactElement } from 'react';
import { cleanup, render } from '@testing-library/react';
import {
  BranchMap,
  BranchPill,
  CommitLog,
  FdrLedger,
  GapsPanel,
  NoteCell,
  ReadinessPanel,
  SavedSelections,
  SelectionChips,
  TimeTravelBar,
  VizCockpit,
  barRenderer,
  bindRenderer,
  heatmapRenderer,
  linkablesOf,
  mentionWorldOf,
  scatterRenderer,
  selectionForView,
  sheetFrozenOf,
  sheetHiddenOf,
  sheetOrderOf,
  sheetSortOf,
  tableRenderer,
  timeTravelOf,
  viewFrameFor,
  type BoundRenderer,
  type RenderState,
  type RenderRow,
  type Renderer,
  type RendererCallbacks,
  type SessionViewState,
  type ViewFrameRequest,
} from '../../ui/src/index.js';
import type { ChartEmission } from 'vizfootprint/selection';
import { ChartEditor as Editor } from '../../ui/src/editor/index.js';
import { LinkMatrix } from '../../ui/src/links/index.js';
import { TABLE, type CHARTS, type ChartId, type World } from './world.js';

const SIZE = { width: 400, height: 300 };
const COLUMNS = ['id', 'region', 'product', 'units', 'price'];

const RENDERERS: Readonly<Record<(typeof CHARTS)[ChartId], (world: World) => Renderer>> = {
  scatter: (world) => scatterRenderer({ brushAxis: world.scatterBrushAxis }),
  bar: () => barRenderer(),
  table: () => tableRenderer({ columns: COLUMNS, idField: 'id' }),
  heatmap: () => heatmapRenderer(),
};

/** The host's own aggregation: a bar counts rows per category, a heat map per cell. A renderer never counts. */
function hostRows(kind: (typeof CHARTS)[ChartId], rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>): RenderRow[] {
  if (kind === 'bar') {
    const field = encodings['category'] ?? 'category';
    const counts = new Map<unknown, number>();
    for (const row of rows) counts.set(row[field], (counts.get(row[field]) ?? 0) + 1);
    return [...counts].map(([value, count]) => ({ [field]: value, count }));
  }
  if (kind === 'heatmap') {
    const x = encodings['x'] ?? 'x';
    const y = encodings['y'] ?? 'y';
    const counts = new Map<string, { x0: number; x1: number; y: unknown; count: number }>();
    for (const row of rows) {
      const x0 = Math.floor(Number(row[x]) / 2) * 2;
      const key = `${String(x0)}|${String(row[y])}`;
      const cell = counts.get(key) ?? { x0, x1: x0 + 2, y: row[y], count: 0 };
      cell.count += 1;
      counts.set(key, cell);
    }
    return [...counts.values()];
  }
  return rows.map((row) => ({ ...row }));
}

/**
 * jsdom ships no PointerEvent, so a pointer event would carry no `clientX` and a drag would
 * measure nothing. The same stand-in `ui/src/charts/charts.test.tsx` uses: a MouseEvent with an id.
 */
if (typeof window.PointerEvent === 'undefined') {
  class PointerEventStandIn extends MouseEvent {
    readonly pointerId: number;
    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params);
      this.pointerId = params.pointerId ?? 1;
    }
  }
  (window as unknown as { PointerEvent: typeof PointerEventStandIn }).PointerEvent = PointerEventStandIn;
}

/** Two timer turns: React's scheduler flushes a renderer's update on a macrotask. */
export async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
}

/** What the mounted charts said to their host since the screen opened. */
export interface Heard {
  readonly emissions: ChartEmission[];
  hovers: number;
}

export interface MountedChart {
  readonly el: HTMLElement;
  readonly bound: BoundRenderer;
}

/** What a renderer is handed for one view: the rows that reach it, its bindings, its selection, its axes. */
async function renderStateOf(world: World, state: SessionViewState, viewId: string): Promise<RenderState> {
  const kind = world.charts[viewId]!;
  const view = state.views.find((v) => v.viewId === viewId);
  const encodings = state.effectiveEncodings?.[viewId] ?? state.encodings[viewId] ?? {};
  const answer = await world.session.viewQuery({ viewId });
  const rows = hostRows(kind, (answer.ok ? answer.rows : []) as readonly RenderRow[], encodings);
  const frame =
    kind === 'scatter'
      ? await viewFrameFor(world.session, { viewId, table: TABLE, chartKind: kind, encodings, columns: state.columns as ViewFrameRequest['columns'], ...(view?.frame !== undefined ? { frame: view.frame } : {}) })
      : {};
  return {
    rows,
    encodings,
    ...(kind === 'table' && { arrangement: state.layouts?.[`table:${viewId}`] ?? {} }),
    selection: selectionForView(state.selections, viewId, 'intersect', state.links, state.cleared),
    hover: null,
    theme: {},
    size: SIZE,
    ...(view?.annotations !== undefined ? { annotations: view.annotations, removeAnnotation: (id: string) => { void world.store.removeAnnotation!(viewId, id); } } : {}),
    ...(Object.keys(frame).length > 0 ? { frame } : {}),
    // the range the view shows, as the session serves it (a host hands it on; the chart draws it)
    ...(view?.window !== undefined ? { window: view.window } : {}),
    ...(view?.windowNote !== undefined ? { windowNote: view.windowNote } : {}),
    // the order the view is asked to show its rows in, as the session serves it (the table draws it over its arrangement)
    ...(kind === 'table' && view?.sort !== undefined && { sort: view.sort }),
    ...(kind === 'table' && view?.sortNote !== undefined && { sortNote: view.sortNote }),
  };
}

/** One component, rendered in the document and read back as HTML. */
function markup(element: ReactElement): string {
  const { container } = render(element);
  const html = container.innerHTML;
  cleanup();
  return html;
}

/** The parts of the screen that are not charts, each a real component over the store's state. */
function panels(state: SessionViewState): Record<string, string> {
  const labels = Object.fromEntries(state.views.map((v) => [v.viewId, v.label ?? v.viewId]));
  const parts: Record<string, string> = {
    'selection chips': markup(createElement(SelectionChips, { selections: state.selections, cleared: state.cleared ?? [], ...(state.links !== undefined ? { links: state.links } : {}), labels })),
    'commit log': markup(createElement(CommitLog, { commits: state.commits })),
    'time bar': markup(createElement(TimeTravelBar, { model: timeTravelOf(state), viewingPast: state.viewingPast, ...(state.notJudged !== undefined ? { notJudged: state.notJudged } : {}) })),
    // the same bar in Present mode, the guided tour, which is where a bookmark's name is drawn
    'bookmark tour': markup(createElement(TimeTravelBar, { model: timeTravelOf(state), viewingPast: state.viewingPast, mode: 'present' })),
    'branch map': markup(createElement(BranchMap, { commits: state.commits, cursor: state.cursor, head: state.head, bookmarks: state.bookmarks, paths: state.paths.list, archivedPaths: state.paths.archivedList ?? [], showArchived: true })),
    'path pill': markup(createElement(BranchPill, { paths: state.paths })),
    'saved selections': markup(createElement(SavedSelections, { saved: state.saved, selections: state.selections, labels })),
    'analyses': markup(createElement(ReadinessPanel, { analyses: state.readiness })),
    'gaps': markup(createElement(GapsPanel, { gaps: state.gaps })),
    'ledger': markup(createElement(FdrLedger, { ledger: state.ledger })),
    'layout': markup(createElement(VizCockpit, { layout: state.layout, charts: state.views.map((v) => ({ id: v.viewId, title: v.label ?? v.viewId, render: () => null })) })),
    // the Sheet reads its arrangement through these four readers; the grid itself needs a measured viewport, which jsdom does not have
    'sheet arrangement': JSON.stringify({ sort: sheetSortOf(state.layouts, 'products'), hidden: sheetHiddenOf(state.layouts, 'products'), order: sheetOrderOf(state.layouts, 'products'), frozen: sheetFrozenOf(state.layouts, 'products') }),
  };
  if (state.links !== undefined) parts['link matrix'] = markup(createElement(LinkMatrix, { graph: state.links, labels }));
  for (const view of state.views) parts[`editor of ${view.viewId}`] = markup(createElement(Editor, { view, ...(state.links !== undefined ? { links: state.links } : {}), labels }));
  for (const note of state.notes ?? []) {
    parts[`note ${note.id}`] = markup(createElement(NoteCell, { note, world: mentionWorldOf(state), linkables: linkablesOf(state), onDescribe: async () => ({ ok: true as const }) }));
  }
  return parts;
}

export type Screen = Readonly<Record<string, string>>;

/** A screen that stays open through an act, as a person's does: its charts keep what they hold. */
export interface LiveScreen {
  readonly heard: Heard;
  chart(viewId: string): MountedChart;
  /** Wait for everything the charts asked of the store. */
  idle(): Promise<void>;
  /** The host's re-read and re-draw: one HTML string per part, each chart pushed the state it now draws. */
  draw(): Promise<Screen>;
  close(): void;
}

/**
 * Open the screen over a world. Every chart is mounted once and wired to the store the way a
 * host wires it: `emit` lands the selection, `navigate` asks for the view, `hover` is counted.
 */
export function openScreen(world: World): LiveScreen {
  const heard: Heard = { emissions: [], hovers: 0 };
  const pending: Promise<unknown>[] = [];
  const mounted = new Map<string, MountedChart>();
  for (const [viewId, kind] of Object.entries(world.charts)) {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const callbacks: RendererCallbacks = {
      emit: (emission) => {
        heard.emissions.push(emission);
        pending.push(world.store.emit(viewId as never, emission));
      },
      hover: () => {
        heard.hovers += 1;
      },
      onArrange: ({ property, value }) => {
        pending.push(world.store.setLayoutNote({ scope: `${kind}:${viewId}`, prop: property, value, words: `${viewId}: ${property} = ${value}` }));
      },
      // the host owns the picker: `reencode` has a row of its own, made through the store
      reencodeRequest: () => {},
      navigate: (viewState) => {
        pending.push(world.store.navigate(viewId, viewState));
      },
    };
    const result = bindRenderer(RENDERERS[kind](world), el, { viewId, callbacks });
    if (!result.ok) throw new Error(`the ${kind} renderer did not bind`);
    mounted.set(viewId, { el, bound: result.view });
  }

  async function idle(): Promise<void> {
    await settle();
    while (pending.length > 0) await Promise.all(pending.splice(0));
  }

  async function draw(): Promise<Screen> {
    await idle();
    await world.store.refresh();
    const state = world.store.getState();
    for (const [viewId, chart] of mounted) chart.bound.update(await renderStateOf(world, state, viewId));
    await settle();
    const parts: Record<string, string> = {};
    for (const [viewId, chart] of mounted) parts[`chart ${viewId}`] = chart.el.innerHTML;
    return { ...parts, ...panels(state) };
  }

  return {
    heard,
    chart: (viewId) => {
      const chart = mounted.get(viewId);
      if (chart === undefined) throw new Error(`the screen draws no chart ${viewId}`);
      return chart;
    },
    idle,
    draw,
    close: () => {
      for (const chart of mounted.values()) {
        chart.bound.unmount();
        chart.el.remove();
      }
    },
  };
}
