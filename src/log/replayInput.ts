import { markReplayed } from '../cause/index.js';
import type { CommitInput, CommitRecord } from './log.js';

/**
 * THE ONE TRANSLATION from a landed record back to the input that re-lands it.
 *
 * Every field rides verbatim and the id is kept, so a bookmark, a saved
 * picture or a prose ref that names a commit id still resolves after the
 * replay. The single difference is R2's additive marker on the cause.
 *
 * It is a function rather than a shape written out at each call site because
 * there are two call sites — {@link replayLog}, which rebuilds a log into a
 * FRESH selection, and the session's own `replay`, which rebuilds one into a
 * whole session (fold, refs, stores, derived columns). Two hand-kept copies of
 * "how a record re-lands" is exactly the drift this folder has laws about:
 * they would agree until a field was added to {@link CommitRecord}, and then
 * one of the two replays would silently drop it.
 *
 * Not on the barrel: no importer outside this package has asked for it
 * (PACKAGING.md, Law 2). The session takes the intra-package path.
 */
export function replayInput(rec: CommitRecord): CommitInput {
  return {
    id: rec.id,
    parent: rec.parent,
    // Preserve the cross-tier join key verbatim — a replayed commit still
    // answers to the same correlationId (no markReplayed analog: the key
    // is an ADDRESS, not provenance).
    ...(rec.correlationId !== undefined && { correlationId: rec.correlationId }),
    ...(rec.agentCall !== undefined && { agentCall: rec.agentCall }),
    // …and who approved the act: a rebuild of the same log keeps what the host stated of it. A NEW act that
    // replays this one (a bring-over, an adopted path) is dispatched afresh and carries none: the approver
    // approved the original act, not the replay.
    ...(rec.approval !== undefined && { approval: rec.approval }),
    viewId: rec.viewId,
    actorMeta: rec.actorMeta,
    kind: rec.kind,
    field: rec.field,
    value: rec.value,
    // D30: a pair-kind record's authoritative field pair — a cell's axes, a
    // neighbourhood's endpoints — replays verbatim.
    ...(rec.fields !== undefined && { fields: rec.fields }),
    // the data a commit was true of is provenance: it replays verbatim (commit() prefers an explicit `data` over the hook)
    ...(rec.data !== undefined && { data: rec.data }),
    ...(rec.pointSource !== undefined && { pointSource: rec.pointSource }),
    ...(rec.bookmarkTargets !== undefined && { bookmarkTargets: rec.bookmarkTargets }),
    ...(rec.savedSources !== undefined && { savedSources: rec.savedSources }),
    // …and the resources it was true of, on the same reasoning and through the same door
    ...(rec.resources !== undefined && { resources: rec.resources }),
    // …and the extent it was true of, which is provenance in exactly the same sense
    ...(rec.extents !== undefined && { extents: rec.extents }),
    clientViewIds: rec.clientViewIds,
    // …and the selections a clear of several cleared, so a replay clears every one again in its one commit
    ...(rec.clears !== undefined && { clears: rec.clears }),
    cause: markReplayed(rec.cause), // R2: additive replay marker
    ts: rec.ts,
  };
}
