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

import { type SelectionPort, SourceRegistry, type CauseClause, builtinSelection } from '../selection/index.js';
import type { CommitRecord, CommitInput } from './commit/record.js';
import { registerRecordIndex } from './recordIndex.js';
import { registerGuardedWriter, type NativeAppendGuard, NativeAppendRefused } from './appendGuard.js';
import { prepareCommit } from './commit/prepare.js';
import { deserializeLog } from './commit/parse.js';
import { replayInput } from './replayInput.js';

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
   * [`src/detach/README.md`](../../detach/README.md) says must be impossible: what
   * is on screen would no longer be derived from the trace.
   */
  commit(input: CommitInput, opts: { deferPublication?: boolean } = {}): { record: CommitRecord; clause: CauseClause; cleared?: readonly CauseClause[] } {
    return this.#commit(input, opts);
  }

  #commit(input: CommitInput, opts: { deferPublication?: boolean }, guard?: NativeAppendGuard): { record: CommitRecord; clause: CauseClause; cleared?: readonly CauseClause[] } {
    const { record, clause, cleared } = prepareCommit(this, input, this.#byId, this.#records);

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

export { replayInput } from './replayInput.js';
export { recordById } from './recordIndex.js';
export type { AgentCallIdentity } from './agentCall.js';
export type { Approval, StatedApproval } from './approval.js';
export type { ClearedSelection } from './clears.js';
export { ClauseRejectedError } from './commit/record.js';
export type { CommitRecord, CommitInput } from './commit/record.js';
export { serializeLog, parseCommitLog, deserializeLog } from './commit/parse.js';
export { CommitLogParseError } from './commit/validate.js';
export type { CommitLogParseResult } from './commit/validate.js';
