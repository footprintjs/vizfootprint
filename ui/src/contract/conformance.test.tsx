// @vitest-environment jsdom
/**
 * The conformance kit against a REAL scripted session (the gallery-smoke
 * discipline — a live `InteractionSession`, never a mocked loop):
 *
 *   - ALL EIGHT first-party renderers (scatter · line · bar · map · table ·
 *     histogram · heatmap · box plot) pass the full loop — the heatmap
 *     exercising the D30 cell arm — the reference claim is proven, not
 *     asserted;
 *   - a synthetic canPanZoom renderer proves the navigate-records +
 *     non-filtering arm;
 *   - a bestiary of HOSTILE renderers proves the kit actually catches every
 *     contract violation: declared transforms, version lies, garbage
 *     versions, bad emission kinds, empty renders, throwing updates, silent
 *     gestures, undeclared emission kinds, unaddressable self clauses,
 *     static re-renders, dirty unmounts, and commits that never land.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { fireEvent } from '@testing-library/dom';

// jsdom ships no PointerEvent — polyfill it as a MouseEvent subclass so the
// scatter/line brush handlers receive clientX/pointerId (charts.test.tsx pattern).
beforeAll(() => {
  if (typeof window.PointerEvent === 'undefined') {
    class PE extends MouseEvent {
      pointerId: number;
      constructor(type: string, params: PointerEventInit = {}) {
        super(type, params);
        this.pointerId = params.pointerId ?? 1;
      }
    }
    (window as unknown as { PointerEvent: typeof PE }).PointerEvent = PE;
  }
});

import { buildDashboard } from 'vizfootprint/agent';
import { equalWidthBins, recountBins, boxSummary } from 'vizfootprint/data';
import type { Cause } from 'vizfootprint/cause';
import { createSessionView, sessionSource, type SessionView } from '../adapter/sessionView.js';
import type { SessionViewState } from '../adapter/types.js';
import { runConformance, type ConformancePlan, type ConformanceReport } from './conformance.js';
import { layerAddress } from './index.js';
import { renderFieldLabelsOn } from '../charts/fieldLabels.js';
import { bindRenderer } from './bind.js';
import { selectionForView, keepPredicate, selfSelectedNeighbourhood } from './selection.js';
import {
  scatterRenderer,
  lineRenderer,
  barRenderer,
  mapRenderer,
  tableRenderer,
  histogramRenderer,
  heatmapRenderer,
  boxPlotRenderer,
  networkRenderer,
} from './renderers.js';
import {
  RENDERER_PROTOCOL_VERSION,
  type ChartEmission,
  type Renderer,
  type RendererCallbacks,
  type RendererCapabilities,
  type RenderRow,
  type RenderState,
} from './types.js';
import type { GeoFeatureCollection } from '../charts/VizMap.js';
import type { ResolvedChannel } from 'vizfootprint/def';
import { buildNetworkFixture, EDGES, NODES, WALKABLE, edgesLayer, nodesLayer } from '../adapter/network.fixture.js';
import { layeredRenderer, networkState, networkLayers, clickMark, clickWalk, type LayeredRendererOptions } from './layered.fixture.js';

// ── the scripted fixture ────────────────────────────────────────────────────────

const CATS = ['Casual', 'Formal', 'Party'] as const;
const REGIONS = ['North', 'South', 'Isles'] as const;

/** 12 deterministic rows: id/category/price/rating/date/region. */
const ROWS: RenderRow[] = Array.from({ length: 12 }, (_, i) => ({
  id: `d${String(i + 1).padStart(2, '0')}`,
  category: CATS[i % 3]!,
  price: 60 + i * 20,
  rating: (i % 5) + 1,
  date: `2026-05-${String(i + 1).padStart(2, '0')}`,
  region: REGIONS[i % 3]!,
}));

const GEO: GeoFeatureCollection = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { name: 'North' }, geometry: { type: 'Polygon', coordinates: [[[0, 6], [8, 6], [8, 10], [0, 10], [0, 6]]] } },
    { type: 'Feature', properties: { name: 'South' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [8, 0], [8, 6], [0, 6], [0, 0]]] } },
    { type: 'Feature', properties: { name: 'Isles' }, geometry: { type: 'Polygon', coordinates: [[[9, 1], [11, 1], [11, 6], [9, 6], [9, 1]]] } },
  ],
};

function cause(requestedBy: 'user' | 'agent', intent: string): Cause {
  return { requestedBy, computedBy: requestedBy, intent };
}

/** A REAL session with every fixture view declared, plus one scripted agent clause on 'other'. */
async function buildFixture(): Promise<{ view: SessionView }> {
  const dashboard = buildDashboard({
    meta: { title: 'conformance fixture' },
    data: { data: { rows: ROWS as Record<string, unknown>[] } },
    actors: {
      scatter: { actor: 'user', label: 'Price × rating' },
      line: { actor: 'user', label: 'Price over time' },
      bar: { actor: 'user', label: 'Category' },
      map: { actor: 'user', label: 'Rows by region' },
      table: { actor: 'user', label: 'Rows' },
      histogram: { actor: 'user', label: 'Price distribution' },
      heatmap: { actor: 'user', label: 'Price × category heatmap' },
      boxplot: { actor: 'user', label: 'Price by category (box plot)' },
      other: { actor: 'agent', label: 'The scripted co-driver' },
      zoomy: { actor: 'user', label: 'A pan/zoom-capable view' },
      dirty: { actor: 'user', label: 'A view with a dirty unmount' },
      clearer: { actor: 'user', label: 'A view whose gesture clears' },
      static: { actor: 'user', label: 'A view that never re-renders' },
    },
    encodings: [
      { viewId: 'scatter', chartKind: 'point', channels: ['x', 'y', 'color'], initial: { x: 'price', y: 'rating' } },
      { viewId: 'line', chartKind: 'line', channels: ['x', 'y', 'color'], initial: { x: 'date', y: 'price' } },
      { viewId: 'bar', chartKind: 'bar', channels: ['category'], initial: { category: 'category' } },
      { viewId: 'map', chartKind: 'map', channels: ['region'], initial: { region: 'region' } },
      { viewId: 'histogram', chartKind: 'histogram', channels: ['x'], initial: { x: 'price' } },
      { viewId: 'heatmap', chartKind: 'heatmap', channels: ['x', 'y'], initial: { x: 'price', y: 'category' } },
      { viewId: 'boxplot', chartKind: 'boxplot', channels: ['x', 'y'], initial: { x: 'category', y: 'price' } },
    ],
    defaultTable: 'data',
  });
  const session = dashboard.createSession({ as: 'user' });
  // one pre-existing clause from ANOTHER view, agent-authored — the loop's other voice
  await session.dispatch(
    { verb: 'filter', viewId: 'other', field: 'price', range: [40, 400], cause: cause('agent', 'scripted price window') },
    { as: 'agent' },
  );
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  return { view };
}

/**
 * The window the dated line runs navigate to. A line declares `canPanZoom: { x: true }` (its value axis
 * keeps its span), and the fixture's `date` is a column of ISO strings the session types `string` (no
 * window there), so these runs ask y — and the kit's refusal arm pins that a renderer is never asked to
 * record a window it cannot draw: `navigate-unsupported` at bind, nothing recorded.
 */
const LINE_WINDOW = { y: [60, 200] } as const;


function mountEl(): HTMLElement {
  const el = document.createElement('div');
  document.body.appendChild(el);
  return el;
}
afterEach(() => {
  document.body.innerHTML = '';
});

const SIZE = { width: 520, height: 340 };
const THEME = { '--vzf-brand': '#7c5cff' };

// HOST-owned state shaping, per view (rows crossfiltered/aggregated by the host)
/** The state a host pushes: the view's shaped rows, and the label and unit declared for the fields it draws (protocol 2.3). */
function stateFor(viewId: string, st: SessionViewState): RenderState {
  return labelled(shapeFor(viewId, st), st);
}

/** What a host spreads beside the rows: the declared words for the drawn fields, read off the session's columns for the table. */
function labelled(state: RenderState, st: SessionViewState): RenderState {
  return { ...state, ...renderFieldLabelsOn(st.columns, st.defaultTable, state.encodings) };
}

function shapeFor(viewId: string, st: SessionViewState): RenderState {
  const selection = selectionForView(st.selections, viewId);
  const keep = keepPredicate(selection);
  if (viewId === 'bar') {
    const rows = CATS.map((category) => ({ category, count: ROWS.filter((r) => r.category === category && keep(r)).length }));
    return { rows, encodings: { category: 'category' }, selection, hover: null, theme: THEME, size: SIZE };
  }
  if (viewId === 'map') {
    const rows = REGIONS.map((region) => ({ region, value: ROWS.filter((r) => r.region === region && keep(r)).length }));
    return { rows, encodings: { region: 'region' }, selection, hover: null, theme: THEME, size: SIZE };
  }
  if (viewId === 'line') {
    return { rows: ROWS.filter(keep), encodings: st.encodings['line'] ?? {}, selection, hover: null, theme: THEME, size: SIZE };
  }
  if (viewId === 'histogram') {
    // HOST-owned binning (src/data): fixed edges over ALL rows, counts under the keep
    const all = equalWidthBins(ROWS.map((r) => r.price as number));
    const rows = recountBins(all, ROWS.filter(keep).map((r) => r.price as number)).bins.map((b) => ({ ...b }));
    return { rows, encodings: st.encodings['histogram'] ?? {}, selection, hover: null, theme: THEME, size: SIZE };
  }
  if (viewId === 'heatmap') {
    // HOST-owned 2-D binning (D30): the same fixed x edges for EVERY category
    // row, counts recomputed under the keep — one row per (bucket, category)
    const all = equalWidthBins(ROWS.map((r) => r.price as number), { buckets: 4 });
    const rows = CATS.flatMap((category) =>
      recountBins(all, ROWS.filter((r) => r.category === category && keep(r)).map((r) => r.price as number)).bins.map(
        (b) => ({ x0: b.x0, x1: b.x1, y: category, count: b.count }),
      ),
    );
    return { rows, encodings: st.encodings['heatmap'] ?? {}, selection, hover: null, theme: THEME, size: SIZE };
  }
  if (viewId === 'boxplot') {
    // HOST-owned summary statistics (src/data's boxSummary): one summary per
    // category, computed over the rows that survive the OTHER views' clauses
    // (the VizBar recompute pattern, one tier up: a summary, not a count)
    const rows = CATS.flatMap((category) => {
      const summary = boxSummary(ROWS.filter((r) => r.category === category && keep(r)).map((r) => r.price as number));
      return summary ? [{ category, ...summary }] : [];
    });
    return { rows, encodings: st.encodings['boxplot'] ?? {}, selection, hover: null, theme: THEME, size: SIZE };
  }
  // scatter, table, and the synthetic fixtures read the raw rows
  return { rows: ROWS, encodings: st.encodings[viewId] ?? {}, selection, hover: null, theme: THEME, size: SIZE };
}

/**
 * A BAND state for the `line` view: the HOST folded its x as CATEGORIES, so
 * the line stands on slots and its drag is the band brush (law 13). The same
 * real session, the same real view — only the picture the host shapes differs,
 * which is exactly the point: band versus run is the x COLUMN's, never a prop.
 */
function bandLineState(st: SessionViewState): RenderState {
  const selection = selectionForView(st.selections, 'line');
  const keep = keepPredicate(selection);
  return labelled({
    rows: ROWS.filter(keep),
    encodings: { x: 'category', y: 'price' },
    selection,
    hover: null,
    theme: THEME,
    size: SIZE,
    frame: { x: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain: [...CATS] } as ResolvedChannel },
  }, st);
}

/**
 * A NUMERIC-RUN state for the `line` view: the HOST bound its x to `rating`, a
 * NUMBER column, so the line stands on a run of numbers and its drag emits an
 * interval of NUMBERS. The same real session, the same real view — only the
 * picture the host shapes differs, which is the whole point: the axis kind is
 * the x COLUMN's, never a prop.
 *
 * THE STATE NO PLAN EVER BUILT, which is why `declared-delivered` never saw
 * the defect it was written to catch: one run is one state, and every line run
 * in this file until now was a date or a band.
 */
