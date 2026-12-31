import { SESSION_ID_PREFIX } from '../../def/recordIds.js';
import type { Actor, Cause } from '../../cause/index.js';
import { CauseSelectionSession, type AgentCallIdentity, type CommitRecord } from '../../log/index.js';
import type { Approved } from '../approvedAct.js';
import type { FdrStep } from '../../fdr/index.js';
import type { ResolvedColumn, DataProvider, EvaluateOptions, EvaluateResult, DataProviderRejection, PredicateClause, SortSpec } from '../../data/index.js';
import { RowCounts, type RowCountReads } from '../rowCount.js';
import type { KeepsPort } from '../selectionKeeps.js';
import { PositionJudgement } from '../positionJudgement.js';
import type { LinkDecl } from '../../links/index.js';
import type { DashboardRuntime, FdrStepper, RegisteredAnalysis } from '../../def/types.js';
import type { ClaimCheck, ProseProposal, ProseRecord, ProseSlot, ProseStatus, ProposalStatus } from '../../prose/index.js';
import { ClaimChecker } from '../claims/index.js';
import type { Bindings, Fit } from '../../encoding/index.js';
import { GapLedger } from '../gapLedger.js';
import { PublicationScope } from '../publicationScope.js';
import { NameLedger } from '../names/ledger.js';
import type { NameDeclarer } from '../names/rule.js';
import type { ReadRefusal, ViewReach, ViewReachRefused } from '../viewReadTypes.js';
import { BranchRefs } from '../../branches/index.js';
import type { ChartView, ColumnFacet, SessionOptions, ViewAdapter, EffectiveEncoding } from '../types.js';
import type { InteractionSession } from '../contract.js';
import type { side } from '../orderedHistory/recording.js';
import type { SideAct } from '../orderedHistory/types.js';
import type { WhyProvenance } from './analysis/record.js';
import type { NotMadeName } from './read/derived.js';
import type { TravelRecord, TravelledSets } from './relations/facts.js';
import type { ProseWorldNow } from './text/world.js';

/** One set of stores per live session. Operations share these exact objects across seeks and replay. */
export abstract class SessionState {

  readonly log: CauseSelectionSession;
  readonly id: string;
  readonly revision: string;
  readonly defaultTable: string;
  readonly defaultActor: Actor;
  readonly gapLedger = new GapLedger();

  readonly runtime: DashboardRuntime;
  readonly adapters = new Map<string, ViewAdapter>();
  readonly localAnalyses = new Map<string, RegisteredAnalysis>();
  /**
   * id → the first commit that carries what an act declared last there, and
   * says who declared it, or `null` when the host's own `registerAnalysis` put
   * it there (no act, no commit). Kept beside `localAnalyses` and written
   * wherever it is: a replay rebuilds both from the log, so the answer never
   * lives only here. After a replay an id can have one and nothing in
   * `localAnalyses`: code that is not here.
   */
  readonly localDeclaredBy = new Map<string, string | null>();

