/**
 * The adapter contract — the ONE normalized shape every vizfootprint-ui
 * component consumes. It is deliberately framework-neutral: a plain object tree
 * with pre-derived flags, so a React hook, a Svelte store, or a vanilla render
 * loop can all read it the same way. The two supported SOURCES (an in-process
 * {@link SessionLike} or a polled state endpoint) both normalize INTO this.
 *
 * `Actor`, `ColumnFacet`, `FdrStep`, and the raw session/log shapes come from the
 * library through its public doors (`vizfootprint/cause`, `/session`, `/log` — see
 * ../../../PACKAGING.md; import them, never modify them), but the public
 * `SessionViewState` re-declares its own view-models so the contract stays
 * self-contained and stable even as the library evolves.
 */

import type { Actor } from 'vizfootprint/cause';
// the frame's DECLARATION shape — the library's own, never a twin (the frame door folds it)
import type { ChannelResolution, NoteDecl } from 'vizfootprint/def';
import type { ViewSort, ViewWindow } from 'vizfootprint/session';
import type { CheckStatus, DATA_VERSION_REASONS, NotCheckedReason, ProseClaim } from 'vizfootprint/prose';
// the cockpit's arrangement codec — ONE owner of what `layout:dashboard.order` carries
import { cellOrderFromLayoutValue } from '../layout/arrangement.js';

export type { Actor };

/** One commit in the append-only, cause-tagged, branching provenance log. */
/** One selection a clear of several cleared: its view, kind and field (a pair kind's joint label), and a pair kind's two columns. */
export interface ClearedView {
  readonly viewId: string;
  readonly kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';
  readonly field: string;
  readonly fields?: readonly [string, string];
}

export interface CommitView {
  readonly id: string;
  readonly parent: string | null;
  readonly viewId: string;
  readonly kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';
  /** For kind:'cell' this is the display-only joint label ("price × category"); the pair rides `fields` (D30). */
  readonly field: string;
  /** For kind:'cell': the two-sided pair `[x side, y side]`, or null for a cleared cell. */
  readonly value: unknown;
  /** The two-column kinds only — a cell's x/y fields (D30), or a neighbourhood's two edge endpoints. */
  readonly fields?: readonly [string, string];
  /** A clear of several selections in one commit (`selections:clear`): the selections it cleared, in order. Absent on every other commit. */
  readonly clears?: readonly ClearedView[];
  /** The principal that authored the commit (`cause.requestedBy`). */
  readonly actor: Actor;
  /** Which family the commit belongs to — interaction, design, analysis, story — derived from its namespace; the log filters by it. Absent = interaction (an older adapter). */
  readonly family?: 'interaction' | 'design' | 'analysis' | 'story';
  /** The human-facing intent string, if the cause carried one. */
  readonly intent?: string;
  /** Cross-tier join key (R10), if stamped. */
  readonly correlationId?: string;
  /** BR-1 provenance: this commit BRINGS OVER (replays) another commit's step. */
  readonly replayedFrom?: string;
  /** BR-1 provenance: this commit UNDOES (reverts) another commit's step. */
  readonly revertOf?: string;
  /** Commit ids that touched the same state on this path since the fork (honest conflict note). */
  readonly conflicts?: readonly string[];
  /** The data versions this commit was true of (table → version), when the tables declare sources. */
  readonly data?: Readonly<Record<string, string>>;
  /** True when a table this commit was true of has since moved to another version — the number it shows may not be reproducible. Omitted if only a 3.x comparison could decide it. */
  readonly dataMoved?: boolean;
  /** Tables with a recorded or current 3.x fallback version. */
  readonly dataNotJudged?: readonly string[];
  /** The tables that moved, each with the version the commit was true of and the version now. */
  readonly moved?: readonly { readonly table: string; readonly from: string; readonly to: string }[];
  /** The RESOURCE versions this commit was true of (name → version), when the def declares resources. */
  readonly resources?: Readonly<Record<string, string>>;
  /** True when a resource this commit was true of has since moved — the same fact as `dataMoved`, about bytes the library never read as rows. */
  readonly resourceMoved?: boolean;
  /** Resources with a recorded or current 3.x fallback version. */
  readonly resourcesNotJudged?: readonly string[];
  /** The resources that moved, each with the version the commit was true of and the version now. */
  readonly movedResources?: readonly { readonly resource: string; readonly from: string; readonly to: string }[];
  /** A short, safe label for a chip/dot — never a raw value dump. */
  readonly label: string;
  // ── derived per build (so components stay dumb) ──
  /** On the active head→root path. */
  readonly onBranch: boolean;
  /** The read-only cursor sits here. */
  readonly isCursor: boolean;
  /** The active branch head sits here. */
  readonly isHead: boolean;
}

/** One column facet — name, type, and what the def declared (role, label, unit). VALUES never ride here (schema only). */
export interface ColumnView {
  readonly field: string;
  readonly type: string;
  /** What the column IS to a chart, when the def declared (or derived) one: `identifier | dimension | measure | absence`. Absent on an older wire. */
  readonly role?: string;
  /** The declared absence vocabulary, when the def named this column as one of the table's state columns — words, never values. */
  readonly absence?: readonly string[];
  /** The display label a person declared for the column, echoed verbatim. A built-in chart titles its axis with it (`columnTitle`). Absent when none was declared. */
  readonly label?: string;
  /** The unit a person declared for the column's values ('kg', 'per 100,000'), echoed verbatim. A built-in chart prints it in brackets after the title. Absent when none was declared. */
  readonly unit?: string;
}

/**
 * One layer of a view, as the overview projects it (`ViewInfo.layers[]`): the
 * declared facts — its id, ITS table, chart kind and channels. A gesture on it
 * dispatches under the address `viewId~layerId` (join it with `layerAddress`
 * from the contract barrel, never by hand) and is judged against `table`.
 */
