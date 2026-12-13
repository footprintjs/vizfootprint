/**
 * L1 — the append-only, branch-capable commit log that carries cause-tagged
 * clauses AND can rebuild them onto a fresh selection port with fresh source
 * identity. The port is `SelectionPort` (src/selection): the built-in by
 * default, or the Mosaic adapter when a host hands one in.
 *
 * Promoted verbatim from spikes/x1-replay/log.ts (D17: the proven wire
 * shape). This is the "L0 wire shape" every later layer consumes. It is a
 * thin bespoke JSONL+branch record (see the Q1 evaluation, SPEC.md §10): a
 * clause is NOT serialized as an object graph (impossible — `source` is an
 * identity, `predicate` is an AST). Instead each commit stores the
 * DETERMINISTIC RECIPE (kind, field, value) plus the registry id of its
 * source, so replay reconstructs an identical clause.
 *
 * R# satisfied (SPEC.md §3):
 *  - R2  replay is a MODE — replayLog only ADDS `cause.replayed = true`.
 *  - R5  commits carry DATA-space values (not pixels); replay rebuilds
 *        the data predicate in a fresh selection. Prose has no predicate.
 *  - R8  append-only branching via parent pointers. There is deliberately NO
 *        delete/remove/edit API on the log — enforced by construction, in
 *        three layers (see src/log/README.md, "the trace is tamper-evident"):
 *        (a) the records array is PRIVATE (`#records`); the only way to add
 *        one is `commit()`, which always appends. (b) `records` is a getter
 *        that hands back a FROZEN snapshot, so a reader cannot push, splice
 *        or assign into the log's own array. (c) every appended record is
 *        DEEPLY frozen, so a caller holding a reference cannot rewrite the
 *        record — or its `cause`, its `value`, its `fields`, its
 *        `clientViewIds`, its `actorMeta`, its `data` or its `resources` — after
 *        the fact.
 *        A log coming back off the wire is re-judged by `parseCommitLog`.
 *  - R10 first-class `CommitRecord.correlationId` cross-tier join key.
 *  - R13 commit-on-intent — `commit()` is a single synchronous write; the
 *        log has no batching/debounce path a caller could accidentally rely
 *        on (proven out-of-hot-path at bench/x4).
 */

import { registerRecordIndex } from './recordIndex.js';
import { NativeAppendRefused, registerGuardedWriter, type NativeAppendGuard } from './appendGuard.js';
import { replayInput } from './replayInput.js';
import { citationFields } from './citationFields.js';
import { PROSE_VIEW_PREFIX } from './proseLane.js';
export { replayInput } from './replayInput.js';
export { recordById } from './recordIndex.js';
import { ACTORS, isActor, parseCause, validateCause, type Cause } from '../cause/index.js';
import { copyValue, deepFreeze } from '../detach/index.js';
import { parseAgentCall, type AgentCallIdentity } from './agentCall.js';
export type { AgentCallIdentity } from './agentCall.js';
import { parseApproval, type Approval } from './approval.js';
export type { Approval, StatedApproval } from './approval.js';
import { clearsCarrierProblem, clearsProblems, copyClears, type ClearedSelection } from './clears.js';
export type { ClearedSelection } from './clears.js';
// the PAIR-kind fork is `../data`'s, which owns the clause grammar: one owner, so the next
// two-column kind lands in one place rather than in every replica that asks about a KIND
import { isPairKind } from '../data/types.js';
import {
  SourceRegistry,
  builtinSelection,
  isRejection,
  type ActorMeta,
  type CauseClause,
  type CauseClauseSpec,
  type SelectionPort,
  type SelectionRejection,
} from '../selection/index.js';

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
   * Who approved this act, as the HOST stated it beside the act (`./approval.ts`): the library verifies nobody.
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
   * the commit as moved (`../../ui/src/adapter/sessionView.ts` · `movedSince`).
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
   * Read back by `../session/session.ts` · `extentAt`, which bounds a read
   * behind the cursor to the prefix that existed then.
   */
  readonly extents?: Readonly<Record<string, number>>;
  /**
   * The selections this ONE commit cleared, in the order they were cleared — present only on a commit that clears
   * several selections as one act (a "clear all", `../session/clearAll.ts`), absent on every other commit, so every
   * record written before it is the bytes it always was. Each entry names a selection as its own clear would (view,
   * kind, field, a pair kind's two columns); the record's own `value` is `null` and its own clause clears nothing
   * anyone selected. The selection port hears one cleared clause per entry. See `./clears.ts`.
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



/**
 * A live authoring/replay session: a selection port, the registry that owns
 * its source identities, and the growing commit log. Live authoring and replay
 * both drive `commit()`, so their behavior is identical by construction.
 */
