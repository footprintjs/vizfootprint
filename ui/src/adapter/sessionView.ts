/**
 * `createSessionView(source)` — the framework-light store every component reads.
 *
 * A SOURCE is one of two things:
 *   • an in-process {@link SessionLike} (a live vizfootprint InteractionSession),
 *     read via `overview()` + `commits('anywhere')` + `gaps/branches/bookmarks`;
 *   • a polled state ENDPOINT (the demo's `/api/state` shape), fetched on a timer.
 * Both normalize into the ONE {@link SessionViewState}. The store exposes
 * `getState()` + `subscribe()` (so a React `useSyncExternalStore`, or any other
 * framework, can bind) and a small set of ACTION methods that route to whichever
 * source is behind it, then refresh. Components never touch the source directly.
 *
 * UI-0 CONTRACT (landed, fe6e5b5): `reencode(viewId, channel, field, intent?)` rides
 * `dispatch({ verb: 'reencode', … })` — the 8th verb; there is deliberately NO
 * `session.reencode()` method. `Overview.encodings[viewId]` (a channel→field
 * convenience projection) and `views[].encodings` feeds the
 * state's `encodings` map; the old point/interval sense
 * of `ViewInfo.encodings` is now `selectionKinds`.
 */

import { nativePosition } from './nativePosition.js';
import { isFacetDecl } from 'vizfootprint/def';
import type { Actor } from 'vizfootprint/cause';
import type { CommitRecord } from 'vizfootprint/log';
import { familyOf, isClearAll } from 'vizfootprint/branches';
import { PROPOSAL_LANE } from 'vizfootprint/prose';
import type {
  Overview,
  GapRow,
  BranchInfo,
  CellValues,
  BookmarkView as SessionBookmarkView,
  SeekResult,
  DispatchAction,
  DispatchResult,
  SwitchPathResult,
  RenamePathResult,
  NewPathResult,
  CompareResult,
  BringOverResult,
  SaveSelectionSource,
  SaveSelectionResult,
  ApplySavedOptions,
  ApplySavedResult,
} from 'vizfootprint/session';
import { analysisLaneWords, clearAllAction, clearAllActions, commitWords, stepBackTarget, stepForwardTarget } from 'vizfootprint/session';
import type { ChannelResolution, NoteDecl, OpName, SavedSelection } from 'vizfootprint/def';
// the op-vocabulary version a declaration is written against — read from the
// library and never restated, so a build that moved on refuses this act by name;
// and `layerAddress`, the layer marker's one owner — an address is JOINED here, never spelled
import { AXIS_KEYS, OPS_VERSION, layerAddress } from 'vizfootprint/def';
import { movedSince, resourcesMovedSince } from './commitVersions.js';
import type { Cause } from 'vizfootprint/cause';
import type { ChartEmission } from 'vizfootprint/selection';
import {
  ClearedSelectionView, LinkGraphView, type DeclinedEdgeView,
  HONESTY_LINE,
  emptyState,
  emptyPaths,
  type AdoptSummaryView,
  type SessionViewState,
  type CommitView,
  type ClearedView,
  type ViewView,
  type ViewSilenceView,
  type LayerView,
  type ColumnView,
  type SelectionView,
  type NarrowedAtView,
  type TravelledAtView,
  type RelationEndView,
  type BranchView,
  type PathView,
  type PathsView,
  type PathEventView,
  type CompareView,
  type BookmarkView,
  type LedgerView,
  type GapView,
  type ReadinessView,
  type ViewEncoding,
  type ChartCellView,
  type LayoutChange,
  type LayoutNote,
  type LayoutView,
  parseLayout, type FitView, type RuleLineView, type EffectiveEncodingView, type LinkEdgeView, type ProseStatusView, type ProposalView, type SavedSelectionView, type SavedClauseView, type SourceInfoView, type ResourceInfoView, type DashboardWordsView, type NoteView, type TableView, type RefreshRecordView, type RefreshOutcomeView, type RefreshDeltaView, type LayoutPreset, type AggregatePick, type NotJudgedView } from './types.js';
// the cockpit's arrangement: the `layout:` namespace, its scope, its prop and its ONE codec
import { COCKPIT_LAYOUT_SCOPE, COCKPIT_ORDER_PROP, layoutViewId, cellOrderToLayoutValue } from '../layout/arrangement.js';
// the inert namespace as a TYPE (type-only, like every other src import here)
import type { DataViewId } from 'vizfootprint/branches';
import { mapCompareResult, type RawCompareResult } from './compareView.js';
import { citedNamesOf, mapServedRefs, nameCitedTargets } from './proseRefs.js';
import { notebookOf, rememberedNotebook, type NotebookReader } from './notebook.js';
import { activePath, pathToRoot } from './stepNav.js';
import { own, reachesOf, releasedOf, rowCountOf } from './linkedView.js';
import { windowAskOf, windowOf } from './viewWindow.js';
import { sortIntentOf, sortOf } from './viewSort.js';
import type { SortAsk } from 'vizfootprint/session';
import { guardReasonOf, notJudgedOf } from './notJudged.js';
import type { NavigateViewState } from '../contract/types.js';
// the sheet's arrangement grammar has ONE owner (`../sheet/README.md`); this door
// spells nothing out for itself, so the act and the read can never disagree
import { arrangementToLayoutValue, arrangementWords, sheetArrangementOf, sheetLayoutViewId, SHEET_SORT_PROP } from '../sheet/arrangement.js';
import type { SheetArrangementProp, SheetArrangementValues } from '../sheet/arrangement.js';
import type { SortSpec } from 'vizfootprint/data';

// ── the structural session contract (duck-typed; no value import from src) ─────

/** The subset of a vizfootprint `InteractionSession` the adapter reads/drives. */
export interface SessionLike {
  overview(): Promise<Overview> | Overview;
  gaps(): readonly GapRow[];
  branches(): readonly BranchInfo[];
  bookmarkViews(): readonly SessionBookmarkView[];
  seek(commitId: string, actor?: Actor): SeekResult;
  dispatch(action: DispatchAction, opts?: { as?: Actor }): Promise<DispatchResult> | DispatchResult;
  // ── named paths (BR-1) — a rejected call files a typed gap; the next refresh shows it ──
  switchPath(name: string, actor?: Actor): SwitchPathResult;
  renamePath(from: string, to: string, actor?: Actor): RenamePathResult;
  newPathAt(commitId: string, name?: string, actor?: Actor): NewPathResult;
  compare(aRef: string, bRef: string): Promise<CompareResult> | CompareResult;
  bringOver(commitId: string, opts?: { as?: Actor }): Promise<BringOverResult> | BringOverResult;
  undo(commitId: string, opts?: { as?: Actor }): Promise<BringOverResult> | BringOverResult;
  // ── the trail lifecycle (TL-1) — hiding and rewinding, never deleting ──
  /** The archived paths are needed for the "show archived" reveal, so read the FULL list too. */
  paths(opts?: { includeArchived?: boolean }): readonly RawPath[];
  archivePath(name: string, opts?: { as?: Actor }): unknown;
  restorePath(name: string, opts?: { as?: Actor }): unknown;
  discardFromHere(opts?: { at?: string; as?: Actor }): unknown;
  adoptPath(name: string, opts?: { as?: Actor }): Promise<RawAdoptResult> | RawAdoptResult;
  /** RP-3: agent-authored charts (with their gated specs). Optional — a pre-RP-3 session simply has none. */
  charts?(): readonly RawChart[];
  // ── saved selections: saved LOGIC in the library's store, beside the log ──
  // WRITE doors only. These are not dispatch verbs — naming a picture lands no
  // commit, and applying one lands several — and they are not on the overview,
  // so there is nowhere else to reach them. READING the pictures is NOT here:
  // `overview.saved` already serves the store, and the adapter projects that
  // (see README, Law 1 — one field, one path).
  /** Name a picture — the whole live selection, one view's, or explicit conditions. Lands NO commit. */
  saveSelection(name: string, source: SaveSelectionSource, as?: Actor): SaveSelectionResult;
  /** Rename one — free, even under a note's link: the note links the `id`. */
  renameSaved(from: string, to: string, as?: Actor): SaveSelectionResult;
  /** Apply one BY NAME: judged first, then one ordinary commit per condition under one cause. Honest per condition about what could not land. */
  applySaved(name: string, cause: Cause, opts?: ApplySavedOptions): Promise<ApplySavedResult> | ApplySavedResult;
  /**
   * The commits, scoped by the caller — the session's own door (README, Law 1:
   * project what the library serves). `'anywhere'` is what this adapter asks
   * for and the only scope it needs: `state.commits` feeds the rail and the
   * BRANCH MAP, which draw the whole tree, and `finalize` marks each row
   * `onBranch` against the cursor's path itself — a presentation derivation,
   * about the screen rather than the data.
   *
   * This used to be `readonly log: { records }` — the raw trace, baked into
   * the contract because the session had no door. A door that hands out the
   * whole array leaves every consumer to decide silently whether it meant the
   * position or the history; this one makes the caller say.
   */
  commits(scope: 'path' | 'anywhere'): readonly CommitRecord[];
}

/** One path row as either source serializes it (src `PathInfo` / its `/api/state` JSON). */
export interface RawPath {
  readonly name: string;
  readonly tip: string;
  readonly steps: number;
  readonly lastTs: number;
  readonly active: boolean;
  /** TL-1: present (true) only on an archived path. */
  readonly archived?: true;
}

/**
 * What an `adoptPath` run answers with (src `AdoptPathResult`, or the same JSON
 * off the endpoint). Read structurally so a poll consumer needs no src import.
 */
export interface RawAdoptResult {
  readonly ok: boolean;
  readonly path?: string;
  readonly applied?: number;
  readonly skipped?: number;
  readonly conflicts?: readonly string[];
  readonly steps?: readonly { readonly applied: boolean; readonly skippedReason?: string }[];
  readonly gap?: { readonly detail?: string };
  /** A demo server's own transport-level refusal (never a session gap). */
  readonly error?: string;
}

/** The wire shape of one agent-authored chart (src `ChartView`, or its `/api/state` JSON). */
export interface RawChart {
  readonly chartId: string;
  readonly viewId: string;
  readonly spec: unknown;
  readonly claim: string;
  readonly authoredBy: Actor;
  readonly ledgerStep: number;
}

/** The raw `/api/state` payload a polled endpoint returns (the demo's shape). */
export interface RawPollState {
  readonly records: readonly RawPollCommit[];
  readonly views?: readonly unknown[];
  readonly activeSelections?: readonly unknown[];
  /** Layer 4 `onClear`: views whose selection was cleared and what it was (each row carries `clearedBy`). */
  readonly clearedSelections?: readonly unknown[];
  /** Provenance per table (what each declared source vouched for). */
  readonly sources?: unknown;
  /** Provenance per declared RESOURCE (`overview.resources`) — facts, never a payload. */
  readonly resources?: unknown;
  /** The dashboard's own words (`overview.dashboard`), if the wire carries them. */
  readonly dashboard?: unknown;
  /** The notes on the dashboard (`overview.notes`), if the wire carries them. */
  readonly notes?: unknown;
  /** The live selections in basis shape (`overview.filters`), if the wire carries them. */
  readonly filters?: unknown;
  /** Every declared table (`overview.tables`), if the wire carries them. */
  readonly tables?: unknown;
  /** The data journal (`overview.journal`), if the wire carries it. */
  readonly journal?: unknown;
  /** How many journal records exist in all (`overview.journalTotal`). */
  readonly journalTotal?: unknown;
  readonly analyses?: readonly unknown[];
  readonly fdr?: unknown;
  readonly columns?: Readonly<Record<string, readonly { field: string; type: string; role?: string; absence?: readonly string[] }[]>>;
  readonly encodings?: Readonly<Record<string, ViewEncoding>>;
  readonly gaps?: readonly unknown[];
  readonly branches?: readonly { tip: string; length: number; actor: Actor; active: boolean }[];
  /** BR-2: the named-paths surface (`overview().paths` serialized as-is). */
  readonly paths?: RawPollPaths;
  readonly bookmarks?: readonly { id?: string; label: string; commitId: string | null; at?: string | null; ts: number; by: Actor; madeAt: string }[];
  /** The saved pictures the dashboard's store holds — a server serializes `overview.saved` (or `session.saved()`) here, verbatim. */
  readonly saved?: readonly unknown[];
  readonly cursor?: string | null;
  readonly head?: string | null;
  readonly cursorTests?: number;
  readonly viewingPast?: boolean;
  /** `overview().time.notJudged` serialized: the tables whose counts a past position does not judge, and why. */
  readonly notJudged?: unknown;
  readonly defaultTable?: string;
  readonly mode?: string;
  /** RP-3: the agent-authored charts (`session.charts()` serialized). */
  readonly charts?: readonly RawChart[];
  /** LY-1: the layout fold (`overview().layouts` serialized) — scope → prop → value. */
  readonly layouts?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** Layer 4: the link graph (`overview().links` serialized) — absent on a server that predates links. */
  /** The encoding plane (`overview().rules` / `encodingPolicy` serialized). */
  readonly rules?: unknown;
  /** Encoding links: `overview().effectiveEncodings` serialized. */
  readonly effectiveEncodings?: unknown;
  readonly encodingPolicy?: unknown;
  readonly links?: unknown;
}
/** The `paths` slice of `/api/state` — `PathsState` from `src/session`, verbatim JSON. */
export interface RawPollPaths {
  readonly current?: string | null;
  readonly detachedAt?: string | null;
  readonly list?: readonly RawPath[];
  /**
   * TL-1: the ARCHIVED paths, flagged. A server serializes
   * `session.paths({includeArchived:true})` here (the hidden rows the modal
   * reveals); absent on a pre-TL-1 server, which simply has none.
   */
  readonly archivedList?: readonly RawPath[];
  readonly events?: readonly PathEventView[];
}
interface RawPollCommit {
  /** The data versions this commit was true of (table → version), when the tables declare sources. */
  readonly data?: Readonly<Record<string, string>>;
  /** The resource versions it was true of (name → version), when the def declares resources. */
  readonly resources?: Readonly<Record<string, string>>;
  readonly id: string;
  readonly parent: string | null;
  readonly viewId: string;
  readonly kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';
  readonly field: string;
  readonly value: unknown;
  /** The two-column kinds only — a cell's x/y fields (D30), or a neighbourhood's two edge endpoints. */
  readonly fields?: readonly [string, string];
  /** A clear of several selections in one commit: what it cleared. */
  readonly clears?: readonly ClearedView[];
  readonly cause?: { requestedBy?: Actor; intent?: string; replayedFrom?: string; revertOf?: string; conflicts?: readonly string[] };
  readonly correlationId?: string;
}

// ── source configs + factories ─────────────────────────────────────────────────

export interface SessionSourceInput {
  readonly kind: 'session';
  readonly session: SessionLike;
}
/**
 * The polled server's endpoint map — each action POSTs JSON to its OWN
 * endpoint (the seek/bookmark pattern). The BR-2/BR-3 contract:
 *
 *   GET  state      → the RawPollState JSON (now incl. `paths` + BR-1 cause tags)
 *   POST dispatch   → a dispatch action body ({ verb, … })
 *   POST seek       → { commitId }
 *   POST bookmark → { label }
 *   POST paths      → { action: 'switch', name }
 *                   | { action: 'rename', from, to }
 *                   | { action: 'new', commitId, name? }
 *                   ── TL-1, the trail lifecycle (all on the SAME endpoint) ──
 *                   | { action: 'archive', name }
 *                   | { action: 'restore', name }
 *                   | { action: 'discard', commitId? }   // omitted = the cursor
 *                   | { action: 'adopt', name }          // the RESPONSE body is
 *                     the session's AdoptPathResult JSON, verbatim (the only
 *                     lifecycle action whose answer the UI reads back)
 *   POST compare    → { a, b } (path names or commit ids); the RESPONSE body is
 *                     the session's CompareResult JSON, verbatim
 *   POST bringOver  → { commitId }
 *   POST undo       → { commitId }
 *   POST saved      → { action: 'save', name, source }
 *                   | { action: 'rename', from, to }
 *                   | { action: 'apply', name, mode? }   // the RESPONSE body is
 *                     the session's ApplySavedResult JSON, verbatim (what
 *                     landed, what was cleared, and every condition refused)
 *
 * `/api/state`'s `paths` slice gains `archivedList` (the source's
 * `paths({includeArchived:true})` rows) so the modal can reveal the hidden ones.
 */
