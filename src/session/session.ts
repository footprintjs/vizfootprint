/** Open and wire the session. See runtime/README.md for the operations behind each method. */
import { watchChanges } from '../def/changeSignal.js';
import type { Actor, Cause } from '../cause/index.js';
import type { AgentCallIdentity, CommitRecord } from '../log/index.js';
import { hydrateNavigation, bookmarkCounter, commitCounter, restoreCommitCounter, savedCounter, side } from './orderedHistory/recording.js';
import type { SideAct } from './orderedHistory/types.js';
import { registerCitationSource } from './noteCitation/read.js';
import { pathEventOverview } from './pathEventOverview.js';
import { viewActsNow, type ViewActsNow } from './viewActs.js';
import { calculationsBrought } from './declaredCalculations.js';
import { directionDeclared } from './declaredDirection.js';
import { levelsDeclared } from './declaredLevels.js';
import { showAnalysis, type ShownAnalysisOwner } from './shownAnalysis.js';
import { showPath, type ShownPathOwner } from './shownPath.js';
import { registerJudgedSession } from './refusalNow.js';
import type { BuiltinAnalysisName } from '../def/builtin/names.js';
import { declaresDirection } from '../def/relations.js';
import { declineAct, type Approved, type DeclinedAct } from './approvedAct.js';
import type { ResolvedColumn, DataProvider, EvaluateOptions, EvaluateResult, DataProviderRejection, PredicateClause, SortSpec } from '../data/index.js';
import { PositionJudgement } from './positionJudgement.js';
import { resourceVersionsOf } from '../source/index.js';
import type { DashboardRuntime, FdrStepper, RegisteredAnalysis } from '../def/types.js';
import type { ClaimCheck, ProseStatus, ProposalStatus } from '../prose/index.js';
import type { Bindings } from '../encoding/index.js';
import { messageOf } from './gapLedger.js';
import { PublicationScope } from './publicationScope.js';
import { registerMarkSession } from './markKey.js';
import { registerWalkSession } from './walkSelection/source.js';
import { registerPointSession } from './pointApproval/native.js';
import type { ReadRefusal, ViewReach, ViewReachRefused } from './viewReadTypes.js';
import { BranchRefs } from '../branches/index.js';
import type { ColumnFacet, GapRow, SessionOptions } from './types.js';
import type { InteractionSession } from './contract.js';
import { SessionState, type LiveSession } from './runtime/state.js';
import type { WhyProvenance } from './runtime/analysis/record.js';
import type { ProseWorldNow } from './runtime/text/world.js';
import { countReads, keepsPort } from './runtime/read/countPorts.js';
import { cursor, seek } from './runtime/navigation/seek.js';
import { landed } from './runtime/changes/publication.js';
import { replay } from './runtime/replay/restore.js';
import { branchPath } from './runtime/navigation/lineage.js';
import { rebuildFold } from './runtime/navigation/fold.js';
import { branches, paths, switchPath, renamePath, newPathAt, archivePath, restorePath, discardFromHere } from './runtime/navigation/paths.js';
import { recordAt, sourceVersion } from './runtime/navigation/lookups.js';
import { adoptPath } from './runtime/navigation/adopt.js';
import { showPathOf } from './runtime/navigation/shownPath.js';
import { compare } from './runtime/navigation/compare.js';
import { bringOver, undo } from './runtime/navigation/undo.js';
import { derivedTablesAt, filledTablesAt } from './runtime/read/derived.js';
import { providerOf, tablesAt } from './runtime/read/providers.js';
import { ask } from './runtime/read/engine.js';
import { viewEncodings, tableFor } from './runtime/read/views.js';
import { selectedRows, clausesFor } from './runtime/read/selections.js';
import { viewClauses, viewQuery } from './runtime/read/query.js';
import { countMark, countRows } from './runtime/read/counts.js';
import { findInView } from './runtime/read/find.js';
import { bookmarks, bookmark, renameBookmark, describeBookmark, forgetBookmark, restoreBookmarks } from './runtime/saved/bookmarks.js';
import { saved, restoreSaved, saveSelection, renameSaved, forgetSaved } from './runtime/saved/selections.js';
import { savedRows, rowsAt, rowPlaces } from './runtime/saved/rows.js';
import { applySaved } from './runtime/saved/apply.js';
import { mountView, dispatch } from './runtime/actions/dispatch.js';
import { handleDeclineAct } from './runtime/changes/refusal.js';
import { functionsOf, refusalNowOf } from './runtime/changes/refusalNow.js';
import { landEncoding } from './runtime/actions/encoding.js';
import { proposalsOf } from './runtime/text/fold.js';
import { proseOf } from './runtime/text/describe.js';
import { registerAnalysis, analysisDeclaredBy, hasAnalysis, analysisIds, analysis } from './runtime/analysis/registry.js';
import { showAnalysisOf } from './runtime/analysis/shown.js';
import { noteColumnProvenance } from './runtime/analysis/provenance.js';
import { declareAnalysis } from './runtime/analysis/declare.js';
import { charts, proposeChart } from './runtime/analysis/proposeChart.js';
import { explain } from './runtime/explain/why.js';
import { gaps, ledger, commits, bookmarkViews } from './runtime/overview/history.js';
import { overview, handlePathEventOverview, handleViewActsNow } from './runtime/overview/read.js';