  /**
   * The act no agent made whose NEW declaration it registered at once: who
   * brought it, and whether the act has ended. While its commit has not landed,
   * `analysisDeclaredBy` answers from here (`unlanded`) — only while the
   * module in force is still the one that act brought.
   */
  readonly broughtBy = new Map<string, { readonly module: RegisteredAnalysis; readonly actor: Actor; ended: boolean }>();
  /**
   * commit id → who declared what its act ran. A name that a commit landed answers for
   * that one (`../names/rule.ts`), whatever stands under the id by now. Absent where nobody
   * can tell: a replayed step whose commit does not say it (`../names/standing.ts`).
   */
  readonly stepDeclaredBy = new Map<string, NameDeclarer>();
  /**
   * commit id → the analysis its act ran, for each act whose commit carries no record of
   * it: a commit cannot carry code. What a step ran is read off the step, never off its id,
   * and this is the half that the log does not hold (`analysis/carriedStep.ts`). `here`: this
   * session ran it itself, and did not open with it.
   */
  readonly ranCode = new Map<string, { readonly analysis: RegisteredAnalysis; readonly here: boolean }>();
  /** What acts of this session's log landed and its replay could not make again (`read/derived.ts` · `NotMadeName`). */
  readonly notMade: NotMadeName[] = [];
  /** Did the host state the session's actor (`createSession({ as })`)? The name rule's refusals say how to when nothing did. */
  readonly actorStatedBySession: boolean;
  /** Which names each commit landed or is still writing (`../names/ledger.ts`): who holds a name, for the judgement of an act. */
  readonly names = new NameLedger();
  readonly activeFilters = new Map<string, PredicateClause>();
  /** viewId → the latest still-active select/filter commit id (the L6 input-selection provenance). */
  readonly activeFilterCommits = new Map<string, string>();
  /**
   * ADDRESS → its current channel→field visual-encoding map (the `reencode`
   * fold; SPEC Q6 8th verb). Keyed by the same addresses every other fold and
   * the map itself are (`../layers.ts` · `addressesOf`): a view under its id, a
   * LAYER under `viewId~layerId` — see {@link rebuildFold} for why a layer's
   * declared `initial` seeds it.
   */
  readonly activeEncodings = new Map<string, Record<string, string>>();
  /**
   * R4 — viewId → channel → the commit that landed the binding live there.
   * Last-wins and cleared exactly like {@link activeEncodings}, and NOT seeded
   * from the def: a declared `initial` binding has no commit, and a fold that
   * invented one would let `why({kind:'chart'})` name a commit that never
   * happened. The three commit-id twins exist for one reason —
   * {@link activeFilterCommits} already proved a fold that carries only VALUES
   * cannot answer "which act did this", so a chart's provenance would have had
   * to re-derive it by walking the log a second time.
   */
  readonly activeEncodingCommits = new Map<string, Record<string, string>>();
  /** Layer 4: the `link` edits at the cursor, one per edge id (folded by rebuildFold like the encodings). */
  readonly activeLinks = new Map<string, LinkDecl>();
  /** R4 — edge id → the commit that landed the live edit of that edge (the {@link activeLinks} twin). */
  readonly activeLinkCommits = new Map<string, string>();
  /** Layer 4 offers: when true, a select/filter must name a current asOf (the act door enforces what whats_here served). */
  readonly requireOffer: boolean;
  readonly recordNoteCitations: boolean;
  readonly recordNoteGroups: boolean;
  /** Layer 4 `onClear`: each view whose last selection was CLEARED, with what it was, the clearing commit and the landing one — a target edge's policy reads it. */
  readonly clearedFilters = new Map<string, { readonly clause: PredicateClause; readonly clearedBy: string; readonly landedBy: string }>();
  /**
   * A CLAUSE TRAVELS A RELATION — the landing commit of a selection → what the
   * engine said about its rows ({@link TravelRecord}). Written once per landed
   * selection (the three probe doors, before the commit is written, so the
   * log's cursor and the sets move together; a replay, for every selection the
   * log landed — {@link foldEveryLanding}) and folded again where the rows
   * moved ({@link retravelStale}); never cleared — a record is keyed like a
   * commit and read back by a seek exactly as the log is, so the synchronous
   * fold (`rebuildFold`, `clausesFor`, `why()`) needs no engine. The LIVE sets
   * are DERIVED from the records of the live commits at the cursor
   * ({@link travelledSets}): a clear drops the commit from the fold, and the
   * sets go with it; a `leave` edge keeps them under `ClearedSelection.landedBy`.
   */
  readonly travelledByCommit = new Map<string, TravelRecord>();
  abstract readonly position: PositionJudgement;
  /** `views[].rowCount`, kept for one position (`../rowCount.ts`). */
  readonly rowCounts = new RowCounts();
  abstract readonly countReads: RowCountReads;
  abstract readonly keepsPort: KeepsPort;
  /** The travelled sets at the last position read, under the key of everything they depend on ({@link travelledSets}, `../travelPosition.ts`). */
  travelMemo: { readonly key: string; readonly sets: TravelledSets } | undefined;
  /** Every {@link travelledByCommit} write and every fold rebuild, counted: one input of that key ({@link noteTravel}). */
  travelWrites = 0;
  /** layout scope → its current prop→value arrangement map (the LY-1 layout fold — see LAYOUT_SOURCE_META). */
  readonly activeLayouts = new Map<string, Record<string, string>>();
  /** R4 — layout scope → prop → the commit that landed the live arrangement (the {@link activeLayouts} twin). */
  readonly activeLayoutCommits = new Map<string, Record<string, string>>();
  /** The chart text layer's fold: viewId → slot → record, seeded from the def, overridden by `describe` commits (null = the def's words again). */
  readonly activeProse = new Map<string, Map<ProseSlot, ProseRecord>>();
  /** The proposal lane's fold: viewId → slot → the latest proposal (with the proposing commit's id). */
  readonly activeProposals = new Map<string, Map<ProseSlot, ProseProposal & { readonly proposal: string }>>();
  /** The reader of claims (`../claims/`): derives each ref's `check` at a read, with its own bounded cache of counts. */
  readonly claimChecker = new ClaimChecker();
  /**
   * The SLOT a derived column landed in → its producing analysis provenance
   * (L6 `why({kind:'column'})`). Keyed by slot, not by name: two branches
   * computing `risk` are two acts with two answers.
   */
  readonly whyByColumn = new Map<string, WhyProvenance>();
  /** Logical column name → every slot this session landed it in, oldest first — see {@link slotForColumn}. */
  readonly whyColumnSlots = new Map<string, string[]>();
  /**
   * analysisId → EVERY invocation this session ran, oldest first (L6
   * `why({kind:'hypothesis'})`). A list rather than a last-wins slot, for the
   * same reason {@link whyByColumn} is keyed by slot: two branches running
   * `clustering` are two acts with two answers, and the name alone is not one
   * of them — {@link provenanceForAnalysis} picks the one the position means.
   */
  readonly whyByAnalysisId = new Map<string, WhyProvenance[]>();
  abstract readonly fdrStepper: FdrStepper;
  readonly _ledger: FdrStep[] = [];
  /** agent-authored charts registered this session, in proposal order (chartId → view). */
  readonly _charts = new Map<string, ChartView>();
  abstract readonly initialWealth: number;