export interface PollEndpoints {
  readonly state: string;
  readonly dispatch: string;
  readonly seek: string;
  readonly bookmark: string;
  readonly paths: string;
  readonly compare: string;
  readonly bringOver: string;
  readonly undo: string;
  /** The saved-picture door: naming, renaming and applying (see the contract above). */
  readonly saved: string;
}
export interface PollSourceInput {
  readonly kind: 'poll';
  readonly endpoints?: Partial<PollEndpoints>;
  /** Injected fetch (defaults to global `fetch`) — makes the source testable. */
  readonly fetchImpl?: typeof fetch;
  /** Poll interval in ms. 0/undefined = manual refresh only. */
  readonly intervalMs?: number;
}
export type SessionViewSource = SessionSourceInput | PollSourceInput;

/** Build an in-process session source. */
export function sessionSource(session: SessionLike): SessionSourceInput {
  return { kind: 'session', session };
}
/** Build a polled-endpoint source (defaults match the demo's `/api/*`). */
export function pollingSource(input: Omit<PollSourceInput, 'kind'> = {}): PollSourceInput {
  return { kind: 'poll', ...input };
}

const DEFAULT_ENDPOINTS: PollEndpoints = {
  state: '/api/state',
  dispatch: '/api/dispatch',
  seek: '/api/seek',
  bookmark: '/api/bookmark',
  paths: '/api/paths',
  compare: '/api/compare',
  bringOver: '/api/bring-over',
  undo: '/api/undo',
  saved: '/api/saved',
};

// ── shared normalization ───────────────────────────────────────────────────────

interface RawCommit {
  /** The data versions this commit was true of (table → version), when the tables declare sources. */
  readonly data?: Readonly<Record<string, string>>;
  /** The resource versions it was true of (name → version), when the def declares resources. */
  readonly resources?: Readonly<Record<string, string>>;
  id: string;
  parent: string | null;
  viewId: string;
  kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';
  field: string;
  value: unknown;
  /** kind:'cell' only (D30). */
  fields?: readonly [string, string];
  clears?: readonly ClearedView[];
  actor: Actor;
  intent?: string;
  correlationId?: string;
  replayedFrom?: string;
  revertOf?: string;
  conflicts?: readonly string[];
}

/** The most characters of one column name or one value a label shows; the commit log's chip prints it whole. */
const LABEL_TEXT = 60;
/** `text` on one line, read by character, so a cut never leaves half of one. It stops at the cut: a cell can hold a book. */
function shortened(text: string): string {
  const line: string[] = [];
  for (const character of text) {
    const next = /\s/.test(character) ? ' ' : character;
    if (next === ' ' && line.at(-1) === ' ') continue;
    if (line.length === LABEL_TEXT) {
      line[LABEL_TEXT - 1] = '…';
      break;
    }
    line.push(next);
  }
  return line.join('');
}

/** A short, safe label for a chip/dot — never a raw value dump. */
function commitLabel(c: RawCommit): string {
  const { field, viewId, clears } = c;
  if (viewId.startsWith('prose:')) {
    // the prose plane: a view's words — a proposal-lane commit (field `<slot>:proposal`) is a PROPOSAL, not the words
    const subject = viewId.slice('prose:'.length);
    return field.endsWith(PROPOSAL_LANE) ? `propose ${subject}.${field.slice(0, -PROPOSAL_LANE.length)}` : `describe ${subject}.${field}`;
  }
  // encoding plane: a binding SET (a swap) lands as one commit whose field is the `*` marker
  if (viewId.startsWith('encoding:') && field === '*') return `reencode ${viewId.slice('encoding:'.length)} (several channels)`;
  if (isClearAll({ viewId, clears })) return 'clear all'; // a clear of several selections in one commit: the one id AND what it cleared, never the id alone
  if (viewId.startsWith('layout:')) return 'layout'; // LY-1: an arrangement note ('preset'/'order'/'focus' rides field)
  if (viewId.startsWith('link:')) return 'link'; // layer 4: an edited edge (the LinkDecl rides value)
  // The two ANALYSIS lanes. Their value slot is the ACT — `{ id, table, def? }`
  // (`AnalysisAct`) — which is the record the log needs to perform the act again
  // and is not a value anyone can read: rendered as one it says `[object Object]`.
  // So the label names WHICH analysis, from the id the viewId already carries,
  // and the row reads the act. The words of the act itself are the cause's own
  // intent ("add column rate = cases / 1000"), which the row shows beside this.
  // `analysis`/`test`, named by the analysis the viewId carries: the library's one spelling, which the chip's words read too
  const lane = analysisLaneWords(field, viewId);
  if (lane !== undefined) return lane;
  if (field === '__annotation__') return 'note';
  if (viewId.startsWith('annotation:')) return `note on ${field}`;
  if (field === '__bookmark__') return 'bookmark'; // a legacy `bookmark:` commit from an older log
  if (field === '__chart__') return 'chart'; // RP-3: an agent-authored chart's spec-registration commit
  return commitWords(c, shortened); // a selection, or one channel's binding: what was chosen, in the one owner's words ("category = Formal")
}

interface StatePieces {
  defaultTable: string;
  /** How the notebook is read: a view's remembered reader (folded once per log change), else afresh. */
  notebook?: NotebookReader;
  rawCommits: RawCommit[];
  views: ViewView[];
  encodings: Record<string, ViewEncoding>;
  columns: Record<string, readonly ColumnView[]>;
  selections: SelectionView[];
  cleared: readonly ClearedSelectionView[];
  sources?: Readonly<Record<string, SourceInfoView>>;
  resources?: Readonly<Record<string, ResourceInfoView>>;
  dashboard?: DashboardWordsView;
  notes?: readonly NoteView[];
  filters?: Readonly<Record<string, unknown>>;
  tables?: readonly TableView[];
  journal?: readonly RefreshRecordView[];
  journalTotal?: number;
  branches: BranchView[];
  paths: PathsView;
  bookmarks: readonly BookmarkView[];
  saved: readonly SavedSelectionView[];
  cursor: string | null;
  head: string | null;
  viewingPast: boolean;
  notJudged?: readonly NotJudgedView[];
  notJudgedReports?: SessionViewState['notJudgedReports'];
  cursorTests: number;
  ledgerBase: Omit<LedgerView, 'cursorTests' | 'honesty'>;
  gaps: GapView[];
  readiness: ReadinessView[];
  charts: ChartCellView[];
  layout: LayoutView;
  layouts?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  mode?: string;
  readonly links?: LinkGraphView;
  /** The encoding plane's rules as sentences + policy, when the wire carries them. */
  rules?: readonly RuleLineView[];
  encodingPolicy?: SessionViewState['encodingPolicy'];
  effectiveEncodings?: Record<string, ViewEncoding>;
}

/** Turn extracted pieces into the finalized, derivation-stamped state. */
function finalize(p: StatePieces): SessionViewState {
  const active = activePath(p.rawCommits, p.head);
  const commits: CommitView[] = p.rawCommits.map((c) => ({
    ...movedSince(c.data, p.sources, p.tables),
    ...resourcesMovedSince(c.resources, p.resources),
    id: c.id,
    parent: c.parent,
    viewId: c.viewId,
    kind: c.kind,
    field: c.field,
    value: c.value,
    fields: c.fields,
    ...(c.clears !== undefined ? { clears: c.clears } : {}),
    actor: c.actor,
    intent: c.intent,
    correlationId: c.correlationId,
    replayedFrom: c.replayedFrom,
    revertOf: c.revertOf,
    ...(c.data !== undefined ? { data: c.data } : {}),
    ...(c.resources !== undefined ? { resources: c.resources } : {}),
    conflicts: c.conflicts,
    label: commitLabel(c),
    family: familyOf({ viewId: c.viewId }),
    onBranch: active.has(c.id),
    isCursor: c.id === p.cursor,
    isHead: c.id === p.head,
  }));
  const activePathIds = pathToRoot(p.rawCommits, p.head).map((r) => r.id);
  // a cited bookmark or saved selection is named as this same read holds it (`./proseRefs.ts` · `nameCitedTargets`)
  const names = citedNamesOf(p.bookmarks, p.saved);
  const views = p.views.map((v) => (v.prose === undefined ? v : { ...v, prose: nameCitedTargets(v.prose, names) }));
  const dashboard = p.dashboard === undefined ? undefined : { ...p.dashboard, prose: nameCitedTargets(p.dashboard.prose, names) };
  const notes = p.notes?.map((n) => ({ ...n, prose: nameCitedTargets(n.prose, names) }));
  // every note on the head's lineage, whatever step is in view — the library's fold of the log (`./notebook.ts`)
  const notebook = (p.notebook ?? notebookOf)(p.rawCommits, p.head, p.cursor).map((n) => ({ ...n, words: nameCitedTargets(n.words, names) }));
  const ledger: LedgerView = { ...p.ledgerBase, cursorTests: p.cursorTests, honesty: HONESTY_LINE };
  return {
    defaultTable: p.defaultTable,
    ...(p.links !== undefined ? { links: p.links } : {}),
    ...(p.rules !== undefined ? { rules: p.rules } : {}),
    ...(p.effectiveEncodings !== undefined ? { effectiveEncodings: p.effectiveEncodings } : {}),
    ...(p.encodingPolicy !== undefined ? { encodingPolicy: p.encodingPolicy } : {}),
    views,
    encodings: p.encodings,
    columns: p.columns,
    selections: p.selections,
    cleared: p.cleared,
    ...(p.sources !== undefined ? { sources: p.sources } : {}),
    ...(p.resources !== undefined ? { resources: p.resources } : {}),
    ...(dashboard !== undefined ? { dashboard } : {}),
    ...(notes !== undefined ? { notes } : {}),
    notebook,
    ...(p.filters !== undefined ? { filters: p.filters } : {}),
    ...(p.tables !== undefined ? { tables: p.tables } : {}),
    ...(p.journal !== undefined ? { journal: p.journal } : {}),
    ...(p.journalTotal !== undefined ? { journalTotal: p.journalTotal } : {}),
    commits,
    saved: p.saved,
    branches: p.branches,
    paths: p.paths,
    bookmarks: p.bookmarks,
    cursor: p.cursor,
    head: p.head,
    activePathIds,
    viewingPast: p.viewingPast,
    ...(p.notJudged !== undefined ? { notJudged: p.notJudged } : {}),
    ...(p.notJudgedReports !== undefined && { notJudgedReports: p.notJudgedReports }),
    ledger,
    gaps: p.gaps,
    readiness: p.readiness,
    charts: p.charts,
    layout: p.layout,
    // every scope, not only the dashboard's: a sheet's arrangement is one of them
    ...(p.layouts !== undefined ? { layouts: p.layouts } : {}),
    mode: p.mode,
  };
}

// sub-mappers reused by BOTH sources (overview.* and /api/state carry the same
// ViewInfo / SelectionInfo / AnalysisReadiness / FdrSummary shapes).
function mapViews(views: readonly unknown[] | undefined): ViewView[] {
  return (views ?? []).map((v) => {
    const o = v as {
      viewId: string;
      actor: Actor;
      label?: string;
      /** UI-0 (fe6e5b5): the point/interval capability sense. */
      selectionKinds?: readonly ('point' | 'interval')[];
      /** UI-0: the channel→field visual-encoding fold. */
      encodings?: Readonly<Record<string, string>>;
      /** The encoding plane's verdicts per channel (`views[].fits` serialized). */
      fits?: unknown;
      /** Encoding links: `views[].effective` serialized. */
      effective?: unknown;
      /** The prose plane: `views[].prose` serialized. */
      prose?: unknown;
      /** The prose plane: `views[].proposals` serialized. */
      proposals?: unknown;
      /** Layers (1.2): `views[].layers` serialized — the key is absent on a plain view, and stays absent here. */
      layers?: unknown;
      /** The frame (1.5): `views[].frame` serialized — per channel, the declared resolution. Absent on a view that declares none. */
      frame?: unknown;
      facet?: unknown;
      /** The notes: `views[].notes` serialized — the def's list, carried as it is (the frame's notes layer judges it). Absent on a view that declares none. */
      notes?: unknown;
      canProbe?: boolean;
      /** Why no clause can be about this view (`views[].silent` serialized). Absent on a view with a voice, and on an older wire. */
      silent?: unknown;
      mounted?: boolean;
    };
    return {
      viewId: o.viewId,
      actor: o.actor,
      label: o.label,
      ...(o.layers !== undefined ? { layers: mapLayers(o.layers) } : {}),
      ...(isFacetDecl(o.facet) ? { facet: o.facet } : {}),
      ...(o.frame !== undefined ? { frame: mapFrame(o.frame) } : {}),
      // carried AS IT IS: the frame judges notes with the def door's rule and says each refusal, so dropping a
      // malformed entry here would hide a word the author wrote; only a wire that is not a list carries none
      ...(Array.isArray(o.notes) ? { notes: o.notes as readonly NoteDecl[] } : {}),
      selectionKinds: o.selectionKinds ?? [],
      canProbe: o.canProbe ?? true,
      ...(mapSilence(o.silent) !== undefined ? { silent: mapSilence(o.silent)! } : {}),
      mounted: o.mounted ?? true,
      ...rowCountOf(o), // the rows this chart keeps under the filters that reach it (`./linkedView.ts`)
      ...windowOf(o), // the range of x / y it is asked to show, kept only as the session serves it (`./viewWindow.ts`)
      ...sortOf(o), // the order it is asked to show its rows in, kept only as the session serves it (`./viewSort.ts`)
      encoding: o.encodings ?? {},
      ...(o.fits !== undefined ? { fits: mapFits(o.fits) } : {}),
      ...(o.effective !== undefined ? { effective: mapEffective(o.effective) } : {}),
      ...(o.prose !== undefined ? { prose: mapProse(o.prose) } : {}),
      ...(o.proposals !== undefined ? { proposals: mapProposals(o.proposals) } : {}),
    };
  });
}
/**
 * WHY A VIEW IS OUTSIDE THE GRAMMAR, as the wire serves it — kept only with the
 * one fact it claims, and its words only when they are words.
 *
 * A malformed row is DROPPED rather than repaired: *no clause can be about this
 * view* is a statement a renderer will put on a screen beside a count, and a
 * half-read one would say it without the reason that makes it true.
 */
function mapSilence(raw: unknown): ViewSilenceView | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const x = raw as { reason?: unknown; words?: unknown };
  if (x.reason !== 'declared' && x.reason !== 'picture') return undefined;
  return { reason: x.reason, ...(typeof x.words === 'string' && x.words.length > 0 ? { words: x.words } : {}) };
}

