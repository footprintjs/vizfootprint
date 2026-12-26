import type { DashboardDef, SavedSelection, RestorableSaved, RestoreResult, Bookmark, RestorableBookmark } from '../types.js';
import type { Engine, ResolvedEngine, SqlConnection, DataProvider } from '../../data/index.js';
import type { SourceInfo, ResourceInfo, ResourceSnapshot, SourceAdapter, ResourceProgressObserver } from '../../source/index.js';
import type { RefreshOptions, RefreshResult, RefreshRecord } from '../refresh.js';
import type { SessionOptions } from '../../session/types.js';
import type { InteractionSession } from '../../session/session.js';
import type { EncodingProblem, FrameNote, EncodingPorts } from '../../encoding/index.js';
import type { ProseProblem } from '../../prose/index.js';
import type { WasmLimits } from '../wasmLimits.js';
import type { Calculation } from '../builtinAnalyses.js';

/** The offline dashboard handle. `createSession()` opens one live, stateful session. */
export interface Dashboard {
  /** The (frozen) validated def. */
  readonly def: DashboardDef;
  /**
   * WHICH definition this dashboard was built from — the def's content name of
   * kind `revision` (`r-sha256:` and 64 lowercase hex), computed once at build.
   * A served answer carries it as `basis.revision`, and a reader compares it
   * before trusting a part it cached from an earlier build. See `../revision.ts`
   * for what it can and cannot cover.
   */
  readonly revision: string;
  /** The resolved engine each table routed to (D24 audit). */
  readonly engines: Readonly<Record<string, Engine>>;
  /** What each declared source vouched for when it was read — the table's provenance. */
  readonly sources: Readonly<Record<string, SourceInfo>>;
  /**
   * The same for each declared RESOURCE — a declared source that is not a table
   * (see src/source/README.md). FACTS only: format, via, locator, version,
   * retrieval time and the SIZE that landed. `{}` when the def declares none.
   */
  readonly resources: Readonly<Record<string, ResourceInfo>>;
  /**
   * THE BYTES of one declared resource, or `undefined` for a name this def does
   * not declare. There is no third case: a resource whose landing was refused
   * never gets past the build door at all (`readResource` raises it as the
   * def's own error), unlike a table's guard-2 refusal, which becomes a note
   * and an unlanded provider — a resource has no reads to refuse one by one.
   *
   * A METHOD, and not a field beside `resources`, because that is the whole
   * law: a resource's facts ride every wire this library has, and its bytes
   * ride none of them. A host reaches through this door in-process and hands
   * what it got to a renderer on the mount handshake
   * (`../../../ui/src/contract/types.ts` · `HostHandshake.resources`); nothing a
   * session serves can reach it, because the session's runtime holds the facts
   * and not the body.
   */
  resource(name: string): ResourceSnapshot | undefined;
  /**
   * Build notes a def should hear, in the order its tables were read: an `auto`
   * engine resolved to memory and why; a table routed to an engine this version
   * does not run, and what that table will say at its first read; a table a host
   * answered with its own provider. Worth reading — a dashboard that builds
   * without a problem can still be one that answers nothing.
   */
  readonly notes: readonly string[];
  /**
   * Re-read every declared source (or the named tables) with the version held:
   * an unchanged source moves nothing; a changed one replaces the table's rows
   * in place — every session sees the new rows on its next query — and reports
   * what changed, exactly when the table declares a row key. Columns an analysis
   * materialised on a replaced table are gone with the old rows: re-run it.
   *
   * A declared RESOURCE rides the same door, under the same law: named or
   * unnamed it is re-read with the version held, an unchanged one moves
   * nothing, a changed one replaces the bytes a host will hand out next, and a
   * REFUSED re-fetch leaves yesterday's bytes exactly where they are and says
   * so in the carrier's own reason. Its answers ride `RefreshResult.resources`,
   * a map of its own — a resource has no rows and no delta, so folding it into
   * `tables` would be a shape that promised both.
   *
   * `options` is how a host is TOLD and how it CUTS OFF (see
   * {@link RefreshOptions}); a call that passes none behaves exactly as a call
   * written before it existed.
   */
  refresh(names?: readonly string[], options?: RefreshOptions): Promise<RefreshResult>;
  /** The data journal: every refresh this dashboard ran, oldest first (see {@link RefreshRecord}). */
  journal(): readonly RefreshRecord[];
  /** The saved selections — saved logic beside the log (see {@link SavedSelection}); the session's doors write it. */
  saved(): readonly SavedSelection[];
  /** Put saved selections back (a host's persistence): each record whole — name, conditions, who, when, on what — judged, never re-stamped; refused entries are named, and so is any record the store had to give a new id. */
  restoreSaved(list: readonly RestorableSaved[]): RestoreResult;
  /** The bookmarks — names on moments beside the log (see {@link Bookmark}); the session's doors write them. */
  bookmarks(): readonly Bookmark[];
  /** Put bookmarks back whole (a host's persistence) — judged (a name, a commit id, who, when), never re-stamped; refused entries named, and so is any record the store had to give a new id. A session's `restoreBookmarks` also checks the commit is in its log. */
  restoreBookmarks(list: readonly RestorableBookmark[]): RestoreResult;
  /** Judge the data declarations against the real data: that a declared row key, and every relation's source column, names a column the engine lists. Sentences, never thrown. */
  lintData(): Promise<readonly string[]>;
  /** Open a fresh session: one selection port (the built-in unless `opts.selection` hands one in) + commit log + FDR ledger. */
  createSession(opts?: SessionOptions): InteractionSession;
  /**
   * The LINT door of the encoding plane: every declared initial binding judged
   * with the provider's real column types (the build door judged what the def
   * alone could prove). Throws when the default table's provider cannot list
   * its columns (a stub engine) — nothing to judge is not "nothing wrong".
   */
  lint(): Promise<EncodingProblem[]>;
  /** The LINT door of the chart text layer: every declared slot judged with the data's real columns and the declared analyses. */
  lintProse(): Promise<ProseProblem[]>;
  /**
   * The LINT door of the FRAME: what a reader will struggle with in a view's
   * stack of layers, said in advice (`frameLint`) rather than refused — more
   * than four layers on one frame is a judgement, not an error.
   *
   * SYNCHRONOUS, unlike the other two: a frame note reads the DEFINITION (how
   * many layers a view stacks), never a column, so there is no provider to ask
   * and nothing to await.
   */
  lintFrames(): readonly FrameNote[];
  /**
   * Release what this BUILD opened: the SQL connection a `wasm` table's bytes
   * were landed in (`../wasmBackend.ts`). Nothing else — a `DataProvider` a host
   * brought and a database a host's own `openSqlConnection` opened stay the
   * host's, on the one law an owner can be read from: whoever opened it closes
   * it.
   *
   * Never throws, and safe to call twice. A dashboard with no wasm table has
   * nothing to close and says so by doing nothing. Sessions opened from this
   * dashboard read through that connection, so close it when the last of them
   * is done — a read after it is refused by the engine's own words.
   */
  close(): Promise<void>;
}