function numericLineState(st: SessionViewState): RenderState {
  const selection = selectionForView(st.selections, 'line');
  const keep = keepPredicate(selection);
  return labelled({ rows: ROWS.filter(keep), encodings: { x: 'rating', y: 'price' }, selection, hover: null, theme: THEME, size: SIZE }, st);
}

/** The distinct ratings, as a band's labels are drawn — `String(cell)`, first-seen order. */
const RATING_SLOTS = [...new Set(ROWS.map((r) => String(r['rating'])))];

/**
 * A BAND DRAWN ON A NUMBER COLUMN — THE FOURTH PLAN, and the state no plan had
 * ever built. The host bound x to `rating` (a NUMBER column the session types
 * as one) and folded it as CATEGORIES, which is what a host does when it wants
 * slots rather than a continuum — one tick per residue, one mark per slot. The
 * line therefore takes its BAND arms and its drag lands a MATCH.
 *
 * WHY THIS PLAN IS THE HALF THAT MATTERS: the whole defect lives here and
 * nowhere else. The chart draws its slots from `String(cell)` and used to spell
 * its clause from the same labels — `["2","3"]` for a column of numbers — so
 * the gesture reached the record, LANDED A COMMIT and kept nothing. It now
 * lands the ROWS' own values, and the session's door refuses the other spelling
 * by name, so this plan fails at `commit-lands` the moment a band goes back to
 * emitting its labels.
 */
function numericBandLineState(st: SessionViewState): RenderState {
  const selection = selectionForView(st.selections, 'line');
  const keep = keepPredicate(selection);
  return labelled({
    rows: ROWS.filter(keep),
    encodings: { x: 'rating', y: 'price' },
    selection,
    hover: null,
    theme: THEME,
    size: SIZE,
    frame: { x: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain: RATING_SLOTS } as ResolvedChannel },
  }, st);
}

function brushGesture(selector: string) {
  return brushGesture2(selector, 100, 300);
}

/** The same drag with its endpoints named — a band's slots are 150 apart, so which pixels matter. */
function brushGesture2(selector: string, from: number, to: number) {
  return (el: HTMLElement): void => {
    const svg = el.querySelector(selector)!;
    fireEvent.pointerDown(svg, { clientX: from, pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX: to, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: to, pointerId: 1 });
  };
}

async function runFor(renderer: Renderer, viewId: string, extras: Partial<ConformancePlan>): Promise<ConformanceReport> {
  const { view } = await buildFixture();
  const report = await runConformance({
    renderer,
    viewId,
    el: mountEl(),
    view,
    buildState: (st) => stateFor(viewId, st),
    gesture: () => {},
    ...extras,
  });
  return report;
}

/** Pretty failure dump so a red run names the exact step in plain words. */
function explain(report: ConformanceReport): string {
  return report.steps.map((s) => `${s.ok ? '✓' : '✗'} ${s.step}: ${s.detail}`).join('\n');
}

// ── the seven first-party reference renderers PASS the full loop ───────────────