export interface LayerView {
  readonly layerId: string;
  readonly table: string;
  readonly chartKind: string;
  readonly channels: readonly string[];
  /**
   * The channel→field map the layer DECLARES — which is also what it draws:
   * nothing can re-encode a layer, so the declaration is the binding. The same
   * map rides in `SessionViewState.encodings` under this layer's address, which
   * is where `boundField` reads it; this is where a host holding one layer
   * finds it. Absent when the layer declares none, and on an older wire.
   */
  readonly initial?: ViewEncoding;
  /**
   * The encoding plane for this layer: per channel, every column of the
   * LAYER's table judged as if bound there now — the picker greys with
   * `because`, exactly as it does from `ViewView.fits`. Absent on an older
   * wire, and when the cursor has no columns for the layer's table yet (a
   * minted table before its act lands).
   */
  readonly fits?: Readonly<Record<string, readonly FitView[]>>;
  readonly label?: string;
}

/**
 * WHY A VIEW IS OUTSIDE THE SELECTION GRAMMAR (src/session `ViewSilence`, as
 * the wire serves it).
 *
 * WHAT CROSSES, and the argument: the TYPED reason always, the declaration's
 * OWN words only when it wrote any. The derivation is the library's law — what
 * *outside the grammar* means is not a host's to decide, and a host deriving it
 * from `canProbe` plus an empty `selectionKinds` was re-deriving one fact from
 * its own two symptoms. The SENTENCE is the host's, or the def author's: the
 * library carries words, it does not author them for a reader's screen (the
 * `label` / `chartKind` precedent, and the ActorMeta question answered the same
 * way).
 */
export interface ViewSilenceView {
  /** What put it outside the grammar: `'declared'` — the def (or the mounted adapter) declared `canProbe: false`; `'picture'` — the view draws a declared picture, which has no rows to select. */
  readonly reason: 'declared' | 'picture';
  /** The declaration's own words (`CapabilityDecl.silentBecause`), echoed verbatim — absent when it wrote none. */
  readonly words?: string;
}

/** A view (chart) the session exposes, with its clause-kind capabilities. */
export interface ViewView {
  readonly viewId: string;
  readonly actor: Actor;
  readonly label?: string;
  /** The view's layers when it declares any (a node-link: edges under nodes, each its own table). Absent on a plain view and on an older wire. */
  readonly layers?: readonly LayerView[];
  /**
   * THE FRAME (protocol 1.5): per channel, how its scale is resolved across
   * those layers — the DECLARATION, in words, exactly as the def wrote it. A
   * host folds it into `RenderState.frame` with the adapter's `frameFor` door
   * (for a view with no layers, `viewFrameFor`), which reads the rows and
   * applies the absence law. Absent on a view that
   * declares none and on an older wire.
   */
  readonly frame?: Readonly<Record<string, ChannelResolution>>;
  readonly facet?: import('vizfootprint/def').FacetDecl;
  /**
   * THE NOTES: words on the frame's own axes (`ViewEncodingDecl.notes`), as
   * the overview projects them — the def's own list, unjudged here. A host
   * hands them to the renderer AS THEY ARE, on `RenderState.notes`, the way it
   * hands it the layers; the frame's notes layer judges them with the def
   * door's own rule and says what it refuses. Absent on a view that declares
   * none and on an older wire.
   */
  readonly notes?: readonly NoteDecl[];
  readonly annotations?: readonly import('vizfootprint/session').RecordedFinding[];
  /**
   * THE WINDOW: the range of x and / or y the view is asked to show (`views[].window`), set by a person's zoom or an
   * agent's `navigate`; it filters nothing. A host hands it to the renderer on `RenderState.window`. Absent
   * when no window is asked for, and on an older wire.
   */
  readonly window?: ViewWindow;
  /** Why a recorded window is not applied (`views[].windowNote`). Absent otherwise. */
  readonly windowNote?: string;
  /**
   * THE SORT: the order the view is asked to show its rows in, first key first (`views[].sort`), set by a
   * person's header click or an agent's `navigate`; it filters nothing. A host hands it to the renderer on
   * `RenderState.sort`. Absent when the rows are in the table's own order, and on an older wire.
   */
  readonly sort?: ViewSort;
  /** Why a recorded sort is not applied (`views[].sortNote`). Absent otherwise. */
  readonly sortNote?: string;
  /** Which point/interval/cell/match SELECTION kinds this view can emit (R3 capability). */
  readonly selectionKinds: readonly ('point' | 'interval' | 'cell' | 'match' | 'neighbourhood')[];
  readonly canProbe: boolean;
  /**
   * WHY NO CLAUSE CAN BE ABOUT THIS VIEW — present exactly when it declares it
   * cannot probe, absent otherwise (and absent on an older wire).
   *
   * THE DISTINCTION IT HANDS A RENDERER WITHOUT INFERENCE: *no clause can reach
   * me* (this key) against *a clause reached me and I could not judge it* (a
   * crossfilter's own reason). A consumer with a view deliberately outside the
   * grammar had to rebuild that sentence from two booleans, and the two read
   * the same way on a screen while meaning opposite things — one is a
   * declaration, the other a fault.
   */
  readonly silent?: ViewSilenceView;
  readonly mounted: boolean;
  /**
   * Rows this chart keeps under the filters that reach it; absent when no
   * filter reaches it or it could not be read — the session's own count
   * (`ViewInfo.rowCount`, `src/session/types.ts`), carried when it is a whole
   * number at or above zero (`linkedView.ts` · `rowCountOf`), absent on an
   * older wire. No component reads it yet.
   */
  readonly rowCount?: number;
  /** The current channel→field visual-encoding map at the cursor (the `reencode` fold; UI-0). */
  readonly encoding: Readonly<Record<string, string>>;
  /*
   * No per-view `columns` list: it was a copy of `SessionViewState.columns[defaultTable]`
   * (a view has no table of its own), no component ever read it, and on the wire
   * it was the largest single item in the answer. Read the table's list, or this
   * view's own `fits` — which is the judged, per-channel answer to the same
   * question.
   */
  /** The encoding plane: per channel, every column judged as if bound there now — the picker greys with `because`. Absent when the wire predates the plane or the view has no encoding surface. */
  readonly fits?: Readonly<Record<string, readonly FitView[]>>;
  /** Encoding links: what the view shows, which channels it follows (and through which edge), and which follows its own rules refused. */
  readonly effective?: EffectiveEncodingView;
  /** The prose plane: the view's words at the cursor — each slot with its author kind and whether it went stale. Absent on a server that predates prose. */
  readonly prose?: readonly ProseStatusView[];
  /** The prose plane: proposals on the table for this view, one per slot, with their derived status. */
  readonly proposals?: readonly ProposalView[];
}

