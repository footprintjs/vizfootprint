import type { Actor, Cause } from 'vizfootprint/cause';
import type { CommitRecord } from 'vizfootprint/log';
import type {
  InteractionSession,
  Overview,
  GapRow,
  BranchInfo,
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
import type { ClearedView } from '../model/commits.js';
import type { PathEventView } from '../model/paths.js';
import type { ViewEncoding } from '../model/charts.js';

/** The subset of a vizfootprint `InteractionSession` the adapter reads/drives. */
export interface SessionLike extends Pick<InteractionSession, 'onSessionChange'> {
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
  /** agent-authored charts (with their gated specs). Optional — a legacy session simply has none. */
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
  /** Set by the adapter when the answer never came: the steps may have landed. */
  readonly status?: 'unknown';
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
  /** The declared relations (`overview.relations`), if the wire carries them. A layer of edges reads its direction from them. */
  readonly relations?: unknown;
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
  /** the agent-authored charts (`session.charts()` serialized). */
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

export interface RawPollCommit {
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

export const DEFAULT_ENDPOINTS: PollEndpoints = {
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
