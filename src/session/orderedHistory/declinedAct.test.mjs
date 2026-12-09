/**
 * A YES AND A NO IN THE ORDERED HISTORY.
 *
 * | case                                              | what holds                                                              |
 * |---------------------------------------------------|-------------------------------------------------------------------------|
 * | a commit with an approval                         | `history.at()` and the ordinary reader say `approvedBy`; nothing else   |
 * | a commit with none                                | the act is what it always was                                           |
 * | a declined act                                    | a `refused` act with `declinedBy` (and `reason`), `by` still who asked  |
 * | a declined call that was not one act              | `what` says the tool and its steps, and the sentence says it            |
 * | a version-1 receiver                              | handed none of `approvedBy`, `declinedBy`, `reason` and `what`          |
 * | a declined act that named its call                | the row is unchanged; the checkpoint's `declinedCalls` part keys the identity by row id |
 * | no declined act named a call                      | no part at all                                                          |
 * | a checkpoint with the part                        | restores, and checkpoints again to the same bytes (the log aside)       |
 * | a stored part that is not strict, or names a row that is not a declined act | the checkpoint is refused as inconsistent    |
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { actSentence, openHistoryReader, openOrderedHistory, openValueOmissionReader, restoreOrderedHistory } from 'vizfootprint/session';
import { declineAct } from '../approvedAct.js';
import { makeDashboardDef } from '../dashboard.fixture.js';
import { memoryStore } from './undo/public.fixture.mjs';

const identity = { stream: 'declines', generation: 'one', dataRevision: 'rows' };
const create = () => buildDashboard(makeDashboardDef()).createSession();
const cause = { requestedBy: 'agent', computedBy: 'agent' };
const select = (session, value, options = {}) => session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value, cause }, { as: 'agent', ...options });
const sha = (body) => createHash('sha256').update(body).digest('hex');
/** A checkpoint body without its log: a restore replays the log, and a replayed commit's cause says so. */
const withoutLog = (body) => {
  const { log: _log, ...rest } = JSON.parse(body);
  return JSON.stringify(rest);
};
const yes = { by: 'user', approver: 'reviewer-7' };

/** One approved commit, one plain commit, one declined act that named its call, one that did not, and an ordinary refusal. */
async function written() {
  const history = openOrderedHistory(create(), identity);
  const { session } = history;
  expect((await select(session, 'Work', { approval: yes })).ok).toBe(true);
  expect((await select(session, 'Party')).ok).toBe(true);
  session[declineAct]({ op: 'select', target: 'bar', asked: 'agent', by: 'user', approver: 'reviewer-7', reason: 'not this one', agentCall: { toolCallId: 'call-7', runId: 'run-2' } });
  session[declineAct]({ op: 'analyze', target: 'correlation', asked: 'agent', by: 'system' });
  expect((await select(session, 'Formal', { approval: { by: 'nobody' } })).ok).toBe(false);
  return history;
}
const acts = (history) => Array.from({ length: history.length }, (_, i) => history.at(i));

describe('who approved a commit, in the history', () => {
  it('history.at() says approvedBy only on the commit that holds an approval', async () => {
    const [approved, plain] = acts(await written());
    expect(approved).toMatchObject({ kind: 'select', by: 'agent', computedBy: 'agent', approvedBy: 'user' });
    expect(Object.keys(approved)).toEqual(['id', 'at', 'kind', 'viewId', 'field', 'value', 'by', 'computedBy', 'approvedBy']);
    // the host's label for the approver stays on the record
    expect(JSON.stringify(approved)).not.toContain('reviewer-7');
    expect(Object.keys(plain)).toEqual(['id', 'at', 'kind', 'viewId', 'field', 'value', 'by', 'computedBy']);
    expect(actSentence(approved)).toMatch(/^agent, approved by user: /);
    expect(actSentence(plain)).toMatch(/^agent: /);
  });

  it('sits before the request label on a commit that has both', async () => {
    const history = openOrderedHistory(create(), identity);
    await history.session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause, correlationId: 'turn-1' }, { approval: yes });
    expect(Object.keys(history.at(0)).slice(-3)).toEqual(['computedBy', 'approvedBy', 'correlationId']);
  });
});