/** One prose slot as the wire serves it (src/prose `ProseStatus`, the parts a cockpit renders). */
export interface ProseStatusView {
  readonly slot: 'title' | 'caption' | 'altShort' | 'altLong' | 'howToRead';
  readonly text: string;
  readonly status: 'current' | 'stale' | 'derived';
  /** For a stale slot: what moved. */
  readonly changed: readonly string[];
  readonly author: { readonly kind: 'human' | 'agent' | 'derived' | 'humanEdited'; readonly by?: string; readonly model?: string; readonly at?: string };
  readonly levels: readonly string[];
  /** What the words were written against (encodings, filters, columns, analysisId) — shown so a person can see why a slot went stale. */
  readonly basis?: Readonly<Record<string, unknown>>;
  /** Spans of the text that point at a saved interaction (a commit, a bookmark or a saved selection, each by its id) — each cited phrase is its own link (`PhraseLink`). Absent when there are none. */
  readonly refs?: readonly ProseRefView[];
}

/** A proposal as the wire serves it (src/prose `ProposalStatus`). */
/** One note on the dashboard (`describe` with viewId `'note:<id>'`): words with an author and refs, judged like the dashboard's. */
export interface NoteView {
  readonly id: string;
  readonly prose: readonly ProseStatusView[];
  readonly proposals: readonly ProposalView[];
}

/**
 * One slot of a note AS ITS COMMIT RECORDED IT: the words, who wrote them and
 * what they cite. Not judged at the cursor — no staleness and no check, because
 * words written after the step in view have nothing there to be judged against.
 */
export interface NoteWordsView {
  readonly slot: 'title' | 'caption';
  readonly text: string;
  /** The record's author, as stored: a person, the analyst (with its model when the record names one), or a person's edit of the analyst's words. */
  readonly author: ProseStatusView['author'];
  /** The spans that cite a commit, a bookmark or a saved selection, as stored (no `check`: that is a read at the cursor). Absent when there are none. */
  readonly refs?: readonly ProseRefView[];
  /** The commit that wrote these words. */
  readonly commitId: string;
}

/**
 * One note on the head's lineage, with the words it holds at the head
 * (`SessionViewState.notebook`) — whatever step is in view.
 */
export interface NotebookNote {
  readonly id: string;
  /** Its words, title first, as the commits recorded them. */
  readonly words: readonly NoteWordsView[];
  /** The commit that wrote the words listed: the later of its slots' commits on the head's lineage. */
  readonly at: string;
  /**
   * True when the step in view does not hold `at` — these words were written
   * after it. A note whose EARLIER words stand at the step in view is also in
   * `notes`, with those words and their judgement.
   */
  readonly afterCursor: boolean;
}

/** The dashboard's own words (`describe` with viewId `'dashboard'`): the same slots a view carries, judged the same way. */
export interface DashboardWordsView {
  readonly prose: readonly ProseStatusView[];
  readonly proposals: readonly ProposalView[];
}

export interface ProposalView {
  readonly slot: ProseStatusView['slot'];
  /** The proposing commit's id — what accept and decline name. */
  readonly proposal: string;
  readonly text: string;
  readonly status: 'open' | 'accepted' | 'declined';
  readonly author: ProseStatusView['author'];
  readonly levels: readonly string[];
  readonly basis?: Readonly<Record<string, unknown>>;
  readonly by?: string;
  readonly reason?: string;
}

export interface ProseRefView {
  readonly span: readonly [number, number];
  /** A commit by its id. */
  readonly commit?: string;
  /** A bookmark by its ID (`b1`, …), never its name — which is why renaming a bookmark leaves every note working. */
  readonly bookmark?: string;
  /** The target's name as it read when the link was made, shown in the phrase's tooltip (a later rename may leave it stale). */
  readonly label?: string;
  /**
   * The name the session holds NOW for the bookmark or saved selection this ref cites, joined from the same read's
   * own lists (`./proseRefs.ts` · `nameCitedTargets`). Absent for a commit ref, and when the session no longer holds
   * the target — the words then fall back to {@link ProseRefView.label}.
   */
  readonly named?: string;
  /** A saved selection by its ID (`p1`, …) — a click applies the saved logic, it never seeks. */
  readonly saved?: string;
  /** The number the ref's words state about the commit it cites (src/prose `ProseClaim`), as stored — read so an edit can keep it. Absent when the ref carries none, or the stored one is not a claim's shape. */
  readonly claim?: ProseClaim;
  /** What the read said about the ref (src/prose `ClaimCheck`), as served. Absent when the record carries no claim, or on an older wire: nothing is said about the record then. */
  readonly check?: ClaimCheckView;
}

/** A ref's check as the wire serves it, derived by the session at every read and never recomputed here. */
export interface ClaimCheckView {
  readonly status: CheckStatus;
  /** The count the record holds at `at` (`holds`, `differs`). */
  readonly recorded?: number;
  /** The commit the ref's position stands at. */
  readonly at?: string;
  /** Why the count was not read (`not-checked`). Absent when the wire sent a reason this build does not know. */
  readonly reason?: NotCheckedReason;
  /** A reason accompanied a not-checked result but was outside this reader's vocabulary. */
  readonly reasonUnstated?: true;
}

export interface EffectiveEncodingView {
  readonly bindings: Readonly<Record<string, string>>;
  readonly followed: Readonly<Record<string, { readonly edge: string; readonly from: string; readonly sourceChannel: string }>>;
  readonly refused: Readonly<Record<string, { readonly edge: string; readonly field: string; readonly sentence: string }>>;
}

