import type { ClearedSelectionView, SavedSelectionView } from './saved.js';
import type { LinkGraphView } from './links.js';
import { emptyPaths, type BranchView, type PathsView, type BookmarkView } from './paths.js';
import type { CommitView } from './commits.js';
import type { ViewView, ColumnView, ViewEncoding, RuleLineView } from './charts.js';
import type { SelectionView, NotJudgedView, NotJudgedReport } from './selections.js';
import type { LedgerView, GapView, ReadinessView } from './analysis.js';
import { type ChartCellView, type LayoutView, defaultLayout } from './layout.js';
import type { SourceInfoView, ResourceInfoView, TableView, RefreshRecordView } from './tables.js';
import type { DashboardWordsView, NoteView, NotebookNote } from './prose.js';

export interface SessionViewState {
  readonly defaultTable: string;
  readonly views: readonly ViewView[];
  /** viewId → { channel: field } — the `reencode` fold (Overview.encodings). */
  readonly encodings: Readonly<Record<string, ViewEncoding>>;
  /** viewId → the bindings ON SCREEN under the link graph (followed channels laid over the view's own). Render these; edit `encodings`. Absent on a server that predates encoding links. */
  readonly effectiveEncodings?: Readonly<Record<string, ViewEncoding>>;
  /** table → column facets (schema). */
  readonly columns: Readonly<Record<string, readonly ColumnView[]>>;
  readonly selections: readonly SelectionView[];
  /** Layer 4: views whose selection was cleared and what it was, so an edge's `onClear` policy can act on it. */
  readonly cleared?: readonly ClearedSelectionView[];
  /** Saved selections: the library's own store, PROJECTED — oldest first, each with its `id`. Apply one with `view.applySaved(id)`. Never derived from the log. */
  readonly saved: readonly SavedSelectionView[];
  /** Provenance per table: what each declared source vouched for (version, retrieval time, rows). Absent = an older server, or no declared source. */
  readonly sources?: Readonly<Record<string, SourceInfoView>>;
  /** What each declared RESOURCE vouched for (name → facts, never a payload). Absent on an older wire, and when the def declares none. */
  readonly resources?: Readonly<Record<string, ResourceInfoView>>;
  /** The chart text layer's one non-view subject: the dashboard's own words at the cursor (its caption = the summary), with the proposals on the table for them. Absent on an older wire. */
  readonly dashboard?: DashboardWordsView;
  /** The notes on the dashboard (the Text tool): every `note:<id>` with words at the cursor, oldest first. Absent on an older wire. */
  readonly notes?: readonly NoteView[];
  /**
   * Every note on the head's lineage, oldest first, whatever step is in view:
   * each with the words it holds at the head, the commit that wrote them, and
   * whether they were written after the step in view. A notebook lists these,
   * so seeking back to the step a note cites does not take the later notes off
   * the list. Read off the log by the library's own fold (`foldStateAt`).
   * Absent on a state built by hand.
   */
  readonly notebook?: readonly NotebookNote[];
  /** The live selections in the shape a prose basis states them (`overview.filters`) — what an agent-authored note copies as its basis. Absent on an older wire. */
  readonly filters?: Readonly<Record<string, unknown>>;
  /** Every declared table as the def states it (the Sources tab's rows). Absent on an older wire. */
  readonly tables?: readonly TableView[];
  /** The data journal's latest records, oldest first. Absent on an older wire. */
  readonly journal?: readonly RefreshRecordView[];
  /** How many records the journal holds in all — more than `journal.length` means older answers lie beyond what the wire carried. */
  readonly journalTotal?: number;
  readonly commits: readonly CommitView[];
  readonly branches: readonly BranchView[];
  /** The NAMED paths surface (BR-1): current/detached, list, journal. */
  readonly paths: PathsView;
  readonly bookmarks: readonly BookmarkView[];
  readonly cursor: string | null;
  readonly head: string | null;
  /** root→head commit ids (the active lineage). */
  readonly activePathIds: readonly string[];
  readonly viewingPast: boolean;
  /** Behind the head: each table whose rows here are not the rows the cursor's commit saw, and why (`overview().time.notJudged`). No count over it is judged, and the charts draw today's rows. Absent otherwise. */
  readonly notJudged?: readonly NotJudgedView[];
  /** Complete wire order when a reason is unfamiliar. Otherwise `notJudged` is already complete. */
  readonly notJudgedReports?: readonly NotJudgedReport[];
  readonly ledger: LedgerView;
  readonly gaps: readonly GapView[];
  readonly readiness: readonly ReadinessView[];
  /** agent-authored charts, each a real cockpit cell the consumer renders via its Vega-Lite bridge. */
  readonly charts: readonly ChartCellView[];
  /** LY-1: the dashboard arrangement at the cursor (the `layout:dashboard` fold) — drives the cockpit. */
  readonly layout: LayoutView;
  /**
   * LY-1: EVERY layout scope at the cursor — scope → prop → value, as the fold
   * holds it. `layout` above is the parsed `dashboard` scope, and it is not the
   * only one: a sheet's sort lands under `sheet:<viewId>`, and a projection
   * that dropped it would leave its consumer holding a visible arrangement the
   * trace could not restore (law 3 of this folder — a door must not discard its
   * own answer one field over). Absent when the source predates the layout
   * fold; read it with `sheetSortOf` rather than by hand.
   */
  readonly layouts?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** Optional provider/mode label for a status readout. */
  readonly mode?: string;
  /**
   * Layer 4: the link graph at the cursor. ABSENT when the server predates
   * links — then the old rule holds (every clause filters every other view).
   */
  readonly links?: LinkGraphView;
  /** The encoding plane's rules as sentences (built-in first); absent when the wire predates the plane. */
  readonly rules?: readonly RuleLineView[];
  /** What happens to a misfit (refuse, or a coercer's name) and how far a two-column rule reaches. */
  readonly encodingPolicy?: { readonly onInvalid: string; readonly ruleScope: 'view' | 'dashboard' };
}

