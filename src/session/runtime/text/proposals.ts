import type { Actor, Cause } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import type { Approved } from '../../approvedAct.js';
import {
  PROPOSAL_LANE,
  fillProse,
  PROSE_SENTENCES,
  proseRefuses,
  validateProseRecord,
  type ProseProposal,
  type ProseRecord,
  type ProseSlot,
} from '../../../prose/index.js';
import { stampCause } from '../../stampCause.js';
import type { DispatchResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { withPublication } from '../changes/publication.js';
import { heldGuard } from '../changes/guards.js';
import { effectiveColumnsOf } from '../read/columns.js';
import { tableFor } from '../read/views.js';
import { reject } from '../changes/refusal.js';
import { foldProse, foldProposal } from './fold.js';
import { proseGuards, proseWorld } from './validate.js';
import { landProse } from './land.js';
import { claimChecksHere } from './claims.js';

/** PROPOSE: the record lands in the slot's proposal lane (status open), judged by the same laws — never as the live words. */
export async function doPropose(session: LiveSession, viewId: string, slot: ProseSlot, record: ProseRecord | null, cause: Cause, as: Actor | undefined, intent: DispatchResult['intent'], correlationId: string | undefined, agentCall?: AgentCallIdentity, approved?: Approved): Promise<DispatchResult> {
  return withPublication(session, 'describe', async (publication) => {
    const gap = proseGuards(session, viewId, slot, 'describe');
    if (gap !== null) return reject(session, 'describe', intent, gap, as);
    if (record === null) return reject(session, 'describe', intent, session.gapLedger.file('guard-failed', 'describe', `a proposal for "${viewId}".${slot} needs a record — null is not a proposal`, slot), as);
    const cols = await effectiveColumnsOf(session, tableFor(session, viewId)); // a layer's words are judged against the columns it reads
    if ('rejected' in cols) return reject(session, 'describe', intent, session.gapLedger.file('needs-backend-data', 'describe', cols.rejected, viewId), as);
    const problems = validateProseRecord(viewId, slot, record, proseWorld(session, cols, 'proposal'));
    if (proseRefuses(problems)) return reject(session, 'describe', intent, session.gapLedger.file('guard-failed', 'describe', problems.map((p) => p.sentence).join('; '), slot), as);
    const by = stampCause(cause, 'describe', as).requestedBy;
    const value: ProseProposal = { record, status: 'open', by };
    // an approval's position is judged again here, with nothing awaited before the commit
    const moved = heldGuard(session, 'describe', viewId, approved?.asOf, publication.readAt, intent, as);
    if (moved !== null) return moved;
    const commit = landProse(session, publication, viewId, `${slot}${PROPOSAL_LANE}`, value, cause, as, correlationId, agentCall, approved);
    foldProposal(session, viewId, slot, value, commit.id);
    const proposed = session.proposalsOf(viewId).find((p) => p.slot === slot)!;

    return { ok: true, verb: 'describe', intent, commit, proposed };
  });
}

/** ACCEPT: the open proposal's record lands on the slot with `author.acceptedFrom` = the proposing commit — one commit, and the proposal reads accepted. */
export async function doAccept(session: LiveSession, viewId: string, slot: ProseSlot, proposalId: string, cause: Cause, as: Actor | undefined, intent: DispatchResult['intent'], correlationId: string | undefined, agentCall?: AgentCallIdentity, approved?: Approved): Promise<DispatchResult> {
  return withPublication(session, 'describe', async (publication) => {
    const gap = proseGuards(session, viewId, slot, 'describe');
    if (gap !== null) return reject(session, 'describe', intent, gap, as);
    const open = session.activeProposals.get(viewId)?.get(slot);
    const derived = session.proposalsOf(viewId).find((p) => p.slot === slot)?.status; // accepted is derived from the live words
    if (open === undefined || open.proposal !== proposalId || derived !== 'open') {
      return reject(session, 'describe', intent, session.gapLedger.file('guard-failed', 'describe', fillProse(PROSE_SENTENCES.noProposal, { view: viewId, slot, proposal: proposalId }), slot), as);
    }
    const acceptedBy = stampCause(cause, 'describe', as).requestedBy;
    const record: ProseRecord = { ...open.record, author: { ...open.record.author, acceptedFrom: proposalId, acceptedBy } };
    const table = tableFor(session, viewId); // the same table the propose door judged against — a layer's words are judged against the columns it reads
    const cols = await effectiveColumnsOf(session, table);
    /* v8 ignore next 2 -- an open proposal exists only where the columns could be listed when it was proposed; a provider that answered then and refuses now is a mid-session engine failure this door cannot exercise */
    if ('rejected' in cols) return reject(session, 'describe', intent, session.gapLedger.file('needs-backend-data', 'describe', cols.rejected, viewId), as);
    // an approval's position is judged again here, with nothing awaited before the commit
    const moved = heldGuard(session, 'describe', viewId, approved?.asOf, publication.readAt, intent, as);
    if (moved !== null) return moved;
    const commit = landProse(session, publication, viewId, slot, record, cause, as, correlationId, agentCall, approved);
    foldProse(session, viewId, slot, record);
    const described = session.proseOf(viewId, session.runtime.encoding.facetsOf(table, cols), undefined, await claimChecksHere(session)).find((p) => p.slot === slot)!; // the slot was just set
    const proposed = session.proposalsOf(viewId).find((p) => p.slot === slot)!;

    return { ok: true, verb: 'describe', intent, commit, described, proposed };
  });
}

/** DECLINE: a `declined` value with its reason lands in the lane, answering the open proposal — the words never land. */
export async function doDecline(session: LiveSession, viewId: string, slot: ProseSlot, decline: { readonly proposal: string; readonly reason: string }, cause: Cause, as: Actor | undefined, intent: DispatchResult['intent'], correlationId: string | undefined, agentCall?: AgentCallIdentity, approved?: Approved): Promise<DispatchResult> {
  return withPublication(session, 'describe', async (publication) => {
    const gap = proseGuards(session, viewId, slot, 'describe');
    if (gap !== null) return reject(session, 'describe', intent, gap, as);
    const open = session.activeProposals.get(viewId)?.get(slot);
    const derived = session.proposalsOf(viewId).find((p) => p.slot === slot)?.status;
    if (open === undefined || open.proposal !== decline.proposal || derived !== 'open') {
      return reject(session, 'describe', intent, session.gapLedger.file('guard-failed', 'describe', fillProse(PROSE_SENTENCES.noProposal, { view: viewId, slot, proposal: decline.proposal }), slot), as);
    }
    if (typeof decline.reason !== 'string' || decline.reason.trim().length === 0) {
      return reject(session, 'describe', intent, session.gapLedger.file('guard-failed', 'describe', fillProse(PROSE_SENTENCES.declineReason, { view: viewId, slot }), slot), as);
    }
    const by = stampCause(cause, 'describe', as).requestedBy;
    const value: ProseProposal = { record: open.record, status: 'declined', proposal: decline.proposal, by, reason: decline.reason };
    // nothing was awaited since the act door judged an approval's position, so that judgement still stands at this commit
    const commit = landProse(session, publication, viewId, `${slot}${PROPOSAL_LANE}`, value, cause, as, correlationId, agentCall, approved);
    foldProposal(session, viewId, slot, value, commit.id);
    const proposed = session.proposalsOf(viewId).find((p) => p.slot === slot)!;

    return { ok: true, verb: 'describe', intent, commit, proposed };
  });
}