/** One column's fitness for one channel (src/encoding `Fit`). */
export interface FitView {
  readonly field: string;
  readonly ok: boolean;
  readonly because?: string;
}

/** One encoding rule as a sentence (src/encoding `RuleLine`). */
export interface RuleLineView {
  readonly id: string;
  readonly builtIn: boolean;
  readonly sentence: string;
}

/** A live DATA-space selection (never pixels). */
export interface SelectionView {
  readonly viewId: string;
  /** For kind:'cell' this is the display-only joint label; the pair rides `fields` (D30). */
  readonly field: string;
  readonly kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';
  /** For kind:'cell': the two-sided pair `[x side, y side]`; for kind:'match': `{ values, exclude? }` (SET-1) or null. */
  readonly value: unknown;
  /** The two-column kinds only — a cell's x/y fields (D30), or a neighbourhood's two edge endpoints. */
  readonly fields?: readonly [string, string];
  /** The commit that landed this live selection — what a note (a saved selection) or a bring-over names. Absent on an older server. */
  readonly commitId?: string;
  /**
   * THE CONSUMERS THIS CLAUSE REACHED AND COULD NOT BE JUDGED ON — the
   * session's own word (`SelectionInfo.narrowedFor`, `src/session/types.ts`),
   * keyed by the consumer's ADDRESS (a viewId, or `view~layer`): the column
   * that consumer's table lacks, the library's sentence saying so
   * (`unjudgeableWords`, quoted as-is), and the consumer's declared `label`
   * when the map declares one. Carried through only when the wire carried an
   * entry WHOLE (`sessionView.ts` · `narrowedForOf` reads it structurally,
   * like `commitId`); the key is absent when the session did not say — every
   * selection judged everywhere it reached, and every older server. The fold
   * picks the consuming view's own entry into `SelectionClauseView.narrowed`
   * (`contract/selection.ts` · `narrowedAt`); the chip says every entry.
   *
   * This REPLACES a `narrowed?: { column, reason }` that nothing ever filled:
   * one word per selection was the WRONG SHAPE, since a selection is one entry
   * per SOURCE and "could not be judged" is a fact about that clause at ONE
   * CONSUMER's table (the same brush is narrowed on one chart and judged on the
   * next), so no host could keep the promise. Never inferred by the adapter
   * from rows or columns.
   */
  readonly narrowedFor?: Readonly<Record<string, NarrowedAtView>>;
  /**
   * THE CONSUMERS THIS CLAUSE REACHED THROUGH A DECLARED RELATION — the
   * session's own word (`SelectionInfo.travelled`, `src/session/types.ts`),
   * keyed by the consumer's ADDRESS like `narrowedFor`: the `match` on the
   * relation's far column that consumer judges (the pick became a set of far
   * values), and the relation it travelled, with its declared `label` when it
   * has one. Carried through only when the wire carried an entry WHOLE
   * (`sessionView.ts` · `travelledOf`, structural, `narrowedForOf`'s twin);
   * absent when the session did not say — nothing travelled, or an older
   * server. The fold picks the consuming view's own entry and judges the far
   * column with no join of its own (`contract/selection.ts` · `travelledAt`);
   * the chip says every entry. A consumer is under `travelled` OR under
   * `narrowedFor`, never both. Never inferred by the adapter from rows.
   */
  readonly travelled?: Readonly<Record<string, TravelledAtView>>;
  /**
   * THE CHARTS THIS SELECTION'S LINKS REACH — the session's own list
   * (`SelectionInfo.reaches`), in the definition's view order: each chart, the
   * response the link sends and how the selection arrived. Sent by the link;
   * whether a chart draws it is not recorded. One hop. Carried entry by entry,
   * each only when whole (`linkedView.ts` · `reachesOf`); absent when the
   * session listed none, and on an older wire. No component reads it yet.
   */
  readonly reaches?: readonly ReachedViewView[];
  /**
   * Cleared selections only: the charts a link in force connects to it whose
   * `onClear: 'showAll'` shows all their rows again (`ClearedSelectionInfo.released`).
   * The strings of the wire's list (`linkedView.ts` · `releasedOf`); absent
   * when none. No component reads it yet.
   */
  readonly released?: readonly string[];
}

/** One chart of {@link SelectionView.reaches}, as the session states it (`src/session/types.ts` · `ReachedView`). */
/** One table whose rows at a past position are not the rows its commit saw (`src/session/types.ts` · `NotJudged`), carried by `./notJudged.ts`. */
export interface NotJudgedView {
  readonly table: string;
  readonly reason: (typeof DATA_VERSION_REASONS)[number];
}

/** A reported table, including one whose reason this screen cannot interpret. */
export interface NotJudgedReport {
  readonly table: string;
  readonly reason: NotJudgedView['reason'] | 'unstated';
}

export interface ReachedViewView {
  /** The chart's address: a viewId, or `viewId~layerId` for a layer. */
  readonly view: string;
  readonly response: 'filter' | 'highlight' | 'navigate' | 'mirror';
  readonly how: 'direct' | 'travelled' | 'narrowed';
  /** Cleared selections only: the `onClear` that keeps something in force. */
  readonly held?: 'leave' | 'excludeAll';
  /** The chart's declared label; never invented. */
  readonly label?: string;
}

/** One consumer's entry of {@link SelectionView.narrowedFor}: `ReachingClause.narrowed`'s two words, plus the consumer's declared name when it has one. */
export interface NarrowedAtView {
  readonly column: string;
  readonly reason: string;
  readonly label?: string;
}

/** One end of a relation as the wire carries it (`src/links` · `ReachEnd`, verbatim JSON). */
export interface RelationEndView {
  readonly table: string;
  readonly column: string;
}

