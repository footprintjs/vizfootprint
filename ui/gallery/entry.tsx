/**
 * The gallery page — the visual acceptance surface. Mounts the FLAGSHIP
 * cockpit (`<VizCockpit>`) against the scripted real session, wired the way a
 * consumer would: one `createSessionView` store, `useSessionView` for state,
 * action callbacks back into the store.
 *
 * Single screen, nothing to scroll: the compact time bar rides the top strip
 * (⚑ opens the bookmark naming modal), the charts FILL all remaining height
 * at their measured size (crisp SVG), and the panels live behind the report
 * chips on the slim status strip — each chip carries a live badge and opens a
 * large frosted-glass modal. The charts read their axis fields from the
 * ENCODINGS fold — pick a new column in the axis picker and the scatter
 * re-renders on the new field (the reencode verb, end to end).
 */
import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  VizCockpit,
  VizScatter,
  VizBar,
  VizLine,
  VizMap,
  VizHistogram,
  VizHeatmap,
  VizBoxPlot,
  TimeTravelBar,
  BranchMap,
  BranchPill,
  PathsModal,
  CompareModal,
  ForkToast,
  DiscardModal,
  AdoptToast,
  CommitLog,
  FdrLedger,
  GapsPanel,
  ReadinessPanel,
  createSessionView,
  sessionSource,
  useSessionView,
  useTimeTravel,
  selectionForView,
  keepPredicate,
  type AdoptSummaryView,
  type NavigateViewState,
  type ViewView,
  type SessionView,
  type SessionViewState,
} from '../src/index.js';
import { buildScriptedSession } from './scripted.js';
import { CATEGORIES, CATEGORY_COLORS, GALLERY_GEO, REGIONS, type GalleryRow } from './data.js';
import { VegaLiteCell } from './VegaLiteCell.js';
// the HOST side of the transform-ownership rule: this page (not the chart)
// computes the histogram's buckets and the box plot's statistics with
// src/data's pure host-side helpers
import { equalWidthBins, recountBins, boxSummary } from '../../src/data/index.js';

// The old page-local clause matcher is GONE (RP-1): the contract's
// `selectionForView` derives the clause-addressable selection straight from
// the adapter state's per-view fold, and `keepPredicate` folds it — one
// evaluator, parity-pinned against src/data, never a page reimplementation.

/**
 * The least width each chart on this page draws in, as its own refusal names it for this page's data
 * ("give it a width of at least N px", read with the page at 720 px wide). The cockpit gives each chart at
 * least that on the desktop flow band and in the grid, wrapping rather than squeezing one (`CockpitChart.minWidth`).
 * A chart is refused in words when its plot has no room; the smoke test refuses a page where any chart is
 * refused at its constrained desktop viewport, so a number gone stale is seen there.
 */
const LEAST_WIDTH = { scatter: 96, line: 194, bar: 76, histogram: 104, heatmap: 100, boxplot: 88 } as const;
/**
 * The least height the two charts whose height this page's data sets draw in, as their refusals name it at
 * the widths this page gives them: the heatmap's five category rows, the line's five-series legend. A focus
 * thumbnail draws its chart at least this tall (and at least the cockpit's THUMBNAIL_DRAW_HEIGHT).
 */
const LEAST_HEIGHT = { line: 132, heatmap: 150 } as const;