describe('conformance — all eight first-party charts pass (the reference claim, proven)', () => {
  it('VizScatter (interval brush + an axis reencodeRequest riding the same handshake)', async () => {
    const report = await runFor(scatterRenderer(), 'scatter', {
      gesture: (el) => {
        // the re-encode affordance asks the HOST through the contract callback…
        fireEvent.click(el.querySelector('[data-axis-channel="y"]')!);
        // …and the brush is the selecting gesture
        brushGesture('svg.vzf-scatter')(el);
      },
    });
    expect(report.ok, explain(report)).toBe(true);
    expect(report.steps).toHaveLength(15);
    // law 13: one declared kind, one gesture, delivered — the reverse of `gesture-emits`
    expect(report.steps.find((s) => s.step === 'declared-delivered')!.detail).toBe('every declared kind this state can deliver was delivered: interval');
    // a renderer with no cell declaration skips the D30 arm honestly
    expect(report.steps.find((s) => s.step === 'cell')!.detail).toContain('honestly skipped');
    // …and one with no neighbourhood declaration skips the 1.3 walk arm the same way
    expect(report.steps.find((s) => s.step === 'neighbourhood')!.detail).toBe('the renderer declares no neighbourhood emissions — the walk arm is honestly skipped');
    // …and one with no canLayer skips the 1.2 layers arm the same way
    expect(report.steps.find((s) => s.step === 'layers')!.detail).toBe('the renderer declares no canLayer — the layers arm is honestly skipped');
    expect(report.emissions[0]!.encoding.kind).toBe('interval');
    expect(report.reencodeRequests).toEqual(['y']); // the host owns the picker — the request was surfaced, not swallowed
    // a scatter is canPanZoom since the window packet: its navigate lands one window commit (the kit's
    // default `{ x: [0, 1] }`, on price) — so the ONE contract gap left is the 1.11 framing ask, refused by name
    expect(report.steps.find((s) => s.step === 'navigate')!.detail).toContain('one window commit');
    expect(report.gaps.map((g) => g.code)).toEqual(['bring-into-view-unsupported']);
  });

  it('VizScatter in box mode declares and lands a cell: a drag and the keys (one arrow and Enter) are declared emissions', async () => {
    const report = await runFor(scatterRenderer({ brushAxis: 'xy' }), 'scatter', {
      gesture: (el) => {
        const svg = el.querySelector('svg.vzf-scatter')!;
        fireEvent.pointerDown(svg, { clientX: 100, clientY: 80, pointerId: 1 });
        fireEvent.pointerMove(svg, { clientX: 300, clientY: 200, pointerId: 1 });
        fireEvent.pointerUp(svg, { clientX: 300, clientY: 200, pointerId: 1 });
      },
      // the cell arm by keys: the box the drag landed is in force, so its thumbs are there. This file fires
      // events without React's `act`, so the preview is let render (two timer turns, as the kit settles) before Enter
      cellGesture: async (el) => {
        const thumb = el.querySelector<SVGElement>('svg.vzf-scatter [role="slider"]')!;
        // outwards: "from" moves down a step whatever the box's width
        fireEvent.keyDown(thumb, { key: 'ArrowLeft' });
        await new Promise((resolve) => setTimeout(resolve, 0));
        await new Promise((resolve) => setTimeout(resolve, 0));
        fireEvent.keyDown(thumb, { key: 'Enter' });
      },
    });
    expect(report.ok, explain(report)).toBe(true);
    expect(report.steps.find((s) => s.step === 'gesture-emits')!.ok).toBe(true);
    expect(report.steps.find((s) => s.step === 'cell')!.ok).toBe(true);
    expect(report.emissions.map((e) => e.encoding.kind)).toEqual(['cell', 'cell']);
  });

  it('VizLine (date-interval brush) — a RUN state delivers the interval, and says it does not deliver the band\u2019s match', async () => {
    // law 13: a line declares BOTH kinds at mount (its x may be a run or a band) and this state is a
    // RUN — so the plan names what this picture delivers, and the match arm skips honestly instead of
    // demanding a gesture no dated line has
    const report = await runFor(lineRenderer(), 'line', { gesture: brushGesture('svg.vzf-line'), stateKinds: ['interval'], navigateState: LINE_WINDOW });
    expect(report.ok, explain(report)).toBe(true);
    const [emission] = report.emissions;
    expect(emission!.encoding).toEqual({ kind: 'interval', field: 'date' });
    const range = emission!.rawValue as unknown as [string, string];
    expect(range[0] < range[1]).toBe(true); // ISO bounds, snapped to real data dates
    expect(report.steps.find((s) => s.step === 'match')!.detail).toBe('the renderer declares match, and this state does not deliver it — the match arm is honestly skipped');
    expect(report.steps.find((s) => s.step === 'declared-delivered')!.detail).toBe('every declared kind this state can deliver was delivered: interval (of interval+match+point, this state delivers interval)');
  });

  it('VizLine over a BAND — the whole loop closes on the gesture the chart used to refuse (law 13, the measured defect)', async () => {
    // THE DEFECT: on the protein desk this exact chart drew NO brush element and a drag changed nothing
    // (185 dots before, 185 after) while the def declared the view emits an interval. Now the drag
    // selects the slots it crossed and lands the MATCH a band speaks — through the REAL session, read
    // back through the REAL door, and drawn again by the chart in the same slots.
    const { view } = await buildFixture();
    const report = await runConformance({
      renderer: lineRenderer(),
      viewId: 'line',
      navigateState: LINE_WINDOW,
      el: mountEl(),
      view,
      buildState: bandLineState,
      // slots at 127 / 277 / 427 over the 520-wide plot: this drag crosses the middle point alone
      gesture: brushGesture2('svg.vzf-line', 250, 300),
      // …and the many-values gesture crosses two of them
      matchGesture: brushGesture2('svg.vzf-line', 100, 300),
      stateKinds: ['match'],
      verifyUpdate: (el) => el.querySelector('circle.vzf-line-dot.vzf-selected') !== null,
    });
    expect(report.ok, explain(report)).toBe(true);
    // the frame's band order is CATS = Casual · Formal · Party, so the slots sit at 127 · 277 · 427
    expect(report.emissions).toEqual([
      { rawValue: { values: ['Formal'] }, encoding: { kind: 'match', field: 'category' } },
      { rawValue: { values: ['Casual', 'Formal'] }, encoding: { kind: 'match', field: 'category' } },
    ]);
    expect(report.steps.find((s) => s.step === 'match')!.detail).toContain('ONE match commit over 2 values');
    // the interval this state cannot deliver is NAMED, not silently forgiven
    expect(report.steps.find((s) => s.step === 'declared-delivered')!.detail).toBe('every declared kind this state can deliver was delivered: match (of interval+match+point, this state delivers match)');
  });

  it('VizLine over a BAND — a TAP lands the slot under the pointer, through the whole contract (the reachability law)', async () => {
    // THE MEASURED DEFECT this closes: 185 residues across a 940px pane, about 5px each, and a browser
    // driver refused to click one. A drag was the only gesture that reached a slot; a TAP released the
    // match instead of selecting anything. It now lands the POINT the bar's own click lands — declared at
    // the hello beside the interval and the match, and delivered here by the state that has slots.
    const { view } = await buildFixture();
    const report = await runConformance({
      renderer: lineRenderer(),
      viewId: 'line',
      navigateState: LINE_WINDOW,
      el: mountEl(),
      view,
      buildState: bandLineState,
      // a press and release on one pixel: the brush's sub-4px TAP arm, inside the middle slot (202..352)
      gesture: brushGesture2('svg.vzf-line', 300, 300),
      stateKinds: ['point'],
      verifyUpdate: (el) => el.querySelector('circle.vzf-line-dot') !== null,
    });
    expect(report.ok, explain(report)).toBe(true);
    expect(report.emissions).toEqual([{ rawValue: 'Formal', encoding: { kind: 'point', field: 'category' } }]);
    // the two kinds this state does not deliver on this gesture are NAMED, not silently forgiven
    expect(report.steps.find((s) => s.step === 'match')!.detail).toBe('the renderer declares match, and this state does not deliver it — the match arm is honestly skipped');
    expect(report.steps.find((s) => s.step === 'declared-delivered')!.detail).toBe('every declared kind this state can deliver was delivered: point (of interval+match+point, this state delivers point)');
  });

  it('VizLine over a RUN OF NUMBERS — the whole loop closes on the clause the session used to throw away (the measured defect)', async () => {
    // THE DEFECT: the reader dragged, the brush DREW, the gesture FIRED, and nothing happened — 162
    // marks before and 162 after, the refusal ledger up by one per drag — because the chart
    // positioned every run through `Date.parse` and emitted date-shaped STRINGS for an axis holding
    // NUMBERS. Two earlier briefs blamed a band x; the cause was the line's own date semantics.
    const { view } = await buildFixture();
    const report = await runConformance({
      renderer: lineRenderer(),
      viewId: 'line',
      navigateState: LINE_WINDOW,
      el: mountEl(),
      view,
      buildState: numericLineState,
      // ratings 1…5 over the 520-wide plot (52…502, 112.5 units each): 100 → 300 inverts to
      // 1.4267 → 3.2044 and covers the marks at 2 and 3
      gesture: brushGesture('svg.vzf-line'),
      stateKinds: ['interval'],
      // THE ROUND TRIP, IN THE PICTURE: the clause came back through the read door and the chart
      // outlines the points inside it — its own live selection, in the range it selected
      verifyUpdate: (el) => el.querySelector('circle.vzf-line-dot.vzf-selected') !== null,
    });
    expect(report.ok, explain(report)).toBe(true);
    const [emission] = report.emissions;
    expect(emission!.encoding).toEqual({ kind: 'interval', field: 'rating' });
    const range = emission!.rawValue as [number, number];
    expect(typeof range[0]).toBe('number');
    expect(typeof range[1]).toBe('number');
    expect(range[0]).toBeCloseTo(1.4267, 3);
    expect(range[1]).toBeCloseTo(3.2044, 3);
    // …AND THE SESSION ACCEPTED IT: the landed clause is this interval, on this field, as an interval
    // commit — not a gap. Asserting the ACCEPTED CLAUSE, never merely that something was emitted.
    // the gesture's commit is the view's last (a window commit would land on `layout:window:line`, never on `line`)
    const landed = view.getState().commits.filter((c) => c.viewId === 'line').at(-1)!;
    expect([landed.viewId, landed.kind, landed.field]).toEqual(['line', 'interval', 'rating']);
    expect(landed.value).toEqual(range);
    // the SESSION's own ledger stayed empty — no refusal, which is the other half of the defect's
    // shape: today's session takes an unaddressable interval silently, so a clause of the wrong
    // quantity costs a reader their gesture and nothing anywhere says so (see the FINDING in the
    // report, and `declared-delivered`'s own arm below, which is where that fence now lives)
    expect(view.getState().gaps.map((g) => g.code)).toEqual([]);
    // the honest CONTRACT gaps: a line draws no window on y (LINE_WINDOW), and declares no framing
    expect(report.gaps.map((g) => g.code)).toEqual(['navigate-unsupported', 'bring-into-view-unsupported']);
    expect(report.steps.find((s) => s.step === 'declared-delivered')!.detail).toBe('every declared kind this state can deliver was delivered: interval (of interval+match+point, this state delivers interval)');
  });

  it('VizLine over a BAND DRAWN ON A NUMBER COLUMN — A SLOT IS A NAME FOR A VALUE, proven through the whole loop (the measured defect of this packet)', async () => {
    // THE DEFECT: the drag reached the record and LANDED A COMMIT — 4 before, 5 after, the refusal
    // panel unchanged at 3 — and matched NOTHING: 185 marks in force went to 0 and a companion bar
    // chart's 372 rects to 2. The clause carried the slots' SPELLINGS against a column of numbers.
    // Here the same gesture runs through the REAL session and the ACCEPTED clause is asserted off the
    // session's own log, with THE ROW COUNT IT NARROWED TO — because a landed commit that kept
    // nothing is precisely the bug, and a test that stops at "ok" proves nothing.
    const { view } = await buildFixture();
    const report = await runConformance({
      renderer: lineRenderer(),
      viewId: 'line',
      navigateState: LINE_WINDOW,
      el: mountEl(),
      view,
      buildState: numericBandLineState,
      // five slots of 90 over the 520-wide plot (52…502): centres at 97 · 187 · 277 · 367 · 457
      gesture: brushGesture2('svg.vzf-line', 150, 300),
      matchGesture: brushGesture2('svg.vzf-line', 100, 300),
      stateKinds: ['match'],
      verifyUpdate: (el) => el.querySelector('circle.vzf-line-dot.vzf-selected') !== null,
    });
    expect(report.ok, explain(report)).toBe(true);
    // NUMBERS, not their spelling — the band's labels are `String(cell)` and the clause carries the cell
    expect(report.emissions).toEqual([
      { rawValue: { values: [2, 3] }, encoding: { kind: 'match', field: 'rating' } },
      { rawValue: { values: [2, 3] }, encoding: { kind: 'match', field: 'rating' } },
    ]);
    // …AND THE SESSION ACCEPTED IT: the landed clause is this match, on this field, with no gap filed
    // the gesture's commit is the view's last (a window commit would land on `layout:window:line`, never on `line`)
    const landed = view.getState().commits.filter((c) => c.viewId === 'line').at(-1)!;
    expect([landed.viewId, landed.kind, landed.field]).toEqual(['line', 'match', 'rating']);
    expect(landed.value).toEqual({ values: [2, 3] });
    expect(view.getState().gaps.map((g) => g.code)).toEqual([]);
    // …AND IT NARROWED THE ROWS: the crossfilter keeps exactly the rows of those two slots, which is
    // the assertion the old clause could never have passed (it kept none)
    const kept = ROWS.filter(keepPredicate(selectionForView(view.getState().selections, 'other')));
    expect(kept.map((r) => r['rating'])).toEqual(ROWS.filter((r) => r['rating'] === 2 || r['rating'] === 3).map((r) => r['rating']));
    expect(kept).toHaveLength(5);
    expect(report.gaps.map((g) => g.code)).toEqual(['navigate-unsupported', 'bring-into-view-unsupported']); // a line draws no y window, and declares no framing
  });

  it('VizBar (point select on the category)', async () => {
    const report = await runFor(barRenderer(), 'bar', {
      gesture: (el) => {
        fireEvent.click(el.querySelector('rect.vzf-barrect')!);
      },
      verifyUpdate: (el) => el.querySelector('rect.vzf-selected') !== null,
      // SET-1: shift-click a SECOND bar — the first is the base gesture's point, promoted to a set
      matchGesture: (el) => {
        fireEvent.click(el.querySelectorAll('rect.vzf-barrect')[1]!, { shiftKey: true });
      },
    });
    expect(report.ok, explain(report)).toBe(true);
    expect(report.emissions[0]).toEqual({ rawValue: 'Casual', encoding: { kind: 'point', field: 'category' } });
    const matchStep = report.steps.find((s) => s.step === 'match')!;
    expect(matchStep.ok, explain(report)).toBe(true);
    expect(matchStep.detail).toContain('ONE match commit over 2 values');
  });

  it('VizMap (point select on a region)', async () => {
    const report = await runFor(mapRenderer({ geo: GEO }), 'map', {
      gesture: (el) => {
        fireEvent.click(el.querySelector('path.vzf-region')!);
      },
      verifyUpdate: (el) => el.querySelector('path.vzf-selected') !== null,
      matchGesture: (el) => {
        fireEvent.click(el.querySelectorAll('path.vzf-region')[1]!, { shiftKey: true });
      },
    });
    expect(report.ok, explain(report)).toBe(true);
    expect(report.emissions[0]).toEqual({ rawValue: 'North', encoding: { kind: 'point', field: 'region' } });
    expect(report.steps.find((s) => s.step === 'match')!.detail).toContain('ONE match commit over 2 values');
  });

  it('VizHistogram (bucket-snapping interval brush over HOST-computed bins)', async () => {
    const report = await runFor(histogramRenderer(), 'histogram', {
      gesture: brushGesture('svg.vzf-histogram'),
      verifyUpdate: (el) => el.querySelector('rect.vzf-histbar.vzf-selected') !== null,
    });
    expect(report.ok, explain(report)).toBe(true);
    const [emission] = report.emissions;
    expect(emission!.encoding).toEqual({ kind: 'interval', field: 'price' });
    // the interval is SNAPPED to bucket edges the HOST computed: equal width
    // 22 over the fixture's price range [60, 280] (10 buckets); a bar short of the
    // last leaves its top edge out, as the bar counts it
    const [lo, top] = emission!.rawValue as [number, number | { exclusive: number }];
    const hi = typeof top === 'number' ? top : top.exclusive;
    if (hi < 280) expect(top).toEqual({ exclusive: hi });
    expect(lo).toBeLessThan(hi);
    expect((lo - 60) % 22).toBe(0);
    expect((hi - 60) % 22).toBe(0);
  });

  it('VizHeatmap (the D30 cell arm: one cell click = ONE compound two-field commit)', async () => {
    const report = await runFor(heatmapRenderer(), 'heatmap', {
      gesture: (el) => {
        fireEvent.click(el.querySelector('[data-cell="60|Casual"]')!);
      },
      // the cell arm clicks a DIFFERENT cell (the same one again would clear)
      cellGesture: (el) => {
        fireEvent.click(el.querySelector('[data-cell="115|Formal"]')!);
      },
      verifyUpdate: (el) => el.querySelector('rect.vzf-heatcell.vzf-selected') !== null,
    });
    expect(report.ok, explain(report)).toBe(true);
    // the base gesture emitted the compound: both fields, one emission
    expect(report.emissions[0]).toEqual({
      rawValue: [[60, { exclusive: 115 }], 'Casual'],
      encoding: { kind: 'cell', fields: ['price', 'category'] },
    });
    const cellStep = report.steps.find((s) => s.step === 'cell')!;
    expect(cellStep.ok).toBe(true);
    expect(cellStep.detail).toContain('ONE compound cell commit');
    expect(cellStep.detail).toContain('price AND category');
  });

  it('VizBoxPlot (point select on the category, over HOST-summarized quartiles/whiskers)', async () => {
    const report = await runFor(boxPlotRenderer(), 'boxplot', {
      gesture: (el) => {
        fireEvent.click(el.querySelector('[data-box="Casual"]')!);
      },
      verifyUpdate: (el) => el.querySelector('rect.vzf-box.vzf-selected') !== null,
    });
    expect(report.ok, explain(report)).toBe(true);
    expect(report.emissions[0]).toEqual({ rawValue: 'Casual', encoding: { kind: 'point', field: 'category' } });
  });

  it('VizTable (point select on a row)', async () => {
    const report = await runFor(tableRenderer({ columns: ['id', 'category', 'price'] }), 'table', {
      gesture: (el) => {
        fireEvent.click(el.querySelector('tbody tr')!);
      },
      verifyUpdate: (el) => el.querySelector('tr.vzf-selected') !== null,
      matchGesture: (el) => {
        fireEvent.click(el.querySelectorAll('tbody tr')[1]!, { shiftKey: true });
      },
    });
    expect(report.ok, explain(report)).toBe(true);
    expect(report.emissions[0]).toEqual({ rawValue: 'd01', encoding: { kind: 'point', field: 'id' } });
    expect(report.steps.find((s) => s.step === 'match')!.detail).toContain('ONE match commit over 2 values');
  });
});

// ── a synthetic contract renderer (no React) proves the framework-agnostic +
//    canPanZoom arms ─────────────────────────────────────────────────────────────

interface StubOptions {
  /** The hello's protocol version; 'echo' answers whatever the host speaks (a liar). */
  readonly version?: string;
  readonly transforms?: readonly string[];
  readonly capabilities?: Partial<RendererCapabilities>;
  readonly renderMode?: 'normal' | 'nothing' | 'throw' | 'static';
  /** What its button click emits (null = an emitting gesture that clears). */
  readonly emission?: ChartEmission;
  /** What its SECOND button (the "cell" probe) emits, in order — the D30 hostile arm. */
  readonly cellEmissions?: readonly ChartEmission[];
  /** What its `button.match` click emits (SET-1) — several, to simulate a refused match shadowed by a stray point. */
  readonly matchEmissions?: readonly ChartEmission[];
  readonly dirtyUnmount?: boolean;
  /**
   * Protocol 1.11: `'wired'` declares `canBringIntoView` AND ships the method;
   * `'lying'` declares the flag and ships nothing — the capability lie the
   * conformance arm exists to falsify. Absent = a 1.10 renderer, which says
   * nothing about framing and is asked nothing.
   */
  readonly framing?: 'wired' | 'lying';
  /** Where a `'wired'` renderer records what it was asked to frame. */
  readonly framed?: (readonly string[])[];
}