/** A view's layers as the wire serves them — a row is kept only with its four declared facts (id, table, kind, channels); anything malformed is dropped, never invented. */
function mapLayers(raw: unknown): readonly LayerView[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((l) => {
    if (typeof l !== 'object' || l === null) return [];
    const x = l as { layerId?: unknown; table?: unknown; chartKind?: unknown; channels?: unknown; initial?: unknown; fits?: unknown; label?: unknown };
    if (typeof x.layerId !== 'string' || typeof x.table !== 'string' || typeof x.chartKind !== 'string' || !Array.isArray(x.channels)) return [];
    return [{
      layerId: x.layerId,
      table: x.table,
      chartKind: x.chartKind,
      channels: x.channels.filter((c): c is string => typeof c === 'string'),
      // the declared bindings and the plane's verdicts, each kept only when the wire
      // carries the shape it claims — a malformed one is dropped ALONE, so a layer
      // whose axes arrive garbled still names its table and its channels
      ...(mapInitial(x.initial) ?? {}),
      ...(typeof x.fits === 'object' && x.fits !== null ? { fits: mapFits(x.fits) } : {}),
      ...(typeof x.label === 'string' ? { label: x.label } : {}),
    }];
  });
}
/** A layer's declared channel→field map off the wire, as the `initial` key to spread — or nothing at all when the wire carries no usable object there. */
function mapInitial(raw: unknown): { readonly initial: ViewEncoding } | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  return { initial: Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter(([, f]) => typeof f === 'string')) as ViewEncoding };
}
/**
 * The frame as the wire serves it — per channel, ONE of the two shapes the
 * declaration has, and nothing else.
 *
 *   1. A RESOLUTION, naming one of the two modes (`shared` / `independent`):
 *      how a channel's scale is resolved across the view's LAYERS.
 *   2. AN AXIS ALONE, with no mode at all and at least one
 *      {@link AXIS_KEYS}: what a LAYERLESS view declares, because the def
 *      door refuses `mode` by name where there are no layers to resolve
 *      (`src/def/layers.ts` · `judgeResolution`). `transform`, `zeroGuide` and
 *      `bounds` are legal there, and this is the arm that carries them.
 *
 * WHY THE SECOND ARM EXISTS, recorded because its absence was a defect for
 * three releases: keeping only the mode arm dropped EVERY layerless frame, so a
 * session serving `{"x":{"zeroGuide":true}}` handed the reader `{}` and the
 * consumer had to read its own def to learn what its own record already said —
 * "a prop the record never sees", which is the one thing this library refuses.
 *
 * WHY ANYTHING ELSE IS DROPPED AND NOT DEFAULTED: a channel with no entry
 * ALREADY means shared/union/table/merged, so dropping a malformed one lands on
 * the library's own default instead of inventing a second one here. An entry
 * with no mode and no axis key resolves nothing and declares nothing — it is
 * that same silence, spelled with an empty object.
 */
function mapFrame(raw: unknown): Readonly<Record<string, ChannelResolution>> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, ChannelResolution> = {};
  for (const [channel, decl] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof decl !== 'object' || decl === null) continue;
    const mode = (decl as { mode?: unknown }).mode;
    if (mode === 'shared' || mode === 'independent') {
      out[channel] = decl as ChannelResolution;
      continue;
    }
    // the axis alone: no mode, and something of the axis's own to say
    if (mode === undefined && AXIS_KEYS.some((key) => key in decl)) out[channel] = decl as ChannelResolution;
  }
  return out;
}
/** Per channel, the column verdicts src/encoding serves — anything malformed is dropped, never invented. */
function mapFits(raw: unknown): Readonly<Record<string, readonly FitView[]>> {
  const out: Record<string, readonly FitView[]> = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [channel, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    out[channel] = list.flatMap((f) => {
      if (typeof f !== 'object' || f === null) return [];
      const x = f as { field?: unknown; ok?: unknown; because?: unknown };
      if (typeof x.field !== 'string' || typeof x.ok !== 'boolean') return [];
      return [{ field: x.field, ok: x.ok, ...(typeof x.because === 'string' ? { because: x.because } : {}) }];
    });
  }
  return out;
}
/** A view's effective encoding (encoding links), when the wire carries one with the session's shape. */
function mapEffective(raw: unknown): EffectiveEncodingView | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const x = raw as { bindings?: unknown; followed?: unknown; refused?: unknown };
  const strings = (v: unknown): Record<string, string> =>
    typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, f]) => typeof f === 'string')) as Record<string, string> : {};
  const followed: Record<string, { edge: string; from: string; sourceChannel: string }> = {};
  for (const [ch, f] of Object.entries((typeof x.followed === 'object' && x.followed !== null ? x.followed : {}) as Record<string, unknown>)) {
    const y = f as { edge?: unknown; from?: unknown; sourceChannel?: unknown };
    if (typeof y?.edge === 'string' && typeof y.from === 'string' && typeof y.sourceChannel === 'string') followed[ch] = { edge: y.edge, from: y.from, sourceChannel: y.sourceChannel };
  }
  const refused: Record<string, { edge: string; field: string; sentence: string }> = {};
  for (const [ch, f] of Object.entries((typeof x.refused === 'object' && x.refused !== null ? x.refused : {}) as Record<string, unknown>)) {
    const y = f as { edge?: unknown; field?: unknown; sentence?: unknown };
    if (typeof y?.edge === 'string' && typeof y.field === 'string' && typeof y.sentence === 'string') refused[ch] = { edge: y.edge, field: y.field, sentence: y.sentence };
  }
  return { bindings: strings(x.bindings), followed, refused };
}
/** The prose slots the wire serves — a slot with the shape src/prose serves; anything malformed is dropped, never invented. */
function mapProse(raw: unknown): readonly ProseStatusView[] {
  if (!Array.isArray(raw)) return [];
  const SLOTS = ['title', 'caption', 'altShort', 'altLong', 'howToRead'];
  const STATUS = ['current', 'stale', 'derived'];
  const KINDS = ['human', 'agent', 'derived', 'humanEdited'];
  return raw.flatMap((p) => {
    if (typeof p !== 'object' || p === null) return [];
    const x = p as { slot?: unknown; text?: unknown; status?: unknown; changed?: unknown; refs?: unknown; record?: { author?: { kind?: unknown; by?: unknown; model?: unknown; at?: unknown }; levels?: unknown; basis?: unknown } };
    const kind = x.record?.author?.kind;
    if (typeof x.slot !== 'string' || !SLOTS.includes(x.slot) || typeof x.status !== 'string' || !STATUS.includes(x.status) || typeof kind !== 'string' || !KINDS.includes(kind)) return [];
    const a = x.record!.author!;
    return [
      {
        slot: x.slot as ProseStatusView['slot'],
        text: typeof x.text === 'string' ? x.text : '',
        status: x.status as ProseStatusView['status'],
        changed: Array.isArray(x.changed) ? x.changed.filter((c): c is string => typeof c === 'string') : [],
        author: { kind: kind as ProseStatusView['author']['kind'], ...(typeof a.by === 'string' ? { by: a.by } : {}), ...(typeof a.model === 'string' ? { model: a.model } : {}), ...(typeof a.at === 'string' ? { at: a.at } : {}) },
        levels: Array.isArray(x.record!.levels) ? x.record!.levels.filter((l): l is string => typeof l === 'string') : [],
        ...(typeof x.record!.basis === 'object' && x.record!.basis !== null && !Array.isArray(x.record!.basis) ? { basis: x.record!.basis as Record<string, unknown> } : {}),
        ...(mapServedRefs(x.refs).length > 0 ? { refs: mapServedRefs(x.refs) } : {}),
      },
    ];
  });
}
/** The proposals on the table, as the wire serves them; anything malformed is dropped. */
/** The aggregate act's plain words — what it measures and what it groups by, as the cause a reader meets on the rail. */
export function aggregateIntent(name: string, pick: AggregatePick): string {
  const measures = pick.measures.map((m) => `${m.as} = ${m.op} of ${m.of}`).join(', ');
  // `[]` is the whole table as one row, and the words say so rather than leaving the group off
  const by = pick.groupBy.length === 0 ? 'over the whole table' : `by ${pick.groupBy.join(', ')}`;
  return `cut ${name}: ${measures} ${by}`;
}

/** The act that cut a table, off the wire — dropped whole unless every part of it reads, because half an origin is a claim about an act nobody can check. */
function mapDerived(raw: unknown): TableView['derived'] | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const d = raw as { of?: unknown; groupBy?: unknown; measures?: unknown; at?: unknown };
  if (typeof d.of !== 'string' || typeof d.at !== 'string' || !Array.isArray(d.groupBy) || !Array.isArray(d.measures)) return undefined;
  return { of: d.of, groupBy: d.groupBy.map(String), measures: d.measures.map(String), at: d.at };
}

/** One `{ field, states }` off the wire, or undefined when it is not one. */
function absenceEntryOf(raw: unknown): { readonly field: string; readonly states: readonly string[] } | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const e = raw as { field?: unknown; states?: unknown };
  return typeof e.field === 'string' && Array.isArray(e.states) ? { field: e.field, states: e.states.map(String) } : undefined;
}

/**
 * The table's state columns off the wire — a LIST, because silence belongs to a
 * column and a table may declare one per measured quantity.
 *
 * A BARE object is still read, and read as a list of one: this is a defensive
 * wire reader, and a host on an older build sends the shape it always sent. Both
 * spellings mean the same table, so neither is dropped.
 */
function absenceOf(raw: unknown): readonly { readonly field: string; readonly states: readonly string[] }[] | undefined {
  const entries = (Array.isArray(raw) ? raw : [raw]).map(absenceEntryOf).filter((entry): entry is { field: string; states: readonly string[] } => entry !== undefined);
  return entries.length === 0 ? undefined : entries;
}

/** Every table visible at the cursor off the wire — a named table always counts; a source that cannot be read is `unstated`, never invented. */
function mapTables(raw: unknown): readonly TableView[] {
  if (!Array.isArray(raw)) return [];
  const out: TableView[] = [];
  for (const t of raw) {
    const o = t as Partial<TableView>;
    if (typeof o.name !== 'string' || typeof o.engine !== 'string' || typeof o.declaredColumns !== 'number') continue;
    const src = (typeof o.source === 'object' && o.source !== null ? o.source : {}) as { format?: unknown; via?: unknown; at?: unknown; inline?: unknown; rows?: unknown; computed?: unknown };
    const source: TableView['source'] =
      typeof src.format === 'string' && typeof src.via === 'string'
        ? { format: src.format, via: src.via, ...(typeof src.at === 'string' ? { at: src.at } : {}) }
        : src.inline === 'rows' || src.inline === 'csv'
          ? { inline: src.inline, ...(typeof src.rows === 'number' ? { rows: src.rows } : {}) }
          : src.computed === 'aggregate'
            ? { computed: 'aggregate' }
            : { unstated: true };
    const derived = mapDerived(o.derived);
    const absence = absenceOf(o.absence);
    const g = (typeof o.grain === 'object' && o.grain !== null ? o.grain : null) as { bucket?: unknown; reducer?: unknown; collapsedFrom?: unknown; note?: unknown } | null;
    const grain = g === null ? undefined : { ...(typeof g.bucket === 'string' ? { bucket: g.bucket } : {}), ...(typeof g.reducer === 'string' ? { reducer: g.reducer } : {}), ...(typeof g.collapsedFrom === 'number' ? { collapsedFrom: g.collapsedFrom } : {}), ...(typeof g.note === 'string' ? { note: g.note } : {}) };
    out.push({
      name: o.name,
      source,
      engine: o.engine,
      ...(typeof o.key === 'string' ? { key: o.key } : {}),
      ...(grain !== undefined ? { grain } : {}),
      ...(absence !== undefined ? { absence } : {}),
      declaredColumns: o.declaredColumns,
      ...(derived !== undefined ? { derived } : {}),
      ...(o.unread === true ? { unread: true as const } : {}),
    });
  }
  return out;
}

/** One refresh outcome off the wire, validated against its three arms — anything else is kept as `unreadable`, never rendered into a crash and never dropped. */
function mapOutcome(raw: unknown): RefreshOutcomeView {
  if (typeof raw !== 'object' || raw === null) return { unreadable: true };
  const o = raw as Record<string, unknown>;
  if (o.unchanged === true && typeof o.version === 'string') return { unchanged: true, version: o.version };
  if (o.refused === true && typeof o.reason === 'string' && typeof o.message === 'string') return { refused: true, reason: o.reason, message: o.message };
  if (o.changed === true && typeof o.from === 'string' && typeof o.to === 'string' && typeof o.retrievedAt === 'string' && typeof o.rows === 'number' && typeof o.delta === 'object' && o.delta !== null) {
    const d = o.delta as Record<string, unknown>;
    const delta: RefreshDeltaView | null =
      d.keyed === true && typeof d.key === 'string' && typeof d.added === 'number' && typeof d.updated === 'number' && typeof d.removed === 'number' && typeof d.unkeyed === 'number'
        ? { keyed: true, key: d.key, added: d.added, updated: d.updated, removed: d.removed, unkeyed: d.unkeyed }
        : d.keyed === false && typeof d.replaced === 'number'
          ? { keyed: false, replaced: d.replaced, ...(typeof d.keyAbsent === 'string' ? { keyAbsent: d.keyAbsent } : {}) }
          : null;
    if (delta === null) return { unreadable: true };
    const lost = Array.isArray(o.materialisedLost) ? o.materialisedLost.map(String) : undefined;
    return { changed: true, from: o.from, to: o.to, retrievedAt: o.retrievedAt, rows: o.rows, delta, ...(lost !== undefined ? { materialisedLost: lost } : {}) };
  }
  return { unreadable: true };
}

/** The data journal off the wire — a record without a time or a tables map is dropped, and so is any outcome that is not one of the three arms. */
function mapJournal(raw: unknown): readonly RefreshRecordView[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    const o = r as Partial<RefreshRecordView>;
    if (typeof o.at !== 'string' || typeof o.tables !== 'object' || o.tables === null) return [];
    const tables: Record<string, RefreshOutcomeView> = {};
    for (const [table, outcome] of Object.entries(o.tables)) tables[table] = mapOutcome(outcome);
    return [{ at: o.at, asked: Array.isArray(o.asked) ? o.asked.map(String) : Object.keys(tables), tables }];
  });
}

const isRecord = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The notes off the wire — an entry without a string id is dropped; each note's words go through the same mappers a view's do. */
function mapNotes(raw: unknown): readonly NoteView[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((n) => {
    const o = n as { id?: unknown; prose?: unknown; proposals?: unknown };
    if (typeof o.id !== 'string' || o.id.length === 0) return [];
    return [{ id: o.id, prose: mapProse(o.prose), proposals: mapProposals(o.proposals) }];
  });
}

/** The dashboard's own words: the same two lists a view carries, mapped by the same two mappers; a malformed wire yields empty lists, never invented words. */
function mapDashboard(raw: unknown): DashboardWordsView {
  const o = typeof raw === 'object' && raw !== null ? (raw as { prose?: unknown; proposals?: unknown }) : {};
  return { prose: mapProse(o.prose), proposals: mapProposals(o.proposals) };
}

