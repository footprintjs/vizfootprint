import assert from 'node:assert/strict';

export async function runPointApprovalConsumer(openPointApproval) {
  const owner = openPointApproval({
    data: { items: { key: 'id', rows: [{ id: 'a', category: 'A' }, { id: 'b', category: 'B' }],
      columns: { id: { role: 'identifier' }, category: { role: 'dimension' } } } },
    actors: { chart: { actor: 'user' } },
    encodings: [{ viewId: 'chart', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } }],
  }, { stream: 'consumer-fixture', generation: 'one', dataRevision: 'inline' });
  const { session, agentPort } = owner;
  const point = { verb: 'select', viewId: 'chart', field: 'category' };
  const initial = await session.dispatch({ ...point, value: 'A', cause: { requestedBy: 'user', computedBy: 'user' } });
  assert.equal(initial.ok, true);
  const expiresAt = Date.now() + 60_000;
  const agentCall = { runId: 'fixture-run', toolCallId: 'fixture-select' };
  owner.setWriteGrant({ human: 'operator', expiresAt });
  const { asOf } = await agentPort.call('viz.whats_here');
  const offered = await agentPort.call('viz.dispatch', { ...point, value: 'B', asOf }, agentCall);
  assert.equal(offered.status, 'awaiting-approval');
  const { askId } = offered;
  const decisionId = 'human-approval';
  assert.equal(owner.readAsk(askId).point.value, 'B');
  assert.equal(owner.answer(askId, decisionId, 'approve'), true);
  const landed = await owner.apply(askId, decisionId);
  assert.equal(landed.commit.cause.requestedBy, 'agent');
  assert.equal(landed.commit.parent, initial.commit.id);
  const audit = owner.setAuditGrant({ recipient: 'fixture-audit', expiresAt });
  const receipt = await audit.read(askId, decisionId);
  assert.deepEqual(receipt, { ok: true, status: 'recorded', askId, decisionId, human: 'operator',
    commitId: landed.commit.id, agentCall, requestedBy: 'agent', spent: true });
  assert.equal((await owner.apply(askId, decisionId)).ok, false);
  assert.equal((await agentPort.call('viz.paths', { action: 'switch', name: 'main' })).ok, false);
  owner.setAuditGrant();
  assert.deepEqual(await audit.read(askId, decisionId), { ok: false, reason: 'POINT_APPROVAL_UNAVAILABLE' });
  assert.equal(session.log.records.length, 2);
  return { commitId: receipt.commitId, commits: session.log.records.length, spent: receipt.spent };
}