export class CauseSelectionSession {
  /** The selection every commit's clause is stood on. Built-in unless a host handed one in (`mosaicSelection()`). */
  readonly port: SelectionPort;
  readonly registry: SourceRegistry;
  /**
   * THE TRACE. Private, and truly private (`#`, not `private`): a caller
   * cannot reach it through a cast either. `commit()` is the only writer and
   * it only ever pushes.
   */
  readonly #records: CommitRecord[] = [];
  /**
   * The frozen snapshot `records` hands out, rebuilt on the first read after
   * each commit. Undefined = the log moved since the last read.
   */
  #view: readonly CommitRecord[] | undefined;
  /** Duplicate detection and direct lookup share the canonical, frozen records from the append boundary. */
  readonly #byId = new Map<string, CommitRecord>();
  /** Clauses landed by a wider session transition, awaiting its settled publication (a clear of several selections has one per selection after its own). */
  readonly #unpublished = new Map<CommitRecord, readonly CauseClause[]>();
  readonly #publicationQueue: (() => void)[] = [];
  #publishing = false;
  /** Set by the session: the data versions to stamp on every commit that names none (table → version). */
  stampData?: () => Readonly<Record<string, string>> | undefined;
  /** The {@link stampData} twin for declared RESOURCES (name → version) — a separate hook because it is a separate map on the record. */
  stampResources?: () => Readonly<Record<string, string>> | undefined;
  /** The {@link stampData} twin for a GROWING source's EXTENT (table → row count) — a separate hook for the reason it is a separate map ({@link CommitRecord.extents}). */
  stampExtents?: () => Readonly<Record<string, number>> | undefined;
  /**
   * Set by the session: what to do when pushing the clause onto the selection
   * port throws — see {@link commit}'s APPLY phase.
   *
   * The port update is the one OUTBOUND step of a commit: it emits to every
   * listener a host attached (the demo's charts are exactly that), and an
   * engine may relay it further. Third-party code, in other words, and it
   * runs AFTER the record is already on the trace — so a throw from it must
   * never un-land the commit, and must never be swallowed either.
   *
   * This log has no ledger of its own, so it does not invent one: a session
   * installs this hook and files the failure as a typed gap. With no hook
   * installed the error is RETHROWN (the record stays landed) — which is what a
   * bare `CauseSelectionSession` did before this hook existed.
   */
  onSelectionUpdateFailed?: (error: unknown, record: CommitRecord) => void;