function mapProposals(raw: unknown): ProposalView[] {
  if (!Array.isArray(raw)) return [];
  const SLOTS = ['title', 'caption', 'altShort', 'altLong', 'howToRead'];
  const STATUS = ['open', 'accepted', 'declined'];
  const KINDS = ['human', 'agent', 'derived', 'humanEdited'];
  return raw.flatMap((p) => {
    const x = p as { slot?: unknown; proposal?: unknown; status?: unknown; by?: unknown; reason?: unknown; record?: { text?: unknown; author?: { kind?: unknown; by?: unknown; model?: unknown; at?: unknown }; levels?: unknown; basis?: unknown } } | null;
    const kind = x?.record?.author?.kind;
    if (typeof x !== 'object' || x === null || typeof x.slot !== 'string' || !SLOTS.includes(x.slot) || typeof x.proposal !== 'string' || typeof x.status !== 'string' || !STATUS.includes(x.status) || typeof kind !== 'string' || !KINDS.includes(kind)) return [];
    const a = x.record!.author!;
    return [
      {
        slot: x.slot as ProposalView['slot'],
        proposal: x.proposal,
        text: typeof x.record!.text === 'string' ? x.record!.text : '',
        status: x.status as ProposalView['status'],
        author: { kind: kind as ProposalView['author']['kind'], ...(typeof a.by === 'string' ? { by: a.by } : {}), ...(typeof a.model === 'string' ? { model: a.model } : {}), ...(typeof a.at === 'string' ? { at: a.at } : {}) },
        levels: Array.isArray(x.record!.levels) ? x.record!.levels.filter((l): l is string => typeof l === 'string') : [],
        ...(typeof x.record!.basis === 'object' && x.record!.basis !== null && !Array.isArray(x.record!.basis) ? { basis: x.record!.basis as Record<string, unknown> } : {}),
        ...(typeof x.by === 'string' ? { by: x.by } : {}),
        ...(typeof x.reason === 'string' ? { reason: x.reason } : {}),
      },
    ];
  });
}
/** The rules as sentences, when the wire carries them. */
function mapRules(raw: unknown): readonly RuleLineView[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.flatMap((r) => {
    const x = r as { id?: unknown; builtIn?: unknown; sentence?: unknown } | null;
    return typeof x?.id === 'string' && typeof x.sentence === 'string' ? [{ id: x.id, builtIn: x.builtIn === true, sentence: x.sentence }] : [];
  });
}
/** viewId → channel → field, when the wire carries the map; malformed entries dropped. */
function mapEncodingMap(raw: unknown): Record<string, ViewEncoding> | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const out: Record<string, ViewEncoding> = {};
  for (const [viewId, enc] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof enc !== 'object' || enc === null) continue;
    out[viewId] = Object.fromEntries(Object.entries(enc as Record<string, unknown>).filter(([, f]) => typeof f === 'string')) as ViewEncoding;
  }
  return out;
}
function mapPolicy(raw: unknown): SessionViewState['encodingPolicy'] {
  const x = raw as { onInvalid?: unknown; ruleScope?: unknown } | null;
  if (typeof x?.onInvalid !== 'string' || (x.ruleScope !== 'view' && x.ruleScope !== 'dashboard')) return undefined;
  return { onInvalid: x.onInvalid, ruleScope: x.ruleScope };
}
/** The link graph, when the wire carries one with the shape src/links serves; anything else = absent (the old rule). */
function mapLinks(raw: unknown): LinkGraphView | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const g = raw as { default?: unknown; views?: unknown; edges?: unknown; declined?: unknown };
  if ((g.default !== 'crossfilter' && g.default !== 'none') || !Array.isArray(g.views) || !Array.isArray(g.edges)) return undefined;
  const declined = mapDeclined(g.declined);
  // Law 1 — the key stays absent where the wire carries none, so a graph judged by no reach
  // projects byte-identically to one mapped before `declined` existed (`./README.md`)
  return { default: g.default, views: g.views as LinkGraphView['views'], edges: g.edges as LinkGraphView['edges'], ...(declined.length > 0 ? { declined } : {}) };
}

/**
 * The default edges the reach law DECLINED (`src/links` · `LinkGraph.declined`),
 * each carried WHOLE or dropped alone.
 *
 * Whole-or-dropped rather than the wholesale cast `views` and `edges` get,
 * because this entry is shown as a SENTENCE and nothing else: an entry missing
 * its `reason` would print the map's refusal with the reason blank, which reads
 * as a refusal nobody could explain. A malformed entry is dropped by itself,
 * the well-formed ones beside it standing (the `mapSources` rule).
 */
function mapDeclined(raw: unknown): DeclinedEdgeView[] {
  if (!Array.isArray(raw)) return [];
  const KINDS = ['point', 'interval', 'cell', 'match', 'neighbourhood', 'encoding']; // the vocabulary `LinkEdgeView.kind` states (`mapProposals`' local-list pattern)
  return raw.flatMap((d) => {
    const x = d as { id?: unknown; source?: unknown; kind?: unknown; target?: unknown; reason?: unknown } | null;
    if (typeof x?.id !== 'string' || typeof x.source !== 'string' || typeof x.target !== 'string' || typeof x.reason !== 'string' || typeof x.kind !== 'string' || !KINDS.includes(x.kind)) return [];
    return [{ id: x.id, source: x.source, kind: x.kind as DeclinedEdgeView['kind'], target: x.target, reason: x.reason }];
  });
}

/**
 * The commits, as either source hands them in — a live session's own records
 * or the same commits off the wire — into the adapter's `RawCommit` rows.
 *
 * ONE mapper, per the checklist below: this body was written twice, once per
 * source, byte for byte. Two copies of a mapper are two chances for a field to
 * reach the polled cockpit and not the in-process one (or the reverse), which
 * is the failure the checklist's rule 2 exists to prevent.
 */
function mapCommits(records: readonly RawPollCommit[]): RawCommit[] {
  return records.map((r) => ({
    id: r.id,
    parent: r.parent,
    viewId: r.viewId,
    kind: r.kind,
    field: r.field,
    value: r.value,
    fields: r.fields,
    // a clear of several selections names what it cleared; a wire that sends no list sends none
    ...(Array.isArray(r.clears) ? { clears: r.clears } : {}),
    actor: (r.cause?.requestedBy ?? 'system') as Actor,
    intent: r.cause?.intent,
    correlationId: r.correlationId,
    replayedFrom: r.cause?.replayedFrom,
    revertOf: r.cause?.revertOf,
    ...stampOf(r.data),
    ...resourceStampOf(r.resources),
    conflicts: r.cause?.conflicts,
  }));
}

/** The stamp as a spread: `{ data }` when the wire carries a well-formed one, else nothing. */
function stampOf(raw: unknown): { readonly data?: Readonly<Record<string, string>> } {
  const stamp = mapStamp(raw);
  return stamp === undefined ? {} : { data: stamp };
}

/** …and the RESOURCE stamp the same way, off the same reader: one map shape, two keys on the record. */
function resourceStampOf(raw: unknown): { readonly resources?: Readonly<Record<string, string>> } {
  const stamp = mapStamp(raw);
  return stamp === undefined ? {} : { resources: stamp };
}

/** A stamp as the wire carries it: a name → version map of strings, or nothing. Read by both stamps — the shape is one. */
function mapStamp(raw: unknown): Readonly<Record<string, string>> | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string');
  return entries.length === 0 ? undefined : Object.fromEntries(entries);
}

/** Provenance rows as the wire carries them; a malformed row is dropped rather than shown as a fact. */
function mapSources(raw: unknown): Readonly<Record<string, SourceInfoView>> | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const out: Record<string, SourceInfoView> = {};
  for (const [table, v] of Object.entries(raw as Record<string, unknown>)) {
    const o = v as Partial<SourceInfoView>;
    if (typeof o.format !== 'string' || typeof o.via !== 'string' || typeof o.version !== 'string' || typeof o.retrievedAt !== 'string' || typeof o.rows !== 'number') continue;
    out[table] = { format: o.format, via: o.via, ...(typeof o.at === 'string' ? { at: o.at } : {}), version: o.version, retrievedAt: o.retrievedAt, rows: o.rows };
  }
  return out;
}
/** …and the declared RESOURCES, by the `mapSources` rule: a malformed row is dropped alone, `bytes` where `rows` was, and no payload key to carry even if a wire tried. */
function mapResources(raw: unknown): Readonly<Record<string, ResourceInfoView>> | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const out: Record<string, ResourceInfoView> = {};
  for (const [name, v] of Object.entries(raw as Record<string, unknown>)) {
    const o = v as Partial<ResourceInfoView>;
    if (typeof o.format !== 'string' || typeof o.via !== 'string' || typeof o.version !== 'string' || typeof o.retrievedAt !== 'string' || typeof o.bytes !== 'number') continue;
    // …and the one state word, carried when the wire says it and never invented: a row with no
    // `state` is a resource that is simply held (`ResourceInfoView.state`)
    out[name] = { format: o.format, via: o.via, ...(typeof o.at === 'string' ? { at: o.at } : {}), version: o.version, retrievedAt: o.retrievedAt, bytes: o.bytes, ...(o.state === 'arriving' ? { state: o.state } : {}) };
  }
  return out;
}
function mapCleared(sels: readonly unknown[] | undefined): ClearedSelectionView[] {
  return (sels ?? []).flatMap((s) => {
    const o = s as ClearedSelectionView;
    return typeof o.clearedBy === 'string' ? [{ ...mapSelections([o])[0]!, clearedBy: o.clearedBy }] : [];
  });
}
function mapSelections(sels: readonly unknown[] | undefined): SelectionView[] {
  return (sels ?? []).map((s) => {
    const o = s as SelectionView;
    // D30: a cell selection carries its field pair through (both sources
    // serialize the same SelectionInfo shape).
    return { viewId: o.viewId, field: o.field, kind: o.kind, value: o.value, ...(o.fields !== undefined ? { fields: o.fields } : {}), ...(typeof o.commitId === 'string' ? { commitId: o.commitId } : {}), ...narrowedForOf(o), ...travelledOf(o), ...reachesOf(o), ...releasedOf(o) };
  });
}

/** A relation end as the wire carries it — both names strings — or nothing. */
function relationEndOf(raw: unknown): RelationEndView | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const { table, column } = raw as { readonly table?: unknown; readonly column?: unknown };
  return typeof table === 'string' && typeof column === 'string' ? { table, column } : undefined;
}

/**
 * The session's `travelled` word (`SelectionInfo.travelled`) — where this
 * clause reached a consumer THROUGH A DECLARED RELATION, by consumer address —
 * carried through entry by entry, each only when WHOLE (`narrowedForOf`'s
 * twin, read structurally like it): a `match` clause with a string `field` and
 * an array `values`, and a `via` whose `path` is an array of two-ended
 * relations (a hop with an end missing is no relation) and whose `rows` is a
 * number. Half an entry is no fact — a set with no field is nothing a fold
 * could judge, a path with no ends is nothing a chip could name — so it is
 * dropped rather than padded. The two labels are the entry's OPTIONAL halves
 * (the relation's on `via`, the consumer's on the entry): a string rides,
 * absent stays absent, anything else degrades to absent (a malformed label is
 * not grounds to drop the set the entry exists to carry). When
 * nothing survives the key is absent, never `{}`. Both hosts pass through
 * `mapSelections`, so both come through here.
 */
function travelledOf(o: { readonly travelled?: unknown }): { readonly travelled?: Readonly<Record<string, TravelledAtView>> } {
  const t = o.travelled;
  if (typeof t !== 'object' || t === null || Array.isArray(t)) return {};
  const out: Record<string, TravelledAtView> = {};
  for (const [address, entry] of Object.entries(t as Record<string, unknown>)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { clause, via, label } = entry as { readonly clause?: { readonly kind?: unknown; readonly field?: unknown; readonly values?: unknown }; readonly via?: { readonly path?: unknown; readonly label?: unknown; readonly rows?: unknown }; readonly label?: unknown };
    if (clause?.kind !== 'match' || typeof clause.field !== 'string' || !Array.isArray(clause.values)) continue; // no set to judge: dropped, never padded
    if (!Array.isArray(via?.path) || typeof via.rows !== 'number') continue;
    const path = via.path.map((hop) => {
      const h = hop as { readonly from?: unknown; readonly to?: unknown };
      const from = relationEndOf(h.from);
      const to = relationEndOf(h.to);
      return from !== undefined && to !== undefined ? { from, to } : undefined;
    });
    if (path.length === 0 || path.some((hop) => hop === undefined)) continue; // a hop with an end missing is no relation to name
    // both labels are OPTIONAL halves — the relation's on `via`, the consumer's on the entry — and each degrades to absent alone
    const relationLabel = typeof via.label === 'string' ? { label: via.label } : {};
    const consumerLabel = typeof label === 'string' ? { label } : {};
    out[address] = { clause: { kind: 'match', field: clause.field, values: clause.values as readonly unknown[] }, via: { path: path as { from: RelationEndView; to: RelationEndView }[], ...relationLabel, rows: via.rows }, ...consumerLabel };
  }
  return Object.keys(out).length > 0 ? { travelled: out } : {};
}

/**
 * The session's `narrowedFor` word (`SelectionInfo.narrowedFor`) — where this
 * clause filtered nothing, by consumer address — carried through entry by
 * entry, and each entry only when its REQUIRED half is whole: a `column` and a
 * `reason`, both strings. Half an entry is no fact (a column with no sentence
 * would make a chip say "filtered nothing" with no reason to quote), so it is
 * dropped rather than padded. `label` is the entry's OPTIONAL half
 * (`NarrowedAtView.label?`) — a string rides through, absent stays absent, and
 * anything else degrades to absent too: a malformed label is not grounds to
 * drop the column/reason the entry exists to carry. When nothing survives the
 * key is absent, never `{}`. Read structurally, as `commitId` is, so an older
 * wire (no key) yields NO key. Both hosts — `overview.activeSelections` and
 * the http `raw.activeSelections` — pass through `mapSelections`, so both
 * come through here.
 */
function narrowedForOf(o: { readonly narrowedFor?: unknown }): { readonly narrowedFor?: Readonly<Record<string, NarrowedAtView>> } {
  const n = o.narrowedFor;
  if (typeof n !== 'object' || n === null || Array.isArray(n)) return {};
  const out: Record<string, NarrowedAtView> = {};
  for (const [address, entry] of Object.entries(n as Record<string, unknown>)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { column, reason, label } = entry as { readonly column?: unknown; readonly reason?: unknown; readonly label?: unknown };
    if (typeof column !== 'string' || typeof reason !== 'string') continue; // half an entry: dropped, never padded
    // `label` is OPTIONAL on the entry (`NarrowedAtView.label?`) — a malformed one degrades to
    // absent, the same state an undeclared label already is; it is not grounds to drop `column`/`reason`,
    // the two REQUIRED words the entry exists to carry
    const hasLabel = typeof label === 'string';
    out[address] = { column, reason, ...(hasLabel ? { label } : {}) };
  }
  return Object.keys(out).length > 0 ? { narrowedFor: out } : {};
}

/**
 * The saved pictures, PROJECTED from the library's store — never derived from
 * the log. Both sources hand in the same records (`session.saved()`, or the
 * `saved` slice of `/api/state`), so this is one field-for-field copy: the
 * store's `id` is the identity a note's words link, and it must survive.
 * A record without an id or a condition list is not a picture this store could
 * have minted, so it is dropped rather than guessed at.
 */
/**
 * The two answers the saved-picture door gives, read STRUCTURALLY so one reader
 * serves the in-process session and the wire alike (`SaveSelectionResult` /
 * `ApplySavedResult`, or the same JSON off an endpoint).
 */
interface SavedAnswer {
  readonly ok?: boolean;
  readonly rejected?: string;
  readonly name?: string;
  readonly applied?: readonly unknown[];
  readonly cleared?: readonly unknown[];
  readonly refused?: readonly { readonly viewId: string; readonly rejected: string }[];
}

/** The sentence a refused saved-picture door gave. A refusal with no words is reported AS one — never dressed up as an explanation the session did not give. */
function refusalOf(r: SavedAnswer, door: string): string {
  return typeof r.rejected === 'string' && r.rejected.length > 0 ? r.rejected : `the ${door} was refused and the session gave no reason`;
}