/** A minimal hand-rolled renderer — pure DOM, no framework (the contract is framework-agnostic). */
function stubRenderer(options: StubOptions = {}): Renderer {
  const capabilities: RendererCapabilities = {
    canBrush: false,
    canPointSelect: true,
    canHighlight: false,
    canReencode: false,
    canPanZoom: false,
    emissionKinds: ['point'],
    ...(options.framing !== undefined ? { canBringIntoView: true } : {}),
    ...options.capabilities,
  };
  return {
    mount(el, handshake) {
      const host = el as HTMLElement;
      const mode = options.renderMode ?? 'normal';
      return {
        hello: {
          protocolVersion: options.version === 'echo' ? handshake.protocolVersion : options.version ?? RENDERER_PROTOCOL_VERSION,
          capabilities,
          ...(options.transforms !== undefined ? { transforms: options.transforms } : {}),
        },
        update(state) {
          if (mode === 'nothing') return;
          if (mode === 'throw') throw new TypeError('this renderer cannot draw');
          let button = host.querySelector('button');
          if (!button) {
            button = document.createElement('button');
            button.textContent = 'probe';
            button.addEventListener('click', () => {
              handshake.callbacks.hover(['probe']); // ephemeral — the kit records, the session never sees it
              if (options.emission) handshake.callbacks.emit(options.emission);
              handshake.callbacks.hover(null);
            });
            host.appendChild(button);
            host.appendChild(document.createElement('span'));
            if (options.cellEmissions) {
              const cellButton = document.createElement('button');
              cellButton.className = 'cell';
              cellButton.textContent = 'cell probe';
              cellButton.addEventListener('click', () => {
                for (const e of options.cellEmissions!) handshake.callbacks.emit(e);
              });
              host.appendChild(cellButton);
            }
            if (options.matchEmissions) {
              const matchButton = document.createElement('button');
              matchButton.className = 'match';
              matchButton.textContent = 'match probe';
              matchButton.addEventListener('click', () => {
                for (const e of options.matchEmissions!) handshake.callbacks.emit(e);
              });
              host.appendChild(matchButton);
            }
          }
          if (mode === 'normal') {
            host.querySelector('span')!.textContent = `rows ${state.rows.length} · clauses ${state.selection.clauses.size}`;
          }
        },
        // a 'lying' renderer declares the flag and never grows this method
        ...(options.framing === 'wired'
          ? {
              bringIntoView: (keys: readonly string[]) => {
                options.framed?.push(keys);
                // a real one would move a camera here; this one writes a word,
                // which is the most a jsdom harness can honestly observe
                host.setAttribute('data-framed', keys.join(','));
              },
            }
          : {}),
        unmount() {
          if (!options.dirtyUnmount) host.textContent = '';
        },
      };
    },
  };
}

const clickProbe = (el: HTMLElement): void => {
  fireEvent.click(el.querySelector('button')!);
};

describe('conformance — the synthetic canPanZoom renderer (framework-agnostic, navigate arm)', () => {
  it('a canPanZoom renderer passes: navigate is recorded and deliberately non-filtering', async () => {
    const report = await runFor(
      stubRenderer({ capabilities: { canPanZoom: true }, emission: { rawValue: 120, encoding: { kind: 'point', field: 'price' } } }),
      'scatter',
      { gesture: clickProbe, navigateState: { x: [80, 200], y: [1, 3] } },
    );
    expect(report.ok, explain(report)).toBe(true);
    // navigate was capable — so the navigate arm files nothing. The 1.11 framing ask is
    // still refused by name: this renderer declares no canBringIntoView, and the two camera
    // capabilities are separate promises (a viewport a reader pans is not a set of rows a
    // clause asks for)
    expect(report.gaps.map((g) => g.code)).toEqual(['bring-into-view-unsupported']);
    const nav = report.steps.find((s) => s.step === 'navigate')!;
    expect(nav.detail).toContain('non-filtering');
    expect(report.hovers).toEqual([['probe'], null]); // hover recorded, never committed
  });

  it('a canPanZoom renderer on a view with no position column fails the arm: the session refuses the window, and the kit says so', async () => {
    const report = await runFor(
      stubRenderer({ capabilities: { canPanZoom: true }, emission: { rawValue: 120, encoding: { kind: 'point', field: 'price' } } }),
      'zoomy',
      { gesture: clickProbe, navigateState: { x: [10, 20] } },
    );
    const nav = report.steps.find((s) => s.step === 'navigate')!;
    expect(nav.ok).toBe(false);
    expect(nav.detail).toBe('navigate on a canPanZoom view misbehaved: accepted · recorded · non-filtering · 0 commits · gap-filed');
  });
});

// ── the framing arm (protocol 1.11): what it proves, and what it admits ───────

describe('conformance — the bring-rows-into-view arm, on a REAL session', () => {
  const point: ChartEmission = { rawValue: 120, encoding: { kind: 'point', field: 'price' } };

  it('a renderer that DECLARES and DELIVERS passes: the named rows, the same rows again, the empty set and a row it does not hold — and NOT ONE COMMIT LANDS', async () => {
    const framed: (readonly string[])[] = [];
    const { view } = await buildFixture();
    const commitsBefore = view.getState().commits.length;
    const selectionsBefore = JSON.stringify(view.getState().selections);
    const report = await runConformance({
      renderer: stubRenderer({ framing: 'wired', framed, emission: point }),
      viewId: 'zoomy',
      el: mountEl(),
      view,
      buildState: (st) => stateFor('zoomy', st),
      gesture: clickProbe,
      bringIntoViewKeys: ['d01', 'd02'],
    });
    expect(report.ok, explain(report)).toBe(true);
    const arm = report.steps.find((s) => s.step === 'bring-into-view')!;
    expect(arm.ok).toBe(true);
    expect(arm.detail).toContain('recorded NOTHING');
    // the four asks arrived verbatim: the host's rows, the REPEAT (no suppression),
    // the empty set, and a row this view does not hold — three distinct sentences
    expect(framed).toEqual([['d01', 'd02'], ['d01', 'd02'], [], ['__vzf-conformance-no-such-row__']]);
    // THE LAW, ON A REAL SESSION: the gesture earlier in the run landed its one
    // commit and the fold moved for it; the four framing asks that followed
    // landed none and moved nothing. A camera move a clause causes is a
    // consequence — the clause is already on the record, and a second owner of
    // that fact would replay a camera move nobody decided at the cursor.
    const st = view.getState();
    expect(st.commits.length).toBe(commitsBefore + 1); // the GESTURE's commit, and only it
    expect(JSON.stringify(st.selections)).not.toBe(selectionsBefore); // the gesture moved the fold…
    expect(report.emissions).toHaveLength(1); // …and framing added no second emission
    // a declared-and-delivered framing capability files NO gap of its own; the one
    // gap in the run is the navigate arm's, from the canPanZoom:false this stub
    // still declares — the two camera capabilities are separate promises
    expect(report.gaps.map((g) => g.code)).toEqual(['navigate-unsupported']);
  });

  it('a renderer that DECLARES and DELIVERS NOTHING is caught by the arm — the capability lie, named', async () => {
    const report = await runFor(stubRenderer({ framing: 'lying', emission: point }), 'zoomy', { gesture: clickProbe, bringIntoViewKeys: ['d01'] });
    // this is the half a camera-less harness CAN falsify, and it is the half
    // that matters: the hello promised a call its mount never shipped
    const last = report.steps[report.steps.length - 1]!;
    expect(report.ok).toBe(false);
    expect(last.step, explain(report)).toBe('bring-into-view');
    expect(last.detail).toContain('refused: named');
    // ONE undelivered gap, not four: the arm stops at the first refusal, so the
    // report names the diagnosis once
    expect(report.gaps.map((g) => g.code)).toEqual(['navigate-unsupported', 'bring-into-view-undelivered']);
  });

  it('a renderer declaring the capability with no keys in the plan fails the arm rather than passing on an ask nobody made', async () => {
    const report = await runFor(stubRenderer({ framing: 'wired', emission: point }), 'zoomy', { gesture: clickProbe });
    const last = report.steps[report.steps.length - 1]!;
    expect(report.ok).toBe(false);
    expect(last.step, explain(report)).toBe('bring-into-view');
    expect(last.detail).toContain('names no bringIntoViewKeys');
  });

  it('a renderer declaring NOTHING is asked once and refused by name — the honest skip is a typed gap, not a silent pass', async () => {
    const report = await runFor(stubRenderer({ emission: point }), 'zoomy', { gesture: clickProbe });
    expect(report.ok, explain(report)).toBe(true);
    expect(report.steps.find((s) => s.step === 'bring-into-view')!.detail).toContain('typed bring-into-view-unsupported gap');
    expect(report.gaps.map((g) => g.code)).toEqual(['navigate-unsupported', 'bring-into-view-unsupported']);
  });
});

// ── the hostile bestiary: the kit CATCHES every violation, in plain words ──────