describe('a declined act, in the history', () => {
  it('is a refused act that keeps who asked and says who declined, and why', async () => {
    const [, , declined, bare, refused] = acts(await written());
    expect(declined).toMatchObject({ kind: 'refused', op: 'select', code: 'declined', target: 'bar', by: 'agent', declinedBy: 'user', reason: 'not this one' });
    expect(Object.keys(declined).sort()).toEqual(['at', 'by', 'code', 'declinedBy', 'id', 'kind', 'op', 'reason', 'target']);
    expect(bare).toMatchObject({ kind: 'refused', op: 'analyze', code: 'declined', target: 'correlation', by: 'agent', declinedBy: 'system' });
    expect(bare).not.toHaveProperty('reason');
    // an ordinary refusal is what it always was
    expect(Object.keys(refused).sort()).toEqual(['at', 'by', 'code', 'id', 'kind', 'op', 'target']);
    expect(actSentence(declined)).toBe('agent: was declined by user: select on bar, because "not this one"');
    expect(actSentence(bare)).toBe('agent: was declined by system: analyze on correlation');
    expect(actSentence(refused)).toBe('agent: was refused: select (guard-failed)');
    for (const act of [declined, bare]) {
      expect(JSON.stringify(act)).not.toContain('reviewer-7');
      expect(JSON.stringify(act)).not.toContain('call-7');
      expect(act).not.toHaveProperty('agentCall');
    }
  });

  it('a declined call that was not one act says what was declined, in the words of its gap row', async () => {
    const history = openOrderedHistory(create(), identity);
    const { session } = history;
    const gap = session[declineAct]({ op: 'select', asked: 'agent', by: 'user', approver: 'reviewer-7', reason: 'keep', what: 'clear_all, 2 steps' });
    expect(gap.detail).toBe('declined by user ("reviewer-7") — clear_all, 2 steps: "keep"');
    const act = history.at(0);
    expect(act).toMatchObject({ kind: 'refused', op: 'select', code: 'declined', by: 'agent', declinedBy: 'user', reason: 'keep', what: 'clear_all, 2 steps' });
    expect(Object.keys(act).sort()).toEqual(['at', 'by', 'code', 'declinedBy', 'id', 'kind', 'op', 'reason', 'target', 'what']);
    expect(act.target).toBeUndefined();
    expect(actSentence(act)).toBe('agent: was declined by user: clear_all, 2 steps, because "keep"');
    // the ordinary reader delivers it, and the sentence of the delivered act is the same
    const grant = { session, reader: 'reader', revision: 'policy', allows: () => true };
    const reader = openHistoryReader(history, memoryStore(), () => grant);
    expect(reader.qualify()).toBe('ready');
    const [delivered] = JSON.parse(reader.page(reader.issue())).acts;
    expect(delivered).toMatchObject({ declinedBy: 'user', what: 'clear_all, 2 steps' });
    expect(actSentence(delivered)).toBe('agent: was declined by user: clear_all, 2 steps, because "keep"');
    // a checkpoint keeps it, and a restore says the same sentence
    const { body, sha256 } = await history.checkpoint();
    const restored = await restoreOrderedHistory(create, identity, body, sha256);
    expect(actSentence(restored.at(0))).toBe('agent: was declined by user: clear_all, 2 steps, because "keep"');
  });

  it('the ordinary reader delivers both, with nothing named as omitted', async () => {
    const history = await written();
    const grant = { session: history.session, reader: 'reader', revision: 'policy', allows: () => true };
    const reader = openHistoryReader(history, memoryStore(), () => grant);
    expect(reader.qualify()).toBe('ready');
    const page = JSON.parse(reader.page(reader.issue()));
    expect(page.acts.map((act) => act.kind)).toEqual(['select', 'select', 'refused', 'refused', 'refused']);
    expect(page.acts[0]).toMatchObject({ approvedBy: 'user' });
    expect(page.acts[1]).not.toHaveProperty('approvedBy');
    expect(page.acts[2]).toMatchObject({ code: 'declined', by: 'agent', declinedBy: 'user', reason: 'not this one' });
    expect(page.acts[3]).toMatchObject({ code: 'declined', declinedBy: 'system' });
    for (const act of page.acts) expect(act).not.toHaveProperty('omitted');
    expect(JSON.stringify(page)).not.toContain('reviewer-7');
    expect(JSON.stringify(page)).not.toContain('call-7');
  });

  it.each(['native-match', 'native-undo', 'native-link', 'value-omission'])('a %s receiver at version 1 is handed none of the new keys', async (format) => {
    const history = openOrderedHistory(create(), identity, format === 'native-undo' ? { nativeUndo: true } : undefined);
    const { session } = history;
    await select(session, 'Work', { approval: yes });
    session[declineAct]({ op: 'select', target: 'bar', asked: 'agent', by: 'user', reason: 'not this one', what: 'clear_all, 1 step' });
    const endpoint = {};
    const inbox = new Map();
    const consumer = { format, version: 1, receiver: endpoint, currentReceiver: () => endpoint, hasApplied: (id, body) => inbox.get(id) === body, openPartition: (oldKey, key) => oldKey !== key,
      ...(format === 'value-omission' && { inboxId: 'inbox' }) };
    const grant = { session, reader: 'reader', revision: 'policy', proofIdentity: 'proof', allows: () => true, discloseNativeUndo: true,
      decide: () => ({ act: true, value: true, marker: true, reason: true, size: true }) };
    const reader = format === 'value-omission' ? openValueOmissionReader(history, memoryStore(), () => grant, consumer) : openHistoryReader(history, memoryStore(), () => grant, undefined, consumer);
    let state;
    do state = reader.qualify(); while (state === 'pending');
    expect(state).toBe('ready');
    const page = JSON.parse(reader.page(reader.issue()));
    expect(page.status).toBe('ready');
    expect(page.acts.map((act) => act.kind)).toEqual(['select', 'refused']);
    for (const act of page.acts) for (const key of ['approvedBy', 'declinedBy', 'reason', 'what', 'omitted']) expect(act).not.toHaveProperty(key);
    // the refused act is the shape version 1 gave a refusal
    expect(Object.keys(page.acts[1]).sort()).toEqual(['at', 'by', 'code', 'id', 'kind', 'op', 'target']);
  });
});