/** A picture the state does not hold: forgotten, or on a dashboard this cockpit has moved off. */
function forgotten(savedId: string): string {
  return `no saved selection "${savedId}" is on screen — it may have been forgotten`;
}

export function mapSaved(list: readonly unknown[] | undefined): SavedSelectionView[] {
  return (list ?? []).flatMap((raw) => {
    const c = raw as SavedSelection | null;
    if (c === null || typeof c !== 'object' || typeof c.id !== 'string' || typeof c.name !== 'string' || !Array.isArray(c.conditions)) return [];
    const conditions: SavedClauseView[] = c.conditions.map((k) => ({
      viewId: k.viewId,
      kind: k.kind,
      field: k.field,
      ...(k.fields !== undefined ? { fields: [k.fields[0], k.fields[1]] as const } : {}),
      value: k.value,
    }));
    return [{
      id: c.id,
      name: c.name,
      conditions,
      by: c.by,
      at: c.at,
      ...(c.editedBy !== undefined ? { editedBy: c.editedBy } : {}),
      ...(c.editedAt !== undefined ? { editedAt: c.editedAt } : {}),
      ...(c.on !== undefined ? { on: c.on } : {}),
      ...(c.from !== undefined ? { from: [...c.from] } : {}),
    }];
  });
}
function mapReadiness(analyses: readonly unknown[] | undefined): ReadinessView[] {
  return (analyses ?? []).map((a) => {
    const o = a as ReadinessView & { missingColumns?: readonly string[] };
    const guard = own(a, 'guardNotJudged');
    return {
      id: o.id,
      kind: o.kind,
      produces: o.produces,
      ready: o.ready,
      blockedBy: o.blockedBy,
      missingColumns: o.missingColumns,
      selectedRows: o.selectedRows,
      minPoints: o.minPoints,
      // a reason this build does not know still says the guard was not judged: never a bare `blocked:`
      ...(guard === undefined ? {} : { guardNotJudged: guardReasonOf(guard) }),
    };
  });
}
function mapLedgerBase(fdr: unknown): Omit<LedgerView, 'cursorTests' | 'honesty'> {
  const f = (fdr ?? {}) as { procedure?: string; alpha?: number; tests?: number; discoveries?: number; wealth?: number; ledger?: readonly { step: number; hypothesisId: string; pValue: number; alphaThreshold: number; reject: boolean; wealthAfter: number }[] };
  return {
    procedure: f.procedure ?? 'LORD++',
    alpha: f.alpha ?? 0.05,
    tests: f.tests ?? 0,
    discoveries: f.discoveries ?? 0,
    wealth: f.wealth ?? 0,
    steps: (f.ledger ?? []).map((s) => ({ step: s.step, hypothesisId: s.hypothesisId, pValue: s.pValue, alphaThreshold: s.alphaThreshold, reject: s.reject, wealthAfter: s.wealthAfter })),
  };
}
function mapColumns(
  columns: Readonly<Record<string, readonly { field: string; type: string; role?: string; absence?: readonly string[]; label?: unknown; unit?: unknown }[]>> | undefined,
): Record<string, readonly ColumnView[]> {
  const out: Record<string, readonly ColumnView[]> = {};
  for (const [table, cols] of Object.entries(columns ?? {})) {
    // The role, the absence declaration, the label and the unit ride through untouched: the app must
    // never re-spell any of them. A label or unit that is not a string is not one, and is left off.
    out[table] = cols.map((c) => ({
      field: c.field,
      type: String(c.type),
      ...(c.role !== undefined ? { role: String(c.role) } : {}),
      ...(c.absence !== undefined ? { absence: c.absence } : {}),
      ...(typeof c.label === 'string' ? { label: c.label } : {}),
      ...(typeof c.unit === 'string' ? { unit: c.unit } : {}),
    }));
  }
  return out;
}
/**
 * Normalize the named-paths slice — `overview().paths` live, or the identical
 * `/api/state` JSON. Defensive: a source that predates BR-1 simply has no
 * paths, and the UI renders the honest empty surface instead of crashing.
 */
function mapPath(p: RawPath): PathView {
  return {
    name: p.name,
    tip: p.tip,
    steps: p.steps,
    lastTs: p.lastTs,
    active: p.active,
    ...(p.archived === true ? { archived: true as const } : {}),
  };
}

function mapPaths(raw: RawPollPaths | undefined): PathsView {
  if (!raw) return emptyPaths();
  return {
    current: raw.current ?? null,
    detachedAt: raw.detachedAt ?? null,
    list: (raw.list ?? []).map(mapPath),
    archivedList: archivedRows(raw.archivedList),
    events: [...(raw.events ?? [])],
  };
}

/**
 * TL-1 — keep ONLY the rows a source flagged `archived`. Both sources hand over
 * a FULL listing (visible rows included), so this filter is what makes hidden
 * actually hidden by default.
 */
function archivedRows(rows: readonly RawPath[] | undefined): PathView[] {
  return (rows ?? []).filter((p) => p.archived === true).map(mapPath);
}

/** Attach the archived rows to an already-mapped paths surface (the session source). */
function withArchived(paths: PathsView, rows: readonly RawPath[]): PathsView {
  return { ...paths, archivedList: archivedRows(rows) };
}

function mapGaps(gaps: readonly unknown[] | undefined): GapView[] {
  return (gaps ?? []).map((g) => {
    const o = g as GapView;
    return { code: o.code, op: o.op, detail: o.detail, target: o.target };
  });
}

/**
 * LY-1: the ONE dashboard-level layout identity, v1. The literal is pinned to
 * `src/branches/fold.LAYOUT_VIEW_PREFIX + 'dashboard'` (a parity test imports
 * both) — the adapter states it locally so a POLL consumer never needs a src
 * value import, matching the HONESTY_LINE precedent.
 */
export const LAYOUT_DASHBOARD_VIEW_ID = layoutViewId(COCKPIT_LAYOUT_SCOPE);

/** Normalize agent-authored charts (RP-3). A pre-RP-3 source has none — render the empty case. */
function mapCharts(charts: readonly RawChart[] | undefined): ChartCellView[] {
  return (charts ?? []).map((c) => ({
    chartId: c.chartId,
    viewId: c.viewId,
    spec: c.spec,
    claim: c.claim,
    authoredBy: c.authoredBy,
    ledgerStep: c.ledgerStep,
  }));
}

/**
 * TL-1 — turn an `adoptPath` answer into the numbers a person reads: how many
 * steps landed, how many were honestly skipped (and why), how many collided.
 * A refusal keeps its reason (the session's gap detail, or a transport error) —
 * the UI must never show "adopted" when nothing happened.
 */
export function summarizeAdopt(name: string, raw: RawAdoptResult): AdoptSummaryView {
  if (raw.ok !== true) {
    return {
      ok: false,
      path: name,
      applied: 0,
      skipped: 0,
      conflicts: 0,
      skippedReasons: [],
      reason: raw.gap?.detail ?? raw.error ?? 'the adopt was refused',
    };
  }
  const steps = raw.steps ?? [];
  return {
    ok: true,
    path: raw.path ?? name,
    applied: raw.applied ?? 0,
    skipped: raw.skipped ?? 0,
    conflicts: (raw.conflicts ?? []).length,
    skippedReasons: steps.filter((s) => !s.applied).map((s) => s.skippedReason ?? 'skipped'),
  };
}

/**
 * ADDRESS → channel→field, derived from the views when no top-level record
 * rides. A view under its id, and each of its LAYERS under `viewId~layerId`
 * with the map that layer declares — the same keys the library's own fold
 * uses, so a host on a thin wire reads a layer's axes exactly where a host on
 * a full one does.
 */
function encodingsFromViews(views: readonly ViewView[]): Record<string, ViewEncoding> {
  const out: Record<string, ViewEncoding> = {};
  for (const v of views) {
    if (Object.keys(v.encoding).length > 0) out[v.viewId] = v.encoding;
    for (const layer of v.layers ?? []) {
      if (layer.initial !== undefined && Object.keys(layer.initial).length > 0) out[layerAddress(v.viewId, layer.layerId)] = layer.initial;
    }
  }
  return out;
}

/** Map a live session's async projection into `SessionViewState`. */
async function mapSession(session: SessionLike, defaultLayout: LayoutPreset | undefined, notebook: NotebookReader): Promise<{ state: SessionViewState; asOf: string }> {
  const overview: Overview = await Promise.resolve(session.overview());
  const rawCommits = mapCommits(session.commits('anywhere'));
  const views = mapViews(overview.views);
  const state = finalize({
    notebook,
    defaultTable: overview.defaultTable,
    rawCommits,
    views,
    ...(overview.dashboard !== undefined ? { dashboard: mapDashboard(overview.dashboard) } : {}),
    ...(overview.notes !== undefined ? { notes: mapNotes(overview.notes) } : {}),
    ...(isRecord(overview.filters) ? { filters: overview.filters } : {}),
    ...(overview.tables !== undefined ? { tables: mapTables(overview.tables) } : {}),
    ...(overview.journal !== undefined ? { journal: mapJournal(overview.journal) } : {}),
    ...(typeof overview.journalTotal === 'number' ? { journalTotal: overview.journalTotal } : {}),
    encodings: overview.encodings ?? encodingsFromViews(views),
    columns: mapColumns(overview.columns),
    selections: mapSelections(overview.activeSelections),
    cleared: mapCleared(overview.clearedSelections),
    sources: mapSources(overview.sources),
    resources: mapResources(overview.resources),
    links: mapLinks((overview as { links?: unknown }).links),
    rules: mapRules((overview as { rules?: unknown }).rules),
    effectiveEncodings: mapEncodingMap((overview as { effectiveEncodings?: unknown }).effectiveEncodings),
    encodingPolicy: mapPolicy((overview as { encodingPolicy?: unknown }).encodingPolicy),
    branches: session.branches().map((b) => ({ tip: b.tip, length: b.length, actor: b.actor, active: b.active })),
    // TL-1: the overview's `paths` carries the VISIBLE rows; the archived ones
    // come from the session's own full listing (whats_here only reports their
    // COUNT, deliberately — a hidden path is hidden until asked for).
    paths: withArchived(mapPaths(overview.paths), session.paths({ includeArchived: true })),
    // `bookmarkViews()` IS the wire's view of the bookmarks (src/session/README.md) — Law 1: project it, never re-project it field by field
    bookmarks: session.bookmarkViews(),
    saved: mapSaved(overview.saved),
    cursor: overview.time.cursor,
    head: overview.time.head,
    viewingPast: overview.time.viewingPast,
    ...notJudgedOf(overview.time.notJudged),
    cursorTests: overview.time.cursorTests,
    ledgerBase: mapLedgerBase(overview.fdr),
    gaps: mapGaps(session.gaps()),
    readiness: mapReadiness(overview.analyses),
    charts: mapCharts(session.charts?.()),
    // LY-1: a pre-layout session (no `layouts` on its overview yet — duck-typed
    // sources) parses to the default flow arrangement, hence the `?.`.
    layout: parseLayout(overview.layouts?.['dashboard'], defaultLayout),
    ...(overview.layouts !== undefined ? { layouts: overview.layouts } : {}),
  });
  return { state, asOf: overview.asOf };
}

/** Map a raw `/api/state` payload into `SessionViewState`. */
export function mapPollState(raw: RawPollState, defaultLayout?: LayoutPreset): SessionViewState {
  return pollState(raw, defaultLayout);
}

/** `mapPollState`, reading the notebook through a view's remembered reader when it has one. */
function pollState(raw: RawPollState, defaultLayout?: LayoutPreset, notebook?: NotebookReader): SessionViewState {
  const rawCommits = mapCommits(raw.records);
  const views = mapViews(raw.views);
  return finalize({
    ...(notebook !== undefined ? { notebook } : {}),
    defaultTable: raw.defaultTable ?? 'data',
    rawCommits,
    views,
    ...(raw.dashboard !== undefined ? { dashboard: mapDashboard(raw.dashboard) } : {}),
    ...(raw.notes !== undefined ? { notes: mapNotes(raw.notes) } : {}),
    ...(isRecord(raw.filters) ? { filters: raw.filters } : {}),
    ...(raw.tables !== undefined ? { tables: mapTables(raw.tables) } : {}),
    ...(raw.journal !== undefined ? { journal: mapJournal(raw.journal) } : {}),
    ...(typeof raw.journalTotal === 'number' ? { journalTotal: raw.journalTotal } : {}),
    encodings: raw.encodings ?? encodingsFromViews(views),
    columns: mapColumns(raw.columns),
    selections: mapSelections(raw.activeSelections),
    cleared: mapCleared(raw.clearedSelections),
    sources: mapSources(raw.sources),
    resources: mapResources(raw.resources),
    links: mapLinks(raw.links),
    rules: mapRules(raw.rules),
    effectiveEncodings: mapEncodingMap(raw.effectiveEncodings),
    encodingPolicy: mapPolicy(raw.encodingPolicy),
    branches: (raw.branches ?? []).map((b) => ({ tip: b.tip, length: b.length, actor: b.actor, active: b.active })),
    paths: mapPaths(raw.paths),
    // the CREATION stamp travels: `by` and `madeAt` are what `restoreBookmarks` needs, and a
    // consumer that had to stamp them itself would be inventing a provenance the store already held
    bookmarks: (raw.bookmarks ?? []).map((c) => ({ ...(c.id !== undefined ? { id: c.id } : {}), label: c.label, commitId: c.commitId, ...(c.at !== undefined ? { at: c.at } : {}), ts: c.ts, by: c.by, madeAt: c.madeAt })),
    saved: mapSaved(raw.saved),
    cursor: raw.cursor ?? null,
    head: raw.head ?? null,
    viewingPast: raw.viewingPast ?? false,
    ...notJudgedOf(raw.notJudged),
    cursorTests: raw.cursorTests ?? 0,
    ledgerBase: mapLedgerBase(raw.fdr),
    gaps: mapGaps(raw.gaps),
    readiness: mapReadiness(raw.analyses),
    charts: mapCharts(raw.charts),
    layout: parseLayout(raw.layouts?.['dashboard'], defaultLayout),
    ...(raw.layouts !== undefined ? { layouts: raw.layouts } : {}),
    mode: raw.mode,
  });
}

// ── the store ───────────────────────────────────────────────────────────────────

export interface SessionViewOptions {
  /** The acting principal for UI-initiated commits. Default `'user'`. */
  readonly as?: Actor;
  /** Refresh the snapshot after each action (default true). */
  readonly refreshOnAction?: boolean;
  /** Only for a polling host whose bookmark endpoint returns a dispatch result. */
  readonly bookmarkReplies?: boolean;
  /** The arrangement before any layout commit lands (a host's choice; default `'flow'`). A landed layout always wins. */
  readonly defaultLayout?: LayoutPreset;
}

/** One edge as the matrix hands it to the host (layer 4). */
export interface LinkEdit {
  readonly source: string;
  /** An emission kind, or `encoding` (the target follows the source's bindings). */
  readonly kind: LinkEdgeView['kind'];
  readonly target: string;
  /** null = back to the def's rule. */
  readonly response: LinkEdgeView['response'] | null;
  readonly mapping?: readonly { readonly from: string; readonly to: string }[];
  /** Encoding edges: which channels follow (absent = every channel both views share, written out on the edge). */
  readonly channels?: readonly { readonly from: string; readonly to: string }[];
  /** What the target does when the source clears (selection edges): leave | showAll | excludeAll. */
  readonly onClear?: 'leave' | 'showAll' | 'excludeAll';
  /** How the emission folds down to the target's rows — required when the edge crosses grains. */
  readonly fold?: string;
}