  constructor(port: SelectionPort = builtinSelection(), registry = new SourceRegistry()) {
    registerRecordIndex(this, this.#byId);
    registerGuardedWriter(this, (input, guard) => this.#commit(input, { deferPublication: true }, guard));
    this.port = port;
    this.registry = registry;
  }

  /**
   * The trace, as a reader may hold it: a FROZEN array of the records so far.
   *
   * Why an array and not an iterator: every reader in this repo — the fold,
   * `causalChain`, `why`, the FDR stream, the UI adapter — asks the log
   * questions an array answers directly (`.length`, `.find`, `.map`, index
   * access, and being passed to a function typed `readonly CommitRecord[]`).
   * An iterator would buy no extra safety (a frozen array cannot be pushed,
   * spliced or assigned into) and would cost every one of those call sites a
   * spread back into an array.
   *
   * The snapshot is DETACHED, and deliberately so: a reader that holds it
   * across a later `commit()` keeps seeing the log exactly as it was when it
   * asked. That is what a fold wants — a fold is a claim about a moment. Read
   * again to see the moment after.
   *
   * Cost: one array copy on the first read after each commit, then free for
   * every read until the next one. The records inside are shared, which is
   * safe because each is deeply frozen.
   */
  get records(): readonly CommitRecord[] {
    return (this.#view ??= Object.freeze(this.#records.slice()));
  }

  /**
   * Author one commit: reconstruct source identity from the registry, build the
   * cause-tagged clause, append the record, and push the clause onto the live
   * selection. Returns both the record and the live clause.
   *
   * ALL-OR-NOTHING, in two phases (the session law — src/session/README.md,
   * "a dispatch either fully happens or does not happen at all"):
   *
   *  - **JUDGE** — everything that can throw happens here, and no record and
   *    no clause has moved yet: the pair kinds' field-pair refusal, the cause gate,
   *    the registry registration + client lookups, the value copy, minting the
   *    clause on the port (a rejection becomes a {@link ClauseRejectedError}
   *    here), asking the session for the data stamp, rendering `predicateSQL`
   *    and the deep freeze. Any of these throwing leaves the log and the
   *    selection exactly as they were, so the act simply did not happen. The
   *    one thing a refusal past the field-pair check leaves behind is the
   *    registered source — an identity, not an act.
   *  - **APPLY** — pure assignment: push the record, drop the cached snapshot.
   *
   * This ORDER is the fix for a real window. The selection used to be updated
   * the moment the clause existed, several fallible steps BEFORE the record was
   * built and frozen — so a throwing `stampData`, a predicate whose `toString`
   * threw, or a freeze that failed left the live selection standing on a clause
   * with no commit behind it. That is precisely what
   * [`src/detach/README.md`](../detach/README.md) says must be impossible: what
   * is on screen would no longer be derived from the trace.
   */
  commit(input: CommitInput, opts: { deferPublication?: boolean } = {}): { record: CommitRecord; clause: CauseClause; cleared?: readonly CauseClause[] } {
    return this.#commit(input, opts);
  }

  #commit(input: CommitInput, opts: { deferPublication?: boolean }, guard?: NativeAppendGuard): { record: CommitRecord; clause: CauseClause; cleared?: readonly CauseClause[] } {
    const stamps = citationFields(input, true);
    if (typeof stamps === 'string') throw new Error(`vizfootprint log: ${stamps}`);
    const offeredIdentity = input.agentCall;
    const identity = offeredIdentity === undefined ? undefined : copyAgentCall(offeredIdentity);
    const offeredApproval = input.approval;
    const approval = offeredApproval === undefined ? undefined : copyApproval(offeredApproval);
    // ── JUDGE ────────────────────────────────────────────────────────────────
    // An id names ONE commit — the law `parseCommitLog` keeps on the way in, kept here on
    // the way out so a log this library writes is one it can read back.
    if (this.#byId.has(input.id)) {
      throw new Error(`vizfootprint log: commit id "${input.id}" is already on this log — an id names one commit`);
    }
    // D30, widened by packet 5: a PAIR-KIND commit (a cell's axes, a neighbourhood's
    // endpoints) carries its authoritative field PAIR; refusing an absent pair here (not
    // downstream) keeps every replica of the wire (fold, replay, adapter) free to trust
    // `fields` on any pair-kind record. It is the FIRST thing judged so the refusal
    // cannot even register a source.
    if (isPairKind(input.kind) && input.fields === undefined) {
      throw new Error(`vizfootprint log: a ${input.kind} commit needs \`fields\` — the two columns it names together`);
    }
    const cause = validateCause(input.cause); // R12 gate at the log boundary too
    // a clear of several selections names each one well, before any source is registered
    const carrier = input.clears === undefined ? undefined : clearsCarrierProblem(input);
    const clearsIssue = input.clears === undefined ? [] : [...(carrier === undefined ? [] : [carrier]), ...clearsProblems(input.clears)];
    if (clearsIssue.length > 0) throw new Error(`vizfootprint log: ${clearsIssue.join('; ')}`);
    const source = this.registry.register(input.viewId, input.actorMeta);
    const clientViewIds = input.clientViewIds ?? [input.viewId];
    const clients = clientViewIds.map((id) =>
      // client sources must be registered too; default self-client is `source`.
      id === input.viewId ? source : this.registry.require(id),
    );

    // ONE copy, used by BOTH doors. The clause the live selection keeps and
    // the record history keeps must not alias the caller's array either: a
    // caller that goes on filling its own array would otherwise be editing
    // the selection that is already standing.
    const value = copyValue(input.value);

    // Prose keeps its record value for the fold, with no data predicate for the port.
    const selectionValue = input.kind === 'point' && input.viewId.startsWith(PROSE_VIEW_PREFIX) ? null : value;
    const spec: CauseClauseSpec =
      isPairKind(input.kind)
        // `fields!` — the refusal at the top of this method already proved it
        // present; `CommitInput` is one interface rather than a discriminated
        // union, so the compiler cannot carry that proof down here.
        ? { kind: input.kind, source, fields: input.fields!, value: value as never, cause, clients }
        : { kind: input.kind, source, field: input.field, value: selectionValue as never, cause, clients };
    const clause = this.port.clause(spec);
    // WHY throw here and not in the port: a port never throws for a shape (its answer is a union); the
    // log's JUDGE phase is where a refused clause becomes an act that did not happen
    if (isRejection(clause)) throw new ClauseRejectedError(clause);
    // …and one cleared clause per selection a clear of several clears, each on its own view's source (which the
    // selection it clears registered): every view's listeners hear its clear, minted here while nothing has moved
    const cleared = (input.clears ?? []).map((c) => {
      const own = this.registry.require(c.viewId);
      const one: CauseClauseSpec = isPairKind(c.kind)
        ? { kind: c.kind, source: own, fields: c.fields!, value: null as never, cause, clients: [own] }
        : { kind: c.kind, source: own, field: c.field, value: null as never, cause, clients: [own] };
      const minted = this.port.clause(one);
      if (isRejection(minted)) throw new ClauseRejectedError(minted);
      return minted;
    });

    const data = input.data ?? this.stampData?.();
    const resourceVersions = input.resources ?? this.stampResources?.();
    const extents = input.extents ?? this.stampExtents?.();
    const record: CommitRecord = {
      id: input.id,
      parent: input.parent,
      ...(input.correlationId !== undefined && { correlationId: input.correlationId }),
      ...(identity !== undefined && { agentCall: identity }),
      ...(approval !== undefined && { approval }),
      viewId: input.viewId,
      actorMeta: source.meta,
      kind: input.kind,
      field: input.field,
      // EVERY container on the record is BUILT here, never aliased to the
      // caller's arrays/objects — so freezing the record cannot reach back and
      // freeze something the caller is still filling in. `value` matters most
      // and is easiest to miss: a multi-select hands in the array the UI is
      // holding, and without this copy the caller's own array would be frozen
      // under it the moment the commit landed.
      value,
      ...(input.fields !== undefined && { fields: [input.fields[0], input.fields[1]] as [string, string] }),
      clientViewIds: [...clientViewIds],
      // WHY String(): a cleared clause carries predicateSQL `null` (what a Mosaic clause carries as its
      // predicate), and the wire has always spelled that `"null"` — the byte every replay pin compares
      predicateSQL: String(clause.predicateSQL),
      cause,
      ts: input.ts ?? this.#records.length,
      ...(data !== undefined && Object.keys(data).length > 0 && { data: { ...data } }),
      ...stamps,
      // absent when the def declares no resource, so a commit reads byte-identically to one written before resources existed
      ...(resourceVersions !== undefined && Object.keys(resourceVersions).length > 0 && { resources: { ...resourceVersions } }),
      // …and absent when no table declares `arrival: 'growing'`, on the same rule and for the same reason: a whole source has no extent, and inventing one would be the commit claiming what its source never declared
      ...(extents !== undefined && Object.keys(extents).length > 0 && { extents: { ...extents } }),
      ...(input.clears !== undefined && { clears: copyClears(input.clears) }),
    };
    // R8, enforced by construction: once a commit lands, it cannot be edited
    // in place. Only `commit()` ever grows `#records` (always via push, never
    // splice/assign), the array itself is private, and `records` hands out a
    // frozen snapshot of it.
    //
    // The freeze is DEEP, not one level. A one-level `Object.freeze(record)`
    // leaves `record.cause` writable — and the cause is the whole point: the
    // record of WHY. Deep means the cause, the value, the field pair, the
    // client ids, the actor meta and both version maps are all sealed.
    // `deepFreeze` walks plain objects and arrays only, so a `value` that is a
    // class instance is left as it stands (src/detach/README.md says so
    // plainly); every value this library itself commits is plain JSON.
    deepFreeze(record);

    // ── APPLY ────────────────────────────────────────────────────────────────
    // Pure assignment. Nothing between these two lines can fail, so there is no
    // moment at which the record exists and the snapshot still says otherwise.
    if (guard && (!guard.prepare() || !guard.current(record) || this.#byId.has(record.id))) throw new NativeAppendRefused();
    this.#records.push(record);
    this.#byId.set(record.id, record);
    this.#view = undefined; // the log moved: the next `records` read rebuilds the snapshot

    this.#unpublished.set(record, [clause, ...cleared]);
    guard?.appended(record);
    if (opts.deferPublication !== true) this.publish([record]);
    // a clear of several selections also hands back the cleared clause of each, in its order (`clears`)
    return input.clears === undefined ? { record, clause } : { record, clause, cleared };
  }

  /**
   * Publish exactly the records this caller has settled, once each. A batch is
   * queued whole before delivery, so a listener's nested act cannot overtake
   * its remaining effects. There is no ambient transaction across awaits:
   * concurrent session doors can never publish each other's pending records.
   * Bare `commit` publishes immediately; an interaction session defers until
   * its cursor, refs and folds (including materialization) agree with the log.
   */
  publish(records: readonly CommitRecord[], afterPublication?: () => void): void {
    let queued = false;
    for (const record of records) {
      const clauses = this.#unpublished.get(record);
      if (clauses === undefined) continue; // already published, or not this log's record
      this.#unpublished.delete(record);
      this.#publicationQueue.push(() => this.#publishRecord(record, clauses));
      queued = true;
    }
    if (queued && afterPublication !== undefined) this.#publicationQueue.push(afterPublication);
    if (this.#publishing) return;
    this.#publishing = true;
    let failed = false;
    let firstError: unknown;
    try {
      // New effects appended by a listener are visited after this batch. An
      // advancing index keeps a large replay linear, unlike repeated shift().
      for (let i = 0; i < this.#publicationQueue.length; i++) {
        try {
          this.#publicationQueue[i]!();
        } catch (error) {
          if (!failed) { failed = true; firstError = error; }
        }
      }
    } finally {
      this.#publicationQueue.length = 0;
      this.#publishing = false;
    }
    // A bare log still throws a failed observer. Attempt the rest first:
    // records are landed and removing their pending effects would lose them.
    if (failed) throw firstError;
  }

  #publishRecord(record: CommitRecord, clauses: readonly CauseClause[]): void {
    // ── OUTBOUND (not part of the act) ───────────────────────────────────────
    // Pushing the clauses onto the port emits to every listener a host attached
    // (and an engine may relay it on) — third-party code running after the
    // commit is already history. It must not be able to un-land the commit,
    // and it must not be swallowed either: see {@link onSelectionUpdateFailed}.
    // Every clause of the record is pushed (a clear of several selections has
    // one per view); a failure is reported ONCE for the record, with the first
    // error, so one commit is never filed as several gaps.
    let failed = false;
    let firstError: unknown;
    for (const clause of clauses) {
      try {
        this.port.update(clause);
      } catch (error) {
        if (!failed) { failed = true; firstError = error; }
      }
    }
    if (!failed) return;
    if (this.onSelectionUpdateFailed === undefined) throw firstError;
    this.onSelectionUpdateFailed(firstError, record);
  }
}

/** Serialize a commit log to a portable JSON string. */
export function serializeLog(records: readonly CommitRecord[]): string {
  return JSON.stringify(records);
}

/**
 * The keys a CommitRecord may carry. Anything else is smuggled, and refused.
 *
 * ADDING A FIELD TO {@link CommitRecord} MEANS ADDING IT HERE, and to
 * `recordProblems` (what makes it valid) and `rebuildRecord` (the data-only
 * rebuild). Miss this list and a log written by the new code is refused by the
 * same code reading it back; miss the rebuild and the field is silently
 * dropped on the way in.
 */
const RECORD_KEYS = new Set([
  'id', 'parent', 'correlationId', 'agentCall', 'approval', 'viewId', 'actorMeta', 'kind', 'field',
  'value', 'fields', 'clientViewIds', 'predicateSQL', 'cause', 'ts', 'data',
  'pointSource', 'bookmarkTargets', 'savedSources', 'resources', 'extents', 'clears',
]);

/**
 * The kinds a commit's wire may carry, as a total map over
 * {@link CommitRecord.kind} — so ADDING A KIND TO THAT UNION MEANS ADDING IT
 * HERE, and the compiler says so. Miss this list and a log written by the new
 * code is refused by the same code reading it back (`recordProblems`), which is
 * the RECORD_KEYS hazard one axis along.
 */
const KINDS_ON_THE_WIRE: Record<CommitRecord['kind'], true> = {
  point: true, interval: true, cell: true, match: true, neighbourhood: true,
};

const RECORD_KINDS: ReadonlySet<string> = new Set(Object.keys(KINDS_ON_THE_WIRE));

/** The result of a non-throwing log parse (mirrors L0 `parseCause`). */
export type CommitLogParseResult =
  | { ok: true; records: CommitRecord[] }
  | { ok: false; problems: string[] };

/**
 * Thrown by `deserializeLog` when a payload is not a well-formed commit log.
 * Carries every problem found with the FIRST bad record, so the message is a
 * sentence a person can act on — never a bare `throw new Error('bad log')`.
 */
export class CommitLogParseError extends Error {
  readonly problems: readonly string[];
  constructor(problems: readonly string[]) {
    super(`invalid commit log: ${problems.join('; ')}`);
    this.name = 'CommitLogParseError';
    this.problems = problems;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

function copyAgentCall(raw: AgentCallIdentity): AgentCallIdentity {
  const parsed = parseAgentCall(raw);
  if (!parsed.ok) throw new Error(`vizfootprint log: ${parsed.detail}`);
  return parsed.identity!;
}

/** The approval a record keeps: judged and copied by the one rule (`./approval.ts`), or the log refuses the commit. */
function copyApproval(raw: Approval): Approval {
  const parsed = parseApproval(raw);
  if (!parsed.ok) throw new Error(`vizfootprint log: ${parsed.detail}`);
  return parsed.approval!;
}

/** Everything wrong with ONE record's shape, in reading order. Empty = well-formed. */
function recordProblems(raw: unknown): string[] {
  const problems: string[] = [];
  if (!isPlainObject(raw)) return ['a commit must be a plain object'];

  for (const key of Object.keys(raw)) {
    if (!RECORD_KEYS.has(key)) problems.push(`unknown key "${key}"`);
  }
  if (typeof raw.id !== 'string' || raw.id.length === 0) problems.push('id must be a non-empty string');
  if (!('parent' in raw)) problems.push('missing parent (use null for a root commit)');
  else if (raw.parent !== null && (typeof raw.parent !== 'string' || raw.parent.length === 0)) {
    problems.push('parent must be a commit id or null');
  }
  if ('correlationId' in raw && typeof raw.correlationId !== 'string') {
    problems.push('correlationId, if present, must be a string');
  }
  if ('agentCall' in raw) {
    const identity = parseAgentCall(raw.agentCall);
    if (!identity.ok) problems.push(identity.detail);
  }
  if ('approval' in raw) {
    const approval = parseApproval(raw.approval);
    if (!approval.ok) problems.push(approval.detail);
  }
  if (typeof raw.viewId !== 'string' || raw.viewId.length === 0) problems.push('viewId must be a non-empty string');

  if (!isPlainObject(raw.actorMeta)) problems.push('actorMeta must be an object');
  else {
    const meta = raw.actorMeta;
    if (!isActor(meta.actor)) problems.push(`actorMeta.actor must be one of ${ACTORS.join('|')}`);
    if ('label' in meta && typeof meta.label !== 'string') problems.push('actorMeta.label, if present, must be a string');
    if ('does' in meta && typeof meta.does !== 'string') problems.push('actorMeta.does, if present, must be a string');
  }

  if (typeof raw.kind !== 'string' || !RECORD_KINDS.has(raw.kind)) {
    problems.push(`kind must be one of ${[...RECORD_KINDS].join('|')}`);
  }
  if (typeof raw.field !== 'string') problems.push('field must be a string');

  // `value` is the ONE field whose absence is not a refusal: JSON has no
  // `undefined`, so a commit whose value was undefined comes back with the key
  // gone. Any type is legal here — the value is inert data, like `intent`.
  const hasFields = 'fields' in raw;
  if (hasFields && !(Array.isArray(raw.fields) && raw.fields.length === 2 && isStringArray(raw.fields))) {
    problems.push('fields, if present, must be exactly two column names');
  }
  if (typeof raw.kind === 'string' && isPairKind(raw.kind) && !hasFields) {
    problems.push(`a ${raw.kind} commit needs \`fields\` — the two columns it names together`);
  }

  if (!isStringArray(raw.clientViewIds)) problems.push('clientViewIds must be an array of view ids');
  if (typeof raw.predicateSQL !== 'string') problems.push('predicateSQL must be a string');

  const cause = parseCause(raw.cause);
  if (!cause.ok) problems.push(...cause.problems.map((c) => `cause: ${c}`));

  if (typeof raw.ts !== 'number' || !Number.isFinite(raw.ts)) problems.push('ts must be a finite number');

  if ('data' in raw) {
    const data = raw.data;
    if (!isPlainObject(data) || !Object.values(data).every((v) => typeof v === 'string')) {
      problems.push('data, if present, must map table name to version string');
    }
  }
  if ('resources' in raw) {
    const resources = raw.resources;
    if (!isPlainObject(resources) || !Object.values(resources).every((v) => typeof v === 'string')) {
      problems.push('resources, if present, must map resource name to version string');
    }
  }
  if ('extents' in raw) {
    const extents = raw.extents;
    // a whole number at or above zero: an extent is a COUNT of rows, and a fraction or a negative one would bound a read to nothing anyone could have read
    if (!isPlainObject(extents) || !Object.values(extents).every((v) => typeof v === 'number' && Number.isInteger(v) && v >= 0)) {
      problems.push('extents, if present, must map table name to a whole row count at or above zero');
    }
  }
  if ('clears' in raw) {
    const carrier = clearsCarrierProblem(raw);
    if (carrier !== undefined) problems.push(carrier);
    problems.push(...clearsProblems(raw.clears));
  }
  return problems;
}

/** Rebuild ONE record data-only, from named fields. Nothing smuggled survives. */
function rebuildRecord(raw: Record<string, unknown>, stamps: Pick<CommitRecord, 'pointSource' | 'bookmarkTargets' | 'savedSources'>): CommitRecord {
  const record: CommitRecord = {
    id: raw.id as string,
    parent: raw.parent as string | null,
    ...(raw.correlationId !== undefined && { correlationId: raw.correlationId as string }),
    ...(raw.agentCall !== undefined && { agentCall: copyAgentCall(raw.agentCall as unknown as AgentCallIdentity) }),
    ...(raw.approval !== undefined && { approval: copyApproval(raw.approval as Approval) }),
    viewId: raw.viewId as string,
    actorMeta: rebuildActorMeta(raw.actorMeta as Record<string, unknown>),
    kind: raw.kind as CommitRecord['kind'],
    field: raw.field as string,
    // copied for the same reason `commit()` copies it: `parseCommitLog` is
    // exported and may be handed live objects, not only `JSON.parse` output
    value: copyValue(raw.value),
    ...('fields' in raw && { fields: [...(raw.fields as string[])] as [string, string] }),
    clientViewIds: [...(raw.clientViewIds as string[])],
    predicateSQL: raw.predicateSQL as string,
    cause: validateCause(raw.cause), // already judged above; this returns the normalized copy
    ts: raw.ts as number,
    ...('data' in raw && { data: { ...(raw.data as Record<string, string>) } }),
    ...stamps,
    ...('resources' in raw && { resources: { ...(raw.resources as Record<string, string>) } }),
    ...('extents' in raw && { extents: { ...(raw.extents as Record<string, number>) } }),
    ...('clears' in raw && { clears: copyClears(raw.clears as ClearedSelection[]) }),
  };
  return deepFreeze(record);
}

function rebuildActorMeta(raw: Record<string, unknown>): ActorMeta {
  return {
    actor: raw.actor as ActorMeta['actor'],
    ...(typeof raw.label === 'string' && { label: raw.label }),
    ...(typeof raw.does === 'string' && { does: raw.does }),
  };
}

/**
 * THE DOOR BACK IN. A commit log arriving from outside this process is judged
 * before anything trusts it — the same R12 firewall discipline `parseCause`
 * applies to a cause, applied to a whole log.
 *
 * Five things are checked, in this order, and the first record that fails
 * stops the parse so the sentence names ONE record rather than a wall of text:
 *
 *  1. every record's SHAPE — required fields present and correctly typed,
 *     no key we do not know, and the `cause` validating through the existing
 *     cause validator;
 *  2. no DUPLICATE ids — the parent-pointer chain is only navigable while an
 *     id names one commit;
 *  3. every PARENT present in the log — a dangling parent is a history with a
 *     hole in it, and the fold would silently stop there;
 *  4. no CYCLES — a parent chain must terminate at a root, or every walk of it
 *     loops forever;
 *  5. records are rebuilt DATA-ONLY from named fields and deeply frozen, so
 *     nothing smuggled through JSON (a `__proto__` own key, an extra property,
 *     a getter) survives the door.
 *
 * Never throws; returns the problems. `deserializeLog` is the throwing twin.
 */
export function parseCommitLog(value: unknown): CommitLogParseResult {
  if (!Array.isArray(value)) return { ok: false, problems: ['log must be a JSON array'] };

  const at = (index: number, raw: unknown): string => {
    const id = isPlainObject(raw) && typeof raw.id === 'string' ? `"${raw.id}"` : '(no id)';
    return `commit #${index} ${id}`;
  };

  const records: CommitRecord[] = [];
  const byId = new Map<string, number>();
  for (const [index, raw] of value.entries()) {
    const problems = recordProblems(raw);
    // ONE sentence, naming the record once and then everything wrong with it
    if (problems.length > 0) return { ok: false, problems: [`${at(index, raw)}: ${problems.join('; ')}`] };
    const stamps = citationFields(raw, false);
    if (typeof stamps === 'string') return { ok: false, problems: [`${at(index, raw)}: ${stamps}`] };
    const record = rebuildRecord(raw as Record<string, unknown>, stamps);
    const first = byId.get(record.id);
    if (first !== undefined) {
      return { ok: false, problems: [`${at(index, raw)}: duplicate id — commit #${first} already has it`] };
    }
    byId.set(record.id, index);
    records.push(record);
  }

  for (const [index, record] of records.entries()) {
    if (record.parent !== null && !byId.has(record.parent)) {
      return { ok: false, problems: [`${at(index, record)}: parent "${record.parent}" is not in the log`] };
    }
  }

  // Cycle check: walk each record's parent chain to a root. `settled` holds the
  // ids already proven to reach one, so the whole sweep stays linear.
  const settled = new Set<string>();
  for (const [index, record] of records.entries()) {
    const walked = new Set<string>();
    let cursor: CommitRecord | undefined = record;
    while (cursor !== undefined && !settled.has(cursor.id)) {
      if (walked.has(cursor.id)) {
        return { ok: false, problems: [`${at(index, record)}: its parent chain loops back to "${cursor.id}" — a commit cannot be its own ancestor`] };
      }
      walked.add(cursor.id);
      cursor = cursor.parent === null ? undefined : records[byId.get(cursor.parent)!];
    }
    for (const id of walked) settled.add(id);
  }

  return { ok: true, records };
}

/**
 * Parse a serialized log back into records, or throw a `CommitLogParseError`
 * whose message names the first bad record. See {@link parseCommitLog} for
 * what is judged and why.
 */
export function deserializeLog(json: string): CommitRecord[] {
  const result = parseCommitLog(JSON.parse(json));
  if (!result.ok) throw new CommitLogParseError(result.problems);
  return result.records;
}

/**
 * Replay a serialized (or in-memory) log onto a FRESH selection port + FRESH
 * registry — the built-in unless a host hands in its own (`mosaicSelection()`
 * puts the replayed clauses on a live Mosaic `Selection`). Every re-emitted
 * commit gets `replayed:true` added to its cause (R2: the two slots are
 * untouched). Returns the rebuilt session; its `records` are the post-replay
 * log.
 *
 * This is the L1 replay: a log rebuilt into a LOG. Replaying one into a
 * SESSION — the fold, the refs, the dashboard's id counters, the derived
 * columns an analysis wrote — is `InteractionSession.replay`, which lands the
 * records through this same translation and then re-performs the acts it can.
 *
 * @param log  serialized JSON string OR an array of records
 * @param order optional commit-id path to walk (branch selection). Defaults to
 *              the log's own order (the linear main line).
 * @param port  the selection port to rebuild onto; a fresh built-in by default.
 */
export function replayLog(
  log: string | readonly CommitRecord[],
  order?: readonly string[],
  port: SelectionPort = builtinSelection(),
): CauseSelectionSession {
  const source = typeof log === 'string' ? deserializeLog(log) : log;
  const byId = new Map(source.map((r) => [r.id, r]));
  const path = order ?? source.map((r) => r.id);

  const session = new CauseSelectionSession(port);
  for (const id of path) {
    const rec = byId.get(id);
    if (!rec) throw new Error(`replay path references unknown commit "${id}"`);
    session.commit(replayInput(rec));
  }
  return session;
}

/**
 * A cause histogram over a log: counts of (requestedBy -> computedBy) pairs.
 * Deliberately EXCLUDES the `replayed` flag and `intent`, so it is invariant
 * across a replay (the R2 check). Keys are `"requestedBy>computedBy"`.
 */
export function causeHistogram(records: readonly CommitRecord[]): Record<string, number> {
  const hist: Record<string, number> = {};
  for (const r of records) {
    const key = `${r.cause.requestedBy}>${r.cause.computedBy}`;
    hist[key] = (hist[key] ?? 0) + 1;
  }
  return hist;
}
