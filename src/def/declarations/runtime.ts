import type { ActorMeta } from '../../selection/index.js';
import type { CapabilityDecl } from './capability.js';
import type { ViewEncodingDecl, LayerDecl } from './encoding.js';
import type { PictureDecl } from '../pictures.js';
import type { HypothesisRecord, FdrStep } from '../../fdr/index.js';
import type { DashboardDef, RegisteredAnalysis } from './dashboard.js';
import type {
  DataProvider,
  Engine,
  DerivedColumnStore,
  DerivedTableStore,
  LandedColumns,
  DerivedTable,
  Row,
  FilledTableStore,
  FilledTable,
  ResolvedColumn,
  ColumnFacet,
} from '../../data/index.js';
import type { LinkGraph } from '../../links/types.js';
import type { ProseDecl } from '../../prose/types.js';
import type { SourceInfo, ResourceInfo } from '../../source/types.js';
import type { RefreshRecord } from '../refresh.js';
import type { SavedStore, BookmarkStore, CommitIdStore } from './saved.js';
import type { RelationEdge } from './relations.js';
import type { DispatchVerb, IntentClass } from './intents.js';
import type { EncodingRules, EncodingPorts } from '../../encoding/types.js';
import type { Kinds } from '../builtin/kinds/index.js';

export interface ViewDecl {
  readonly viewId: string;
  readonly meta: ActorMeta;
  readonly capability?: CapabilityDecl;
  /** The view's OWN declared grain (layer 4), if any — a frame has none, because a grain is declared where the marks are ({@link GrainDecl}), and its layers' ride the link graph. */
  readonly grain?: readonly string[];
  /** This view's declared encoding surface (chart kind + valid channels + initial mapping), if any. */
  readonly encoding?: ViewEncodingDecl;
  /**
   * The view's layers, resolved and frozen at build (the list and each
   * declaration) — present only when the def declared them, so a view with
   * none is byte-identical to a view built before layers existed.
   */
  readonly layers?: readonly LayerDecl[];
  /**
   * The picture this view draws (`../pictures.ts`), present only when the def
   * declared one. A picture view has no rows, so its voice is empty: the
   * session refuses every selection on it, in words.
   */
  readonly picture?: PictureDecl;
}

/** The minimal online-FDR stepper contract a session drives (uniform over both procedures). */
export interface FdrStepper {
  step(h: HypothesisRecord): FdrStep;
}

/**
 * The resolved bundle a `Dashboard` hands each session: data providers, promoted
 * analyses, declared views, a fresh-per-session FDR stepper factory, and the
 * dual-intent resolver. Engine choice is already resolved (D24) — the session
 * never re-decides an engine.
 */