  /** The ACTIVE branch head — tip of the lineage linear commits extend. Moves only on a landed act. */
  _head: string | null = null;
  /** The read-only navigation cursor — the parent the next act commits from. `seek`/`fork` move it. */
  _cursor: string | null = null;
  /** Replay visits earlier positions to recompute analyses before restoring the head. */
  _replaying = false;
  /**
   * BR-1 named refs + HEAD, beside the log (never in it): act-at-tip advances
   * the ref, act-while-detached auto-creates a cause-slugged one; every
   * create/advance/switch/rename is journaled as a ref-event.
   */
  refs = new BranchRefs();
  testClock = 0;
  _currentView: string | null = null;
  constructor(runtime: DashboardRuntime, opts: SessionOptions) {
    // WHY here and not a field initializer: the port is chosen by the host that runs the engine,
    // once, at session birth — a Mosaic host hands in `mosaicSelection()`, everyone else gets the built-in
    const log = new CauseSelectionSession(opts.selection);
    this.log = log;
    this.requireOffer = opts.requireOffer === true;
    this.recordNoteGroups = opts.recordNoteGroups === true;
    this.recordNoteCitations = this.recordNoteGroups || opts.recordNoteCitations === true;
    this.runtime = runtime;
    // minted from the DASHBOARD's counter, like a commit id: `sess1`, `sess2`, …
    runtime.sessionIds.minted += 1;
    this.id = `${SESSION_ID_PREFIX}${runtime.sessionIds.minted}`;
    this.revision = runtime.revision;
    this.defaultActor = opts.as ?? 'agent';
    this.actorStatedBySession = opts.as !== undefined;
    this.defaultTable = opts.defaultTable ?? runtime.defaultTable;
  }

  /** The last effective map, keyed by what it depends on (the folds, the graph, the columns). */
  effectiveMemo: { readonly key: string; readonly value: ReadonlyMap<string, EffectiveEncoding> } | undefined;

  /** The last verdicts per ADDRESS (a view, or one of its layers), keyed by what they depend on — a poll between acts costs nothing. */
  readonly fitsMemo = new Map<string, { readonly key: string; readonly fits: Readonly<Record<string, readonly Fit[]>> }>();
}

/** Internal boundaries for reading providers, publishing commits and folding projections. */
export type LiveSession = SessionState & InteractionSession & {
  /** The scope one act lands in. A session that only judges hands one that stops the act (`./changes/refusalNow.ts`). */
  openPublication(): PublicationScope;
  /** Notes something not done in the ordered journal, when one is open: its row, or nothing. */
  journal(actor: Actor | undefined, act: SideAct): ReturnType<typeof side>;
  landed(record: CommitRecord): void;
  rebuildFold(cursorId: string | null): void;
  sourceVersion(table: string): string | null;
  ask(
    table: string,
    provider: DataProvider,
    clauses: readonly PredicateClause[],
    options: EvaluateOptions,
    at?: string,
  ): Promise<EvaluateResult | DataProviderRejection>;
  viewClauses(query: { readonly table?: string; readonly viewId?: string | null; readonly sort?: readonly SortSpec[] }, columnsOf?: (table: string) => Promise<readonly ResolvedColumn[] | ReadRefusal>): Promise<ViewReach | ViewReachRefused>;
  landEncoding(publication: PublicationScope, viewId: string, field: string, value: unknown, next: Bindings, cause: Cause, as: Actor | undefined, correlationId: string | undefined, agentCall?: AgentCallIdentity, approved?: Approved): CommitRecord;
  proposalsOf(viewId: string): ProposalStatus[];
  proseOf(viewId: string, facets: readonly ColumnFacet[], shared?: ProseWorldNow, checks?: ReadonlyMap<string, readonly ClaimCheck[]>): ProseStatus[];
  analysis(id: string): RegisteredAnalysis | undefined;
  noteColumnProvenance(slots: ReadonlyMap<string, string>, prov: WhyProvenance): void;
};
