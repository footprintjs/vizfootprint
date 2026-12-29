import type { Actor } from '../../../cause/index.js';
import type { AgentCallIdentity, CommitRecord } from '../../../log/index.js';
import { approvalOf, type Approved } from '../../approvedAct.js';
import type { PredicateClause } from '../../../data/index.js';
import { stampCause } from '../../stampCause.js';
import { isEarlierOfferStamp } from '../../offers.js';
import { clearAction, selectionInfoOf } from '../../wire.js';
import { bindPointAppend } from '../../pointApproval/native.js';
import { CLEAR_ALL_SOURCE_META, clearedInForce, nothingToClear, readClearAsk } from '../../clearAll.js';
import { CLEAR_ALL_FIELD, CLEAR_ALL_VIEW_ID } from '../../../branches/index.js';
import type { DispatchAction, DispatchResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { withPublication, notifyAdapter } from './publication.js';
import { offerStamp, positionGuard } from './guards.js';
import { nextId } from './id.js';
import { reject } from './refusal.js';

export function noteCleared(session: LiveSession, viewId: string, clearedBy: string): void {
  const prev = session.activeFilters.get(viewId);
  if (prev === undefined) return;
  // the two live maps are written together (every door, and `rebuildFold`), so a live clause always has its landing commit — read
  // here, BEFORE every caller drops it, so an edge that `leave`s the clause in force finds its travelled sets under the same key
  session.clearedFilters.set(viewId, { clause: prev, clearedBy, landedBy: session.activeFilterCommits.get(viewId)! });
}

/** A clear `by` landed (or a fold reads it): the view's selection drops, and a clear that is not an undo or a making-room remembers what it was. */
export function dropSelection(session: LiveSession, viewId: string, by: CommitRecord): void {
  if (by.cause.revertOf === undefined && by.cause.replacedBy === undefined) noteCleared(session, viewId, by.id); // an undo takes the selection back, it does not "clear" it; nor does a clear that makes room for a saved picture
  session.activeFilters.delete(viewId);
  session.activeFilterCommits.delete(viewId); // a cleared selection is no longer an input dependency
}

/**
 * THE CLEAR FORM OF `select` (`../../clearAll.ts`): what it names, read once, against what is in force HERE. Two or
 * more selections land as ONE commit (`selections:clear`, `CommitRecord.clears`), or nothing; one comes back as
 * the ordinary clear of that one, for the select door to judge and land as it lands every clear; nothing in
 * force, a malformed ask, or (in a session that requires one) a missing offer is refused in a sentence.
 */
export function clearAllFrom(session: LiveSession,
  action: Extract<DispatchAction, { clear: unknown }>,
  intent: DispatchResult['intent'],
  as: Actor | undefined,
  agentCall: AgentCallIdentity | undefined,
  asOf: string | undefined,
  approved: Approved | undefined,
): DispatchResult | Exclude<DispatchAction, { clear: unknown }> {
  const ask = readClearAsk(action.viewId, action.clear);
  if (!ask.ok) return reject(session, 'select', intent, session.gapLedger.file('guard-failed', 'select', ask.issue, CLEAR_ALL_VIEW_ID), as);
  // what is in force is read HERE, so a named position is judged first: a clear read elsewhere clears nothing
  if (asOf !== undefined && isEarlierOfferStamp(asOf)) {
    return reject(session, 'select', intent, session.gapLedger.file('stale-offer', 'select', 'This offer uses the 3.x stamp. Read whats_here again and use its asOf for this position.'), as);
  }
  const moved = positionGuard(session, 'select', undefined, asOf, intent, as);
  if (moved !== null) return moved;
  const inForce = [...session.activeFilters.entries()].map(([viewId, clause]) => selectionInfoOf(viewId, clause));
  const cleared = clearedInForce(inForce, ask.views);
  if (cleared.length === 0) return reject(session, 'select', intent, session.gapLedger.file('guard-failed', 'select', nothingToClear(ask.views), CLEAR_ALL_VIEW_ID), as);
  const correlated = { ...(action.correlationId !== undefined ? { correlationId: action.correlationId } : {}), ...(action.asOf !== undefined ? { asOf: action.asOf } : {}) };
  if (cleared.length === 1) return { ...clearAction(cleared[0]!.viewId, cleared[0] as unknown as PredicateClause, action.cause), ...correlated };
  // an offer is the position's stamp: a clear of several names the position, never one view's voice
  if (session.requireOffer && asOf === undefined) {
    return reject(session, 'select', intent, session.gapLedger.file('stale-offer', 'select', `this session requires the \`asOf\` from whats_here — the current position is ${offerStamp(session)}`), as);
  }
  // what is in force was read above, and nothing is awaited between that read and this commit: it lands where it read
  return withPublication(session, 'select', (publication) => {
    publication.judged();
    const { record } = publication.commit(bindPointAppend(session, action.cause, {
      ...(agentCall !== undefined ? { agentCall } : {}),
      ...approvalOf(approved),
      id: nextId(session),
      parent: session._cursor, // R8 branch-on-act: a clear from a past cursor branches, as every act does
      ...(action.correlationId !== undefined ? { correlationId: action.correlationId } : {}),
      viewId: CLEAR_ALL_VIEW_ID,
      actorMeta: CLEAR_ALL_SOURCE_META, // constant per source — WHO acted lives in the cause
      kind: 'point',
      field: CLEAR_ALL_FIELD,
      value: null,
      clears: cleared,
      cause: stampCause(action.cause, 'select', as),
    }), ({ record: landed, cleared: clauses }) => cleared.forEach((c, i) => notifyAdapter(session, c.viewId, clauses![i]!, 'select', landed.id)));
    session.landed(record);
    for (const c of cleared) dropSelection(session, c.viewId, record);
    return { ok: true, verb: 'select', intent, commit: record };
  });
}
