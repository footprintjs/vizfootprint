import { expect } from 'vitest';
import { openPointApproval } from 'vizfootprint/agent';
import { definition } from '../../../test/column-history.consumer.mjs';

export const unavailable = { ok: false, reason: 'POINT_APPROVAL_UNAVAILABLE' };
export const humanCause = { requestedBy: 'user', computedBy: 'user' };
export const agentCall = { runId: 'approval-test', toolCallId: 'choose-point' };
export const pick = value => ({ verb: 'select', viewId: 'incidents', field: 'category', value });

export async function fixture() {
  const owner = openPointApproval(definition(), { stream: 'test', generation: 'one', dataRevision: 'fixture' });
  const { session, history, agentPort } = owner;
  expect((await session.dispatch({ ...pick('A'), cause: humanCause })).ok).toBe(true);
  owner.setWriteGrant({ human: 'approver', expiresAt: Date.now() + 10_000 });
  const ask = async (args = pick('B'), context = agentCall) => {
    const { asOf } = await agentPort.call('viz.whats_here');
    return agentPort.call('viz.dispatch', { ...args, asOf }, context);
  };
  const approved = async (decisionId = 'decision') => {
    const reply = await ask();
    expect(reply.status).toBe('awaiting-approval');
    expect(owner.readAsk(reply.askId)).toMatchObject({ point: { table: 'cases', value: 'B' }, agentCall });
    expect(owner.answer(reply.askId, decisionId, 'approve')).toBe(true);
    return [reply.askId, decisionId];
  };
  const snapshot = () => ({ count: session.log.records.length, head: session.head, cursor: session.cursor(),
    paths: session.paths(), witness: history.witness(history.length) });
  const audit = options => owner.setAuditGrant({ recipient: 'auditor', expiresAt: Date.now() + 10_000, ...options });
  return { owner, session, history, agentPort, ask, approved, audit, snapshot };
}
