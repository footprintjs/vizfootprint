import { PROSE_SLOTS, type ProseProposal, type ProseRecord, type ProseSlot, type ProposalStatus } from '../../../prose/index.js';
import type { LiveSession } from '../state.js';

/** Fold one prose commit: a record sets the slot; null puts the def's own words back (or clears the slot when the def had none). */
export function foldProse(session: LiveSession, viewId: string, slot: ProseSlot, record: ProseRecord | null): void {
  const slots = session.activeProse.get(viewId) ?? new Map<ProseSlot, ProseRecord>();
  if (record !== null) slots.set(slot, record);
  else {
    const declared = session.runtime.prose.get(viewId)?.[slot];
    if (declared !== undefined) slots.set(slot, declared);
    else slots.delete(slot);
  }
  session.activeProse.set(viewId, slots);
}

/** Fold one proposal-lane commit: the latest proposal per slot is the one on the table (a decline carries the id it answers). */
export function foldProposal(session: LiveSession, viewId: string, slot: ProseSlot, value: ProseProposal, commitId: string): void {
  const slots = session.activeProposals.get(viewId) ?? new Map<ProseSlot, ProseProposal & { readonly proposal: string }>();
  slots.set(slot, { ...value, proposal: value.proposal ?? commitId });
  session.activeProposals.set(viewId, slots);
}

/** Every proposal on the table for a view, its status DERIVED: accepted when the slot's live words came from it. */
export function proposalsOf(session: LiveSession, viewId: string): ProposalStatus[] {
  const slots = session.activeProposals.get(viewId);
  if (slots === undefined) return [];
  return PROSE_SLOTS.filter((slot) => slots.has(slot)).map((slot) => {
    const p = slots.get(slot)!;
    const live = session.activeProse.get(viewId)?.get(slot);
    const status: ProposalStatus['status'] = live?.author.acceptedFrom === p.proposal ? 'accepted' : p.status;
    return { slot, proposal: p.proposal, record: p.record, status, by: p.by, ...(p.reason !== undefined ? { reason: p.reason } : {}) };
  });
}