/** One consumer's entry of {@link SelectionView.travelled}: the clause as it arrived there, how, and the consumer's declared name (`src/session/types.ts` · `TravelledAt`). */
export interface TravelledAtView {
  /** The `match` on the far column — what the consumer judges. */
  readonly clause: { readonly kind: 'match'; readonly field: string; readonly values: readonly unknown[] };
  readonly via: {
    /** The relations travelled — one hop today, listed as a path: one for a semi-join, a walk's pair for a neighbourhood that travelled by its ids. */
    readonly path: readonly { readonly from: RelationEndView; readonly to: RelationEndView }[];
    /** The RELATIONS' declared label — one relation's, or a walk's pair joined as the path is spelled — when every one declares it; never invented. */
    readonly label?: string;
    /** How many source rows the original clause matched — for a walk, the recorded set's size. */
    readonly rows: number;
  };
  /** The CONSUMER's declared label (`NarrowedAtView.label`'s twin) — absent when the map declares none; the chip falls back to the address. */
  readonly label?: string;
}

/** Provenance of one table's source: what the carrier vouched for when it was read. */
export interface SourceInfoView {
  readonly format: string;
  readonly via: string;
  readonly at?: string;
  readonly version: string;
  readonly retrievedAt: string;
  readonly rows: number;
}

/**
 * One declared RESOURCE as the overview carries it — a declared source that is
 * NOT a table (`vizfootprint/source`): where its bytes came from, what the
 * carrier vouched for, and how BIG they are. There is no `rows` and there is no
 * body: the payload never crosses this wire, so a cockpit shows a size and a
 * version and nothing it would have to decode.
 */
export interface ResourceInfoView {
  readonly format: string;
  readonly via: string;
  readonly at?: string;
  readonly version: string;
  readonly retrievedAt: string;
  /** How many bytes landed. */
  readonly bytes: number;
  /**
   * `'arriving'` while this resource's bytes are on the wire — absent when they
   * are simply held. The fields above always describe the bytes the dashboard
   * HOLDS (yesterday's, during a re-read), because a partially arrived resource
   * lands no version: a cockpit says "arriving" beside the size it has, never a
   * size it is guessing at.
   */
  readonly state?: 'arriving';
}

/**
 * One measure as a person PICKED it: a name to land it under, one reducer, one
 * column to fold. Not a tree — the tree is minted at the door
 * (`createSessionView().addAggregate`), so no screen has to know the grammar,
 * and a picker that offered a shape the library does not have would be a second
 * grammar to keep in step.
 */
export interface MeasurePick {
  /** The column it lands as, on the derived table. */
  readonly as: string;
  /** One of the library's `REDUCER_OPS` — offered from there, judged by the session. */
  readonly op: string;
  /** The column it folds. */
  readonly of: string;
}

/** What an aggregate act needs beyond its name: the group columns (`[]` = the whole table as one row) and the measures, in the order they land as columns. */
export interface AggregatePick {
  readonly groupBy: readonly string[];
  readonly measures: readonly MeasurePick[];
}

/** One table VISIBLE AT THE CURSOR as the def — or the act that cut it — states it; nothing inferred from the rows. */
export interface TableView {
  readonly name: string;
  /** A declared source (`format · via · at`, the locator only when it was a string), inline rows / CSV text carried by the def, COMPUTED by an act (nothing can refresh it — {@link TableView.derived} says which act to ask instead), or `unstated` when the wire's entry could not be read (the table still counts). */
  readonly source: { readonly format: string; readonly via: string; readonly at?: string } | { readonly inline: 'rows' | 'csv'; readonly rows?: number } | { readonly computed: 'aggregate' } | { readonly unstated: true };
  readonly engine: string;
  readonly key?: string;
  readonly grain?: { readonly bucket?: string; readonly reducer?: string; readonly collapsedFrom?: number; readonly note?: string };
  /**
   * The state columns and the vocabulary each speaks — a LIST, because silence
   * belongs to a column and not to the row (`vizfootprint/data` · `silenceOfDecl`).
   * A `measurements` table declares one per measured quantity, and the Sources
   * tab shows all of them: one shown alone would tell a reader that a single
   * column speaks for the whole row.
   */
  readonly absence?: readonly { readonly field: string; readonly states: readonly string[] }[];
  readonly declaredColumns: number;
  /**
   * The act that cut this table, when an act did: the parent it read, the group
   * columns, the measure NAMES in the order they land as columns, and the
   * commit that made it. Names and words, never values — the rows are read
   * through the sheet's port like any table's.
   */
  readonly derived?: { readonly of: string; readonly groupBy: readonly string[]; readonly measures: readonly string[]; readonly at: string };
  /** A sourced table nothing on the dashboard reads (`TableInfo.unread`): its refresh marks no commit "data moved". */
  readonly unread?: true;
}

/** What a refresh's delta says: exact by the declared row key, or a plain replace when there was no usable key. */
export type RefreshDeltaView =
  | { readonly keyed: true; readonly key: string; readonly added: number; readonly updated: number; readonly removed: number; readonly unkeyed: number }
  | { readonly keyed: false; readonly replaced: number; readonly keyAbsent?: string };

/** One table's answer to a refresh, as the journal keeps it — three arms validated off the wire, and `unreadable` when the wire carried something else (the answer is kept as a fact that could not be read, never dropped or invented). */
export type RefreshOutcomeView =
  | { readonly unchanged: true; readonly version: string }
  | { readonly changed: true; readonly from: string; readonly to: string; readonly retrievedAt: string; readonly rows: number; readonly delta: RefreshDeltaView; readonly materialisedLost?: readonly string[] }
  | { readonly refused: true; readonly reason: string; readonly message: string }
  | { readonly unreadable: true };

/** One refresh in the data journal: when it ran, which tables were asked, what each answered. */
export interface RefreshRecordView {
  readonly at: string;
  readonly asked: readonly string[];
  readonly tables: Readonly<Record<string, RefreshOutcomeView>>;
}

/** One condition of a saved picture: which chart, which field, which test on the value. Shaped like a {@link SelectionView} on purpose, so the same words render it. */
export interface SavedClauseView {
  readonly viewId: string;
  readonly kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';
  /** The column (a cell's joint label — the pair rides `fields`). */
  readonly field: string;
  readonly fields?: readonly [string, string];
  readonly value: unknown;
}