/** The async builder's options: the source adapters the host brought (`inline` is always known). */
export interface BuildDashboardAsyncOptions extends BuildDashboardOptions {
  readonly sources?: readonly SourceAdapter[];
  /**
   * Told as each declared RESOURCE's bytes arrive, while this build reads them
   * — the same report the refresh door takes ({@link RefreshOptions}), and the
   * one this packet's measured case needs: a dashboard whose structure file is
   * 169 MB is a dashboard a reader waits for, and a wait with no word is
   * indistinguishable from a hang.
   *
   * There is deliberately no `signal` beside it. A build that is cut off has
   * nothing to keep — no half-built dashboard is ever answered — and this door
   * carries no signal for TABLES either, so one for resources alone would
   * promise a cancellation the rest of the build does not honour. Cancellation
   * lives where something is standing to be kept: the carrier port
   * (`ResourceSnapshotOptions.signal`) and `refresh`.
   */
  readonly onResourceProgress?: ResourceProgressObserver;
}

/** What a host brings to a build that the def cannot carry: the engines it has, the encoding plane's ports, and its own providers. */
export interface BuildDashboardOptions {
  /**
   * The calculations that this page brings along, from `vizfootprint/calculations`: `{ analyses: [formula] }`. **Experimental.**
   *
   * Version 11 has all twelve on every dashboard, with this list or without it, so it changes no answer. From version 12 on a
   * dashboard has the ones that are brought, and no others. Something else in the list is refused in a sentence.
   */
  readonly analyses?: readonly Calculation[];
  /**
   * Engines available to `auto`. Defaults to memory only. An explicit engine
   * is honoured whether or not it is listed here.
   *
   * Naming NONE (`[]`) is refused at the door, because `[]` is not "unset": it
   * survives the default and leaves `auto` with nothing to resolve at all.
   */
  readonly availableEngines?: readonly ResolvedEngine[];
  /**
   * How the WASM engine's SQL backend is opened, for a def that declares one.
   * Omitted, it is `duckdbConnection()` — DuckDB-WASM in a browser, imported
   * dynamically by the read that finally needs it.
   *
   * ONE connection serves every wasm table in the build (they have to be able to
   * see each other), it is opened at most once, and a build with no wasm table
   * never calls this at all.
   */
  readonly openSqlConnection?: () => Promise<SqlConnection>;
  /** Aggregate startup fallback budget and optional limits for a library-owned database. */
  readonly wasmLimits?: WasmLimits;
  /** The encoding plane's PORTS — explainer, coercers, recommender (code, so never on the def; see src/encoding/README.md). */
  readonly encoding?: EncodingPorts;
  /**
   * THE ENGINE SEAM: the {@link DataProvider} a named table runs on, brought by
   * the host instead of built from the def. One entry per table; a table not
   * named here is built exactly as it always was, so the default behaviour with
   * this option absent is unchanged.
   *
   * It exists for two reasons, and they are the same reason twice.
   *
   * **A failing engine has to be testable through a door.** `DataProvider` is a
   * port, and a real one behind it — a wasm build, an HTTP backend — can throw
   * where the memory engine never does. The session's answer to that is a typed
   * `effect-failed` gap and an act that still stands
   * (`src/session/README.md`, law 1, rule 3), which is a real behaviour with a
   * real test. That test used to reach `session.runtime.providerFor('data')`
   * through a cast, because there was no seam: it asserted a public behaviour
   * by going around the public surface, and nothing would have told it if the
   * shape it reached through had moved.
   *
   * **A host may bring its own engine.** A DuckDB connection, a warehouse
   * client, a fixture — anything that answers the port — without forking the
   * resolver or declaring a fictional `engine` on the def.
   *
   * Judged at BUILD time like every other declaration, never at first query: a
   * key naming no declared table, a value that does not answer the port, or a
   * table that also declares a `source` (two answers to where its rows come
   * from) is a {@link DashboardDefError} in a sentence. `dashboard.engines`
   * reports the engine the PROVIDER names itself (that is the D24 audit's
   * question — what answers this table — and the port already carries the
   * answer), and `dashboard.notes` carries the sentence saying the def's own
   * routing was never built, so the audit never claims an engine was built
   * that was not.
   */
  readonly providers?: Readonly<Record<string, DataProvider>>;
}
