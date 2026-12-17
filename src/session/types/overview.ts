import type { ResourceInfo, SourceInfo } from '../../source/types.js';
import type { LinkGraph } from '../../links/types.js';
import type { ColumnFacet } from '../../data/index.js';
import type { RuleLine, RuleScope } from '../../encoding/index.js';
import type { ProseStatus, ProposalStatus } from '../../prose/index.js';
import type { SavedSelection, Bookmark, RelationEdge } from '../../def/types.js';
import type { RefreshRecord } from '../../def/refresh.js';
import type { TimeState } from './time.js';
import type { PathsState } from './paths.js';
import type { ChartInfo } from './chart.js';
import type { ViewInfo } from './views.js';
import type { SelectionInfo, Offer, ClearedSelectionInfo } from './selection.js';
import type { AnalysisReadiness, FdrSummary } from './analysis.js';
import type { NoteInfo } from './saved.js';
import type { TableInfo } from './tables.js';

export interface OverviewOptions {
  /** Include the recorded actors when the selection's landing or clearing commit is available. */
  readonly selectionActors?: boolean;
  /**
   * Work out `views[].rowCount`: one engine count per view a filter reaches on
   * the first read at a position, none on a repeat. Without it the overview
   * asks the engine nothing more and awaits nothing more, and no view carries
   * the key. `viz.whats_here` always asks.
   */
  readonly rowCounts?: boolean;
  /**
   * Work out `activeSelections[].keeps`: one engine count per live selection,
   * and one of the whole table per table they draw, on every read that asks
   * (nothing is kept between reads). Without it no selection carries the key.
   * `viz.whats_here` always asks.
   */
  readonly selectionCounts?: boolean;
}