describe('conformance — hostile renderers are caught at the exact step', () => {
  const point = (field: string, value: unknown): ChartEmission => ({ rawValue: value, encoding: { kind: 'point', field } });

  async function expectFailAt(report: ConformanceReport, step: string, detailContains: string): Promise<void> {
    const last = report.steps[report.steps.length - 1]!;
    expect(report.ok).toBe(false);
    expect(last.step, explain(report)).toBe(step);
    expect(last.ok).toBe(false);
    expect(last.detail).toContain(detailContains);
  }

  it('a renderer declaring internal transforms fails transform-ownership', async () => {
    const report = await runFor(stubRenderer({ transforms: ['bin', 'aggregate'] }), 'static', {});
    await expectFailAt(report, 'transform-ownership', 'the host owns aggregation/decimation');
    expect(report.steps[0]).toMatchObject({ step: 'version-guard', ok: true }); // bind's version check fires first, so the alien probe was still refused
  });

  it('a renderer that echoes ANY host version fails the version guard (it must refuse an alien major)', async () => {
    const report = await runFor(stubRenderer({ version: 'echo' }), 'static', {});
    await expectFailAt(report, 'version-guard', 'must be refused');
    expect(report.steps).toHaveLength(1);
  });

  it('a renderer speaking a garbage version fails the handshake with the typed mismatch detail', async () => {
    const report = await runFor(stubRenderer({ version: 'latest-and-greatest' }), 'static', {});
    await expectFailAt(report, 'handshake', 'the bind was refused');
    expect(report.steps.map((s) => s.ok)).toEqual([true, true, false]); // alien-major probe + transforms both fine
  });

  it('an unknown emission kind fails the handshake capability sanity check', async () => {
    const report = await runFor(
      stubRenderer({ capabilities: { emissionKinds: ['sparkle' as 'point'] } }),
      'static',
      {},
    );
    await expectFailAt(report, 'handshake', 'undeclared kind(s): sparkle');
  });

  it('an EMPTY emissionKinds declaration fails the handshake (a mute chart is not a view)', async () => {
    const report = await runFor(stubRenderer({ capabilities: { emissionKinds: [] } }), 'static', {});
    await expectFailAt(report, 'handshake', 'none declared');
  });

  it('a renderer whose update draws nothing fails renders', async () => {
    const report = await runFor(stubRenderer({ renderMode: 'nothing' }), 'static', {});
    await expectFailAt(report, 'renders', 'left the mount empty');
  });

  it('a throwing update is reported honestly (threw:), not swallowed', async () => {
    const report = await runFor(stubRenderer({ renderMode: 'throw' }), 'static', {});
    await expectFailAt(report, 'renders', 'threw: TypeError: this renderer cannot draw');
  });

  it('a gesture that never emits fails gesture-emits', async () => {
    const report = await runFor(stubRenderer({}), 'static', { gesture: () => {} }); // no click — silence
    await expectFailAt(report, 'gesture-emits', 'got: none');
  });

  it('an emission of an UNDECLARED kind fails gesture-emits', async () => {
    const report = await runFor(
      stubRenderer({ emission: { rawValue: [1, 2], encoding: { kind: 'interval', field: 'price' } } }), // declares point only
      'static',
      { gesture: clickProbe },
    );
    await expectFailAt(report, 'gesture-emits', 'got: undeclared');
  });

  it('an emission against an UNDECLARED view never lands a commit — commit-lands fails (and the session filed needs-view)', async () => {
    const report = await runFor(stubRenderer({ emission: point('price', 100) }), 'ghost', { gesture: clickProbe });
    await expectFailAt(report, 'commit-lands', 'never landed a commit');
  });

  it('a CLEARING gesture leaves no self clause to address — crossfilter-returns fails', async () => {
    const report = await runFor(
      stubRenderer({
        capabilities: { emissionKinds: ['interval'] },
        emission: { rawValue: null, encoding: { kind: 'interval', field: 'price' } },
      }),
      'clearer',
      { gesture: clickProbe },
    );
    await expectFailAt(report, 'crossfilter-returns', 'self-missing');
  });

  it('a renderer that never visibly re-renders fails crossfilter-returns', async () => {
    const report = await runFor(stubRenderer({ renderMode: 'static', emission: point('category', 'Casual') }), 'static', {
      gesture: clickProbe,
    });
    await expectFailAt(report, 'crossfilter-returns', 'renderer-static');
  });

  it('LAW 13 — a renderer that DECLARES a kind no gesture delivered for this state fails declared-delivered, by name', async () => {
    // the shape of the measured defect: a hello that promises a drag the state it was handed cannot
    // answer. `gesture-emits` cannot see it — that step holds emissions to the declared kinds, and a
    // point IS declared; this one holds every declared kind to a gesture that delivered it.
    const report = await runFor(
      stubRenderer({ capabilities: { emissionKinds: ['point', 'interval'] }, emission: point('price', 100) }),
      'zoomy',
      { gesture: clickProbe },
    );
    const last = report.steps[report.steps.length - 1]!;
    expect([last.step, last.ok]).toEqual(['declared-delivered', false]);
    expect(last.detail).toBe('the renderer declares interval and no gesture delivered it for this state — declare only what this mount delivers, or name this state\'s kinds in the plan');
    // every earlier step passed: the kit used to call this renderer conformant
    expect(report.steps.slice(0, -1).every((step) => step.ok), explain(report)).toBe(true);
  });

  it('LAW 13 — the same renderer PASSES once the plan says which kinds this state delivers, and the detail says which', async () => {
    const report = await runFor(
      stubRenderer({ capabilities: { emissionKinds: ['point', 'interval'] }, emission: point('price', 100) }),
      'zoomy',
      { gesture: clickProbe, stateKinds: ['point'] },
    );
    expect(report.ok, explain(report)).toBe(true);
    expect(report.steps.find((s) => s.step === 'declared-delivered')!.detail).toBe('every declared kind this state can deliver was delivered: point (of point+interval, this state delivers point)');
  });

  it('LAW 13 — a plan naming a kind the renderer never declared is ignored: the declaration is the RENDERER\u2019s', async () => {
    const report = await runFor(
      stubRenderer({ capabilities: { emissionKinds: ['point'] }, emission: point('price', 100) }),
      'zoomy',
      { gesture: clickProbe, stateKinds: ['point', 'cell'] },
    );
    expect(report.ok, explain(report)).toBe(true);
    // no cell arm was demanded, and the delivery check names only what the hello claimed
    expect(report.steps.find((s) => s.step === 'cell')!.detail).toBe('the renderer declares no cell emissions — the cell arm is honestly skipped');
    expect(report.steps.find((s) => s.step === 'declared-delivered')!.detail).toBe('every declared kind this state can deliver was delivered: point (of point, this state delivers point)');
  });

  it('LAW 13 — a MUTE state is named too: a renderer whose every declared kind this state cannot deliver delivers none', async () => {
    const report = await runFor(
      stubRenderer({ capabilities: { emissionKinds: ['point', 'match'] }, emission: point('price', 100) }),
      'zoomy',
      { gesture: clickProbe, stateKinds: [] },
    );
    expect(report.ok, explain(report)).toBe(true);
    expect(report.steps.find((s) => s.step === 'declared-delivered')!.detail).toBe('every declared kind this state can deliver was delivered: none (of point+match, this state delivers none)');
  });

  it('THE FENCE THAT SHOULD HAVE CAUGHT IT, and where it lives NOW — a delivered clause that cannot ADDRESS its own column is refused BY THE SESSION, and the kit fails at commit-lands quoting the door’s own sentence', async () => {
    // The lie one layer in from law 13: the renderer drew a brush, fired a gesture, and delivered the
    // DECLARED kind — carrying bounds no row of that column can ever be compared with. A kind label
    // cannot lie about a value, so the kind check passed it; the session TOOK the clause, matched
    // nothing with it and said nothing (the measured 162 → 162). The previous packet put a check in
    // `declared-delivered` because the door was silent. THE DOOR SPEAKS NOW, and it runs first — so
    // the clause lands nothing and the kit reports why, in the session's words. One fence, not two.
    const report = await runFor(
      stubRenderer({
        capabilities: { emissionKinds: ['interval'] },
        emission: { rawValue: ['100', '300'] as unknown as [number, number], encoding: { kind: 'interval', field: 'price' } },
      }),
      'zoomy',
      { gesture: clickProbe, stateKinds: ['interval'] },
    );
    const last = report.steps[report.steps.length - 1]!;
    expect([last.step, last.ok]).toEqual(['commit-lands', false]);
    expect(last.detail).toBe(
      'the emission never landed a commit in the session log — the session refused it (unaddressable-value): view "zoomy" delivered the interval ["100","300"] on "price", whose scale is quantitative — numeric bounds address that axis, so no row can answer the clause; an interval addresses the axis it was drawn on',
    );
    // every earlier step passed: the kit used to call this renderer conformant, and the session
    // LANDED the clause without a murmur — which is exactly why a fence had to exist at all
    expect(report.steps.slice(0, -1).every((step) => step.ok), explain(report)).toBe(true);
  });

  it('…and the same is true one gesture over: a MATCH of spellings on a column of numbers — the defect THIS packet was written for', async () => {
    // a band drawn over a column of numbers, emitting the SET of its slots' labels: the gesture used
    // to reach the record and land a commit that kept nothing (4 commits → 5, 185 marks in force → 0)
    const report = await runFor(
      stubRenderer({
        capabilities: { emissionKinds: ['match'] },
        emission: { rawValue: { values: ['100', '120'] }, encoding: { kind: 'match', field: 'price' } },
      }),
      'zoomy',
      { gesture: clickProbe, stateKinds: ['match'], matchGesture: clickMatchProbe },
    );
    const last = report.steps[report.steps.length - 1]!;
    expect([last.step, last.ok]).toEqual(['commit-lands', false]);
    expect(last.detail).toContain('(unaddressable-value): view "zoomy" delivered the match ["100","120"] on "price", whose scale is quantitative — numeric values address that column');
    expect(last.detail).toContain('a selection addresses the column it was drawn on');
  });

  it('…and a POINT of a spelling, which is what a TAP on such a band lands', async () => {
    const report = await runFor(
      stubRenderer({
        capabilities: { emissionKinds: ['point'] },
        emission: { rawValue: '100', encoding: { kind: 'point', field: 'price' } },
      }),
      'zoomy',
      { gesture: clickProbe },
    );
    const last = report.steps[report.steps.length - 1]!;
    expect([last.step, last.ok]).toEqual(['commit-lands', false]);
    expect(last.detail).toContain('delivered the point "100" on "price"');
  });

  it('…and the SAME renderers pass once their values are the column’s own quantity', async () => {
    const asMatch = await runFor(
      stubRenderer({
        capabilities: { emissionKinds: ['match'] },
        emission: { rawValue: { values: [100, 120] }, encoding: { kind: 'match', field: 'price' } },
        matchEmissions: [{ rawValue: { values: [100, 120] }, encoding: { kind: 'match', field: 'price' } }],
      }),
      'zoomy',
      { gesture: clickProbe, stateKinds: ['match'], matchGesture: clickMatchProbe },
    );
    expect(asMatch.ok, explain(asMatch)).toBe(true);
    const asPoint = await runFor(
      stubRenderer({ capabilities: { emissionKinds: ['point'] }, emission: { rawValue: 100, encoding: { kind: 'point', field: 'price' } } }),
      'zoomy',
      { gesture: clickProbe },
    );
    expect(asPoint.ok, explain(asPoint)).toBe(true);
  });

  it('…and the SAME renderer passes once its bounds are the axis\u2019s own quantity', async () => {
    const report = await runFor(
      stubRenderer({
        capabilities: { emissionKinds: ['interval'] },
        emission: { rawValue: [100, 300], encoding: { kind: 'interval', field: 'price' } },
      }),
      'zoomy',
      { gesture: clickProbe, stateKinds: ['interval'] },
    );
    expect(report.ok, explain(report)).toBe(true);
    expect(report.steps.find((s) => s.step === 'declared-delivered')!.detail).toBe('every declared kind this state can deliver was delivered: interval (of interval, this state delivers interval)');
  });

  it('a dirty unmount fails the final step', async () => {
    const report = await runFor(stubRenderer({ emission: point('price', 100), dirtyUnmount: true }), 'dirty', {
      gesture: clickProbe,
    });
    await expectFailAt(report, 'unmount', 'left');
    expect(report.steps.filter((s) => s.ok)).toHaveLength(14); // everything else passed (incl. the honest cell + match + neighbourhood + layers skips, law 13's delivery check, and the 1.11 framing refusal)
  });

  it('a renderer DECLARING the cell kind but given no cellGesture fails the cell arm honestly', async () => {
    const report = await runFor(
      stubRenderer({
        capabilities: { emissionKinds: ['point', 'cell'] },
        emission: point('category', 'Casual'),
      }),
      'static',
      { gesture: clickProbe, verifyUpdate: () => true },
    );
    await expectFailAt(report, 'cell', 'no cellGesture');
  });

  it('a cell gesture that emits a NON-cell emission fails the cell arm', async () => {
    const report = await runFor(
      stubRenderer({
        capabilities: { emissionKinds: ['point', 'cell'] },
        emission: point('category', 'Casual'),
      }),
      'static',
      { gesture: clickProbe, verifyUpdate: () => true, cellGesture: clickProbe }, // the "cell" gesture emits a point
    );
    await expectFailAt(report, 'cell', 'no cell emission');
  });

  // ── SET-1: the match arm's honest failures ───────────────────────────────────
  const clickMatchProbe = (el: HTMLElement): void => {
    fireEvent.click(el.querySelector('button.match')!);
  };
  const MATCH_CAPS = { capabilities: { emissionKinds: ['point', 'match'] as const }, emission: point('category', 'Casual') };

  it('a renderer DECLARING the match kind but given no matchGesture fails the match arm honestly', async () => {
    const report = await runFor(stubRenderer({ ...MATCH_CAPS }), 'static', { gesture: clickProbe, verifyUpdate: () => true });
    await expectFailAt(report, 'match', 'no matchGesture');
  });

  it('a match gesture that emits a NON-match emission fails the match arm', async () => {
    const report = await runFor(stubRenderer({ ...MATCH_CAPS }), 'static', { gesture: clickProbe, verifyUpdate: () => true, matchGesture: clickProbe });
    await expectFailAt(report, 'match', 'no match emission');
  });

  it('LAW 13 — TWO undelivered kinds are named together, plural and all', async () => {
    // a hello claiming three kinds whose every gesture lands the same match: the `match` arm passes,
    // and the delivery check names BOTH kinds nothing delivered, in one sentence
    const twoValues = (values: readonly string[]): ChartEmission => ({ rawValue: { values }, encoding: { kind: 'match', field: 'category' } });
    const report = await runFor(
      stubRenderer({
        capabilities: { emissionKinds: ['point', 'interval', 'match'] },
        emission: twoValues(['Casual', 'Formal']),
        matchEmissions: [twoValues(['Casual', 'Party'])],
      }),
      'static',
      { gesture: clickProbe, verifyUpdate: () => true, matchGesture: clickMatchProbe },
    );
    const last = report.steps[report.steps.length - 1]!;
    expect([last.step, last.ok]).toEqual(['declared-delivered', false]);
    expect(last.detail).toBe('the renderer declares point+interval and no gesture delivered them for this state — declare only what this mount delivers, or name this state\'s kinds in the plan');
  });

  it('a match the session REFUSES (a ghost field) lands zero commits — one gesture is exactly ONE', async () => {
    const report = await runFor(
      stubRenderer({ ...MATCH_CAPS, matchEmissions: [{ rawValue: { values: ['a', 'b'] }, encoding: { kind: 'match', field: 'ghost' } }] }),
      'static',
      { gesture: clickProbe, verifyUpdate: () => true, matchGesture: clickMatchProbe },
    );
    await expectFailAt(report, 'match', 'landed 0 commit(s)');
  });

  it('a refused match shadowed by a stray point commit is caught by the descriptor (kind · many · self)', async () => {
    const report = await runFor(
      stubRenderer({
        ...MATCH_CAPS,
        matchEmissions: [{ rawValue: { values: ['a', 'b'] }, encoding: { kind: 'match', field: 'ghost' } }, point('category', 'Formal')],
      }),
      'static',
      { gesture: clickProbe, verifyUpdate: () => true, matchGesture: clickMatchProbe },
    );
    await expectFailAt(report, 'match', 'kind:point · not-many · self-missing');
  });

  it('a CLEARED match (values null) is one honest commit but not a many-values selection — the descriptor says so', async () => {
    const report = await runFor(
      stubRenderer({ ...MATCH_CAPS, matchEmissions: [{ rawValue: null, encoding: { kind: 'match', field: 'category' } }] }),
      'static',
      { gesture: clickProbe, verifyUpdate: () => true, matchGesture: clickMatchProbe },
    );
    await expectFailAt(report, 'match', 'match-kind · not-many · self-missing');
  });

  const clickCellProbe = (el: HTMLElement): void => {
    fireEvent.click(el.querySelector('button.cell')!);
  };

  it('a cell emission the session REFUSES (a ghost field) lands zero commits — the one-commit ruling fails honestly', async () => {
    const report = await runFor(
      stubRenderer({
        capabilities: { emissionKinds: ['point', 'cell'] },
        emission: point('category', 'Casual'),
        cellEmissions: [{ rawValue: [[1, 2], 'x'], encoding: { kind: 'cell', fields: ['price', 'ghost'] } }],
      }),
      'static',
      { gesture: clickProbe, verifyUpdate: () => true, cellGesture: clickCellProbe },
    );
    await expectFailAt(report, 'cell', 'landed 0 commit(s) — the D30 ruling is exactly ONE');
  });

  it('a "cell" gesture whose refused cell is shadowed by a stray point commit is caught by the descriptor', async () => {
    const report = await runFor(
      stubRenderer({
        capabilities: { emissionKinds: ['point', 'cell'] },
        emission: point('category', 'Casual'),
        cellEmissions: [
          { rawValue: [[1, 2], 'x'], encoding: { kind: 'cell', fields: ['price', 'ghost'] } }, // refused (ghost column)
          point('category', 'Party'), // lands — ONE commit, but not a cell
        ],
      }),
      'static',
      { gesture: clickProbe, verifyUpdate: () => true, cellGesture: clickCellProbe },
    );
    await expectFailAt(report, 'cell', 'kind:point · fields-missing · self-missing');
  });
});

