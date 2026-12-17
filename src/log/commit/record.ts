import type { SelectionRejection, ActorMeta } from '../../selection/index.js';
import type { AgentCallIdentity } from '../agentCall.js';
import type { Approval } from '../approval.js';
import type { Cause } from '../../cause/index.js';
import type { ClearedSelection } from '../clears.js';

/**
 * Thrown by `commit()` in its JUDGE phase when the selection port cannot mint
 * the clause — a shape the engine refuses, or a source it does not know.
 * Carries the port's typed rejection. No record and no clause has moved when
 * it is thrown; the commit's SOURCE, though, is already registered (the
 * registry lookup precedes the mint, so the port can be handed a registry
 * identity to judge) — only the PAIR-KIND `fields` refusal (`'cell'`, `'neighbourhood'`) precedes
 * registration.
 */
export class ClauseRejectedError extends Error {
  readonly rejection: SelectionRejection;
  constructor(rejection: SelectionRejection) {
    super(`vizfootprint log: the ${rejection.engine} selection port refused the clause (${rejection.reason})${rejection.detail === undefined ? '' : `: ${rejection.detail}`}`);
    this.name = 'ClauseRejectedError';
    this.rejection = rejection;
  }
}

/** The serializable commit — one interaction's worth of clause + provenance. */
export interface CommitRecord {
  /**
   * Stable commit id.
   *
   * THE IDENTITY LAW: an id is unique **per dashboard**, not per session. The
   * counter that mints it lives on the dashboard runtime beside the other
   * shared stores (saved pictures, bookmarks), so two sessions opened on one
   * `buildDashboard` can never mint the same id. A session's own log therefore
   * has GAPS in its numbering (session A holds `s1, s3`, session B holds
   * `s2, s4`) — that is correct and expected: nothing reads an id as a
   * position, and `ts` already carries order. See src/log/README.md.
   */
  readonly id: string;
  /** Parent commit id, or null for a root. Enables branching timelines (R8). */
  readonly parent: string | null;
  /**
   * Optional cross-tier join key (x3 / R10): ties this commit to a
   * correlated event in another tier (agent tool call, kernel run, …).
   * First-class field — NOT the commit `id`. Before this field existed the
   * x3 spike overloaded `id` as the join key (id === correlationId), which
   * conflated "this commit's own identity" with "the cross-tier address to
   * find it by". Independent concerns: `id` must stay unique per log entry
   * (parent-pointer chaining relies on it); `correlationId` may be shared,
   * absent, or reused by a caller's own scheme.
   */
  readonly correlationId?: string;
  /** Trusted execution identity, never taken from model-authored tool arguments. */
  readonly agentCall?: AgentCallIdentity;
  /**
   * Who approved this act, as the HOST stated it beside the act (`../approval.ts`): the library verifies nobody.
   * Absent when the host stated none, so a commit nobody approved keeps the bytes it always had. A rebuild of the
   * same log keeps it; a new act that replays this one does not carry it.
   */
  readonly approval?: Approval;
  /** Registry key that resolves to the clause `source` identity on replay. */
  readonly viewId: string;
  /** Serializable actor metadata so a fresh registry can rebuild the source. */
  readonly actorMeta: ActorMeta;
  /**
   * Which clause factory to reconstruct with (`'cell'` = the D30 compound;
   * `'match'` = the SET-1 IN-list, its value a `MatchValue`;
   * `'neighbourhood'` = the packet-5 walk, its value a `NeighbourhoodValue`
   * — the QUESTION (seed, derivation, hops, and `to` for a path) recorded
   * with its ANSWER (the walked ids), and its `fields` the edges table's two
   * endpoint columns).
   */
  readonly kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';
  /**
   * Column / expression the clause filters on — for the ONE-column kinds. For
   * the TWO-column kinds (`'cell'`, `'neighbourhood'` — `src/data`'s
   * `PAIR_CLAUSE_KINDS`) this slot carries the DISPLAY-ONLY joint label:
   * `cellFieldLabel`'s "price × category", `neighbourhoodFieldLabel`'s
   * "source ↔ target". The authoritative pair rides `fields`, always.
   */
  readonly field: string;
  /**
   * The selected value (must be JSON-serializable). For `kind: 'cell'` this
   * is the two-sided pair `[x side, y side]` (each side an interval
   * `[lo, hi]` or a point value), or `null` for a cleared cell. For
   * `kind: 'neighbourhood'` it is the walk's whole record —
   * `{ seed, derivation, hops, to?, ids }`, where `hops` may be `null` (a
   * path that found none) and `to` rides only on a path — or `null` for a
   * cleared one.
   */
  readonly value: unknown;
  /**
   * The TWO-column kinds only — the pair the `field` slot cannot hold: a
   * cell's x side then y side (D30), a neighbourhood's two endpoint columns
   * (packet 5). `commit()` refuses either kind without it.
   */
  readonly fields?: readonly [string, string];
  /** Registry ids whose sources form the cross-filter self-exclusion set. */
  readonly clientViewIds: readonly string[];
  /** Predicate SQL descriptor for verification and replay. "null" means the act has no predicate. */
  readonly predicateSQL: string;
  /** The two-slot cause (+ `replayed:true` once re-emitted by a replay). */
  readonly cause: Cause;
  /** Authoring timestamp (logical ok; not load-bearing). */
  readonly ts: number;
  /**
   * The DATA this commit was true of: table → the source version the engine
   * held when it landed (absent for tables declared inline, which never move).
   * A replay against another version is labelled by comparing this, never
   * silently re-answered.
   */
  readonly data?: Readonly<Record<string, string>>;
  /** JSON tuple of the dashboard revision, default table and chart table when the point or enrolled interval/set was selected. */
  readonly pointSource?: string;
  /** The original commit id for each bookmark cited in this note, captured when the note was written. */
  readonly bookmarkTargets?: Readonly<Record<string, string>>;
  /** Saved condition digests at note creation. No row IDs or condition values. */
  readonly savedSources?: Readonly<Record<string, string>>;
  /**
   * The RESOURCES this commit was true of: name → the version the dashboard
   * held when it landed (absent when the def declares none).
   *
   * A PARALLEL MAP, never folded into `data`, because a resource is not a table
   * (src/source/README.md): a reader that found a structure file's version
   * under `data` would be entitled to think it could ask for its rows. Read
   * back the same way `data` is — a version the resource has since left marks
   * the commit as moved (`../../../ui/src/adapter/sessionView.ts` · `movedSince`).
   */
  readonly resources?: Readonly<Record<string, string>>;
  /**
   * The EXTENT this commit was true of: table → how many rows its `growing`
   * source had accumulated when the commit landed (absent when no table the
   * stamp names declares `arrival: 'growing'` — which is every def written
   * before the tag existed, so a `whole` log is byte-identical).
   *
   * THE LAW THIS FIELD IS: **a number over a growing source states the extent
   * it was computed over, and a commit records the extent it was true of.**
   * That is what turns "we showed you a partial answer" from a lie into a
   * stated claim — a caption reading *1,234 cases* over a growing source with
   * no extent beside it is the defect, not the partial read.
   *
   * A THIRD PARALLEL MAP, never folded into {@link data}, for the reason
   * {@link resources} is not: `data` maps a table to a VERSION STRING a carrier
   * vouched for, and an extent is a COUNT of rows — a reader narrowing one map
   * would have to test the type of its values to find out which question it had
   * asked. And it is not a second field on the source row either: the row moves
   * to the new count when a second reading lands, and this one must not.
   *
   * Read back by `../../session/session.ts` · `extentAt`, which bounds a read
   * behind the cursor to the prefix that existed then.
   */
  readonly extents?: Readonly<Record<string, number>>;
  /**
   * The selections this ONE commit cleared, in the order they were cleared — present only on a commit that clears
   * several selections as one act (a "clear all", `../../session/clearAll.ts`), absent on every other commit, so every
   * record written before it is the bytes it always was. Each entry names a selection as its own clear would (view,
   * kind, field, a pair kind's two columns); the record's own `value` is `null` and its own clause clears nothing
   * anyone selected. The selection port hears one cleared clause per entry. See `../clears.ts`.
   */
  readonly clears?: readonly ClearedSelection[];
}