/** The verbatim honesty line (single-sourced here). */
export const HONESTY_LINE = 'alpha spent on abandoned branches is never refunded';

/**
 * TL-1 — the verbatim line every HIDING action states, on the confirm dialog
 * and in the toast. Stated locally (the HONESTY_LINE precedent) so a POLL
 * consumer needs no src value import; a parity test pins it byte-for-byte
 * against `src/agent`'s `HIDDEN_NOT_ERASED`, the same words the agent reads.
 */
export const HIDDEN_NOT_ERASED = 'Hidden, not erased — the statistics remember.';

/**
 * What an `adoptPath` run did, in the numbers a person needs: how many of the
 * other path's steps landed here, how many were honestly skipped (with their
 * reasons), and how many collided with work this path already did. A refused
 * adopt carries its `reason` instead — never a silent nothing.
 */
export interface AdoptSummaryView {
  readonly ok: boolean;
  /** The path adopted from (left untouched by the run). */
  readonly path: string;
  readonly applied: number;
  readonly skipped: number;
  /** How many of this path's own steps the replay collided with. */
  readonly conflicts: number;
  /** One honest line per skipped step. */
  readonly skippedReasons: readonly string[];
  /** Present when the adopt was refused outright, or its answer never came. */
  readonly reason?: string;
  /** Present when the answer never came: the steps may have landed, so look at the path before adopting again. */
  readonly status?: 'unknown';
}

/** An empty, render-safe state (before the first snapshot resolves). */
export function emptyState(defaultTable = 'data'): SessionViewState {
  return {
    defaultTable,
    views: [],
    encodings: {},
    columns: {},
    selections: [],
    saved: [],
    commits: [],
    branches: [],
    paths: emptyPaths(),
    bookmarks: [],
    cursor: null,
    head: null,
    activePathIds: [],
    viewingPast: false,
    ledger: { procedure: 'LORD++', alpha: 0.05, tests: 0, discoveries: 0, wealth: 0, steps: [], cursorTests: 0, honesty: HONESTY_LINE },
    gaps: [],
    readiness: [],
    charts: [],
    layout: defaultLayout(),
  };
}