// ── protocol 1.2: the layers arm on a REAL two-table session ───────────────────

/**
 * RE-PINNED (the frame is its layers — src/def/README.md "Layers", law 6a): the
 * kit's GENERIC arm (steps 5–7) drives the view's OWN voice at `net` and needs
 * the commit to land THERE. A layered view reads rows at its own address only
 * when it binds something of its own (a view-level `initial`); without one
 * `net` is a FRAME and the session refuses that gesture by name, listing its
 * layers. Most runs below build `net` with a view-level binding on the
 * default table's column — which is what makes its own address read the nodes
 * (or, with `defaultTable: 'edges'`, the edges) exactly as these runs always
 * assumed; the layers arm and the walk arm are byte-identical either way. ONE
 * run (below, "a FRAME has no voice at its own address") instead restores the
 * canonical no-own-binding shape — no hint needed: the kit reads `net`'s own
 * `LinkNodeView.frame` off the MAP (`view.getState().links`, `../conformance.ts`)
 * and drives the generic arm through the first address it names, proving the
 * round trip on a genuinely frame-only host too.
 */
const ownBinding = (field: string): { encodings: unknown[] } => ({ encodings: [{ viewId: 'net', chartKind: 'network', channels: ['x', 'y'], initial: { x: field }, layers: [nodesLayer, edgesLayer] }] });

describe('conformance — the layers arm (one frame, two tables, a gesture on the second layer)', () => {
  const clickProbeButton = (el: HTMLElement): void => {
    fireEvent.click(el.querySelector('button.probe')!);
  };

  async function runNet(options: LayeredRendererOptions, extras: Partial<ConformancePlan> = {}): Promise<ConformanceReport> {
    const { view } = await buildNetworkFixture(ownBinding('size'));
    return runConformance({
      renderer: layeredRenderer(options),
      viewId: 'net',
      el: mountEl(),
      view,
      buildState: (st) => networkState(st),
      gesture: clickProbeButton,
      verifyUpdate: () => true,
      layers: { layerIds: ['edges', 'nodes'], gesture: clickMark('nodes') },
      ...extras,
    });
  }

  it('a canLayer renderer passes: both layers drawn, the nodes gesture spoke through the nodes bundle and landed ONE commit under net~nodes', async () => {
    const report = await runNet({});
    expect(report.ok, explain(report)).toBe(true);
    expect(report.steps).toHaveLength(15);
    const layers = report.steps.find((s) => s.step === 'layers')!;
    expect(layers.detail).toBe('both layers drawn; the gesture on "nodes" spoke through its bundle and landed ONE commit under net~nodes');
    // the view's own gesture (step 5) then the layer's — the second through the nodes bundle
    expect(report.emissions).toEqual([
      { rawValue: 12, encoding: { kind: 'point', field: 'size' } },
      { rawValue: 'viral', encoding: { kind: 'point', field: 'group' } },
    ]);
  });

  /**
   * RESTORED TO CANONICAL (the frame is its layers — src/def/README.md "Layers"
   * law 6a): this is the design's own shape — no view-level `initial` — so
   * `net` is a FRAME with no voice at its own address, and BOTH commits below
   * must land under a LAYER, never under `net`. No hint on the plan: the kit
   * reads `net`'s own `LinkNodeView.frame` off `view.getState().links`
   * (`../conformance.ts`) — the ONE owner, the same map fact the session's own
   * refusal is judged against — and the generic arm (steps 5-7) drives and
   * expects the FIRST address it names, exactly as the layers arm (step 10)
   * already does for the second — proving the round trip on a genuinely
   * frame-only host, which the other five runs in this file (view-level
   * `initial`) do not exercise.
   */
  it('the generic arm and the layers arm land under a layer each — a FRAME has no voice at its own address', async () => {
    const { view } = await buildNetworkFixture(); // canonical: no view-level `initial`
    const report = await runConformance({
      renderer: layeredRenderer(),
      viewId: 'net',
      el: mountEl(),
      view,
      buildState: (st) => networkState(st),
      gesture: clickProbeButton,
      verifyUpdate: () => true,
      layers: { layerIds: ['nodes', 'edges'], gesture: clickMark('edges') },
    });
    expect(report.ok, explain(report)).toBe(true);
    const commits = view.getState().commits;
    expect(commits.map((c) => [c.viewId, c.field, c.value])).toEqual([
      ['net~nodes', 'size', 12],
      ['net~edges', 'weight', 5],
    ]);
    // the fold keys each layer's clause under its own address — a layer finds its own by the address, never by the viewId
    const sel = selectionForView(view.getState().selections, 'net~edges');
    expect(sel.clauses.get('net~edges')?.value).toBe(5);
    expect(view.getState().views[0]!.layers!.map((l) => l.layerId)).toEqual(['nodes', 'edges']);
  });

  it('a renderer declaring canLayer but given no layers plan fails the arm honestly', async () => {
    const report = await runNet({}, { layers: undefined });
    const last = report.steps[report.steps.length - 1]!;
    expect([last.step, last.ok, last.detail]).toEqual(['layers', false, 'the renderer declares canLayer but the plan provides no layers to push']);
  });

  it('a frame carrying ONE layer fails the arm — two are needed to tell the second from the first', async () => {
    const report = await runNet({}, { buildState: (st) => networkState(st, networkLayers().slice(0, 1)) });
    const last = report.steps[report.steps.length - 1]!;
    expect([last.step, last.detail]).toEqual(['layers', 'the layers arm needs TWO layers on the frame and in the plan — got 1 on the frame, 2 in the plan']);
  });

  it('a frame with no layers key at all counts as zero on the frame', async () => {
    const report = await runNet({}, { buildState: (st) => { const { layers, ...plain } = networkState(st); void layers; return plain; } });
    const last = report.steps[report.steps.length - 1]!;
    expect([last.step, last.detail]).toEqual(['layers', 'the layers arm needs TWO layers on the frame and in the plan — got 0 on the frame, 2 in the plan']);
  });

  it('a plan naming ONE layer id fails the arm the same way', async () => {
    const report = await runNet({}, { layers: { layerIds: ['edges'], gesture: clickMark('edges') } });
    const last = report.steps[report.steps.length - 1]!;
    expect([last.step, last.detail]).toEqual(['layers', 'the layers arm needs TWO layers on the frame and in the plan — got 2 on the frame, 1 in the plan']);
  });

  it('a renderer that accepts the layered frame but draws no layer fails the arm (the plan\'s verify)', async () => {
    const report = await runNet({ drawLayers: false }, { layers: { layerIds: ['edges', 'nodes'], gesture: clickMark('nodes'), verify: (el) => el.querySelectorAll('div.layer').length === 2 } });
    const last = report.steps[report.steps.length - 1]!;
    expect([last.step, last.detail]).toEqual(['layers', 'the layered frame left nothing of both layers on screen']);
  });

  it('a layer gesture spoken through the VIEW\'s callbacks is caught — it landed under the view, not the layer', async () => {
    const report = await runNet({ speakThrough: 'view' });
    const last = report.steps[report.steps.length - 1]!;
    expect(last.step).toBe('layers');
    expect(last.detail).toContain('spoke through no layer bundle');
  });

  it('a plan whose gesture touches the FIRST layer is caught by the descriptor — the commit landed, under the wrong address', async () => {
    const report = await runNet({}, { layers: { layerIds: ['edges', 'nodes'], gesture: clickMark('edges') } });
    const last = report.steps[report.steps.length - 1]!;
    expect([last.step, last.detail]).toEqual(['layers', 'the layers arm misbehaved: bundle:net~edges · viewId:net~edges']);
  });

  it('a layer gesture on a column of the OTHER table is refused by the session — zero commits, the arm says so', async () => {
    const report = await runNet({ emitField: { nodes: 'weight' } }); // weight is an edges column; the nodes layer is judged against nodes
    const last = report.steps[report.steps.length - 1]!;
    expect([last.step, last.detail]).toEqual(['layers', 'the layer gesture landed 0 commit(s) — one gesture on one layer is exactly ONE']);
  });
});

// ── the bridge surfaces the other two verbs ────────────────────────────────────

describe('the React bridge surfaces reencodeRequest through the contract (host owns the picker)', () => {
  it('an axis-label click on a bound scatter asks the HOST — no built-in picker opens', async () => {
    const { view } = await buildFixture();
    const el = mountEl();
    const callbacks = { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() };
    const res = bindRenderer(scatterRenderer(), el, { viewId: 'scatter', callbacks });
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error('unreachable');
    res.view.update(stateFor('scatter', view.getState()));
    fireEvent.click(el.querySelector('[data-axis-channel="y"]')!);
    expect(callbacks.reencodeRequest).toHaveBeenCalledWith('y');
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    res.view.unmount();
    expect(el.childElementCount).toBe(0);
  });
});