export type { InteractionSession } from './contract.js';
export { VIEW_QUERY_DEFAULT_LIMIT, COUNT_ROWS_READ_LIMIT } from './runtime/read/limits.js';

class InteractionSessionImpl extends SessionState implements LiveSession {
  readonly position: PositionJudgement;
  readonly countReads = countReads(this);
  readonly keepsPort = keepsPort(this);
  readonly fdrStepper: FdrStepper;
  readonly initialWealth: number;

  get [bookmarkCounter](): number { return this.runtime.bookmarks.minted; }

  get [commitCounter](): number { return this.runtime.commitIds.minted; }

  get [savedCounter](): number { return this.runtime.saved.minted; }

  [restoreCommitCounter](floor: number): void {
    if (!Number.isSafeInteger(floor) || floor < this.runtime.commitIds.minted || floor >= Number.MAX_SAFE_INTEGER) {
      throw new Error('checkpoint commit allocation counter is unavailable');
    }
    this.runtime.commitIds.minted = floor;
  }

  [hydrateNavigation](refs: BranchRefs, head: string | null, cursor: string | null, bookmarkFloor: number): void {
    this.runtime.bookmarks.minted = Math.max(this.runtime.bookmarks.minted, bookmarkFloor);
    this.refs = refs;
    this._head = head;
    this._cursor = cursor;
    this.rebuildFold(cursor);
  }