/** The structured payload `whats_here` projects. All app content lives in DATA fields. */
export interface Overview {
  readonly defaultTable: string;
  readonly views: readonly ViewInfo[];
  /**
   * The prose plane's one non-view subject: the DASHBOARD's own words at the
   * cursor (`describe` with viewId `'dashboard'`) — its `caption` is the
   * summary of what the whole cockpit shows now, judged stale on its basis
   * like any view's slot; `proposals` = the drafts on the table for it.
   */
  readonly dashboard: { readonly prose: readonly ProseStatus[]; readonly proposals: readonly ProposalStatus[] };
  /** The notes on the dashboard (the Text tool): every `note:<id>` subject with words at the cursor, oldest first. */
  readonly notes: readonly NoteInfo[];
  /** The saved selections — saved logic beside the log, oldest first (the session's own store, never derived from the log). */
  readonly saved: readonly SavedSelection[];
  /** The bookmarks — names on moments beside the log, oldest first (the session's own store, never derived from the log). */
  readonly bookmarks: readonly Bookmark[];
  readonly activeSelections: readonly SelectionInfo[];
  /**
   * The live selections in the SHAPE a prose basis states them: viewId → clause, `{}` for none — byte-equal to what
   * `basis.filters` is judged against, so an agent copies it verbatim into a record (`activeSelections` is the same
   * fact as a list, for reading).
   */
  readonly filters: Readonly<Record<string, unknown>>;
  /** Layer 4 `onClear`: views whose selection was cleared and what it was, so an edge that says `leave` or `excludeAll` can act. */
  readonly clearedSelections: readonly ClearedSelectionInfo[];
  /** Layer 4 offers: every (view, kind) of the dashboard — declared voices, so this list does not move with the cursor. */
  readonly offers: readonly Offer[];
  /**
   * Layer 4 offers: the POSITION every offer above is good at, stated ONCE —
   * the id a select/filter passes back as `asOf`. A stale one (the position
   * moved since this answer) is refused by naming the current one. It is one
   * field rather than a stamp on each offer because the act already names its
   * own view and kind: repeating the node in N ids said nothing extra and made
   * `offers` the largest churning item in the answer.
   */
  readonly asOf: string;
  /** Provenance: what each declared source vouched for when it was read (version, retrieval time, row count) — absent for a table declared inline as rows/csv. */
  readonly sources: Readonly<Record<string, SourceInfo>>;
  /**
   * The same provenance for each declared RESOURCE — a declared source that is
   * NOT a table (`../../source/README.md`): format, via, locator, version,
   * retrieval time and the SIZE that landed.
   *
   * NEVER THE PAYLOAD, which is the law this key exists to keep: values never
   * ride the overview, and a resource's bytes are not even a value — a host
   * reaches them in-process (`Dashboard.resource`) and offers them to a
   * renderer on the mount handshake. ABSENT when the def declares none, so a
   * def without resources answers an overview byte-identical to one from
   * before they existed.
   *
   * …and `state: 'arriving'` on an entry whose bytes are on the wire right now
   * (`ResourceInfo.state`): the facts beside it are the bytes this dashboard
   * HOLDS, which is what a reader needs while a large body is arriving — the
   * word is a fact about the resource, unlike a progress report, which is
   * transient and rides no wire a session serves.
   */
  readonly resources?: Readonly<Record<string, ResourceInfo>>;
  /** How many rows of the default table the live selection keeps — counted by the engine in one query, no row materialised; `null` when the engine could not answer, or behind the head where the default table's rows are not the rows the commit saw (`time.notJudged` says so) — never a fake 0; either way an analysis with a `minPoints` floor is then not ready (`AnalysisReadiness.guardNotJudged`). It ignores links: every live selection the default table can judge filters it, whatever the links send; `views[].rowCount` is the per-chart number. */
  readonly selectedRowCount: number | null;
  /** The declared row key per table — with one a refresh's delta is exact; without, a refreshed table is replaced. */
  readonly keys: Readonly<Record<string, string>>;
  /**
   * Every declared table as the def states it — the Sources tab's rows: where the rows come from, the engine
   * they route to, the row key, the grain, the absence vocabulary, and how many columns the def declares.
   * Provenance (version, retrieved at, rows read) rides `sources` for the tables that declared a source.
   */
  readonly tables: readonly TableInfo[];
  /** The declared relations between tables (a column → another table's key), as the runtime resolved them — the MAP's edges, echoed and never re-derived; `[]` when none. */
  readonly relations: readonly RelationEdge[];
  /** The data journal's latest records (the newest 50, oldest first — a dashboard-level record, never a commit); `dashboard.journal()` holds every one. */
  readonly journal: readonly RefreshRecord[];
  /** How many records the journal holds in all — when it exceeds `journal.length`, an answer may lie beyond the tail. */
  readonly journalTotal: number;
  readonly analyses: readonly AnalysisReadiness[];
  readonly fdr: FdrSummary;
  readonly columns: Readonly<Record<string, readonly ColumnFacet[]>>;
  /**
   * ADDRESS → the same channel→field map as `views[].encodings` (SPEC Q6 8th
   * verb), flattened to a lookup for a caller that wants one place's mapping
   * without scanning `views`. Redundant with `views[].encodings` by design —
   * a convenience projection, not a second source of truth (both are read
   * off the identical `activeEncodings` fold in the same `overview()` call).
   *
   * One entry per address, in map order: a view under its id, then each of its
   * LAYERS under `viewId~layerId` with the `initial` that layer declares
   * (`LayerInfo.initial` says the same thing beside the layer). A def with no
   * layers has exactly the rows it always had.
   */
  readonly encodings: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /**
   * ADDRESS → the bindings on screen under the link graph
   * (`views[].effective.bindings`, flattened). Render these; edit `encodings`.
   * A layer's entry is its own declared map: no encoding edge reaches a layer,
   * so there is nothing for a follow to lay over.
   */
  readonly effectiveEncodings: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /**
   * LY-1: scope → prop → value — the cockpit-layout fold (`navigate` verb,
   * `layout:${scope}` synthetic identity), branch-scoped at the cursor exactly
   * like `encodings`. Empty until a layout note lands; seeking the cursor back
   * in time restores the OLD arrangement. Values are plain inert strings
   * (e.g. `{ dashboard: { preset: 'focus', focus: 'scatter' } }`).
   */
  readonly layouts: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** The encoding plane's rules as sentences — the built-in law first, then the def's in declared order. */
  readonly rules: readonly RuleLine[];
  /** What happens to an act that breaks an encoding rule, and how far a two-column rule reaches. */
  readonly encodingPolicy: { readonly onInvalid: string; readonly ruleScope: RuleScope };
  readonly gaps: number;
  readonly currentView: string | null;
  readonly engines: Readonly<Record<string, string>>;
  /** Time-travel position: cursor vs active head, branch/bookmark counts, cursor-local test count (Phase A). */
  readonly time: TimeState;
  /** Named paths (BR-1): the refs, where HEAD is, and the ref-event journal. */
  readonly paths: PathsState;
  /** RP-3: the agent-authored charts registered this session + their ledger status. */
  readonly charts: readonly ChartInfo[];
  /** Layer 4: the materialized link graph — what each view's emission does to every other view (src/links). */
  readonly links: LinkGraph;
}