describe('a bar asks the host for the channel its slots are bound on', () => {
  it.each([['category', { category: 'category' }], ['x', { x: 'category' }]])('bound on %s', async (channel, encodings) => {
    const { view } = await buildFixture();
    const el = mountEl();
    const callbacks = { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() };
    const res = bindRenderer(barRenderer(), el, { viewId: 'bar', callbacks });
    if (!res.ok) throw new Error('unreachable');
    res.view.update({ ...stateFor('bar', view.getState()), encodings });
    fireEvent.click(el.querySelector(`[data-axis-channel="${channel}"]`)!);
    expect(callbacks.reencodeRequest).toHaveBeenCalledWith(channel);
    res.view.unmount();
  });
});

// ── the node-link: the ninth first-party renderer, and what the kit can hold ──

/**
 * A REAL two-table session: nodes carrying the positions a `layout` act would
 * have written, edges carrying the four `bringOver` columns. The `net` view
 * declares both as layers, exactly as the CDC demo does.
 */
const NET_NODES = [
  { disease: 'flu', nx: 0, ny: 0, grp: 'viral' },
  { disease: 'cold', nx: 10, ny: 4, grp: 'viral' },
  { disease: 'strep', nx: 4, ny: 10, grp: 'bacterial' },
];
const NET_EDGES = [
  { src: 'flu', tgt: 'cold', source_x: 0, source_y: 0, target_x: 10, target_y: 4 },
  { src: 'cold', tgt: 'strep', source_x: 10, source_y: 4, target_x: 4, target_y: 10 },
];
const NET_LAYERS = [
  { layerId: 'edges', table: 'edges', rows: NET_EDGES, encodings: { source: 'src', target: 'tgt', sourceX: 'source_x', sourceY: 'source_y', targetX: 'target_x', targetY: 'target_y' } },
  { layerId: 'nodes', table: 'nodes', rows: NET_NODES, encodings: { x: 'nx', y: 'ny', key: 'disease', color: 'grp' } },
] as const;

async function buildNetSession(): Promise<SessionView> {
  const dashboard = buildDashboard({
    meta: { title: 'the disease network' },
    data: {
      nodes: { rows: NET_NODES, key: 'disease', columns: { disease: { role: 'identifier' }, nx: { role: 'measure' }, ny: { role: 'measure' }, grp: { role: 'dimension' } } },
      edges: { rows: NET_EDGES, columns: { src: { role: 'dimension' }, tgt: { role: 'dimension' }, source_x: { role: 'measure' }, source_y: { role: 'measure' }, target_x: { role: 'measure' }, target_y: { role: 'measure' } } },
    },
    actors: { net: { actor: 'user', label: 'The disease network' }, other: { actor: 'user', label: 'The groups' } },
    encodings: [
      {
        viewId: 'net',
        chartKind: 'network',
        channels: ['x', 'y'],
        layers: [
          { layerId: 'nodes', table: 'nodes', chartKind: 'network', channels: ['x', 'y', 'key'], initial: { x: 'nx', y: 'ny', key: 'disease' }, label: 'Diseases' },
          { layerId: 'edges', table: 'edges', chartKind: 'network', channels: ['sourceX', 'sourceY', 'targetX', 'targetY'], initial: { sourceX: 'source_x', sourceY: 'source_y', targetX: 'target_x', targetY: 'target_y' }, label: 'Co-occurrences' },
        ],
      },
      // ANOTHER view over the nodes table — the voice whose clause reaches the nodes layer and dims (the default
      // crossfilter reaches `net~nodes` over the shared table, and never `net~edges`: no column joins them)
      { viewId: 'other', chartKind: 'bar', channels: ['category'], initial: { category: 'grp' } },
    ],
    defaultTable: 'nodes',
  });
  const view = createSessionView(sessionSource(dashboard.createSession({ as: 'user' })), { as: 'user' });
  await view.refresh();
  return view;
}

/**
 * The 1.7 host: ONE fold per frame, and the fold is for the LAYER and not the
 * view — every mark on this frame belongs to the nodes layer, so the nodes
 * layer's clause is the SELF one — the clause a chart must never dim itself
 * by, and the one it outlines (types.ts, RenderLayer: "a layer finds its own
 * under viewId~layerId"). No `layer.selection`: every layer reads this.
 */
function netState(st: SessionViewState): RenderState {
  return {
    rows: NET_NODES,
    encodings: {},
    selection: selectionForView(st.selections, layerAddress('net', 'nodes')),
    hover: null,
    theme: {},
    size: { width: 400, height: 300 },
    layers: NET_LAYERS as unknown as RenderState['layers'],
  };
}

/**
 * The 1.8 host: a fold PER LAYER, each at its own address and through the
 * session's own link graph, and the frame's fold at the view — the fallback
 * nobody on this frame reads, since both layers carry their own. Sibling
 * layers hold no default edge between them, so the edges' fold never carries
 * the nodes' click, and `other`'s clause reaches the nodes (one table) and
 * not the edges (no column joins them).
 */
function netStateFolded(st: SessionViewState): RenderState {
  const at = (address: string) => selectionForView(st.selections, address, 'intersect', st.links, st.cleared);
  return {
    ...netState(st),
    selection: at('net'),
    layers: NET_LAYERS.map((layer) => ({ ...layer, selection: at(layerAddress('net', layer.layerId)) })) as unknown as RenderState['layers'],
  };
}

/** The two hosts the node-link's pin runs under — the same assertions, the same real session. */
const NET_HOSTS: readonly [string, (st: SessionViewState) => RenderState][] = [
  ['the 1.7 host, one fold at the nodes address', netState],
  ['the 1.8 host, a fold per layer', netStateFolded],
];

const clickNode = (id: string) => (el: HTMLElement): void => {
  fireEvent.click(el.querySelector(`circle[data-node="${id}"]`)!);
};
const shiftClickNode = (id: string) => (el: HTMLElement): void => {
  fireEvent.click(el.querySelector(`circle[data-node="${id}"]`)!, { shiftKey: true });
};

describe.each(NET_HOSTS)('conformance — the node-link under %s, and the one thing the kit cannot hold', (_host, buildState) => {
  it('the generic arm now passes at net~nodes (the frame-map fix); the match arm is the one thing the kit still cannot hold', async () => {
    const view = await buildNetSession();
    const report = await runConformance({
      renderer: networkRenderer(),
      viewId: 'net',
      el: mountEl(),
      view,
      buildState,
      gesture: clickNode('flu'),
      matchGesture: shiftClickNode('cold'),
      layers: { layerIds: ['edges', 'nodes'], gesture: clickNode('strep'), verify: (el) => el.querySelectorAll('g.vzf-net-links line').length === 2 && el.querySelectorAll('g.vzf-net-nodes circle').length === 3 },
    });
    // RE-PINNED (the frame-map fix, `../conformance.ts` · `runConformance`): a
    // node-link has NO view-level mark — `net` here is a FRAME (no view-level
    // `initial`) and every circle belongs to the nodes LAYER, so the gesture
    // speaks through that layer's bundle and lands under `net~nodes`. The kit
    // used to stop at `commit-lands`, expecting the bare `viewId`; now it
    // reads `net`'s own `LinkNodeView.frame` off the map and drives/expects
    // the SAME address the gesture actually lands at — commit-lands and
    // crossfilter-returns both pass. This is exactly the resolution the prior
    // comment named ("the arm learns that a renderer may be layers-only").
    // ONE THING THE KIT STILL CANNOT HOLD, one step later: `match`'s own
    // self-addressability check (`selectionForView(st.selections, viewId)`)
    // was never touched by the frame-map fix — out of scope here, same as
    // `cell`/`neighbourhood` — so a match gesture that ALSO speaks through the
    // nodes layer bundle still reads as `self-missing` at the bare `viewId`.
    expect(report.ok).toBe(false);
    const last = report.steps[report.steps.length - 1]!;
    expect([last.step, last.ok]).toEqual(['match', false]);
    expect(last.detail).toBe('the match arm misbehaved: match-kind · many-values · self-missing');
    // everything up to it passed — including commit-lands and crossfilter-returns, now at net~nodes
    expect(report.steps.slice(0, -1).every((step) => step.ok)).toBe(true);
    expect(report.steps.find((s) => s.step === 'commit-lands')!.detail).toBe("commit #s1 carries its origin in the cause (net~nodes · user · conformance: net~nodes gesture)");
    expect(report.emissions).toEqual([
      { rawValue: 'flu', encoding: { kind: 'point', field: 'disease' } },
      { rawValue: { values: ['flu', 'cold'] }, encoding: { kind: 'match', field: 'disease' } },
    ]);
  });

  it('bound by hand over the same session, the whole loop closes: both tables drawn, ONE commit per gesture, under the LAYER address', async () => {
    const view = await buildNetSession();
    const el = mountEl();
    const bundles = new Map<string, RendererCallbacks>();
    const callbacksFor = (address: string): RendererCallbacks => ({
      emit: (emission) => {
        pending.push(view.emit(address, emission, `a click on ${address}`));
      },
      hover: () => undefined,
      reencodeRequest: () => undefined,
      navigate: () => undefined,
    });
    const pending: Promise<unknown>[] = [];
    for (const layerId of ['edges', 'nodes']) bundles.set(layerAddress('net', layerId), callbacksFor(layerAddress('net', layerId)));
    const res = bindRenderer(networkRenderer(), el, {
      viewId: 'net',
      callbacks: callbacksFor('net'),
      layers: { layerIds: ['edges', 'nodes'], callbacksFor: (address) => bundles.get(address)! },
    });
    if (!res.ok) throw new Error('bind failed');
    expect(res.view.update(buildState(view.getState()))).toEqual({ ok: true });
    // both tables are on the one frame, links under nodes
    expect(el.querySelectorAll('g.vzf-net-links line')).toHaveLength(2);
    expect(el.querySelectorAll('g.vzf-net-nodes circle')).toHaveLength(3);

    // a node click → ONE commit, under the nodes LAYER's address, with its own cause
    fireEvent.click(el.querySelector('circle[data-node="flu"]')!);
    await Promise.all(pending);
    await view.refresh();
    const afterPoint = view.getState();
    expect(afterPoint.commits.map((c) => [c.viewId, c.field, c.value, c.intent])).toEqual([['net~nodes', 'disease', 'flu', 'a click on net~nodes']]);
    // the layer finds its own clause by its own address — never by the view's
    expect(selectionForView(afterPoint.selections, 'net~nodes').clauses.get('net~nodes')?.value).toBe('flu');
    // …and the loop returns: the re-pushed frame outlines the selected node
    res.view.update(buildState(afterPoint));
    expect(el.querySelector('circle[data-node="flu"]')!.getAttribute('class')).toBe('vzf-dot vzf-selected');

    // a shift-click promotes it to the view's own SET (SET-1) — still ONE commit
    fireEvent.click(el.querySelector('circle[data-node="cold"]')!, { shiftKey: true });
    await Promise.all(pending);
    await view.refresh();
    const afterMatch = view.getState();
    expect(afterMatch.commits).toHaveLength(2);
    const landed = afterMatch.commits[1]!;
    expect([landed.viewId, landed.kind, landed.value]).toEqual(['net~nodes', 'match', { values: ['flu', 'cold'] }]);
    res.view.unmount();
  });

  it('the three readings the fold owes the frame — the OUTLINE is the layer\'s own clause, the DIM is another view\'s, and click-again CLEARS', async () => {
    const view = await buildNetSession();
    const el = mountEl();
    const pending: Promise<unknown>[] = [];
    const callbacksFor = (address: string): RendererCallbacks => ({
      emit: (emission) => {
        pending.push(view.emit(address, emission, `a click on ${address}`));
      },
      hover: () => undefined,
      reencodeRequest: () => undefined,
      navigate: () => undefined,
    });
    const res = bindRenderer(networkRenderer(), el, {
      viewId: 'net',
      callbacks: callbacksFor('net'),
      layers: { layerIds: ['edges', 'nodes'], callbacksFor },
    });
    if (!res.ok) throw new Error('bind failed');
    const push = async (): Promise<void> => {
      await Promise.all(pending);
      await view.refresh();
      expect(res.view.update(buildState(view.getState()))).toEqual({ ok: true });
    };
    const classOf = (selector: string): string | null => el.querySelector(selector)?.getAttribute('class') ?? null;
    await push();
    // ANOTHER view's clause lands (the groups bar): the bacterial node dims, and only it — the links keep their ends' brightness
    await view.emit('other', { rawValue: 'viral', encoding: { kind: 'point', field: 'grp' } }, 'the groups bar');
    await push();
    expect(classOf('circle[data-node="strep"]')).toBe('vzf-dot vzf-dim');
    expect(classOf('circle[data-node="flu"]')).toBe('vzf-dot');
    expect(classOf('line[aria-label="cold — strep"]')).toBe('vzf-net-link vzf-dim');
    expect(classOf('line[aria-label="flu — cold"]')).toBe('vzf-net-link');
    // the nodes layer's OWN click: outlined, and it dims nothing of its own — cold stays bright beside the selected flu
    fireEvent.click(el.querySelector('circle[data-node="flu"]')!);
    await push();
    expect(classOf('circle[data-node="flu"]')).toBe('vzf-dot vzf-selected');
    expect(classOf('circle[data-node="cold"]')).toBe('vzf-dot');
    expect(classOf('line[aria-label="flu — cold"]')).toBe('vzf-net-link');
    // click-again CLEARS: the chart read its own clause off the fold as SELF, so the second click is the clearing one
    fireEvent.click(el.querySelector('circle[data-node="flu"]')!);
    await push();
    const st = view.getState();
    expect(selectionForView(st.selections, 'net~nodes').clauses.get('net~nodes')).toBeUndefined();
    expect(el.querySelector('circle.vzf-selected')).toBeNull();
    expect(st.commits.map((c) => [c.viewId, c.kind, c.value])).toEqual([
      ['other', 'point', 'viral'],
      ['net~nodes', 'point', 'flu'],
      ['net~nodes', 'point', null],
    ]);
    // …and the other view's clause is still in force: strep is still dim
    expect(classOf('circle[data-node="strep"]')).toBe('vzf-dot vzf-dim');
    res.view.unmount();
  });
});