  constructor(runtime: DashboardRuntime, opts: SessionOptions = {}) {
    super(runtime, opts);
    const { log } = this;
    this.position = new PositionJudgement(runtime, this.defaultTable, {
      pastCursor: () => this._cursor === this._head ? null : this._cursor,
      recordAt: (id) => recordAt(this, id),
      tableFor: (viewId) => tableFor(this, viewId),
      clausesFor: (viewId) => this.clausesFor(viewId),
      landedParentOf: (table) => derivedTablesAt(this).get(table)?.of ?? filledTablesAt(this).get(table)?.of,
    });
    registerMarkSession(this);
    registerJudgedSession(this, (asks) => refusalNowOf(this, WRITTEN, asks));
    registerWalkSession(this, log, viewId => this.activeFilters.get(viewId)?.kind === 'neighbourhood' ? this.activeFilterCommits.get(viewId) : undefined);
    registerCitationSource(this, {
      bookmarkStore: runtime.bookmarks,
      savedStore: runtime.saved,
      path: () => branchPath(this, this._head),
      cursor: () => this._cursor,
      bookmarks: this.bookmarks.bind(this),
      place: address => rowPlaces(this).find(place => place.address === address),
      key: table => runtime.def.data[table]?.key,
      data: table => this.position.tableDataOf(table),
      read: (table, query, at) => this.ask(table, providerOf(this, table, at)!, [], query, at),
    });
    registerPointSession(this, () => {
      const ref = this.refs.currentBranch();
      const commitId = this._cursor;
      return ref !== null && commitId !== null && this._head === commitId && this.refs.tipOf(ref) === commitId
        ? { ref, commitId } : undefined;
    });
    // every commit says which data it was true of: the version EVERY sourced table's source vouched for at that
    // moment, the default table first — a count at a position reads its view's table AND the table of every clause
    // that travelled a relation into it, so each of them must be checkable there (`./positionRows.ts`)
    this.log.stampData = () => {
      const tables = [this.defaultTable, ...Object.keys(this.runtime.sources).filter((t) => t !== this.defaultTable)];
      const stamp = Object.fromEntries(tables.flatMap((t) => { const info = this.runtime.sources[t]; return info === undefined ? [] : [[t, info.version]]; }));
      return Object.keys(stamp).length === 0 ? undefined : stamp;
    };
    // …and EVERY declared resource's version, which is the honest narrowing here and not a
    // wider one: `stampData` can name the default table because a selection acts on a table,
    // and nothing in this version binds a resource to a view — a renderer is OFFERED the bytes
    // on its mount handshake, and the library is never told which one it drew. So the commit
    // says what the dashboard HELD, which is what a reader needs to know went stale. Narrowing
    // it would take a declared binding, which is not in this version (src/source/README.md).
    this.log.stampResources = () => resourceVersionsOf(this.runtime.resources);
    // …and the EXTENT the commit was true of, when the default table's source declared
    // `arrival: 'growing'` (`../source/types.ts` · SOURCE_ARRIVALS). Narrowed to the same
    // one table `stampData` names, for the same reason — a selection acts on a table. The
    // number is that source's row count AT THIS MOMENT; the source row moves to the next
    // count when a second reading lands, and this stamp does not, which is the whole point
    // of recording it (`../log/log.ts` · CommitRecord.extents).
    this.log.stampExtents = () => {
      const info = this.runtime.sources[this.defaultTable];
      return info?.arrival === 'growing' ? { [this.defaultTable]: info.rows } : undefined;
    };
    // The commit's one OUTBOUND step — pushing the clause onto the selection
    // port, which emits to whatever a host attached — must not be able to
    // fail an act that already landed. The log rethrows when nobody is
    // listening; the session listens, and files the honest gap instead (R14).
    this.log.onSelectionUpdateFailed = (error, record) => {
      this.gapLedger.file('effect-failed', 'commit', `commit ${record.id} landed, but the live selection for view "${record.viewId}" threw while taking it: ${messageOf(error)}`, record.id);
    };
    this.fdrStepper = runtime.makeFdrStepper();
    // Initial alpha-wealth W0 for the summary before any test lands.
    const fdr = runtime.def.fdr;
    this.initialWealth =
      fdr?.w0 ?? (runtime.fdrProcedure === 'LORD++' ? runtime.fdrAlpha / 2 : runtime.fdrAlpha);
    // Seed the encoding fold at its root (cursor === null → an empty branch
    // path, so this only applies each declared view's `initial` map — no
    // filter/commit state exists yet to touch).
    this.rebuildFold(this._cursor);
  }

  onSessionChange(listener: () => void) {
    const { bookmarks, saved, journal } = this.runtime;
    const stop = watchChanges([this, this.gapLedger, bookmarks, saved, journal], listener);
    return Object.assign(stop, { ready: () => !this._replaying });
  }