/**
 * A SAVED SELECTION IS SAVED LOGIC — the whole picture a person had filtered
 * to, written as data: one condition per view, plus who saved it, when, and
 * the data version it was made on. It lives BESIDE the log in the library's
 * store, and this is the store's record projected, field for field. It is NOT
 * a commit and it names no commit: `from` is provenance, never identity.
 *
 * `id` is the identity — what a note's words link — which is why renaming a
 * picture never breaks a link. Apply one with `view.applySaved(id)`.
 */
export interface SavedSelectionView {
  /** The store's own short id (`p1`, `p2`, …) — the IDENTITY a note's `@[name]` ref carries. */
  readonly id: string;
  readonly name: string;
  /** One condition per view — the LOGIC, which is the whole point of a saved selection. */
  readonly conditions: readonly SavedClauseView[];
  /** Who saved it — the CREATOR, never restamped. */
  readonly by: Actor;
  /** ISO time it was saved — CREATION, never restamped (which is why the list's order is stable under a rename). */
  readonly at: string;
  /** Who last renamed it, when anyone has. */
  readonly editedBy?: Actor;
  /** ISO time of that rename. */
  readonly editedAt?: string;
  /** The default table and its data version when it was saved — so a row can say "saved on version 3". */
  readonly on?: { readonly table: string; readonly version: string | null };
  /** PROVENANCE: the commits the conditions were named from. Never identity — a picture applied on a fresh branch names none of them. */
  readonly from?: readonly string[];
}

/** A view whose last selection was CLEARED, and what it was — an edge's `onClear` policy reads it (layer 4). */
export interface ClearedSelectionView extends SelectionView {
  /** The commit that cleared it. */
  readonly clearedBy: string;
}

/** A branch tip in the DAG (a leaf lineage). */
export interface BranchView {
  readonly tip: string;
  readonly length: number;
  readonly actor: Actor;
  readonly active: boolean;
}

/** One NAMED path (a saved line of work — a git-style branch, in plain words). */
export interface PathView {
  readonly name: string;
  /** The last commit on this path (its tip). */
  readonly tip: string;
  /** Commits from the start of the story down to the tip. */
  readonly steps: number;
  /** The tip commit's logical timestamp — for "most recent first" ordering, not wall-clock. */
  readonly lastTs: number;
  /** True iff this is the path you are currently on. */
  readonly active: boolean;
  /**
   * TL-1: present (always `true`) only on an ARCHIVED path — hidden from the
   * default list, its steps never deleted. Absent on a visible path.
   */
  readonly archived?: true;
}

/**
 * One entry in the path journal (create/advance/switch/rename). Bookkeeping
 * records, never commits — mirrors `src/branches` RefEvent 1:1 so the poll
 * wire and the live session serialize identically.
 */
export type PathEventView =
  | { readonly type: 'create'; readonly name: string; readonly at: string; readonly auto: boolean; readonly ts: number }
  | { readonly type: 'advance'; readonly name: string; readonly at: string; readonly ts: number }
  | { readonly type: 'switch'; readonly to: string | null; readonly at: string | null; readonly ts: number }
  | { readonly type: 'rename'; readonly from: string; readonly to: string; readonly ts: number }
  // ── TL-1 lifecycle events — each carries the principal that asked for it ──
  | { readonly type: 'archive'; readonly name: string; readonly at: string; readonly by: string; readonly ts: number }
  | { readonly type: 'restore'; readonly name: string; readonly at: string; readonly by: string; readonly ts: number }
  | {
      readonly type: 'discard';
      readonly name: string;
      readonly from: string;
      readonly to: string;
      readonly kept: string;
      readonly by: string;
      readonly ts: number;
    };

/** The named-paths surface (BR-1): which path you are on (or detached), the list, the journal. */
export interface PathsView {
  /** The named path you are on, or null while detached (travelled into the past by commit id). */
  readonly current: string | null;
  /** The commit you are detached at (null when on a named path — or before any commit exists). */
  readonly detachedAt: string | null;
  /** The VISIBLE paths. Archived ones live in {@link PathsView.archivedList}. */
  readonly list: readonly PathView[];
  /**
   * TL-1: the ARCHIVED paths (hidden from `list`, never erased) — each flagged
   * `archived: true`. The PathsModal reveals them behind a "show archived"
   * toggle; the BranchMap greys their lanes.
   */
  readonly archivedList: readonly PathView[];
  /** The path journal — the ForkToast watches this for auto-forks. */
  readonly events: readonly PathEventView[];
}

/** An empty, render-safe paths surface. */
export function emptyPaths(): PathsView {
  return { current: null, detachedAt: null, list: [], archivedList: [], events: [] };
}

// ── compare (two positions side by side) ────────────────────────────────────────

/** One side of a compare: how it was named, the tip it resolved to, its row count. */
export interface CompareSideView {
  readonly ref: string;
  readonly tip: string;
  /** Rows under this side's selections — null when the backend cannot count (honest, never 0-faked). */
  readonly rows: number | null;
}

/** One state entry present on exactly ONE side, in plain language. */
export interface CompareEntryView {
  readonly key: string;
  readonly kind: 'selection' | 'encoding' | 'analysis' | 'link' | 'prose';
  /** What the entry is about (a view id or an analysis id). */
  readonly label: string;
  /** The entry's value, in plain words (e.g. "price between 30 and 210"). */
  readonly detail: string;
}

/** One state entry present on BOTH sides with different values. */
export interface CompareChangeView {
  readonly key: string;
  readonly kind: 'selection' | 'encoding' | 'analysis' | 'link' | 'prose';
  readonly label: string;
  readonly a: string;
  readonly b: string;
}