/**
 * What a gesture came back with: landed, or refused with the session's own
 * sentence. The SHARED answer shape — `describe`, the saved-picture doors and
 * `seek` all speak it, because "did it land, and what did it say" is one
 * question and a second type for it would be a second thing to keep in step.
 */
export type DescribeOutcome = { readonly ok: true } | { readonly ok: false; readonly sentence: string };

/**
 * THE ANSWER A DOOR GIVES WHEN NOTHING WAS REFUSED.
 *
 * `ok: true` on a gesture means exactly one thing — *the session refused
 * nothing* — and that is true both when an act landed and when a door had
 * nothing to ask of it (a `clear` on a view holding no clause, a `stepBack` at
 * the start of the log). Those no-ops are each door's own documented contract,
 * not a claim about a commit, and a third arm for them would be a second shape
 * for one question. The FALSE arm is the only one that ever carries a sentence,
 * and the sentence is always the session's own.
 */
const NOTHING_REFUSED: DescribeOutcome = { ok: true };

/**
 * A clear act as the wire's dispatch door reads it: the act's own fields in its order, and the reason given for it as
 * `intent` (the door builds the cause).
 */
function clearBody(act: DispatchAction, reason: { readonly intent?: string }): Record<string, unknown> {
  const { cause: _cause, ...rest } = act;
  return { ...rest, ...reason };
}

/**
 * The reason that goes with an act on a selection: the caller's, or none. Such an act says itself, since its step is
 * labelled, and a path it starts is named, by the field and the value. The doors that write words of their own do it
 * where the value does not say the act: which chart was rebound, which edge, which layout, which analysis.
 */
const reasonOf = (intent: string | undefined): { readonly intent?: string } => (intent === undefined ? {} : { intent });

/**
 * What applying a saved picture did. `ok: true` may STILL carry refusals — an
 * apply is honest per condition, and a picture that half-lands says which half
 * did not and why. A surface that shows only the failure arm hides that.
 */
export type ApplySavedOutcome =
  | {
      readonly ok: true;
      readonly name: string;
      /** How many conditions landed as ordinary commits. */
      readonly applied: number;
      /** How many live filters a `replace` cleared to make room. */
      readonly cleared: number;
      /** Every condition that could not land, with the session's sentence. */
      readonly refused: readonly { readonly viewId: string; readonly rejected: string }[];
    }
  | { readonly ok: false; readonly sentence: string };

/**
 * A DOOR HANDS BACK WHAT THE SESSION SAID.
 *
 * Every door that LANDS AN ACT answers with {@link DescribeOutcome} — the one
 * shape for "did it land, and what did it say" — so a host reads a refusal the
 * same way at every one of them and never re-reads the fold to find out
 * (`../adapter/README.md`, law 3: a door that discards its own answer is a door
 * that has not been finished). `applySaved` is the single exception and the
 * type says why: an apply is honest PER CONDITION, so its true arm carries the
 * half that did not land.
 *
 * The doors that still answer `void` are the ones the session gives no answer
 * for, and each says so beside itself: `refresh` is a read, and `bookmark` and
 * the path / trail actions are fire-and-reconcile over their own endpoints,
 * which answer nothing at all on a polled source (a refusal arrives as a typed
 * gap in the next snapshot). Widening those is a WIRE change, not a return
 * type, and inventing an answer for them would be a claim the session never
 * made.
 */
export interface SessionView {
  getState(): SessionViewState;
  subscribe(listener: () => void): () => void;
  /** Re-read the source. A READ, not an act — there is no gesture here for the session to refuse. */
  refresh(): Promise<void>;
  /**
   * Turn a chart's R3 emission into a filter/select commit (charts never build clauses). `intent` is the reason the
   * person gave, recorded as `cause.intent`; with none, none is recorded. The same holds for `clear`, `clearAll` and
   * `setPolarity`.
   *
   * A LAYOUT NOTE CANNOT REACH THIS DOOR, and now it cannot be written either:
   * `DataViewId` resolves a `layout:${scope}` identity to `never`, so
   * `view.emit('layout:dashboard', …)` is a COMPILE error and not only a typed
   * gap at run time. The type is `src/branches/fold.ts`'s, beside the `keyOf`
   * law that makes inertness true, so the two cannot drift. A viewId known only
   * as `string` still passes — see the type's own note.
   */
  emit<Id extends string>(viewId: Id & DataViewId<Id>, emission: ChartEmission, intent?: string): Promise<DescribeOutcome>;
  /**
   * SET-1: clear one view's live selection KIND-FAITHFULLY — a cleared point /
   * interval / cell / match commit of that view, a real act with a cause,
   * never a silent reset. No-op when the view holds no live clause.
   */
  clear<Id extends string>(viewId: Id & DataViewId<Id>, intent?: string): Promise<DescribeOutcome>;
  /**
   * Clear every selection the screen shows as ONE act and one commit that
   * names each selection it cleared — or nothing, when the session refuses it
   * (the refusal's sentence is the answer). One step back undoes it whole.
   * No-op when nothing is shown.
   */
  clearAll(intent?: string): Promise<DescribeOutcome>;
  /**
   * Layer 4: edit ONE edge of the link graph as a commit — what `target` does
   * with `source`'s `kind` emission; `response: null` un-declares the edit so
   * the def's rule shows through. The matrix editor's one door.
   */
  link(edge: LinkEdit, intent?: string): Promise<DescribeOutcome>;
  /**
   * SET-1: flip a view's live point/match between KEEP and EXCLUDE (a point
   * becomes a one-value set). An interval or a cell has no polarity — no-op.
   */
  setPolarity(viewId: string, exclude: boolean, intent?: string): Promise<DescribeOutcome>;
  /** UI-0: rebind a view's visual channel to a field. */
  reencode(viewId: string, channel: string, field: string, intent?: string): Promise<DescribeOutcome>;
  /** Encoding plane: rebind SEVERAL channels in one act — a swap is `{ x: <the y field>, y: <the x field> }` and lands as ONE commit. */
  reencodeSet(viewId: string, bindings: Readonly<Record<string, string>>, intent?: string): Promise<DescribeOutcome>;
  /** The prose plane: set one of a view's words as a record (the person as author unless the record says otherwise); null = back to the def's own words. */
  /** Land a prose record (null = back to the declaration). The answer says whether it landed — a refusal carries the session's sentence, so the words are never lost to a silent no. */
  describe(viewId: string, slot: ProseStatusView['slot'], record: Readonly<Record<string, unknown>> | null, intent?: string): Promise<DescribeOutcome>;
  /** The prose plane: PROPOSE words for a slot — they land in its proposal lane for a person to accept, never as the live words. */
  propose(viewId: string, slot: ProseStatusView['slot'], record: Readonly<Record<string, unknown>>, intent?: string): Promise<DescribeOutcome>;
  /** Accept the open proposal (by its commit id): its words land on the slot, marked as accepted from it. */
  acceptProposal(viewId: string, slot: ProseStatusView['slot'], proposal: string, intent?: string): Promise<DescribeOutcome>;
  /** Decline the open proposal with a reason that stays on the record. */
  declineProposal(viewId: string, slot: ProseStatusView['slot'], proposal: string, reason: string, intent?: string): Promise<DescribeOutcome>;
  /**
   * RP-1: record a pan/zoom view state through the `navigate` dispatch verb.
   * Deliberately NON-filtering — a viewport is not a data claim. With a view
   * state it is the whole window the view is asked to show next, landed as the view's
   * window (`views[].window`; a position channel it does not name shows its
   * whole range, and the session says in words why it refuses one); without
   * one it lands nothing. A navigate against an undeclared view files a typed
   * `needs-view` gap at the session tier.
   */
  navigate(viewId: string, viewState?: NavigateViewState): Promise<DescribeOutcome>;
  /**
   * Ask a view to show its rows in this order, first key first (`[]` = the table's own order again) — one
   * recorded act through `navigate` with `sort`, served back on `views[].sort`. It filters nothing; undo, a
   * step back and a replay restore the order before it. The words default to the session's words for the order.
   */
  setSort(viewId: string, sort: SortAsk, intent?: string): Promise<DescribeOutcome>;
  /**
   * LY-1: set the cockpit arrangement — preset (Flow / Grid / Focus), cell
   * order, or the focused chart. Wraps the SAME `navigate` dispatch verb under
   * the `layout:dashboard` identity (recorded, deliberately non-filtering; the
   * session fold carries it, so time-travel and path switches restore it).
   * Each provided prop lands ONE commit with a plain-words intent
   * ("layout = focus on scatter"). Works over both sources.
   *
   * Every provided prop is still landed whatever any of them answers; the
   * answer is the FIRST refusal, as `clearAll`'s is.
   */
  setLayout(change: LayoutChange): Promise<DescribeOutcome>;
  /**
   * LY-1, THE GENERIC DOOR: one layout note — a (scope, prop, value) triple
   * with the HOST'S OWN WORDS — under `layout:${scope}`.
   *
   * `setLayout` serves the cockpit's three props and `setSheetArrangement` a
   * sheet's four; a third-party scope had neither, which is why a worked
   * consumer rode the cockpit's `order` for a desk of its own. This is the door
   * that scope needed, and the other two are wrappers over it rather than
   * rivals to it.
   *
   * Three things it gets right that `setLayout` does not:
   *
   * - **The host owns the words.** `LayoutNote.words` is what the commit rail
   *   shows. Nothing composes a machine sentence for a vocabulary it does not
   *   know.
   * - **It hands back its refusal.** `Promise<DescribeOutcome>`, so a host
   *   learns that its arrangement did not land WITHOUT re-reading the fold.
   *   The sentence is the session's own (a bare scope, a blank prop, a value it
   *   will not carry) — this door re-words none of them, and judges only the
   *   one thing the session cannot see: that the act has words at all.
   * - **The note is INERT by construction**, exactly as the other two are: a
   *   `layout:` commit never enters `activeFilters` and never reaches
   *   `foldDiff` (`src/branches/fold.ts` · `LAYOUT_VIEW_PREFIX`), so no row's
   *   standing can change because a reader rearranged a desk.
   *
   * For a viewer-confirmed proposal supply { at: stateShown, as: 'user' }.
   * This requires a refreshed native user view with action refresh enabled.
   * The session checks the original position again at the actual write.
   *
   * A host with a LIST value should spend `cellOrderToLayoutValue` /
   * `cellOrderFromLayoutValue` rather than joining its own — one grammar per prop
   * is the whole reason this door exists in this shape.
   */
  setLayoutNote(note: LayoutNote, confirmation?: { readonly at: SessionViewState; readonly as: 'user' }): Promise<DescribeOutcome>;
  /**
   * LY-1, in a SHEET's own scope: land the order a grid is in, under
   * `layout:sheet:<viewId>`.
   *
   * A sort is an ACT, not a read — it replaces the order every later window is
   * answered in — so it belongs on the trace, and the verb it lands through is
   * one of the ten this library already has. The commit is inert exactly as the
   * cockpit's arrangement is: recorded, folded, restored at a cursor, and never
   * a data claim. `undefined` clears the sort, which is itself an act and says
   * so in its own words.
   *
   * Read it back with `sheetSortOf(state.layouts, viewId)` and hand it to
   * `<Sheet sort=…>`; nothing here is judged, and a value the session refuses
   * (too long, say) files its own typed gap in the session's words.
   */
  setSheetSort(viewId: string, sort: readonly SortSpec[] | undefined): Promise<DescribeOutcome>;
  /**
   * LY-1, THE WHOLE SHEET ARRANGEMENT: one act, one prop — `sort`, `hidden`,
   * `order` or `frozen` — under `layout:sheet:<viewId>`.
   *
   * The generalisation of `setSheetSort`, and the same road: each prop is one
   * (scope, prop) pair, last-wins, inert, restored at a cursor, and no verb was
   * added for any of them. `undefined` CLEARS a prop, which is itself an act and
   * says so in its own words.
   *
   * The words are not the caller's: `arrangementWords` writes them from the value
   * this view already holds at the cursor and the one being landed, so a rail
   * sentence can never disagree with the value beside it on the same commit.
   *
   * Read them back with `sheetSortOf` / `sheetHiddenOf` / `sheetOrderOf` /
   * `sheetFrozenOf` over `state.layouts` and hand them to `<Sheet>`; nothing here
   * is judged, and a value the session refuses files its own typed gap.
   */
  setSheetArrangement<P extends SheetArrangementProp>(viewId: string, prop: P, value: SheetArrangementValues[P]): Promise<DescribeOutcome>;
  analyze(analysisId: string, intent?: string): Promise<DescribeOutcome>;
  /**
   * ADD A DERIVED COLUMN: a formula over the columns this table already has,
   * landed as an ACT — never an edit of the rows.
   *
   * It rides the `analyze` verb with its own declaration attached (the library's
   * `declareAnalysis(id, def)` door): the record is a builtin `formula`, which
   * is DATA, so it crosses the wire to a polled session exactly as it reaches an
   * in-process one, and the same library judges it either way. Nothing is judged
   * here — the grammar, the columns and the name are the session's to answer,
   * and its own sentence comes back on the refused arm.
   *
   * The analysis is registered under the COLUMN'S NAME, which is the name a
   * person will look for in `why` and in the log. Adding the same name again
   * supersedes the rule, exactly as re-running an analysis does; the columns
   * earlier acts landed keep their own numbers, because a derived column
   * belongs to the act that made it.
   */
  addColumn(name: string, expression: string, opts?: { readonly table?: string }): Promise<DescribeOutcome>;
  /**
   * ADD AN AGGREGATE: a derived TABLE of one row per group, cut from the rows
   * of `table` visible at the cursor — the column door's twin, one level out.
   *
   * It rides the same `analyze` verb with a builtin `aggregate` declaration
   * attached, so it crosses a wire to a polled session exactly as it reaches an
   * in-process one and the same library judges it either way. The one thing
   * owned here is the MEASURE TREE: a picked measure is a one-argument reducer
   * over one column (`sum` of `cases`), and this is where that shape is written
   * down, so a screen never has to know the grammar. Everything else — the
   * name, the group columns, whether a reducer may read that column — is the
   * session's to answer, in its own words.
   *
   * The analysis is registered under the TABLE'S NAME, the name a person will
   * look for in `why` and in the log; cutting it again supersedes the record,
   * as re-running any analysis does.
   */
  addAggregate(name: string, pick: AggregatePick, opts?: { readonly table?: string }): Promise<DescribeOutcome>;
  /**
   * Move the read-only cursor to a commit, and say what the SESSION said: it
   * landed, or it was refused — judged before anything moved — with the
   * session's own sentence, never one written here. The answer is the shared
   * gesture shape ({@link DescribeOutcome}); the cursor itself is not on it,
   * because the next snapshot already serves it and a second copy is a second
   * thing to keep in step (README, law 1).
   */
  seek(commitId: string): Promise<DescribeOutcome>;
  /** One step back over `seek`, and it hands back what `seek` said. No earlier step to stand on = nothing asked, nothing refused. */
  stepBack(): Promise<DescribeOutcome>;
  /** One step forward over `seek`, and it hands back what `seek` said. No later step = nothing asked, nothing refused. */
  stepForward(): Promise<DescribeOutcome>;
  /**
   * Name this moment. Answers NOTHING, deliberately: this is the one act with
   * its own endpoint on a polled source (`endpoints.bookmark`), and that
   * endpoint's contract is fire-and-reconcile — no body comes back to read, so
   * there is no session sentence to hand on. Giving it one would mean changing
   * the wire, which is a different packet.
   */
  bookmark(label: string): Promise<void>;
  /** For a native session or an opted-in polling endpoint. */
  tryBookmark?(label: string): Promise<DescribeOutcome>;
  // ── saved selections: saved LOGIC in the library's store (never a commit somebody named) ──
  /**
   * Name a picture: the whole live selection (the default), one view's, or
   * explicit conditions. Lands NO commit — naming is not an act on the data.
   * It then rides `state.saved` with its own id, and applies with `applySaved`.
   */
  saveSelection(name: string, what?: SaveSelectionSource): Promise<DescribeOutcome>;
  /** Rename a picture BY ITS ID. Free, even while notes link it: they link the id, so only the words an anchor shows may go stale. */
  renameSaved(savedId: string, to: string): Promise<DescribeOutcome>;
  /**
   * Apply a picture BY ITS ID — the identity a note's words carry and the row's
   * key, so a rename never breaks either. `replace` (the default) clears the
   * other live filters first so the picture comes back; `layer` adds to what is
   * selected now. Judged first: an apply that could land nothing clears
   * nothing, and says why.
   */
  applySaved(savedId: string, opts?: { readonly mode?: 'replace' | 'layer' }): Promise<ApplySavedOutcome>;
  /** Back to the tip over `seek`, and it hands back what `seek` said. Already at the tip = nothing asked, nothing refused. */
  returnToNow(): Promise<DescribeOutcome>;
  // ── named paths (BR-2 over BR-1) — state rides `state.paths` ──
  // These SIX and the three trail actions below answer `void` on purpose. None
  // of them rides the `dispatch` helper: in-process they call the session's own
  // BR-1/TL-1 methods, and on a polled source they POST to `endpoints.paths` /
  // `endpoints.bringOver` / `endpoints.undo`, whose contract is
  // fire-and-reconcile — nothing is read back off the wire, so a refusal is
  // served as a typed gap in the next snapshot instead. Handing back an outcome
  // here would have to invent one for the polled half, which is a claim the
  // session never made; the honest fix is the endpoint, in its own packet.
  /** Switch to a named path: jump to its tip and make it the active line of work. */
  switchPath(name: string): Promise<void>;
  /** Rename a path (a rejected rename files a typed gap; the next refresh shows it). */
  renamePath(from: string, to: string): Promise<void>;
  /** Start a NEW named path at a commit (auto-named from that step when `name` is omitted). */
  newPathAt(commitId: string, name?: string): Promise<void>;
  /** Compare two positions (path names or commit ids) — a plain-language diff, read-only. */
  compare(aRef: string, bRef: string): Promise<CompareView>;
  /** Bring one step from another path over to where you are (lands a `replayedFrom` commit). */
  bringOver(commitId: string): Promise<void>;
  /** Undo one step: restore the value from just before it (lands a `revertOf` commit). */
  undo(commitId: string): Promise<void>;
  // ── the trail lifecycle (TL-1) — hidden, not erased ──
  /** Hide a dead-end path. Its steps stay in the log and the statistics still count them. */
  archivePath(name: string): Promise<void>;
  /** Un-hide an archived path, exactly as it was. */
  restorePath(name: string): Promise<void>;
  /**
   * Drop everything after a step on your own path. The abandoned part is KEPT as
   * an archived path (findable, restorable); `commitId` omitted means "from the
   * cursor". A refusal lands as a typed gap in the next snapshot.
   */
  discardFromHere(commitId?: string): Promise<void>;
  /** Replay another path's steps onto yours, one ordinary commit each. Answers with a summary to show. */
  adoptPath(name: string): Promise<AdoptSummaryView>;
  dispose(): void;
}

