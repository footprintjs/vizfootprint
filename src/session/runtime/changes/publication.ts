import { changed } from '../../../def/changeSignal.js';
import type { CommitRecord } from '../../../log/index.js';
import { landed as recordLanding, prepareUndoLanding } from '../../orderedHistory/recording.js';
import type { UndoOperation } from '../../orderedHistory/undo/operation.js';
import type { CauseClause } from '../../../selection/index.js';
import type { DispatchVerb } from '../../../def/types.js';
import { messageOf } from '../../gapLedger.js';
import { noteLanding } from '../../landedThrow.js';
import { PublicationScope } from '../../publicationScope.js';
import { BranchRefs } from '../../../branches/index.js';
import type { GapOp } from '../../types.js';
import type { LiveSession } from '../state.js';
import { seekTo } from '../navigation/move.js';

/**
 * Advance BOTH pointers to a freshly-landed commit. After any act the active
 * branch tip and the cursor coincide: a branch-on-act (an act from a past
 * cursor) makes the new sibling lineage the active branch (R8 ruling — "the
 * active branch becomes the new lineage"). BR-1: the commit is also routed
 * through the refs — act-at-tip advances the current ref; act-while-detached
 * auto-creates a NAMED ref (today's branch-on-act, now named) — journaled.
 */
export function landed(session: LiveSession, record: CommitRecord): void { landRecord(session, record); }

export function landRecord(session: LiveSession, record: CommitRecord, operation?: UndoOperation): void {
  // Ref routing reads its own HEAD, not these pointers. The assignments in
  // finally keep an already-landed record visible even if routing fails;
  // the owning publication scope then repairs the current fold and reports
  // the failure before attempting its outward effects.
  let routed: ReturnType<BranchRefs['noteCommit']> | undefined;
  const attached = operation && session._head === session._cursor && session._cursor === record.parent ? session.refs.currentBranch() : null;
  const undo = prepareUndoLanding(session, record, operation, attached, attached === null ? undefined : session.refs.tipOf(attached));
  try {
    routed = session.refs.noteCommit(record);
  } finally {
    // The record is already immutable history even if ref routing fails.
    // Failure finalization folds this current head before announcing it.
    session._head = session._cursor = record.id;
    const proved = undo && routed?.name === undo.ref && session.refs.currentBranch() === undo.ref && session.refs.tipOf(undo.ref) === record.id;
    recordLanding(session, record, routed && !routed.created, operation, proved ? undo : undefined);
  }
}

/** One owner/finally rule for every semantic door, including async replay. */
export function withPublication<T>(session: LiveSession, op: GapOp, operation: (publication: PublicationScope) => T, restoreHead = false): T {
  // the position this invocation opens at is the one its reads are of (`heldGuard`)
  const publication = new PublicationScope(session.log, session._cursor);
  if (restoreHead) session._replaying = true;
  return publication.run(() => operation(publication), [
    (failure) => {
      if (failure !== undefined && publication.hasRecords) {
        const row = session.gapLedger.file('effect-failed', op, `commit ${publication.lastRecord!.id} landed, but completing the invocation threw: ${messageOf(failure.error)}`, publication.lastRecord!.id);
        noteLanding(row, failure.error, publication.recordIds);
      }
    },
    (failure) => {
      if (publication.hasRecords && (failure !== undefined || restoreHead)) {
        // Replay owns its temporary walk; an ordinary background act does
        // not own a human's later choice to seek somewhere else.
        if (restoreHead) seekTo(session, session._head!);
        else session.rebuildFold(session._cursor);
      }
    },
    // Replay can file gaps and land many records. Read its final position once.
    () => {
      if (restoreHead) session._replaying = false;
      if (publication.hasRecords || op === 'replay') changed(session);
    },
  ], (cleanupError) => {
    session.gapLedger.file('effect-failed', op, `commit ${publication.lastRecord!.id} landed, but finalizing its publication also threw: ${messageOf(cleanupError)}`, publication.lastRecord!.id);
  });
}

/**
 * Tell a mounted view its clause changed — an OUTBOUND effect, never part of
 * the act (R3 inbound render).
 *
 * An adapter is third-party code. It used to be called bare, at the end of
 * the dispatch: an adapter that threw took the whole dispatch down AFTER the
 * commit had landed and the active filters had moved, so the caller was told
 * the act failed when it had, in fact, entirely happened — and the rail, the
 * fold and the log all disagreed with the exception the caller saw.
 *
 * So it is outside the transaction now, and its failure is a typed gap (R14)
 * naming the act, the view, and what the adapter said. The act stands. A
 * dashboard whose chart failed to redraw is a dashboard with a stale picture
 * on it; a dashboard that swallowed the commit would be one whose picture is
 * not derived from the trace at all.
 */
export function notifyAdapter(session: LiveSession, viewId: string, clause: CauseClause, verb: DispatchVerb, commitId: string): void {
  const adapter = session.adapters.get(viewId);
  if (adapter?.applyClause === undefined) return;
  try {
    adapter.applyClause(clause);
  } catch (error) {
    session.gapLedger.file('effect-failed', verb, `commit ${commitId} landed, but the mounted adapter for view "${viewId}" threw while re-rendering it: ${messageOf(error)}`, viewId);
  }
}