/** Input to author one commit. `cause` is validated before anything is built. */
export interface CommitInput {
  id: string;
  parent: string | null;
  /** Optional cross-tier join key — see {@link CommitRecord.correlationId}. */
  correlationId?: string;
  agentCall?: AgentCallIdentity;
  /** Who approved the act, as the host stated it — see {@link CommitRecord.approval}. */
  approval?: Approval;
  viewId: string;
  actorMeta: ActorMeta;
  /** The wire's kind vocabulary, owned by {@link CommitRecord.kind} — one union, never a copy of it. */
  kind: CommitRecord['kind'];
  field: string;
  value: unknown;
  /** REQUIRED for the two-column kinds — `'cell'` and `'neighbourhood'` (commit() refuses either without its pair); ignored otherwise. */
  fields?: readonly [string, string];
  cause: Cause;
  /** The data versions this commit is true of; absent = ask the log's `stampData` hook, if any. */
  data?: Readonly<Record<string, string>>;
  /** Optional point source stamp. See {@link CommitRecord.pointSource}. */
  pointSource?: string;
  /** Original bookmark targets. See {@link CommitRecord.bookmarkTargets}. */
  bookmarkTargets?: Readonly<Record<string, string>>;
  /** Original saved condition digests. See {@link CommitRecord.savedSources}. */
  savedSources?: Readonly<Record<string, string>>;
  /** The resource versions this commit is true of; absent = ask the log's `stampResources` hook, if any. */
  resources?: Readonly<Record<string, string>>;
  /** The extents this commit is true of (table → row count); absent = ask the log's `stampExtents` hook, if any. */
  extents?: Readonly<Record<string, number>>;
  /** Defaults to [viewId] — a view excludes only its own clause. The log COPIES it: the record never aliases a caller's array. */
  clientViewIds?: readonly string[];
  ts?: number;
  /** The selections this commit clears as one act — see {@link CommitRecord.clears}. Each view must already be a source of this log. */
  clears?: readonly ClearedSelection[];
}