  get head(): string | null {
    return this._head;
  }
  cursor(...args: Parameters<InteractionSession['cursor']>) { return cursor(this, ...args); }
  seek(...args: Parameters<InteractionSession['seek']>) { return seek(this, ...args); }
  replay(...args: Parameters<InteractionSession['replay']>) { return replay(this, ...args); }
  branches(...args: Parameters<InteractionSession['branches']>) { return branches(this, ...args); }
  paths(...args: Parameters<InteractionSession['paths']>) { return paths(this, ...args); }
  switchPath(...args: Parameters<InteractionSession['switchPath']>) { return switchPath(this, ...args); }
  renamePath(...args: Parameters<InteractionSession['renamePath']>) { return renamePath(this, ...args); }
  newPathAt(...args: Parameters<InteractionSession['newPathAt']>) { return newPathAt(this, ...args); }
  archivePath(...args: Parameters<InteractionSession['archivePath']>) { return archivePath(this, ...args); }
  restorePath(...args: Parameters<InteractionSession['restorePath']>) { return restorePath(this, ...args); }
  discardFromHere(...args: Parameters<InteractionSession['discardFromHere']>) { return discardFromHere(this, ...args); }
  adoptPath(...args: Parameters<InteractionSession['adoptPath']>) { return adoptPath(this, ...args); }
  compare(...args: Parameters<InteractionSession['compare']>) { return compare(this, ...args); }
  bringOver(...args: Parameters<InteractionSession['bringOver']>) { return bringOver(this, ...args); }
  undo(...args: Parameters<InteractionSession['undo']>) { return undo(this, ...args); }
  tablesAt(...args: Parameters<InteractionSession['tablesAt']>) { return tablesAt(this, ...args); }
  viewEncodings(...args: Parameters<InteractionSession['viewEncodings']>) { return viewEncodings(this, ...args); }
  selectedRows(...args: Parameters<InteractionSession['selectedRows']>) { return selectedRows(this, ...args); }
  clausesFor(...args: Parameters<InteractionSession['clausesFor']>) { return clausesFor(this, ...args); }
  viewQuery(...args: Parameters<InteractionSession['viewQuery']>) { return viewQuery(this, ...args); }
  countMark(...args: Parameters<InteractionSession['countMark']>) { return countMark(this, ...args); }
  countRows(...args: Parameters<InteractionSession['countRows']>) { return countRows(this, ...args); }
  findInView(...args: Parameters<InteractionSession['findInView']>) { return findInView(this, ...args); }
  bookmarks(...args: Parameters<InteractionSession['bookmarks']>) { return bookmarks(this, ...args); }
  bookmark(...args: Parameters<InteractionSession['bookmark']>) { return bookmark(this, ...args); }
  renameBookmark(...args: Parameters<InteractionSession['renameBookmark']>) { return renameBookmark(this, ...args); }
  describeBookmark(...args: Parameters<InteractionSession['describeBookmark']>) { return describeBookmark(this, ...args); }
  forgetBookmark(...args: Parameters<InteractionSession['forgetBookmark']>) { return forgetBookmark(this, ...args); }
  restoreBookmarks(...args: Parameters<InteractionSession['restoreBookmarks']>) { return restoreBookmarks(this, ...args); }
  saved(...args: Parameters<InteractionSession['saved']>) { return saved(this, ...args); }
  savedRows(...args: Parameters<InteractionSession['savedRows']>) { return savedRows(this, ...args); }
  rowsAt(...args: Parameters<InteractionSession['rowsAt']>) { return rowsAt(this, ...args); }
  restoreSaved(...args: Parameters<InteractionSession['restoreSaved']>) { return restoreSaved(this, ...args); }
  saveSelection(...args: Parameters<InteractionSession['saveSelection']>) { return saveSelection(this, ...args); }
  renameSaved(...args: Parameters<InteractionSession['renameSaved']>) { return renameSaved(this, ...args); }
  forgetSaved(...args: Parameters<InteractionSession['forgetSaved']>) { return forgetSaved(this, ...args); }
  applySaved(...args: Parameters<InteractionSession['applySaved']>) { return applySaved(this, ...args); }
  mountView(...args: Parameters<InteractionSession['mountView']>) { return mountView(this, ...args); }
  dispatch(...args: Parameters<InteractionSession['dispatch']>) { return dispatch(this, ...args); }
  [declineAct](declined: DeclinedAct): GapRow { return handleDeclineAct(this, declined); }
  [showAnalysis](...args: Parameters<ShownAnalysisOwner[typeof showAnalysis]>) { return showAnalysisOf(this, ...args); }
  [showPath](...args: Parameters<ShownPathOwner[typeof showPath]>) { return showPathOf(this, ...args); }
  registerAnalysis(...args: Parameters<InteractionSession['registerAnalysis']>) { return registerAnalysis(this, ...args); }
  analysisDeclaredBy(...args: Parameters<InteractionSession['analysisDeclaredBy']>) { return analysisDeclaredBy(this, ...args); }
  hasAnalysis(...args: Parameters<InteractionSession['hasAnalysis']>) { return hasAnalysis(this, ...args); }
  analysisIds(...args: Parameters<InteractionSession['analysisIds']>) { return analysisIds(this, ...args); }
  declareAnalysis(...args: Parameters<InteractionSession['declareAnalysis']>) { return declareAnalysis(this, ...args); }
  charts(...args: Parameters<InteractionSession['charts']>) { return charts(this, ...args); }
  proposeChart(...args: Parameters<InteractionSession['proposeChart']>) { return proposeChart(this, ...args); }
  why(...args: Parameters<InteractionSession['why']>) { return explain(this, ...args); }
  gaps(...args: Parameters<InteractionSession['gaps']>) { return gaps(this, ...args); }
  ledger(...args: Parameters<InteractionSession['ledger']>) { return ledger(this, ...args); }
  commits(...args: Parameters<InteractionSession['commits']>) { return commits(this, ...args); }
  bookmarkViews(...args: Parameters<InteractionSession['bookmarkViews']>) { return bookmarkViews(this, ...args); }
  overview(...args: Parameters<InteractionSession['overview']>) { return overview(this, ...args); }
  [pathEventOverview](actors: boolean, includePaths: boolean, authorized: () => boolean) { return handlePathEventOverview(this, actors, includePaths, authorized); }
  [viewActsNow](): readonly ViewActsNow[] { return handleViewActsNow(this); }
  [directionDeclared](): boolean { return declaresDirection(this.runtime.relations); }
  [calculationsBrought](): readonly BuiltinAnalysisName[] { return [...this.runtime.calculations.keys()]; }
  [levelsDeclared](): boolean { return Object.values(this.runtime.def.data).some((table) => table.levels !== undefined); }