// ── protocol 1.3: the walk arm on a REAL two-table session ────────────────────

describe('conformance — the walk arm (one gesture on a node, one commit, the ids recorded with the question)', () => {
  const clickProbeButton = (el: HTMLElement): void => {
    fireEvent.click(el.querySelector('button.probe')!);
  };

  /** The bestiary's own reader, in this block's scope: the run stopped HERE, with THIS sentence. */
  function failsAt(report: ConformanceReport, step: string, detailContains: string): void {
    const last = report.steps[report.steps.length - 1]!;
    expect(report.ok).toBe(false);
    expect(last.step, explain(report)).toBe(step);
    expect(last.detail).toContain(detailContains);
  }

  async function runWalk(options: LayeredRendererOptions, extras: Partial<ConformancePlan> = {}): Promise<ConformanceReport> {
    // WALKABLE, not the plain fixture: a walk needs the two relations that say
    // `edges` is an edge table AND the capability that declares the voice — a
    // neighbourhood is never assumed (src/links/voice.ts).
    const { view } = await buildNetworkFixture({ ...WALKABLE, ...ownBinding('size') });
    return runConformance({
      renderer: layeredRenderer(options),
      viewId: 'net',
      el: mountEl(),
      view,
      buildState: (st) => networkState(st),
      gesture: clickProbeButton,
      verifyUpdate: () => true,
      neighbourhoodGesture: clickWalk,
      layers: { layerIds: ['edges', 'nodes'], gesture: clickMark('nodes') },
      ...extras,
    });
  }

  it('a renderer declaring the walk passes: ONE commit under the EDGES address, the seed inside the set it recorded', async () => {
    const report = await runWalk({ walk: { field: 'source', seed: 'flu' } });
    expect(report.ok, explain(report)).toBe(true);
    expect(report.steps).toHaveLength(15);
    expect(report.steps.find((s) => s.step === 'neighbourhood')!.detail).toBe(
      'the walk gesture landed ONE commit under net~edges: the seed and the 1 node(s) it touches, and its clause is addressable',
    );
    // the emission is the QUESTION — a seed on an endpoint column, never a set
    expect(report.emissions).toEqual([
      { rawValue: 12, encoding: { kind: 'point', field: 'size' } },
      { rawValue: 'flu', encoding: { kind: 'neighbourhood', field: 'source' } },
      { rawValue: 'viral', encoding: { kind: 'point', field: 'group' } },
    ]);
  });

  it('the landed commit carries the answer BESIDE the question, under the edges address', async () => {
    const { view } = await buildNetworkFixture({ ...WALKABLE, ...ownBinding('size') });
    const report = await runConformance({
      renderer: layeredRenderer({ walk: { field: 'source', seed: 'flu' } }),
      viewId: 'net',
      el: mountEl(),
      view,
      buildState: (st) => networkState(st),
      gesture: clickProbeButton,
      verifyUpdate: () => true,
      neighbourhoodGesture: clickWalk,
      layers: { layerIds: ['edges', 'nodes'], gesture: clickMark('nodes') },
    });
    expect(report.ok, explain(report)).toBe(true);
    const walk = view.getState().commits.find((c) => c.kind === 'neighbourhood')!;
    expect([walk.viewId, walk.field, walk.fields]).toEqual(['net~edges', 'source ↔ target', ['source', 'target']]);
    expect(walk.value).toEqual({ seed: 'flu', derivation: 'ego', hops: 1, ids: ['flu', 'cold'] });
    // and the ONE reader a renderer draws the ego net with agrees with the record
    expect(selfSelectedNeighbourhood(selectionForView(view.getState().selections, 'net~edges'))).toEqual({
      fields: ['source', 'target'],
      seed: 'flu',
      derivation: 'ego',
      hops: 1,
      ids: ['flu', 'cold'],
    });
  });

  it('protocol 1.4: a renderer that says WHICH walk gets that walk — and the 1.3 emission still binds and lands the ego one', async () => {
    const { view } = await buildNetworkFixture({ ...WALKABLE, ...ownBinding('size') });
    const report = await runConformance({
      renderer: layeredRenderer({ walk: { field: 'source', seed: 'flu', ask: { derivation: 'path', to: 'strep' } } }),
      viewId: 'net',
      el: mountEl(),
      view,
      buildState: (st) => networkState(st),
      gesture: clickProbeButton,
      verifyUpdate: () => true,
      neighbourhoodGesture: clickWalk,
      layers: { layerIds: ['edges', 'nodes'], gesture: clickMark('nodes') },
    });
    // the arm judges the COMMIT, whichever walk it was: one commit, the seed inside the set it recorded
    expect(report.ok, explain(report)).toBe(true);
    expect(report.emissions[1]).toEqual({ rawValue: 'flu', encoding: { kind: 'neighbourhood', field: 'source', walk: { derivation: 'path', to: 'strep' } } });
    const walk = view.getState().commits.find((c) => c.kind === 'neighbourhood')!;
    expect(walk.value).toEqual({ seed: 'flu', derivation: 'path', hops: 2, to: 'strep', ids: ['flu', 'cold', 'strep'] });
    // …and the ONE reader a renderer draws with carries the far end through, `to` and all
    expect(selfSelectedNeighbourhood(selectionForView(view.getState().selections, 'net~edges'))).toMatchObject({ derivation: 'path', hops: 2, to: 'strep' });
    // the 1.3 shape — no `walk` key — is the emission every other test in this block drives, and it
    // lands the one-hop ego walk unchanged (see 'the landed commit carries the answer BESIDE the question')
  });

  it.each<[string, (day: Date) => unknown, (day: Date) => unknown]>([
    ['a `Date` asked over ISO text ends', day => day, day => day.toISOString()],
    ['ISO text asked over `Date` ends', day => day.toISOString(), day => day],
    ['a plain day asked over the full text', day => day.toISOString().slice(0, 10), day => day.toISOString()],
  ])('a date is one seed in any spelling: %s', async (_name, asked, held) => {
    const [first, second] = [new Date(Date.UTC(2026, 2, 1)), new Date(Date.UTC(2026, 2, 2))];
    const { view } = await buildNetworkFixture({ ...WALKABLE, ...ownBinding('size'), data: {
      nodes: { rows: NODES, key: 'id' }, edges: { rows: [{ source: held(first), target: held(second), weight: 5 }] },
    } });
    const report = await runWalk({ walk: { field: 'source', seed: asked(first) } }, { view });
    expect(report.steps.find((s) => s.step === 'neighbourhood')!.detail, explain(report)).toContain('the seed and the 1 node(s) it touches');
  });

  it('a renderer DECLARING the walk but given no neighbourhoodGesture fails the arm honestly', async () => {
    const report = await runWalk({ walk: { field: 'source', seed: 'flu' } }, { neighbourhoodGesture: undefined });
    const last = report.steps[report.steps.length - 1]!;
    expect([last.step, last.ok, last.detail]).toEqual([
      'neighbourhood',
      false,
      'the renderer declares the neighbourhood emission kind but the plan provides no neighbourhoodGesture to drive',
    ]);
  });

  it('a walk gesture that emits no walk fails the arm', async () => {
    const report = await runWalk({ walk: { field: 'source', seed: 'flu' } }, { neighbourhoodGesture: clickProbeButton });
    failsAt(report, 'neighbourhood', 'the walk gesture produced no neighbourhood emission');
  });

  it('a walk the session refuses lands NO commit, and the arm says so', async () => {
    // 'weight' is a real column of the edges table and NOT an endpoint of any
    // relation — the session refuses in a sentence rather than walking nothing
    const report = await runWalk({ walk: { field: 'weight', seed: 'flu' } });
    failsAt(report, 'neighbourhood', 'the walk gesture landed 0 commit(s) — one gesture on one node is exactly ONE');
  });

  it('a refused walk shadowed by a stray point commit is caught by the descriptor', async () => {
    const report = await runWalk({ walk: { field: 'weight', seed: 'flu', then: { field: 'weight', value: 5 } } });
    failsAt(report, 'neighbourhood', 'kind:point · endpoints-missing · seed-not-in-set · asked-address · self-missing');
  });

  it('a PLAIN VIEW can walk too: with the edges as its own table the ask goes through the view\'s voice and lands there', async () => {
    // the one shape a layer address is NOT part of: the view's table IS the
    // edges, so the walk is the VIEW's act and the arm judges it at `net`
    const { view } = await buildNetworkFixture({ ...WALKABLE, ...ownBinding('weight'), defaultTable: 'edges' });
    const report = await runConformance({
      renderer: layeredRenderer({ walk: { field: 'source', seed: 'flu', through: 'view' }, viewField: 'weight' }),
      viewId: 'net',
      el: mountEl(),
      view,
      // the view's OWN rows are the edges here — it is judged against that table
      buildState: (st) => ({ ...networkState(st), rows: EDGES }),
      gesture: clickProbeButton,
      verifyUpdate: () => true,
      neighbourhoodGesture: clickWalk,
      layers: { layerIds: ['edges', 'nodes'], gesture: clickMark('nodes') },
    });
    expect(report.ok, explain(report)).toBe(true);
    expect(report.steps.find((s) => s.step === 'neighbourhood')!.detail).toContain('landed ONE commit under net:');
  });

  it('a walk spoken through the VIEW instead of the edges bundle is judged at the address that spoke', async () => {
    // the stub's `speakThrough: 'view'` sends every layer act through the view's
    // callbacks: the walk then lands under `net`, whose table is the NODES, and
    // the session refuses a clause naming edge columns there
    const report = await runWalk({ walk: { field: 'source', seed: 'flu' }, speakThrough: 'view' });
    failsAt(report, 'neighbourhood', 'the walk gesture landed 0 commit(s) — one gesture on one node is exactly ONE');
  });
});
