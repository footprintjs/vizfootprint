import { projectPaths, type OverviewProjection } from '../../pathEventOverview.js';
import { recordById } from '../../../log/log.js';
import { isTestAnalogCommit } from '../../../fdr/index.js';
import { keepsFragment, keepsOf } from '../../selectionKeeps.js';
import { applyLinkOverrides } from '../../../links/index.js';
import { deepFreeze } from '../../../detach/index.js';
import { describeRules } from '../../../encoding/index.js';
import { DASHBOARD_PROSE_ID } from '../../../prose/index.js';
import type { ReachesFragment } from '../../reaches.js';
import { addressesOf } from '../../layers.js';
import { selectionInfoOf } from '../../wire.js';
import { WINDOW_FIELD, windowScope } from '../../viewWindow.js';
import { windowOfView } from '../../windowAsk.js';
import { SORT_FIELD, sortScope } from '../../viewSort.js';
import { sortOfView } from '../../sortAsk.js';
import type {
  ChartInfo,
  ColumnFacet,
  GapCode,
  Overview,
  OverviewOptions,
  PathsState,
  TimeState,
  AnalysisReadiness,
  NarrowedAt,
  TravelledAt,
} from '../../types.js';
import type { LiveSession } from '../state.js';
import { offersNow, offerStamp, liveQuestionOf } from '../changes/guards.js';
import { branchPath } from '../navigation/lineage.js';
import { effectiveTablesOf, relationsAt } from '../read/providers.js';
import { effectiveColumnsOf } from '../read/columns.js';
import { frameOf } from '../read/views.js';
import { clausesOn } from '../read/selections.js';
import { retravelStale } from '../relations/fold.js';
import { selectedCount } from '../read/counts.js';
import { probeCapability, silenceOf } from '../actions/capabilities.js';
import { claimChecksHere } from '../text/claims.js';
import { filtersNow, notesInfo } from '../text/describe.js';
import { resolveEncodings, fitsOfView, layerInfosAt } from '../read/encodings.js';
import { windowContextOf } from '../layout/window.js';
import { layoutsServed, sortContextOf } from '../layout/sort.js';
import { reachedBySource } from '../explain/reach.js';
import { voiceFacts } from './voice.js';

/** The overview's counts when none is asked for, or none is reached: one shared empty map, never written. */
export const NO_ROW_COUNTS: ReadonlyMap<string, number> = new Map();

/** How many journal records the overview carries (the latest) — a poll must not grow without bound; `dashboard.journal()` holds them all. Placeholder until measured. */
export const JOURNAL_TAIL = 50;

export function buildOverview(session: LiveSession, options?: OverviewOptions): Promise<Overview>;

export function buildOverview(session: LiveSession, options: OverviewOptions, readPaths: () => PathsState | undefined): Promise<OverviewProjection>;