export function createSessionView(source: SessionViewSource, options: SessionViewOptions = {}): SessionView {
  const as: Actor = options.as ?? 'user';
  const refreshOnAction = options.refreshOnAction ?? true;
  const endpoints: PollEndpoints = source.kind === 'poll' ? { ...DEFAULT_ENDPOINTS, ...source.endpoints } : DEFAULT_ENDPOINTS;
  const doFetch: typeof fetch = source.kind === 'poll' && source.fetchImpl ? source.fetchImpl : (globalThis.fetch as typeof fetch);

  let state = emptyState();
  const position = nativePosition();
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | undefined;

  const notify = (): void => {
    for (const l of listeners) l();
  };
  const setState = (next: SessionViewState): void => {
    state = next;
    notify();
  };

  /** Who asked, and the words that go with the act. None leaves `intent` out: an empty reason is not one. */
  const cause = (intent?: string): { requestedBy: Actor; computedBy: Actor; intent?: string } =>
    ({ requestedBy: as, computedBy: as, ...(intent !== undefined && { intent }) });

  async function postJson(url: string, body: unknown): Promise<void> {
    try {
      await doFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    } catch {
      /* swallow — a stale/failed action just no-ops; the next refresh reconciles */
    }
  }

  /**
   * POST and READ THE ANSWER BACK — for the one lifecycle action whose result the
   * UI shows (`adoptPath`). An unreachable or refusing endpoint answers with an
   * honest `error`, never a fabricated success.
   */
  async function postForJson(url: string, body: unknown): Promise<RawAdoptResult> {
    try {
      const res = await doFetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) return { ok: false, error: `the paths endpoint answered ${res.status}` };
      return (await res.json()) as RawAdoptResult;
    } catch {
      return { ok: false, error: 'could not reach the paths endpoint' };
    }
  }

  // Two guards on the poll: a SEQUENCE number so a slow response can never
  // overwrite a newer one, and an unchanged-skip so an idle 1 Hz poll does not
  // re-render every subscriber every second (the whole log rides each poll).
  let pollSeq = 0;
  let lastPollText = '';
  // the notebook is folded once per log change, not once per state build (`./notebook.ts` · `rememberedNotebook`)
  const notebook = rememberedNotebook();
  async function refresh(): Promise<void> {
    if (source.kind === 'session') {
      return position.refresh(() => mapSession(source.session, options.defaultLayout, notebook), setState);
    }
    const mine = ++pollSeq;
    try {
      const res = await doFetch(endpoints.state);
      if (!res.ok) return;
      const raw = (await res.json()) as RawPollState;
      if (mine !== pollSeq) return; // a newer poll already landed — this one is stale
      const text = JSON.stringify(raw);
      if (text === lastPollText) return; // nothing changed — no re-render
      lastPollText = text;
      setState(pollState(raw, options.defaultLayout, notebook));
    } catch {
      /* swallow — keep the last good snapshot */
    }
  }

  async function afterAction(): Promise<void> {
    if (refreshOnAction) await refresh();
  }

  /**
   * POST a gesture and read whether it landed — a refusal's sentence comes back, an unreachable
   * door answers honestly.
   *
   * The library refuses in TWO shapes across its own doors: a dispatch answers with a `rejection`
   * and a navigation with a typed `gap` ({@link SeekResult}). Both are read here, in one place, so
   * a consumer never has to know which door it went through — two readers would be two chances to
   * drop one of them.
   */
  async function postForOutcome(url: string, body: unknown): Promise<DescribeOutcome> {
    try {
      const res = await doFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const raw = (await res.json()) as { ok?: boolean; error?: string; rejection?: { detail?: string }; gap?: { detail?: string } };
      if (raw.ok === true) return { ok: true };
      return { ok: false, sentence: raw.rejection?.detail ?? raw.gap?.detail ?? raw.error ?? `the session answered ${res.status}` };
    } catch {
      return { ok: false, sentence: 'could not reach the session' };
    }
  }

  /**
   * POST to the saved-picture door and read the SESSION'S OWN answer back
   * (`SaveSelectionResult` / `ApplySavedResult`, verbatim). A door that cannot
   * be reached answers with a refusal in the same shape — never a fabricated
   * success, and never a fabricated sentence.
   */
  async function postSaved(body: unknown): Promise<Record<string, unknown>> {
    try {
      const res = await doFetch(endpoints.saved, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) return { ok: false, rejected: `the saved-selection door answered ${res.status}` };
      return (await res.json()) as Record<string, unknown>;
    } catch {
      return { ok: false, rejected: 'could not reach the saved-selection door' };
    }
  }

  async function dispatch(action: DispatchAction, body: Record<string, unknown>): Promise<DescribeOutcome> {
    let outcome: DescribeOutcome;
    if (source.kind === 'session') {
      const r = await Promise.resolve(source.session.dispatch(action, { as }));
      outcome = r.ok ? { ok: true } : { ok: false, sentence: r.rejection.detail };
    } else {
      outcome = await postForOutcome(endpoints.dispatch, body);
    }
    await afterAction();
    return outcome;
  }

  /**
   * Land a clear the session's one rule makes (`vizfootprint/session`): one selection is the kind-faithful clear
   * of it (`clearAllActions`); several are ONE act naming each view the screen shows (`clearAllAction`), one commit,
   * or nothing when it is refused. Nothing shown is the documented no-op: nothing was asked of the session, so
   * nothing was refused — see NOTHING_REFUSED.
   */
  /** The clear of what the screen shows: one selection is the ordinary clear of it; several are ONE act naming each. */
  async function landClear(selections: readonly SelectionView[], intent?: string): Promise<DescribeOutcome> {
    if (selections.length === 0) return NOTHING_REFUSED;
    const act = selections.length === 1 ? clearAllActions(selections, cause(intent))[0]! : clearAllAction(cause(intent), selections.map((s) => s.viewId));
    return dispatch(act, clearBody(act, reasonOf(intent)));
  }

  const view: SessionView = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    refresh,

    async emit(viewId, emission, intent) {
      const reason = reasonOf(intent);
      if (emission.encoding.kind === 'cell') {
        // D30: the compound cell rides the SELECT verb's cell form — one
        // gesture, ONE commit (fields + values; values null clears the cell).
        const fields = emission.encoding.fields;
        const values = emission.rawValue as CellValues;
        return dispatch(
          { verb: 'select', viewId, fields, values, cause: cause(intent) },
          { verb: 'select', viewId, fields, values, ...reason },
        );
      }
      if (emission.encoding.kind === 'neighbourhood') {
        // protocol 1.3: the walk rides the SELECT verb's SEED form. The chart
        // asks — one node id, on one endpoint column — and the SESSION answers:
        // it walks the edge rows once at the cursor and lands ONE commit
        // carrying the question beside the ids it found. A chart never walks,
        // exactly as it never bins.
        const seed = emission.rawValue;
        const field = emission.encoding.field;
        // protocol 1.4: WHICH walk rides through UNREAD — the chart named the question, and the
        // session owns every judgement about it (which walks exist, how far an ego walk may go,
        // which slot belongs to which). An absent `walk` is the one-hop ego walk, so a 1.3
        // renderer's emission lands the byte-identical act it always did.
        const walk = emission.encoding.walk === undefined ? {} : { walk: emission.encoding.walk };
        return dispatch(
          { verb: 'select', viewId, field, seed, ...walk, cause: cause(intent) },
          { verb: 'select', viewId, field, seed, ...walk, ...reason },
        );
      }
      if (emission.encoding.kind === 'match') {
        // SET-1: the match rides the SELECT verb's values form — one gesture, ONE commit; null clears
        const body = emission.rawValue as { readonly values: readonly unknown[]; readonly exclude?: boolean } | null;
        const field = emission.encoding.field;
        const values = body === null ? null : body.values;
        const polarity = body?.exclude === true ? { exclude: true } : {};
        return dispatch(
          { verb: 'select', viewId, field, values, ...polarity, cause: cause(intent) },
          { verb: 'select', viewId, field, values, ...polarity, ...reason },
        );
      }
      if (emission.encoding.kind === 'interval') {
        // the discriminant sits on `encoding.kind` (nested), so `rawValue` does
        // not auto-narrow — assert the interval payload the guard guarantees
        const range = emission.rawValue as readonly [number, number] | null;
        return dispatch(
          { verb: 'filter', viewId, field: emission.encoding.field, range, cause: cause(intent) },
          { verb: 'filter', viewId, field: emission.encoding.field, range, ...reason },
        );
      } else {
        const value = emission.rawValue;
        return dispatch(
          { verb: 'select', viewId, field: emission.encoding.field, value, cause: cause(intent) },
          { verb: 'select', viewId, field: emission.encoding.field, value, ...reason },
        );
      }
    },

    clear(viewId, intent) {
      return landClear(state.selections.filter((s) => s.viewId === viewId).slice(0, 1), intent);
    },

    async clearAll(intent) {
      // ONE act, one commit: the session clears every selection the screen shows at once, or nothing ("cleared 3
      // selections: …"); one selection is the ordinary clear of it, stored as a single clear is.
      return landClear(state.selections, intent);
    },

    async link(edge, intent) {
      const label = intent ?? `${edge.source} ${edge.kind} → ${edge.target}: ${edge.response ?? 'back to the rule'}`;
      const body = {
        verb: 'link' as const,
        source: edge.source,
        kind: edge.kind,
        target: edge.target,
        response: edge.response,
        ...(edge.mapping !== undefined ? { mapping: edge.mapping } : {}),
        ...(edge.channels !== undefined ? { channels: edge.channels } : {}),
        ...(edge.onClear !== undefined ? { onClear: edge.onClear } : {}),
        ...(edge.fold !== undefined ? { fold: edge.fold } : {}),
      };
      return dispatch({ ...body, cause: cause(label) }, { ...body, intent: label });
    },

    async setPolarity(viewId, exclude, intent) {
      const own = state.selections.find((s) => s.viewId === viewId);
      // no live point or match on that view → nothing to flip (an interval, a cell, an unknown view, or a
      // cleared clause — which is `null` whatever the kind: one spelling, src/session/README.md beside law 6)
      // the documented no-op: nothing was asked of the session, so nothing was refused
      if (own === undefined || own.value === null || (own.kind !== 'point' && own.kind !== 'match')) return NOTHING_REFUSED;
      const values: readonly unknown[] = own.kind === 'point' ? [own.value] : (own.value as { readonly values: readonly unknown[] }).values;
      const polarity = exclude ? { exclude: true } : {};
      return dispatch(
        { verb: 'select', viewId, field: own.field, values, ...polarity, cause: cause(intent) },
        { verb: 'select', viewId, field: own.field, values, ...polarity, ...reasonOf(intent) },
      );
    },

    async reencode(viewId, channel, field, intentWord) {
      // UI-0 (fe6e5b5): reencode is the 8th dispatch verb — it rides the SAME
      // dispatch path as every other act (there is no session.reencode method).
      const intent = intentWord ?? `reencode ${viewId}.${channel} → ${field}`;
      return dispatch(
        { verb: 'reencode', viewId, channel, field, cause: cause(intent) },
        { verb: 'reencode', viewId, channel, field, intent },
      );
    },

    async describe(viewId, slot, record, intentWord) {
      const intent = intentWord ?? (record === null ? `${viewId}.${slot}: back to the declaration` : `describe ${viewId}.${slot}`);
      const body = { verb: 'describe' as const, viewId, slot, record };
      return dispatch({ ...body, record: record as never, cause: cause(intent) }, { ...body, intent });
    },

    async propose(viewId, slot, record, intentWord) {
      const intent = intentWord ?? `propose ${viewId}.${slot}`;
      const body = { verb: 'describe' as const, viewId, slot, record, proposal: true };
      return dispatch({ ...body, record: record as never, cause: cause(intent) }, { ...body, intent });
    },

    async acceptProposal(viewId, slot, proposal, intentWord) {
      const intent = intentWord ?? `accept the proposal for ${viewId}.${slot}`;
      const body = { verb: 'describe' as const, viewId, slot, record: null, accept: proposal };
      return dispatch({ ...body, cause: cause(intent) }, { ...body, intent });
    },

    async declineProposal(viewId, slot, proposal, reason, intentWord) {
      const intent = intentWord ?? `decline the proposal for ${viewId}.${slot}`;
      const body = { verb: 'describe' as const, viewId, slot, record: null, decline: { proposal, reason } };
      return dispatch({ ...body, cause: cause(intent) }, { ...body, intent });
    },

    async reencodeSet(viewId, bindings, intentWord) {
      // encoding plane: several channels in ONE act — judged as a whole, one commit (a swap never lands twice)
      const intent = intentWord ?? `reencode ${viewId} ${Object.entries(bindings).map(([c, f]) => `${c} → ${f}`).join(', ')}`;
      return dispatch(
        { verb: 'reencode', viewId, bindings, cause: cause(intent) },
        { verb: 'reencode', viewId, bindings, intent },
      );
    },

    async navigate(viewId, viewState) {
      // RP-1: the view state is also said in the intent, human-readable and never parsed back. With a
      // state the record is the view's WINDOW (one layout note, `./viewWindow.ts`); without one nothing
      // lands. Either way navigate never filters.
      const described = viewState
        ? ' ' +
          Object.entries(viewState)
            .map(([channel, [lo, hi]]) => `${channel}:[${String(lo)}, ${String(hi)}]`)
            .join(' ')
        : '';
      const intent = `navigate ${viewId}${described}`;
      if (viewState === undefined) return dispatch({ verb: 'navigate', viewId, cause: cause(intent) }, { verb: 'navigate', viewId, intent });
      // a view state is the whole window the view is asked to show next: recorded as the view's window, filtering nothing (`./viewWindow.ts`)
      const window = windowAskOf(viewState);
      return dispatch({ verb: 'navigate', viewId, window, cause: cause(intent) }, { verb: 'navigate', viewId, window, intent });
    },

    async setSort(viewId, sort, intent) {
      // the whole order rides as asked: the session's sort door reads it once and judges it (`vizfootprint/session` · sortAsk)
      const label = state.views.find((v) => v.viewId === viewId)?.label;
      const words = intent ?? sortIntentOf({ viewId, ...(label !== undefined ? { label } : {}) }, sort);
      return dispatch({ verb: 'navigate', viewId, sort, cause: cause(words) }, { verb: 'navigate', viewId, sort, intent: words });
    },

    async setLayoutNote(note, confirmation) {
      // THE ONE THING THIS DOOR JUDGES, and it is the one the session cannot:
      // the words ride the CAUSE, which the session takes as given, so a blank
      // sentence would land an act whose only account is a value. Refused
      // before anything is dispatched — nothing lands.
      const { words, scope, prop, value } = note;
      if (words.trim().length === 0) {
        return { ok: false, sentence: 'a layout note needs the words that say what it did — a rail is the only account a reader has of an act, and this door will not write them for you' };
      }
      const asOf = confirmation && confirmation.as === as && as === 'user' &&
        refreshOnAction && source.kind === 'session' && position.stamp(source.session, confirmation.at);
      if (confirmation && !asOf) {
        return { ok: false, sentence: 'Refresh the native viewer session before confirming a layout change.' };
      }
      // Everything else is the SESSION's to answer (a bare scope, a blank prop,
      // a value it will not carry) and its own sentence comes back on the
      // refused arm — never re-worded here, and never a second judge.
      return dispatch(
        { verb: 'navigate', viewId: layoutViewId(scope), field: prop, value,
          cause: cause(words), ...(asOf && { asOf }) },
        { verb: 'navigate', viewId: layoutViewId(scope), field: prop, value, intent: words },
      );
    },

    async setLayout(change) {
      // One commit per provided prop (usually exactly one gesture = one prop),
      // each with the plain words the commit log will show — and each through
      // the generic door above, so there is ONE place a layout note is landed.
      const notes: { prop: string; value: string; words: string }[] = [];
      if (change.preset !== undefined) notes.push({ prop: 'preset', value: change.preset, words: `layout = ${change.preset}` });
      if (change.focusId !== undefined) notes.push({ prop: 'focus', value: change.focusId, words: `layout = focus on ${change.focusId}` });
      // the cell order rides the cockpit's ONE codec (`../layout/arrangement.ts`):
      // byte-identical to the joined string for every id that holds no separator,
      // JSON for the ones that do — which used to come back as two cells
      if (change.order !== undefined) notes.push({ prop: COCKPIT_ORDER_PROP, value: cellOrderToLayoutValue(change.order), words: `layout order: ${change.order.join(', ')}` });
      // every prop is still landed whatever any one of them answers; the answer
      // is the FIRST refusal, exactly as clearAll's is.
      let answer: DescribeOutcome = NOTHING_REFUSED;
      for (const n of notes) {
        const one = await view.setLayoutNote({ scope: COCKPIT_LAYOUT_SCOPE, ...n });
        if (!one.ok && answer.ok) answer = one;
      }
      return answer;
    },

    async setSheetArrangement(viewId, prop, next) {
      // ONE commit per prop, whatever the arrangement: the value round-trips
      // exactly and the plain words a reader sees ride the cause, exactly as
      // setLayout's do.
      const layoutViewId = sheetLayoutViewId(viewId);
      const value = arrangementToLayoutValue(prop, next);
      // BEFORE comes off the fold this view already holds at the cursor, never
      // from the caller: "hid cases" and "showed cases" are the same act with the
      // sign reversed, and only the trace can say which one this is.
      const intent = arrangementWords(viewId, prop, sheetArrangementOf(state.layouts, viewId, prop), next);
      return dispatch(
        { verb: 'navigate', viewId: layoutViewId, field: prop, value, cause: cause(intent) },
        { verb: 'navigate', viewId: layoutViewId, field: prop, value, intent },
      );
    },

    // the sort's own door, kept because it was public before the other three
    // existed — a wrapper, so there is exactly one act and one sentence writer
    async setSheetSort(viewId, sort) {
      return view.setSheetArrangement(viewId, SHEET_SORT_PROP, sort);
    },

    async analyze(analysisId, intent) {
      return dispatch({ verb: 'analyze', analysisId, cause: cause(intent ?? `analyze ${analysisId}`) }, { verb: 'analyze', analysisId, intent: intent ?? `analyze ${analysisId}` });
    },

    async addColumn(name, expression, opts) {
      const column = name.trim();
      const formula = expression.trim();
      const intent = `add column ${column} = ${formula}`;
      const table = opts?.table;
      const def = { builtin: 'formula' as const, expression: formula, name: column, ...(table !== undefined ? { table } : {}) };
      const body = { verb: 'analyze' as const, analysisId: column, def, ...(table !== undefined ? { table } : {}) };
      return dispatch({ ...body, cause: cause(intent) }, { ...body, intent });
    },

    async addAggregate(name, pick, opts) {
      const cut = name.trim();
      const table = opts?.table;
      const picked: AggregatePick = { groupBy: pick.groupBy.map((column) => column.trim()), measures: pick.measures.map((m) => ({ as: m.as.trim(), op: m.op, of: m.of.trim() })) };
      // The measures as the GRAMMAR states them: `{ as, expr }`, each expr a
      // reducer over one column. THE one place that shape is written down — the
      // picker offers `REDUCER_OPS` and hands back what was picked, so no screen
      // has to know what a tree looks like.
      // WHY the cast: a picked op is TEXT, and whether the grammar has it is the
      // session's to answer — this says which door judges, never that it passed.
      const measures = picked.measures.map((m) => ({ as: m.as, expr: { op: m.op as OpName, args: [{ col: m.of }] } }));
      const intent = aggregateIntent(cut, picked);
      const def = { builtin: 'aggregate' as const, name: cut, ops: OPS_VERSION, groupBy: picked.groupBy, measures, ...(table !== undefined ? { table } : {}) };
      const body = { verb: 'analyze' as const, analysisId: cut, def, ...(table !== undefined ? { table } : {}) };
      return dispatch({ ...body, cause: cause(intent) }, { ...body, intent });
    },

    async seek(commitId) {
      // The session JUDGES a seek and moves nothing when it refuses (session README, law 1). That
      // answer used to be dropped on the floor here, so every consumer that wanted to know whether
      // a position was reachable re-derived it from `state.commits` — a second implementation of a
      // rule the library already owns (README, law 3). It is carried now, over both sources.
      const outcome: DescribeOutcome =
        source.kind === 'session'
          ? ((answer) => (answer.ok ? { ok: true } : { ok: false, sentence: answer.gap.detail }))(source.session.seek(commitId, as))
          : await postForOutcome(endpoints.seek, { commitId });
      await afterAction();
      return outcome;
    },

    // BOTH hand back what `seek` said. The step used to drop it, which left a
    // consumer that wanted to know whether the cursor had moved asking
    // `state.commits` the reachability question the session had already
    // answered — the same shape `seek` itself was widened for.
    async stepBack() {
      const target = stepBackTarget(state.commits, state.cursor);
      return target ? view.seek(target) : NOTHING_REFUSED;
    },
    async stepForward() {
      const target = stepForwardTarget(state.commits, state.cursor, state.head);
      return target ? view.seek(target) : NOTHING_REFUSED;
    },

    async saveSelection(name, what = { live: 'all' }) {
      const trimmed = name.trim();
      if (trimmed.length === 0) return { ok: false, sentence: 'a saved selection needs a name' };
      const r: SavedAnswer = source.kind === 'session' ? source.session.saveSelection(trimmed, what, as) : ((await postSaved({ action: 'save', name: trimmed, source: what })) as SavedAnswer);
      await afterAction();
      return r.ok === true ? { ok: true } : { ok: false, sentence: refusalOf(r, 'save') };
    },

    async renameSaved(savedId, to) {
      const picture = state.saved.find((c) => c.id === savedId);
      if (picture === undefined) return { ok: false, sentence: forgotten(savedId) };
      const next = to.trim();
      if (next.length === 0) return { ok: false, sentence: 'a saved selection needs a name' };
      const r: SavedAnswer = source.kind === 'session' ? source.session.renameSaved(picture.name, next, as) : ((await postSaved({ action: 'rename', from: picture.name, to: next })) as SavedAnswer);
      await afterAction();
      return r.ok === true ? { ok: true } : { ok: false, sentence: refusalOf(r, 'rename') };
    },

    async applySaved(savedId, opts = {}) {
      const picture = state.saved.find((c) => c.id === savedId);
      if (picture === undefined) return { ok: false, sentence: forgotten(savedId) };
      const mode = opts.mode ?? 'replace';
      // no intent of our own: the session stamps "applied saved selection <name>" on every commit of the batch
      const r: SavedAnswer =
        source.kind === 'session'
          ? await Promise.resolve(source.session.applySaved(picture.name, cause(), { mode, as }))
          : ((await postSaved({ action: 'apply', name: picture.name, mode })) as SavedAnswer);
      await afterAction();
      if (r.ok !== true) return { ok: false, sentence: refusalOf(r, 'apply') };
      return { ok: true, name: r.name ?? picture.name, applied: (r.applied ?? []).length, cleared: (r.cleared ?? []).length, refused: r.refused ?? [] };
    },

    ...(source.kind === 'session' || options.bookmarkReplies ? {
      async tryBookmark(label: string) {
        if (source.kind === 'session') return dispatch({ verb: 'bookmark', label, cause: cause(`bookmark ${label}`) }, { label });
        const result = await postForOutcome(endpoints.bookmark, { label });
        await afterAction();
        return result;
      },
    } : {}),
    async bookmark(label) {
      // NOT routed through the generic dispatch() helper: for a poll source that
      // helper always POSTs to endpoints.dispatch, but the demo's bookmark
      // route is its OWN endpoint (endpoints.bookmark = '/api/bookmark',
      // matching seek's own-endpoint pattern below) — bug found dogfooding UI-2
      // (the bookmark composer silently no-opped over a polled session; only
      // the in-process `sessionSource` path, which never used this helper's poll
      // branch, was ever exercised before).
      if (source.kind === 'session') await Promise.resolve(source.session.dispatch({ verb: 'bookmark', label, cause: cause(`bookmark ${label}`) }, { as }));
      else await postJson(endpoints.bookmark, { label });
      await afterAction();
    },

    async returnToNow() {
      return state.head ? view.seek(state.head) : NOTHING_REFUSED;
    },

    // ── named paths (BR-2): sessionSource calls the BR-1 methods directly; the
    // poll source POSTs to the OWN endpoints (see the PollEndpoints contract).
    // A rejected call lands as a typed gap in the next snapshot — never a throw.
    async switchPath(name) {
      if (source.kind === 'session') source.session.switchPath(name, as);
      else await postJson(endpoints.paths, { action: 'switch', name });
      await afterAction();
    },

    async renamePath(from, to) {
      if (source.kind === 'session') source.session.renamePath(from, to, as);
      else await postJson(endpoints.paths, { action: 'rename', from, to });
      await afterAction();
    },

    async newPathAt(commitId, name) {
      if (source.kind === 'session') source.session.newPathAt(commitId, name, as);
      else await postJson(endpoints.paths, { action: 'new', commitId, name });
      await afterAction();
    },

    async compare(aRef, bRef) {
      // read-only: no afterAction — comparing never moves the cursor or head
      if (source.kind === 'session') {
        const raw = await Promise.resolve(source.session.compare(aRef, bRef));
        return mapCompareResult(raw as RawCompareResult);
      }
      try {
        const res = await doFetch(endpoints.compare, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ a: aRef, b: bRef }),
        });
        if (!res.ok) return { ok: false, reason: `the compare endpoint answered ${res.status}` };
        return mapCompareResult((await res.json()) as RawCompareResult);
      } catch {
        return { ok: false, reason: 'could not reach the compare endpoint' };
      }
    },

    async bringOver(commitId) {
      if (source.kind === 'session') await Promise.resolve(source.session.bringOver(commitId, { as }));
      else await postJson(endpoints.bringOver, { commitId });
      await afterAction();
    },

    async undo(commitId) {
      if (source.kind === 'session') await Promise.resolve(source.session.undo(commitId, { as }));
      else await postJson(endpoints.undo, { commitId });
      await afterAction();
    },

    // ── the trail lifecycle (TL-1): the three hiding/rewinding actions are
    // fire-and-reconcile like switchPath (a refusal shows up as a typed gap in
    // the next snapshot); `adoptPath` is the one whose ANSWER the UI reads back.
    async archivePath(name) {
      if (source.kind === 'session') source.session.archivePath(name, { as });
      else await postJson(endpoints.paths, { action: 'archive', name });
      await afterAction();
    },

    async restorePath(name) {
      if (source.kind === 'session') source.session.restorePath(name, { as });
      else await postJson(endpoints.paths, { action: 'restore', name });
      await afterAction();
    },

    async discardFromHere(commitId) {
      if (source.kind === 'session') source.session.discardFromHere({ ...(commitId !== undefined ? { at: commitId } : {}), as });
      else await postJson(endpoints.paths, { action: 'discard', ...(commitId !== undefined ? { commitId } : {}) });
      await afterAction();
    },

    async adoptPath(name) {
      let raw: RawAdoptResult;
      if (source.kind === 'session') {
        raw = await Promise.resolve(source.session.adoptPath(name, { as }));
      } else {
        raw = await postForJson(endpoints.paths, { action: 'adopt', name });
      }
      await afterAction();
      return summarizeAdopt(name, raw);
    },

    dispose() {
      position.dispose();
      if (timer) clearInterval(timer);
      listeners.clear();
    },
  };

  // poll sources tick on their own interval (in-process sessions refresh on action)
  if (source.kind === 'poll' && source.intervalMs && source.intervalMs > 0) {
    timer = setInterval(() => void refresh(), source.intervalMs);
  }
  void refresh();

  return view;
}