function App(props: { view: SessionView; rows: readonly GalleryRow[] }): JSX.Element {
  const { view, rows } = props;
  const state: SessionViewState = useSessionView(view);
  const time = useTimeTravel(view);
  // Present: the bookmarks of the path in view, as a slideshow the cockpit draws; acting is paused while it runs
  const [presenting, setPresenting] = useState(false);
  const readOnly = presenting;
  const tour = time.model.present;
  const slideshow =
    presenting && tour.stops.length > 0
      ? {
          active: true,
          title: tour.stops[tour.index]!.label,
          index: tour.index,
          count: tour.stops.length,
          onPrev: () => void (tour.previous !== null && time.onSeek(tour.previous)),
          onNext: () => void (tour.next !== null && time.onSeek(tour.next)),
          onExit: () => setPresenting(false),
        }
      : undefined;

  // ── BR-2: the named-paths loop (pill → paths modal; map menu → compare modal) ──
  const [pathsOpen, setPathsOpen] = useState(false);
  const [compareWith, setCompareWith] = useState<string | null>(null); // a commit id, or null = closed
  // ── TL-1: the lifecycle — the map's menu ASKS to discard; adopt reports back ──
  const [discardFrom, setDiscardFrom] = useState<string | null>(null); // a commit id, or null = closed
  const [adopted, setAdopted] = useState<AdoptSummaryView | null>(null);
  const [showArchivedLanes, setShowArchivedLanes] = useState(false);

  // the scatter's fields come from the ENCODING fold (the reencode verb's state)
  const enc = state.encodings['scatter'] ?? {};
  const xField = enc['x'] ?? 'price';
  const yField = enc['y'] ?? 'rating';
  const columns = state.columns[state.defaultTable] ?? [];

  // one clause-addressable selection per view (self named for exclusion) — RP-1
  const selFor = (self: string | null) => selectionForView(state.selections, self);
  // a view's window as the session served it (`views[].window`, `windowNote`), handed to its chart as is, and the
  // chart's zoom and its reset recorded through the same navigate (`vizfootprint-ui` · `charts/window`). The promise
  // is handed back, so the chart holds the picture of a gesture until the record has it
  const windowFor = (viewId: string) => {
    const v = state.views.find((x) => x.viewId === viewId);
    return {
      ...(v?.window === undefined ? {} : { window: v.window }),
      ...(v?.windowNote === undefined ? {} : { windowNote: v.windowNote }),
      onWindow: (w: NonNullable<ViewView['window']>) => view.navigate(viewId, { ...w } as NavigateViewState),
    };
  };

  const scatterData = useMemo(
    () =>
      rows.map((r) => ({
        id: r.id,
        x: typeof r[xField] === 'number' ? (r[xField] as number) : 0,
        y: typeof r[yField] === 'number' ? (r[yField] as number) : 0,
        category: r.category,
        row: r, // the source row — VizScatter evaluates the selection clauses against it
      })),
    [rows, xField, yField],
  );

  // aggregated charts recompute their HOST-owned data under the other views'
  // clauses (the transform-ownership rule: the host aggregates, never the chart)
  const keepBar = keepPredicate(selFor('bar'));
  const barData = CATEGORIES.map((category) => ({
    category,
    count: rows.filter((r) => r.category === category && keepBar(r)).length,
  }));

  // the line's fields come from ITS encoding fold; its data recomputes under
  // the OTHER views' selections (crossfilter self-exclusion, like the bar)
  const encL = state.encodings['line'] ?? {};
  const lineX = encL['x'] ?? 'date';
  const lineY = encL['y'] ?? 'price';
  const lineData = useMemo(
    () =>
      rows
        .filter((r) => keepPredicate(selectionForView(state.selections, 'line'))(r))
        .map((r) => ({
          date: String(r[lineX]),
          value: typeof r[lineY] === 'number' ? (r[lineY] as number) : 0,
          series: r.category,
        })),
    [rows, lineX, lineY, state.selections],
  );

  // the histogram's field comes from ITS encoding fold; the HOST owns the bins
  // (transform ownership): fixed equal-width edges over ALL rows — stable while
  // its own brush lands — with counts recomputed under the OTHER views' clauses
  // (the VizBar recompute pattern, via recountBins over the same edges).
  const encH = state.encodings['histogram'] ?? {};
  const histField = encH['x'] ?? 'price';
  const histValueOf = (r: GalleryRow): number | string | null => {
    const v = r[histField];
    return typeof v === 'number' || typeof v === 'string' ? v : null;
  };
  const histEdges = useMemo(
    () => equalWidthBins(rows.map(histValueOf).filter((v): v is number | string => v !== null), { buckets: 8 }),
    // histValueOf closes only over histField — the deps carry its real inputs
    [rows, histField],
  );
  const keepHist = keepPredicate(selFor('histogram'));
  const histData = recountBins(
    histEdges,
    rows.filter(keepHist).map(histValueOf).filter((v): v is number | string => v !== null),
  ).bins;

  // the heatmap's 2-D cells (D30): the SAME fixed x edges for every category
  // row (equalWidthBins over ALL rows — stable while its own cell is live),
  // counts recomputed per (bucket, category) under the OTHER views' clauses.
  const encHm = state.encodings['heatmap'] ?? {};
  const heatXField = encHm['x'] ?? 'price';
  const heatYField = encHm['y'] ?? 'category';
  const heatValueOf = (r: GalleryRow): number | string | null => {
    const v = r[heatXField];
    return typeof v === 'number' || typeof v === 'string' ? v : null;
  };
  const heatRowOf = (r: GalleryRow): string => String(r[heatYField]);
  const heatEdges = useMemo(
    () => equalWidthBins(rows.map(heatValueOf).filter((v): v is number | string => v !== null), { buckets: 6 }),
    // heatValueOf closes only over heatXField — the deps carry its real inputs
    [rows, heatXField],
  );
  const keepHeat = keepPredicate(selFor('heatmap'));
  const heatRows = [...new Set(rows.map(heatRowOf))];
  const heatData = heatRows.flatMap((y) =>
    recountBins(
      heatEdges,
      rows.filter((r) => heatRowOf(r) === y && keepHeat(r)).map(heatValueOf).filter((v): v is number | string => v !== null),
    ).bins.map((b) => ({ x0: b.x0, x1: b.x1, y, count: b.count })),
  );

  // the box plot's fields come from ITS encoding fold; the HOST owns the
  // per-category statistics (transform ownership, one tier up from a count):
  // boxSummary computes quartiles/whiskers/outliers over the rows that
  // survive the OTHER views' clauses (the VizBar recompute pattern).
  const encBox = state.encodings['boxplot'] ?? {};
  const boxXField = encBox['x'] ?? 'category';
  const boxYField = encBox['y'] ?? 'price';
  const boxValueOf = (r: GalleryRow): number | string | null => {
    const v = r[boxYField];
    return typeof v === 'number' || typeof v === 'string' ? v : null;
  };
  const keepBox = keepPredicate(selFor('boxplot'));
  const boxCategories = useMemo(() => [...new Set(rows.map((r) => String(r[boxXField])))], [rows, boxXField]);
  const boxData = boxCategories.flatMap((category) => {
    const values = rows
      .filter((r) => String(r[boxXField]) === category && keepBox(r))
      .map(boxValueOf)
      .filter((v): v is number | string => v !== null);
    const summary = boxSummary(values);
    return summary ? [{ category, ...summary }] : []; // an empty-under-crossfilter category is honestly omitted, never a fabricated box
  });

  // the map's value per region = the crossfiltered row COUNT (the canonical wiring)
  const keepMap = keepPredicate(selFor('map'));
  const mapData = REGIONS.map((region) => ({
    region: region as string,
    value: rows.filter((r) => r.region === region && keepMap(r)).length,
  }));

  const keepAll = keepPredicate(selFor(null)); // the whole-dashboard truth — nothing excluded
  const selectedCount = rows.filter((r) => keepAll(r)).length;

  // RP-3: the agent-authored charts — each a real cockpit cell rendered through
  // the SAME RP-2 vega-lite bridge as the 'vl' cell (VegaLiteCell), receiving
  // the crossfilter (its marks dim under every other view's selection).
  const agentChartCells = state.charts.map((chart) => ({
    id: chart.viewId,
    weight: 2.5,
    caption: `Agent-authored (ledgered ✓): ${chart.claim}`,
    render: ({ width, height }: { width: number; height: number }) => (
      <VegaLiteCell
        viewId={chart.viewId}
        spec={chart.spec as Parameters<typeof VegaLiteCell>[0]['spec']}
        rows={rows}
        selection={selFor(chart.viewId)}
        theme={{}}
        width={width}
        height={height}
        onEmit={() => {
          /* a proposed chart is a hypothesis to view — it RECEIVES crossfilter; its own brush is display-only in v1 */
        }}
      />
    ),
  }));

  return (
    <VizCockpit
      readOnly={readOnly}
      slideshow={slideshow}
      // LY-1: the arrangement is SESSION state — the cockpit renders state.layout
      // (the fold at the cursor) and every gesture lands through view.setLayout,
      // so presets/order/focus time-travel, fork, and present like everything else.
      layout={state.layout}
      onLayoutChange={(change) => void view.setLayout(change)}
      top={
        <TimeTravelBar
          {...time}
          presenting={presenting}
          onPresent={() => setPresenting(true)}
          onStopPresenting={() => setPresenting(false)}
          pathPill={<BranchPill paths={state.paths} onClick={() => setPathsOpen(true)} />}
        />
      }
      toast={
        <>
          <ForkToast events={state.paths.events} onOpenPaths={() => setPathsOpen(true)} />
          <PathsModal
            open={pathsOpen}
            onClose={() => setPathsOpen(false)}
            paths={state.paths}
            cursor={state.cursor}
            readOnly={readOnly}
            onSwitch={(name) => void view.switchPath(name)}
            onRename={(from, to) => void view.renamePath(from, to)}
            onNewPath={(commitId) => void view.newPathAt(commitId)}
            onArchive={(name) => void view.archivePath(name)}
            onRestore={(name) => void view.restorePath(name)}
          />
          <DiscardModal
            commitId={discardFrom}
            onClose={() => setDiscardFrom(null)}
            stepsAfter={
              discardFrom === null ? undefined : state.activePathIds.length - 1 - state.activePathIds.indexOf(discardFrom)
            }
            onConfirm={(commitId) => void view.discardFromHere(commitId)}
          />
          <AdoptToast summary={adopted} onDismiss={() => setAdopted(null)} />
          <CompareModal
            open={compareWith !== null}
            onClose={() => setCompareWith(null)}
            paths={state.paths}
            initialA={compareWith ?? undefined}
            initialB={state.paths.current ?? state.cursor ?? undefined}
            onCompare={(a, b) => view.compare(a, b)}
          />
        </>
      }
      charts={[
        {
          id: 'scatter',
          minWidth: LEAST_WIDTH.scatter,
          weight: 3,
          caption: `Scatter — drag to brush ${xField}; click an axis label to re-encode`,
          render: ({ width, height }) => (
            <VizScatter
              viewId="scatter"
              data={scatterData}
              xField={xField}
              yField={yField}
              width={width}
              height={height}
              colorOf={(c) => CATEGORY_COLORS[c ?? ''] ?? 'var(--vzf-brand)'}
              selection={selFor('scatter')}
              columns={columns}
              encoding={enc}
              onEmit={(e) => void view.emit('scatter', e, 'scatter gesture')}
              onReencode={(v, c, f) => void view.reencode(v, c, f)}
              {...windowFor('scatter')}
            />
          ),
        },
        {
          id: 'line',
          minWidth: LEAST_WIDTH.line,
          minHeight: LEAST_HEIGHT.line,
          weight: 3,
          caption: `Line — drag to brush ${lineX}; mean ${lineY} per week by category`,
          render: ({ width, height }) => (
            <VizLine
              viewId="line"
              data={lineData}
              dateField={lineX}
              valueField={lineY}
              width={width}
              height={height}
              colorOf={(s) => CATEGORY_COLORS[s ?? ''] ?? 'var(--vzf-brand)'}
              columns={columns}
              encoding={encL}
              onEmit={(e) => void view.emit('line', e, 'time brush')}
              onReencode={(v, c, f) => void view.reencode(v, c, f)}
              {...windowFor('line')}
            />
          ),
        },
        {
          id: 'bar',
          minWidth: LEAST_WIDTH.bar,
          weight: 2.5,
          caption: 'Bar — click a category to select',
          render: ({ width, height }) => (
            <VizBar
              viewId="bar"
              data={barData}
              field="category"
              width={width}
              height={height}
              colorOf={(c) => CATEGORY_COLORS[c] ?? 'var(--vzf-brand)'}
              selection={selFor('bar')}
              columns={columns}
              onEmit={(e) => void view.emit('bar', e, 'bar click')}
              onReencode={(v, c, f) => void view.reencode(v, c, f)}
            />
          ),
        },
        {
          id: 'map',
          weight: 2.5,
          caption: 'Map — click a region to select; click again to clear',
          render: ({ width, height }) => (
            <VizMap
              viewId="map"
              geo={GALLERY_GEO}
              regionField="region"
              data={mapData}
              valueLabel="rows"
              width={width}
              height={height}
              selection={selFor('map')}
              onEmit={(e) => void view.emit('map', e, 'region click')}
            />
          ),
        },
        {
          id: 'histogram',
          minWidth: LEAST_WIDTH.histogram,
          weight: 2.5,
          caption: `Histogram — drag across ${histField} buckets; click a bar for one bucket, again to clear`,
          render: ({ width, height }) => (
            <VizHistogram
              viewId="histogram"
              data={histData}
              field={histField}
              width={width}
              height={height}
              selection={selFor('histogram')}
              columns={columns}
              encoding={encH}
              onEmit={(e) => void view.emit('histogram', e, 'histogram brush')}
              onReencode={(v, c, f) => void view.reencode(v, c, f)}
            />
          ),
        },
        {
          id: 'heatmap',
          minWidth: LEAST_WIDTH.heatmap,
          minHeight: LEAST_HEIGHT.heatmap,
          weight: 2.5,
          caption: `Heatmap — click a cell to select ${heatXField} AND ${heatYField} together; click again to clear`,
          render: ({ width, height }) => (
            <VizHeatmap
              viewId="heatmap"
              data={heatData}
              xField={heatXField}
              yField={heatYField}
              width={width}
              height={height}
              selection={selFor('heatmap')}
              columns={columns}
              encoding={encHm}
              onEmit={(e) => void view.emit('heatmap', e, 'heatmap cell click')}
              onReencode={(v, c, f) => void view.reencode(v, c, f)}
            />
          ),
        },
        {
          id: 'boxplot',
          minWidth: LEAST_WIDTH.boxplot,
          weight: 2.5,
          caption: `Box plot — click a box to select ${boxXField}; ${boxYField} quartiles, whiskers, and outliers`,
          render: ({ width, height }) => (
            <VizBoxPlot
              viewId="boxplot"
              data={boxData}
              xField={boxXField}
              yField={boxYField}
              width={width}
              height={height}
              selection={selFor('boxplot')}
              columns={columns}
              encoding={encBox}
              onEmit={(e) => void view.emit('boxplot', e, 'box plot click')}
              onReencode={(v, c, f) => void view.reencode(v, c, f)}
            />
          ),
        },
        {
          id: 'vl',
          weight: 2.5,
          caption: 'Vega-Lite (bridge) — drag to brush rating',
          render: ({ width, height }) => (
            <VegaLiteCell
              viewId="vl"
              rows={rows}
              selection={selFor('vl')}
              theme={{}}
              width={width}
              height={height}
              onEmit={(e) => void view.emit('vl', e, 'vega-lite bridge gesture')}
            />
          ),
        },
        ...agentChartCells,
      ]}
      reports={[
        {
          id: 'commits',
          title: 'Commit log',
          icon: '🧾',
          badge: state.commits.length,
          content: <CommitLog commits={state.commits} onSeek={(id) => void view.seek(id)} />,
        },
        {
          id: 'branches',
          title: 'Branch map',
          icon: '🌿',
          badge: state.branches.length,
          content: (
            <>
              {state.paths.archivedList.length > 0 && (
                <label className="vzf-paths-note" data-vzf="bm-archived-toggle">
                  <input
                    type="checkbox"
                    checked={showArchivedLanes}
                    onChange={(e) => setShowArchivedLanes(e.target.checked)}
                  />{' '}
                  show archived lanes ({state.paths.archivedList.length}) — hidden by default, never erased
                </label>
              )}
              <BranchMap
                commits={state.commits}
                cursor={state.cursor}
                head={state.head}
                bookmarks={state.bookmarks}
                paths={state.paths.list}
                archivedPaths={state.paths.archivedList}
                showArchived={showArchivedLanes}
                onSeek={(id) => void view.seek(id)}
                onNewPath={(id) => void view.newPathAt(id)}
                onBringOver={(id) => void view.bringOver(id)}
                onUndo={(id) => void view.undo(id)}
                onCompare={(id) => setCompareWith(id)}
                {...(readOnly
                  ? {} // present mode: the lifecycle actions are paused
                  : {
                      onDiscardFrom: (id: string) => setDiscardFrom(id),
                      onAdoptPath: (name: string) => void view.adoptPath(name).then(setAdopted),
                    })}
              />
            </>
          ),
        },
        {
          id: 'ledger',
          title: 'FDR ledger',
          icon: '⚖️',
          badge: state.ledger.discoveries,
          content: <FdrLedger ledger={state.ledger} />,
        },
        {
          id: 'analyses',
          title: 'Analyses',
          icon: '🧪',
          badge: state.readiness.filter((r) => r.ready).length,
          content: <ReadinessPanel heading={false} analyses={state.readiness} onAnalyze={(id) => void view.analyze(id)} />,
        },
        {
          id: 'gaps',
          title: 'Gaps',
          icon: '⚠️',
          badge: state.gaps.length,
          content: <GapsPanel heading={false} gaps={state.gaps} />,
        },
      ]}
      status={`${selectedCount} of ${rows.length} rows selected · provider: scripted session`}
    />
  );
}

async function main(): Promise<void> {
  const { session, rows } = await buildScriptedSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  const el = document.getElementById('root');
  if (!el) throw new Error('gallery: #root missing');
  createRoot(el).render(<App view={view} rows={rows} />);
}

void main();