export async function buildOverview(session: LiveSession, options?: OverviewOptions, readPaths?: () => PathsState | undefined): Promise<OverviewProjection> {
  await retravelStale(session); // a set the rows moved from under is folded again here, where an engine can be asked — before any row below reads it
  const notJudged = session.position.notJudgedHere(); // the tables the counts read whose rows here are not the commit's (`../../positionRows.ts`)
  const unreadDefault = notJudged.find((n) => n.table === session.defaultTable);
  // a layer's clause on another table is that table's, not this count's; over data replaced since this position, no count (`null`, never 0)
  const selCount = unreadDefault !== undefined ? null : await selectedCount(session, session.defaultTable, await clausesOn(session, session.defaultTable));

  // columns per table (schema only — VALUES never ride here; Q8). LIVE, from
  // the engine: this is the Sources projection, a READ of what each table has
  // now (a dropped connection is a fact of the read), never the build-time
  // landing `reachedBySource` judges from.
  const columns: Record<string, ColumnFacet[]> = {};
  const colNamesByTable = new Map<string, Set<string>>();
  for (const table of session.tablesAt()) {
    const cols = await effectiveColumnsOf(session, table); // branch-scoped: hides columns off the cursor's branch
    if ('rejected' in cols) {
      columns[table] = [];
      colNamesByTable.set(table, new Set());
    } else {
      // The encoding plane's facets: type + declared role/scale/label, and
      // the absence column's vocabulary — so an agent reading `whats_here`
      // knows "unavailable" is a kind of silence, not a category like any
      // other. Names + words, never values.
      columns[table] = session.runtime.encoding.facetsOf(table, cols);
      colNamesByTable.set(table, new Set(cols.map((c) => c.name)));
    }
  }
  const defaultCols = colNamesByTable.get(session.defaultTable) ?? new Set<string>();
  // the facets every VIEW-level judgement is made against — a view declares no table of its own,
  // so the plane, the prose and the encoding links all read the default table's columns. Read once:
  // a layer's are its own (`layerInfosAt`), and this is the world its `others` are judged in.
  const defaultFacets = columns[session.defaultTable] ?? [];
  const checks = await claimChecksHere(session); // every ref of a record that carries a claim, read at its own position
  // `views[].rowCount` only when the caller asks (`../../rowCount.ts`): without it the overview asks the engine nothing more and awaits nothing more
  const counting = options?.rowCounts === true ? session.rowCounts.rowCountsHere(session.runtime.views.keys(), session.countReads) : undefined; // a promise only where a filter reaches
  const rowCounts = counting === undefined ? NO_ROW_COUNTS : await counting;
  // `activeSelections[].keeps` only when the caller asks (`../../selectionKeeps.ts`): each live selection's own count, of its table's rows
  const keeps = options?.selectionCounts === true ? await keepsOf(session.activeFilters, session.keepsPort) : undefined;

  const views = [...session.runtime.views.values()].map((view) => {
    const cap = probeCapability(session, view.viewId);
    const picture = view.picture !== undefined; // a picture makes no selection (`../../../def/pictures.ts`): an empty voice, said in words
    const silent = silenceOf(session, cap, picture);
    return {
      viewId: view.viewId,
      actor: view.meta.actor,
      ...(view.meta.label !== undefined ? { label: view.meta.label } : {}),
      ...(view.meta.does !== undefined ? { does: view.meta.does } : {}),
      // the kind the definition declares, verbatim; absent with no encoding — never guessed from the channels
      ...(view.encoding !== undefined ? { chartKind: view.encoding.chartKind } : {}),
      ...voiceFacts(session, cap, picture),
      // OMIT-NEVER-DENY: the library knows a view is outside the grammar, so it SAYS so
      ...(silent !== undefined ? { silent } : {}),
      mounted: session.adapters.has(view.viewId),
      ...(rowCounts.has(view.viewId) ? { rowCount: rowCounts.get(view.viewId)! } : {}), // rows this chart keeps under the filters that reach it
      // The `reencode` fold (SPEC Q6 8th verb), branch-scoped at the cursor —
      // empty for a view with no declared encoding surface.
      encodings: session.viewEncodings(view.viewId),
      // The encoding plane: per channel, every column judged as if bound
      // there now, with the sentence for each refusal (the picker greys with
      // it; the agent's whats_here projects it to the names that fit).
      ...(view.encoding !== undefined
        ? {
            // NOT a frame's: a view that reads no rows of its own (`frameOf`) has
            // nothing to judge against the default table — it draws none of it — and
            // judging it there is what used to offer a frame the wrong table's columns.
            // Its LAYERS carry the verdicts instead, each against the table it reads.
            ...(frameOf(session, view.viewId) === undefined ? { fits: fitsOfView(session, view.viewId, view.encoding, defaultFacets) } : {}),
            // encoding links: what the view SHOWS — own bindings with followed channels laid over, refusals named
            effective: resolveEncodings(session, defaultFacets).get(view.viewId)!,
          }
        : {}),
      // the prose plane: every slot at the cursor, its staleness judged against what is on screen
      prose: session.proseOf(view.viewId, defaultFacets, undefined, checks),
      proposals: session.proposalsOf(view.viewId),
      // the layers, projected from the MAP with the plane's verdicts per layer: absent on a view that declares none (byte-identical to before layers existed)
      ...(view.layers !== undefined ? { layers: layerInfosAt(session, view, columns, defaultFacets) } : {}),
      ...(view.encoding?.facet !== undefined ? { facet: view.encoding.facet } : {}),
      // the FRAME, projected verbatim off the view's encoding: words, never numbers — a host folds
      // them into domains with `frameDomains` over rows it reads at the same cursor (../../../def/README.md, "The frame")
      ...(view.encoding?.frame !== undefined ? { frame: view.encoding.frame } : {}),
      // the NOTES, projected verbatim off the view's encoding, the way the frame is: the host hands them to
      // the renderer on `RenderState.notes`, so a def's notes reach every host with no hand wiring (src/def/notes.ts)
      ...(view.encoding?.notes !== undefined ? { notes: view.encoding.notes } : {}),
      // the WINDOW: the one layout fold, projected against the columns the view holds now (`../../viewWindow.ts`); absent when none is set
      ...windowOfView(session.activeLayouts.get(windowScope(view.viewId))?.[WINDOW_FIELD], windowContextOf(session, view.viewId, defaultFacets)),
      // the SORT: the same fold, projected against the view's table now (`../../viewSort.ts`); absent when the rows are in the table's own order
      ...sortOfView(session.activeLayouts.get(sortScope(view.viewId))?.[SORT_FIELD], sortContextOf(session, view.viewId, defaultFacets)),
    };
  });
  // ONE ENTRY PER ADDRESS, in map order (`../../layers.ts` · `addressesOf`): each
  // view under its id, then each of its layers under `viewId~layerId`. The
  // encoding fold is keyed by address and a layer's declared `initial` seeds
  // it, so the flattened lookups carry a layer's axes beside a view's — which
  // is what lets a host draw a layer from the same map it draws a view from.
  // A def with no layers gets exactly the rows it always did.
  const projected = new Map(views.map((v) => [v.viewId, v] as const));
  const encodings: Record<string, Readonly<Record<string, string>>> = {};
  const effectiveEncodings: Record<string, Readonly<Record<string, string>>> = {};
  for (const address of addressesOf(session.runtime.views.values())) {
    encodings[address] = session.viewEncodings(address);
    // a LAYER follows no encoding edge — an edge reaches a VIEW (`../../../links/materialize.ts`) —
    // so what a layer shows is what it declares, and its two entries are the same map
    effectiveEncodings[address] = projected.get(address)?.effective?.bindings ?? encodings[address];
  }
  const encodingPolicy = { onInvalid: session.runtime.encoding.rules.onInvalid ?? 'refuse', ruleScope: session.runtime.encoding.rules.ruleScope ?? ('dashboard' as const) };

  // where each clause filtered nothing, and where it travelled a relation, by consumer — ONE walk for both lists and
  // both keys (`reachedBySource`), from the same reading `why()` judges by (no engine in it), attached by source
  // address and only when non-empty, so a judgeable-everywhere dashboard's rows do not move
  const reached = reachedBySource(session);
  const reachedFragment = (viewId: string): { readonly narrowedFor?: Readonly<Record<string, NarrowedAt>>; readonly travelled?: Readonly<Record<string, TravelledAt>> } & ReachesFragment => {
    const narrowedFor = reached.narrowedFor.get(viewId);
    const travelled = reached.travelled.get(viewId);
    const [reaches, released] = [reached.reaches.get(viewId), reached.released.get(viewId)]; // which charts its links reach (`../../reaches.ts`); only a cleared source has `released`
    return { ...(narrowedFor === undefined ? {} : { narrowedFor }), ...(travelled === undefined ? {} : { travelled }), ...(reaches === undefined ? {} : { reaches }), ...(released === undefined ? {} : { released }) };
  };
  const selectionActors = options?.selectionActors === true;
  const activeSelections = [...session.activeFilters.entries()].map(([viewId, clause]) => {
    // The fold stores the landing id alongside every active clause.
    const commitId = session.activeFilterCommits.get(viewId)!;
    const landing = selectionActors ? recordById(session.log, commitId) : undefined;
    return {
      ...selectionInfoOf(viewId, clause, commitId, liveQuestionOf(session, viewId)),
      ...reachedFragment(viewId),
      ...keepsFragment(keeps, viewId, clause),
      ...(landing === undefined ? {} : { requestedBy: landing.cause.requestedBy, computedBy: landing.cause.computedBy }),
      // who approved the landing commit, as the host stated it: only when that commit holds an approval
      ...(landing?.approval === undefined ? {} : { approvedBy: landing.approval.by }),
    };
  });
  const offers = offersNow(session);
  const asOf = offerStamp(session);
  // layer 4 `onClear`: what each cleared view LAST selected, for the edges whose policy keeps it in force — and,
  // for a `leave` edge, where that remembered clause filters nothing or travelled (the same walk; `clausesReaching` lists it)
  const clearedSelections = [...session.clearedFilters.entries()].map(([viewId, { clause, clearedBy }]) => {
    const clearedByActor = selectionActors ? recordById(session.log, clearedBy)?.cause.requestedBy : undefined;
    return {
      ...selectionInfoOf(viewId, clause), clearedBy, ...reachedFragment(viewId),
      ...(clearedByActor === undefined ? {} : { clearedByActor }),
    };
  });

  const analyses = session.analysisIds().map((id) => {
    const a = session.analysis(id)!;
    const inputCols = a.def.inputs.map((b) => b.column);
    const missing = inputCols.filter((c) => !defaultCols.has(c));
    const minPoints = a.def.honesty?.minPoints;
    let ready = true;
    let blockedBy: GapCode | undefined;
    let guardNotJudged: AnalysisReadiness['guardNotJudged'];
    if (a.notBrought !== undefined) {
      ready = false;
      blockedBy = 'needs-analysis-kind';
    } else if (missing.length > 0) {
      ready = false;
      blockedBy = 'needs-column';
    } else if (a.def.produces !== 'columns' && minPoints !== undefined && selCount === null) {
      ready = false; // a count that could not be read never passes a minimum: not judged, and why
      guardNotJudged = unreadDefault?.reason ?? 'count-refused';
    } else if (a.def.produces !== 'columns' && minPoints !== undefined && selCount !== null && selCount < minPoints) {
      ready = false;
      blockedBy = 'guard-failed';
    }
    return {
      id,
      kind: a.kind,
      produces: a.def.produces,
      ready,
      ...(blockedBy ? { blockedBy } : {}),
      ...(guardNotJudged !== undefined ? { guardNotJudged } : {}),
      ...(missing.length > 0 ? { missingColumns: missing } : {}),
      ...(minPoints !== undefined ? { minPoints } : {}),
      ...(selCount !== null ? { selectedRows: selCount } : {}), // absent = not judged, never a fabricated 0
    };
  });

  const discoveries = session._ledger.filter((s) => s.reject).length;
  const wealth = session._ledger.length ? session._ledger[session._ledger.length - 1]!.wealthAfter : session.initialWealth;

  // ── the two-truths inputs (Phase A): cursor-local vs global (below in `fdr`) ──
  const cursorPath = branchPath(session, session._cursor);
  const cursorTests = cursorPath.filter(isTestAnalogCommit).length;
  const time: TimeState = {
    cursor: session._cursor,
    head: session._head,
    branches: session.branches().length,
    bookmarks: session.bookmarks().length,
    cursorTests,
    viewingPast: session._cursor !== session._head,
    ...(notJudged.length > 0 ? { notJudged } : {}),
  };

  const paths = readPaths ? readPaths() : projectPaths(session.refs, () => session.paths(), () => session.refs.events());

  // RP-3: the agent-authored charts + ledger status (token-lean — the SPEC
  // itself never rides whats_here; the host reads it via `session.charts()`).
  // Each carries the MOMENT it was proposed at, and whether that moment is on
  // the path you are standing on. `charts` is session-local on purpose (a
  // proposal spends ledger budget when it is made, so hiding it while the
  // ledger goes on charging would be the worse lie — README law 5), which is
  // exactly why it must SAY when it is not a claim about now.
  const onCursorPath = new Set(cursorPath.map((r) => r.id));
  const charts: ChartInfo[] = session.charts().map((c) => ({
    chartId: c.chartId,
    viewId: c.viewId,
    claim: c.claim,
    authoredBy: c.authoredBy,
    ledgered: true,
    ledgerStep: c.ledgerStep,
    commitId: c.commitId,
    onPath: onCursorPath.has(c.commitId),
  }));

  return {
    defaultTable: session.defaultTable,
    links: applyLinkOverrides(session.runtime.links, session.activeLinks),
    rules: describeRules(session.runtime.encoding.rules),
    encodingPolicy,
    views,
    // the prose plane's one non-view subject: the cockpit's own words (its caption = the summary of what it shows now)
    dashboard: { prose: session.proseOf(DASHBOARD_PROSE_ID, defaultFacets, undefined, checks), proposals: session.proposalsOf(DASHBOARD_PROSE_ID) },
    // the notes on the dashboard (the Text tool): every note subject with words at the cursor, in the order they were first written
    notes: notesInfo(session, defaultFacets, checks),
    saved: session.saved(),
    bookmarks: session.bookmarks(),
    activeSelections,
    // the live selections in the shape a prose basis states them (`basis.filters`) — an agent copies this verbatim
    filters: filtersNow(session),
    clearedSelections,
    offers,
    asOf,
    // the one runtime record that MOVES (a refresh replaces a table's entry):
    // a frozen COPY, so a reader never holds the object the dashboard is
    // still writing. `keys`, `engines` and the link graph beside it are
    // build-time constants and are frozen once, at build.
    sources: deepFreeze({ ...session.runtime.sources }),
    // …and the declared RESOURCES the same way — FACTS (format, via, locator, version,
    // retrieval time, SIZE) and never the payload. ABSENT when the def declares none, so a
    // def without resources projects an overview byte-identical to one from before they existed
    ...(Object.keys(session.runtime.resources).length > 0 ? { resources: deepFreeze({ ...session.runtime.resources }) } : {}),
    keys: session.runtime.keys,
    // the Sources tab's rows: every declared table as the def states it, and the data journal beside the log
    tables: effectiveTablesOf(session),
    // WHY: the `keys` precedent — the MAP's edges between tables were resolved and frozen once at build,
    // so they are handed back by reference: projected, never re-derived. Beside them, the edge each
    // derived table visible HERE minted back to its parent — an act's edge, on the act's own branch.
    relations: relationsAt(session),
    journal: Object.freeze(session.runtime.journal.slice(-JOURNAL_TAIL)), // fresh list; each entry was frozen when it was written
    journalTotal: session.runtime.journal.length,
    selectedRowCount: selCount,
    analyses,
    fdr: {
      procedure: session.runtime.fdrProcedure,
      alpha: session.runtime.fdrAlpha,
      tests: session._ledger.length,
      discoveries,
      wealth,
      ledger: session.ledger(),
    },
    columns,
    encodings,
    effectiveEncodings,
    // LY-1: the layout fold (scope → prop → value), branch-scoped at the
    // cursor like `encodings` — cloned so a caller can never mutate the fold.
    // a view's window and sort are served typed, on the view (`views[].window`, `views[].sort`), never also as raw layout strings
    layouts: layoutsServed(session),
    gaps: session.gapLedger.size,
    currentView: session._currentView,
    engines: session.runtime.engines,
    time,
    paths,
    charts,
  };
}