describe('the call a declined act was asked in is kept beside its row', () => {
  it('writes one part keyed by the row id, through a checkpoint and a restore', async () => {
    const history = await written();
    const { body, sha256 } = await history.checkpoint();
    const data = JSON.parse(body);
    const declined = data.entries.filter((row) => row.kind === 'refused' && row.code === 'declined');
    expect(declined).toHaveLength(2);
    for (const row of declined) expect(row).not.toHaveProperty('agentCall');
    expect(data.declinedCalls).toEqual({ [declined[0].id]: { toolCallId: 'call-7', runId: 'run-2' } });
    expect(data).not.toHaveProperty('moveCalls');
    // the gap rows ride the checkpoint, the host's label in the one that had it
    expect(data.gaps.map((gap) => gap.code)).toEqual(['declined', 'declined', 'guard-failed']);
    expect(data.gaps[0].detail).toBe('declined by user ("reviewer-7"): "not this one"');

    const cold = await restoreOrderedHistory(create, identity, body, sha256);
    expect(withoutLog((await cold.checkpoint()).body)).toBe(withoutLog(body));
    expect(cold.session.log.records[0].approval).toEqual(yes);
    expect(acts(cold)).toEqual(acts(history));
    expect(cold.session.gaps()).toEqual(history.session.gaps());
  });

  it('writes no part when no declined act named a call, and none for a history with no decline', async () => {
    const history = openOrderedHistory(create(), identity);
    await select(history.session, 'Work');
    expect(JSON.parse((await history.checkpoint()).body)).not.toHaveProperty('declinedCalls');
    history.session[declineAct]({ op: 'select', target: 'bar', asked: 'agent', by: 'user' });
    const { body, sha256 } = await history.checkpoint();
    expect(JSON.parse(body)).not.toHaveProperty('declinedCalls');
    expect(body).not.toContain('agentCall');
    const cold = await restoreOrderedHistory(create, identity, body, sha256);
    expect(withoutLog((await cold.checkpoint()).body)).toBe(withoutLog(body));
  });

  it('a move and a declined act each keep their own part', async () => {
    const history = openOrderedHistory(create(), identity);
    const { session } = history;
    await select(session, 'Work');
    await select(session, 'Party');
    expect(session.seek(session.log.records[0].id, 'agent', { agentCall: { toolCallId: 'move-1' } }).ok).toBe(true);
    session[declineAct]({ op: 'select', target: 'bar', asked: 'agent', by: 'user', agentCall: { toolCallId: 'ask-1' } });
    const { body, sha256 } = await history.checkpoint();
    const data = JSON.parse(body);
    const seek = data.entries.find((row) => row.kind === 'seek');
    const declined = data.entries.find((row) => row.kind === 'refused');
    expect(data.moveCalls).toEqual({ [seek.id]: { toolCallId: 'move-1' } });
    expect(data.declinedCalls).toEqual({ [declined.id]: { toolCallId: 'ask-1' } });
    const cold = await restoreOrderedHistory(create, identity, body, sha256);
    expect(withoutLog((await cold.checkpoint()).body)).toBe(withoutLog(body));
  });

  it('a stored part that is not strict, or names a row that is not a declined act, refuses the checkpoint', async () => {
    const history = await written();
    const data = JSON.parse((await history.checkpoint()).body);
    const rowId = Object.keys(data.declinedCalls)[0];
    const commitId = data.entries.find((row) => row.kind === 'commit').id;
    const refusedId = data.entries.find((row) => row.kind === 'refused' && row.code !== 'declined').id;
    const tampered = (change) => {
      const copy = structuredClone(data);
      change(copy);
      const body = JSON.stringify(copy);
      return restoreOrderedHistory(create, identity, body, sha(body));
    };
    for (const change of [
      (d) => { d.declinedCalls[rowId] = { toolCallId: '' }; },
      (d) => { d.declinedCalls[rowId] = { toolCallId: 'c', note: 'x' }; },
      (d) => { d.declinedCalls[rowId] = null; },
      (d) => { d.declinedCalls = { [commitId]: { toolCallId: 'c' } }; },
      (d) => { d.declinedCalls = { [refusedId]: { toolCallId: 'c' } }; },
      (d) => { d.declinedCalls = { 'no-such-row': { toolCallId: 'c' } }; },
      (d) => { d.declinedCalls = JSON.parse('{"__proto__":{"toolCallId":"c"}}'); },
      (d) => { d.declinedCalls = {}; },
      (d) => { d.declinedCalls = [{ toolCallId: 'c' }]; },
      (d) => { d.declinedCalls = null; },
      (d) => { d.entries.find((row) => row.id === rowId).code = 'guard-failed'; },
    ]) await expect(tampered(change)).rejects.toThrow('ordered checkpoint is inconsistent');
  });
});