/** The normalized compare result the CompareModal renders. */
export type CompareView =
  | {
      readonly ok: true;
      readonly a: CompareSideView;
      readonly b: CompareSideView;
      /** The common-ancestor commit id, or null when the two sides share no start. */
      readonly ancestor: string | null;
      readonly changed: readonly CompareChangeView[];
      readonly onlyA: readonly CompareEntryView[];
      readonly onlyB: readonly CompareEntryView[];
    }
  | { readonly ok: false; readonly reason: string };

/** A named log position: one bookmark, as the wire carries it (present mode walks these). */
export interface BookmarkView {
  /** The bookmark's own id (`b1`, …) — what a note's words link and what a badge keys on, so a rename moves nothing. Absent on a wire that predates bookmark ids. */
  readonly id?: string;
  readonly label: string;
  /** The bookmark commit (the act of naming). */
  readonly commitId: string | null;
  /** The position it names (the bookmark's parent); absent on older wires ⇒ the bookmark itself. A place in the HISTORY, never a time. */
  readonly at?: string | null;
  readonly ts: number;
  /** Who made it — the store's CREATOR stamp, projected rather than guessed at. */
  readonly by: Actor;
  /** When it was made, ISO — the store's CREATION stamp, under a name that cannot be read as {@link BookmarkView.at}, the moment it NAMES. */
  readonly madeAt: string;
}

/** One online-FDR ledger row. */
export interface LedgerStep {
  readonly step: number;
  readonly hypothesisId: string;
  readonly pValue: number;
  readonly alphaThreshold: number;
  readonly reject: boolean;
  readonly wealthAfter: number;
}

/** The two-truths FDR ledger: cursor-local vs global, with the honesty line. */
export interface LedgerView {
  readonly procedure: string;
  readonly alpha: number;
  /** GLOBAL test count (all branches, monotone, never refunded). */
  readonly tests: number;
  readonly discoveries: number;
  readonly wealth: number;
  readonly steps: readonly LedgerStep[];
  /** CURSOR-LOCAL truth: tests visible on this branch at the cursor. */
  readonly cursorTests: number;
  /** The verbatim honesty line rendered under the two truths. */
  readonly honesty: string;
}

/** An unmet request, filed with a taxonomy code (never dropped). */
export interface GapView {
  readonly code: string;
  readonly op: string;
  readonly detail: string;
  readonly target?: string;
}

/** A declared analysis's readiness at the current cursor. */
export interface ReadinessView {
  readonly id: string;
  readonly kind: string;
  readonly produces: string;
  readonly ready: boolean;
  readonly blockedBy?: string;
  readonly missingColumns?: readonly string[];
  readonly selectedRows?: number;
  readonly minPoints?: number;
  /** The `minPoints` guard could not be judged here, so the analysis is not ready: the session's reason (`AnalysisReadiness.guardNotJudged`), or `unstated` for a reason the wire gave that this build does not know. Absent otherwise. */
  readonly guardNotJudged?: NotJudgedView['reason'] | 'count-refused' | 'unstated';
}

/** Per-view visual-channel → field map (UI-0's `reencode` surface). */
export type ViewEncoding = Readonly<Record<string, string>>;

// ── cockpit layout (LY-1: view-state that time-travels) ────────────────────────

/** The three user-pickable cockpit arrangements — plain names, v1. */
export type LayoutPreset = 'flow' | 'grid' | 'focus';

/**
 * The dashboard's arrangement at the cursor — parsed from the session's
 * `layout:dashboard` fold (the `navigate` verb's layout namespace, LY-1), so
 * seeking / switching paths / walking present-mode bookmarks restores it. The
 * cockpit is DRIVEN by this (never self-stateful).
 */
export interface LayoutView {
  readonly preset: LayoutPreset;
  /** Chart-cell ids in display order; empty = the consumer's own order. */
  readonly order: readonly string[];
  /** The maximized chart in the `focus` preset; null = the first cell. */
  readonly focusId: string | null;
}

/** What `SessionView.setLayout` accepts — any subset; each prop lands its own commit. */
export interface LayoutChange {
  readonly preset?: LayoutPreset;
  readonly order?: readonly string[];
  readonly focusId?: string;
}

/**
 * ONE LAYOUT NOTE, for a scope this library never heard of — the generic door
 * (`SessionView.setLayoutNote`).
 *
 * WHY IT EXISTS: `setLayout` takes three fixed props on the cockpit's scope and
 * `setSheetArrangement` takes four on a sheet's, so a THIRD-PARTY scope — a
 * desk with panes of its own — had no door at all. The worked consumer rode the
 * cockpit's `order` because a cell permutation is honestly what it had
 * (`vizfootprint-demo` · `web/src/workbench/README.md`), and a desk with a
 * SECOND arrangement prop would have had nowhere to go.
 *
 * Three fixed props is not a vocabulary; a (scope, prop, value) triple is.
 */
export interface LayoutNote {
  /** The scope segment of the identity: the note lands under `layout:${scope}` (LY-1). */
  readonly scope: string;
  /** Which arrangement prop this act is about — last-wins per (scope, prop). */
  readonly prop: string;
  /**
   * The value, as the commit will carry it: a plain string, which is what a
   * layout note IS at the session tier.
   *
   * WHY NOT a typed union with a codec per shape: that is
   * `../sheet/arrangement.ts`'s job for the props IT owns, and a host's scope
   * has props this library cannot know the shape of. A host with a LIST is not
   * left to invent a grammar either — `../layout/arrangement.ts` ·
   * `cellOrderToLayoutValue` / `cellOrderFromLayoutValue` is exported for exactly that,
   * and it is the same codec the cockpit's own order rides.
   */
  readonly value: string;
  /**
   * THE HOST'S OWN WORDS for what this act did — what the commit rail shows.
   *
   * NOT optional, and that is the finding this door exists to answer:
   * `setLayout` composes its sentence internally, so a rail reads a machine
   * list (`layout order: a, b, c`) where the sheet's acts read *"moved region
   * first"*. A host must be able to say what its own act did, in its own
   * vocabulary, or the only account a reader has of the act is a value.
   */
  readonly words: string;
}