export interface DashboardRuntime {
  readonly def: DashboardDef;
  /** The definition's REVISION — digested once at build, frozen with the def (see `../revision.ts`). What a served answer states it was true of. */
  readonly revision: string;
  /** The session-id counter — one per dashboard, so two sessions on one dashboard can never carry the same id (the {@link CommitIdStore} pattern). */
  readonly sessionIds: { minted: number };
  readonly defaultTable: string;
  readonly tables: readonly string[];
  providerFor(table: string): DataProvider | undefined;
  readonly engines: Readonly<Record<string, Engine>>; // resolved engine per table (D24 audit)
  readonly analyses: ReadonlyMap<string, RegisteredAnalysis>;
  /** Which kinds of calculation a record may name here. Optional, so a runtime built by hand still compiles and runs: absent, those of the library. */
  readonly kinds?: Kinds;
  readonly views: ReadonlyMap<string, ViewDecl>;
  /** Layer 4: the MATERIALIZED link graph — the default rule written out as edges, declared edges overriding in place. */
  readonly links: LinkGraph;
  /** The encoding plane: the def's rule set, the ports passed at build, and column → facet resolution per table. */
  readonly encoding: EncodingRuntime;
  /** The chart text layer: each view's declared slots (the fold's root before any `describe` commit). */
  readonly prose: ReadonlyMap<string, ProseDecl['slots']>;
  /** The data-source layer: what each declared source vouched for when it was read (absent for `rows` / `csv` tables). */
  readonly sources: Readonly<Record<string, SourceInfo>>;
  /**
   * The tables a host answers through `BuildDashboardOptions.providers`. Their
   * rows can move with no data version to say so (no `sources` entry), so a
   * reader that keeps an answer per position must not keep one over them
   * (`../../session/rowCount.ts`). Optional, so a runtime built by hand still
   * compiles and runs: absent, no count is kept for any table with no data
   * version (the safe side), and nothing throws.
   */
  readonly hostTables?: ReadonlySet<string>;
  /**
   * The same, for the declared RESOURCES — FACTS only (format, via, locator,
   * version, retrieval time, SIZE). The BYTES are deliberately not here: the
   * runtime is what every session holds, and a session serves an overview, so a
   * payload on it would be one cast away from a wire a value may not ride.
   * `Dashboard.resource(name)` is the one door to the body, and it is
   * in-process only (`../buildDashboard.ts` · `Dashboard.resource`).
   *
   * `{}` when the def declares none — the overview omits the key entirely in
   * that case, so a def with no resources projects byte-identically.
   *
   * It MOVES: `refresh()` replaces an entry, and while a re-read is in flight
   * the entry says so (`ResourceInfo.state === 'arriving'`, the one state word
   * — every other field still describes the bytes that are HELD, because a
   * partially arrived resource lands no version). A session reads it at the
   * moment it answers, which is what lets an overview taken during a 169 MB
   * fetch say the bytes are moving instead of looking settled.
   */
  readonly resources: Readonly<Record<string, ResourceInfo>>;
  /** The data journal: every refresh the dashboard ran, oldest first — a dashboard-level record beside the log, shared by every session. */
  readonly journal: readonly RefreshRecord[];
  /** The saved selections — saved LOGIC beside the log, never in it (see {@link SavedSelection}); shared by every session, like the journal. */
  readonly saved: SavedStore;
  /** The bookmarks — names on moments beside the log (see {@link Bookmark}); shared by every session. */
  readonly bookmarks: BookmarkStore;
  /** The commit-id counter — one per dashboard, so two sessions can never mint the same commit id (see {@link CommitIdStore}). */
  readonly commitIds: CommitIdStore;
  /**
   * Which slots in the table stores hold TRACE-derived columns, and which act
   * made each — dashboard-scoped, because the stores are (see
   * `src/data/README.md`). A session resolves a derived column's name through
   * this at its cursor; every store column NOT registered here is declared
   * source data, and is visible on every branch.
   */
  readonly derived: DerivedColumnStore;
  /**
   * Which table names in this dashboard are DERIVED — an aggregate's landed
   * rows — and what act each belongs to (`src/data/derivedTables.ts`). The
   * columns registry one line up, one level out: a derived TABLE gets a slot
   * per ACT under the same marker, resolved at the cursor, and dropped from
   * view outside the branch that cut it.
   */
  readonly derivedTables: DerivedTableStore;
  /**
   * What the engine LANDED for each declared table — learned once at build and
   * again at each re-land, kept beside the table's version
   * (`src/data/landedColumns.ts`). Read by the session's SYNCHRONOUS judges
   * (`why()`, the overview's `narrowedFor`) where the definition declares no
   * columns; never by a read that must see the engine live. Absent for a table
   * whose engine could not describe it at the landing — omit, never invent.
   */
  readonly landedColumns: LandedColumns;
  /**
   * Land one derived table: mint its provider under the act's own slot and
   * register the act. THE ONE DOOR — a caller never reaches the providers map,
   * so the provider and the registry cannot come to disagree about which
   * slots exist. The rows are the act's own, already detached from the engine
   * that answered.
   */
  landDerivedTable(table: DerivedTable, rows: readonly Row[]): void;
  /**
   * Which DECLARED table names an act has filled, and at which commit
   * (`src/data/filledTables.ts`). The derived registry's twin at the other
   * door: a derived table's name, key and relation are MINTED from its record,
   * an act-filled table's are DECLARED — so what is registered here is only
   * where the rows went (`../README.md`, "Two doors for a computed table").
   */
  readonly filledTables: FilledTableStore;
  /**
   * Land one act-filled table: mint its provider under the act's own slot and
   * register the act. The twin of {@link landDerivedTable}, and THE ONE DOOR
   * for the same reason — a slot with no registry entry is a name that resolves
   * to nothing.
   */
  landFilledTable(table: FilledTable, rows: readonly Row[]): void;
  /** Build notes a def should hear: e.g. which engine `engine: 'auto'` resolved to, and the row count it resolved on. */
  readonly notes: readonly string[];
  /** The declared row key per table (absent = positional rows, no delta). */
  readonly keys: Readonly<Record<string, string>>;
  /** The declared relations between tables, each with its `kind` written out — frozen at build, `[]` when none. */
  readonly relations: readonly RelationEdge[];
  makeFdrStepper(): FdrStepper;
  readonly fdrProcedure: 'LORD++' | 'alpha-investing';
  readonly fdrAlpha: number;
  intentOf(verb: DispatchVerb): IntentClass;
}

/** The encoding plane as a session reads it (see src/encoding/README.md). */
export interface EncodingRuntime {
  readonly rules: EncodingRules;
  readonly ports: EncodingPorts;
  /**
   * The provider's columns of `table` as facets: type + declared role/scale/label + the absence
   * vocabulary.
   *
   * `ResolvedColumn` and not `ColumnInfo` because a column an ACT landed arrives carrying what
   * that act declared about it (`../../data/types.ts` · `ResolvedColumn.landed`), and the act owns
   * the meaning of the column it lands. A plain `ColumnInfo` is a `ResolvedColumn` that says
   * nothing, so every caller that hands over a provider's own columns is unchanged.
   */
  facetsOf(table: string, cols: readonly ResolvedColumn[]): ColumnFacet[];
}