  // Provider, publication and projection boundaries used by the operations.
  openPublication(): PublicationScope { return new PublicationScope(this.log, this._cursor); }
  journal(actor: Actor | undefined, act: SideAct) { return side(this, actor, act); }
  landed(record: CommitRecord): void { return landed(this, record); }
  rebuildFold(cursorId: string | null): void { return rebuildFold(this, cursorId); }
  sourceVersion(table: string): string | null { return sourceVersion(this, table); }
  ask(
    table: string,
    provider: DataProvider,
    clauses: readonly PredicateClause[],
    options: EvaluateOptions,
    at?: string,
  ): Promise<EvaluateResult | DataProviderRejection> { return ask(this, table, provider, clauses, options, at); }
  viewClauses(query: { readonly table?: string; readonly viewId?: string | null; readonly sort?: readonly SortSpec[] }, columnsOf?: (table: string) => Promise<readonly ResolvedColumn[] | ReadRefusal>): Promise<ViewReach | ViewReachRefused> { return viewClauses(this, query, columnsOf); }
  landEncoding(publication: PublicationScope, viewId: string, field: string, value: unknown, next: Bindings, cause: Cause, as: Actor | undefined, correlationId: string | undefined, agentCall?: AgentCallIdentity, approved?: Approved): CommitRecord { return landEncoding(this, publication, viewId, field, value, next, cause, as, correlationId, agentCall, approved); }
  proposalsOf(viewId: string): ProposalStatus[] { return proposalsOf(this, viewId); }
  proseOf(viewId: string, facets: readonly ColumnFacet[], shared?: ProseWorldNow, checks?: ReadonlyMap<string, readonly ClaimCheck[]>): ProseStatus[] { return proseOf(this, viewId, facets, shared, checks); }
  analysis(id: string): RegisteredAnalysis | undefined { return analysis(this, id); }
  noteColumnProvenance(slots: ReadonlyMap<string, string>, prov: WhyProvenance): void { return noteColumnProvenance(this, slots, prov); }
}

/** The functions of a session, read before any page has one (`./runtime/changes/refusalNow.ts`). */
const WRITTEN = functionsOf(InteractionSessionImpl);

/** Construct a live session over a resolved dashboard runtime. Called by `buildDashboard`. */
export function createInteractionSession(runtime: DashboardRuntime, opts?: SessionOptions): InteractionSession {
  return new InteractionSessionImpl(runtime, opts);
}