/** The render-safe default arrangement (no layout note landed yet). */
export function defaultLayout(preset: LayoutPreset = 'flow'): LayoutView {
  return { preset, order: [], focusId: null };
}

/**
 * Parse the wire's plain-string layout props (`layouts.dashboard`) into the
 * typed view. Defensive: an unknown preset string folds to `flow`, a blank
 * focus to null — a stale or foreign wire renders the honest default, never
 * crashes.
 */
export function parseLayout(raw: Readonly<Record<string, string>> | undefined, fallback: LayoutPreset = 'flow'): LayoutView {
  const preset: LayoutPreset = raw?.['preset'] === 'grid' || raw?.['preset'] === 'focus' || raw?.['preset'] === 'flow' ? raw['preset'] : fallback;
  // ONE codec for this prop, and it is `../layout/arrangement.ts`'s — the joined
  // form every older trace holds, and the JSON form a cell id carrying the
  // separator now round-trips through. A second reader here is exactly the drift
  // that made a consumer refuse such a name at its own door.
  const order = cellOrderFromLayoutValue(raw?.['order']);
  const focusRaw = raw?.['focus'];
  const focusId = focusRaw !== undefined && focusRaw.length > 0 ? focusRaw : null;
  return { preset, order, focusId };
}

/**
 * An agent-authored chart (RP-3): a runtime-proposed spec that passed the
 * governed pipeline (schema-valid → capability-check → LORD++ hypothesis) and
 * is now a real, renderable cockpit cell. The `spec` is the gated Vega-Lite
 * JSON a consumer binds via its own RP-2 bridge (the ui package never depends
 * on a bridge — the consumer supplies the renderer).
 */
export interface ChartCellView {
  readonly chartId: string;
  /** The synthetic view identity `chart:${chartId}` — its crossfilter self-exclusion key. */
  readonly viewId: string;
  /** The gated spec (opaque JSON; the host owns the data channel). */
  readonly spec: unknown;
  /** The chart's ledgered claim (inert text). */
  readonly claim: string;
  /** Who authored the proposal (agent-authored provenance). */
  readonly authoredBy: Actor;
  /** Its row position in the online-FDR ledger. */
  readonly ledgerStep: number;
}

/** The normalized dashboard state — the single render source. */
/** One edge of the link graph as the wire carries it (src/links `LinkEdge`, verbatim JSON). */
export interface LinkEdgeView {
  readonly id: string;
  readonly source: string;
  /** An emission kind (a selection), or `encoding` — the source's channel BINDING, which the target may follow. */
  readonly kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood' | 'encoding';
  readonly target: string;
  /** `follow` and `none` are the responses of an encoding edge; the rest answer a selection. */
  readonly response: 'filter' | 'highlight' | 'navigate' | 'mirror' | 'none' | 'follow';
  readonly origin: 'declared' | 'default' | 'edited';
  readonly mapping?: readonly { readonly from: string; readonly to: string }[];
  /** Encoding edges: which channels follow (source channel → target channel), always written out. */
  readonly channels?: readonly { readonly from: string; readonly to: string }[];
  readonly onClear?: 'leave' | 'showAll' | 'excludeAll';
  readonly fold?: string;
  readonly label?: string;
  /** WHY the edge crosses tables: the declared relation(s) joining the two views' tables (`src/links` · `LinkEdge.via`, verbatim JSON). Absent = same table, or a shared column name. */
  readonly via?: readonly { readonly from: RelationEndView; readonly to: RelationEndView }[];
}
/** One node of the link graph as the wire carries it (src/links `LinkView`, verbatim JSON). */
export interface LinkNodeView {
  readonly viewId: string;
  readonly voice: readonly ('point' | 'interval' | 'cell' | 'match' | 'neighbourhood' | 'encoding')[];
  readonly channels?: readonly string[];
  /**
   * THE FRAME IS ITS LAYERS (`vizfootprint/def` "Layers" law 6a) — NOT the
   * channel-resolution `ViewView.frame` (a different field of a different
   * row: that one is `Record<channel, ChannelResolution>` on a VIEW's own
   * projection; this one is a plain address list on its LINK-GRAPH node).
   * Present, non-empty, exactly when this address reads no rows of its own
   * (a layered view with no view-level `initial`) — the layer addresses that
   * read for it, in declaration order. Absent on every plain or own-bound
   * view, byte-identical to before this field existed.
   */
  readonly frame?: readonly string[];
}
/**
 * One default edge the reach law DECLINED to mint, as the wire carries it
 * (src/links `DeclinedEdge`, verbatim JSON).
 *
 * WHY the cockpit is handed these at all: "declared === drawn" cuts both ways,
 * so a reader who sees a brush reach nothing at a chart is owed the map's own
 * reason rather than a silence (`src/links/README.md`, "A declined edge is a
 * fact, not a silence"). The editor prints one as a NOTE, never as a row with
 * controls — there is no edge here to edit.
 */
export interface DeclinedEdgeView {
  /** `${source}:${kind}→${target}` — the id the edge WOULD have had. */
  readonly id: string;
  readonly source: string;
  readonly kind: LinkEdgeView['kind'];
  readonly target: string;
  /** The map's own sentence (`src/links` · `unreachableWords`) — quoted verbatim, never re-worded. */
  readonly reason: string;
}
/** The materialized link graph (layer 4): what each view's emission does to every other view. */
export interface LinkGraphView {
  readonly default: 'crossfilter' | 'none';
  readonly views: readonly LinkNodeView[];
  readonly edges: readonly LinkEdgeView[];
  /** The default edges the reach law declined, each with its reason. Absent = none were, so a graph judged by no reach reads exactly as it did before this key existed. */
  readonly declined?: readonly DeclinedEdgeView[];
}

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
  /** The prose plane's one non-view subject: the dashboard's own words at the cursor (its caption = the summary), with the proposals on the table for them. Absent on an older wire. */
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
  /** RP-3: agent-authored charts, each a real cockpit cell the consumer renders via its RP-2 bridge. */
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
  /** Present only when the adopt was refused outright. */
  readonly reason?: string;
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
