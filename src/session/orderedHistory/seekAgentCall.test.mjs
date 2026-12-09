/**
 * A MOVE CARRIES ITS CALLER'S IDENTITY, THE WAY A DISPATCH DOES — AND ONLY WHEN GIVEN.
 *
 * | case                                         | what holds                                                              |
 * |----------------------------------------------|-------------------------------------------------------------------------|
 * | seek with `agentCall`                        | the move's row keeps `{ toolCallId, runId? }`, through a checkpoint     |
 * | seek without it                              | the row has no such key, in the shape a move has always been stored in  |
 * | a checkpoint of moves without one            | restores and checkpoints again to the same bytes (the log aside, which a replay marks) |
 * | seek with something that is not an identity  | refused before the cursor moves, in the words a dispatch uses           |
 * | a stored row with a malformed identity       | the checkpoint is refused as inconsistent                               |
 * | an identity on a row that is not a seek      | the checkpoint is refused as inconsistent                               |
 * | the projection and the reader                | neither carries it: it is the record's, as a commit's `agentCall` is    |
 * | a history that pairs moves with path events  | the identity survives its checkpoint too                                |
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { openHistoryReader, openOrderedHistory, restoreOrderedHistory } from 'vizfootprint/session';
import { makeDashboardDef } from '../dashboard.fixture.js';
import { memoryStore } from './undo/public.fixture.mjs';

const identity = { stream: 'moves', generation: 'one', dataRevision: 'rows' };
const create = () => buildDashboard(makeDashboardDef()).createSession();
const cause = { requestedBy: 'user', computedBy: 'user' };
const select = (session, value) => session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value, cause }, { as: 'user' });
const sha = (body) => createHash('sha256').update(body).digest('hex');
/**
 * A checkpoint body without its log. A restore REPLAYS the log, and a replayed
 * commit's cause says so (`replayed: true`) — the existing law — so the log is
 * the one part a second checkpoint writes differently; every other byte, the
 * moves' rows among them, must come back as written.
 */
const withoutLog = (body) => {
  const { log: _log, ...rest } = JSON.parse(body);
  return JSON.stringify(rest);
};

/** A history with three commits and two moves back, the first with the caller's identity and the second without. */
async function moved(options) {
  const history = openOrderedHistory(create(), identity, options);
  const { session } = history;
  for (const value of ['Work', 'Party', 'Formal']) expect((await select(session, value)).ok).toBe(true);
  const [first, second] = session.log.records.map((r) => r.id);
  expect(session.seek(second, 'agent', { agentCall: { toolCallId: 'call-7', runId: 'run-2' } })).toEqual({ ok: true, cursor: second });
  expect(session.seek(first, 'user')).toEqual({ ok: true, cursor: first });
  return history;
}
const entriesOf = (body) => JSON.parse(body).entries;

describe('seek records the caller\'s identity on its move', () => {
  it('keeps it on the row, through a checkpoint and a restore', async () => {
    const history = await moved();
    const { body, sha256 } = await history.checkpoint();
    const seeks = entriesOf(body).filter((row) => row.kind === 'seek');
    expect(seeks[0].agentCall).toEqual({ toolCallId: 'call-7', runId: 'run-2' });
    expect(Object.keys(seeks[1]).sort()).toEqual(['at', 'by', 'id', 'kind', 'to', 'witness']);

    const cold = await restoreOrderedHistory(create, identity, body, sha256);
    expect(withoutLog((await cold.checkpoint()).body)).toBe(withoutLog(body));
  });

  it('keeps a toolCallId alone when no run is named', async () => {
    const history = openOrderedHistory(create(), identity);
    expect((await select(history.session, 'Work')).ok).toBe(true);
    const [first] = history.session.log.records.map((r) => r.id);
    expect(history.session.seek(first, 'agent', { agentCall: { toolCallId: 'call-1' } }).ok).toBe(true);
    expect(entriesOf((await history.checkpoint()).body).at(-1).agentCall).toEqual({ toolCallId: 'call-1' });
  });

  it('survives a history that pairs its moves with path events', async () => {
    const history = await moved({ pathEventOrigins: true });
    const { body } = await history.checkpoint();
    const seek = entriesOf(body).find((row) => row.kind === 'seek');
    expect(seek.agentCall).toEqual({ toolCallId: 'call-7', runId: 'run-2' });
    expect(seek.pathOrigin).toBeDefined();
  });
});

describe('a move made without one is stored as moves always were', () => {
  it('restores and checkpoints again to the same bytes, but for the replayed log', async () => {
    const history = openOrderedHistory(create(), identity);
    const { session } = history;
    for (const value of ['Work', 'Party']) await select(session, value);
    const [first, second] = session.log.records.map((r) => r.id);
    session.seek(first, 'user');
    session.seek(second, 'agent');
    const { body, sha256 } = await history.checkpoint();
    expect(body).not.toContain('agentCall');
    const cold = await restoreOrderedHistory(create, identity, body, sha256);
    const again = await cold.checkpoint();
    expect(withoutLog(again.body)).toBe(withoutLog(body));
    expect(JSON.stringify(entriesOf(again.body))).toBe(JSON.stringify(entriesOf(body)));
    for (const row of entriesOf(body).filter((r) => r.kind === 'seek')) expect(Object.keys(row)).toEqual(['kind', 'to', 'witness', 'at', 'by', 'id']);
  });
});

describe('what is not an identity is refused', () => {
  it.each([
    ['no toolCallId', {}, 'agentCall must carry a non-empty toolCallId'],
    ['a blank toolCallId', { toolCallId: '  ' }, 'agentCall must carry a non-empty toolCallId'],
    ['a blank runId', { toolCallId: 'c', runId: '' }, 'agentCall.runId, if present, must be a non-empty string'],
    ['an unknown key', { toolCallId: 'c', extra: 1 }, 'agentCall carries an unknown key'],
    ['null', null, 'agentCall must carry a non-empty toolCallId'],
  ])('%s: refused before the cursor moves, with a refused row in the history', async (_name, agentCall, detail) => {
    const history = openOrderedHistory(create(), identity);
    const { session } = history;
    await select(session, 'Work');
    await select(session, 'Party');
    const before = session.cursor();
    const [first] = session.log.records.map((r) => r.id);
    const answer = session.seek(first, 'agent', { agentCall });
    expect(answer).toMatchObject({ ok: false, gap: { code: 'guard-failed', op: 'seek', detail, target: first } });
    expect(session.cursor()).toBe(before);
    expect(history.at(history.length - 1)).toMatchObject({ kind: 'refused', op: 'seek', target: first });
  });

  it('a stored row with a malformed identity, or one on a row that is not a seek, refuses the checkpoint', async () => {
    const history = await moved();
    const data = JSON.parse((await history.checkpoint()).body);
    const seek = data.entries.findIndex((row) => row.kind === 'seek');
    const tampered = (change) => {
      const copy = structuredClone(data);
      change(copy.entries);
      const body = JSON.stringify(copy);
      return restoreOrderedHistory(create, identity, body, sha(body));
    };
    await expect(tampered((rows) => { rows[seek].agentCall = { toolCallId: '' }; })).rejects.toThrow('ordered checkpoint is inconsistent');
    await expect(tampered((rows) => { rows[seek].agentCall = { toolCallId: 'c', note: 'x' }; })).rejects.toThrow('ordered checkpoint is inconsistent');
    await expect(tampered((rows) => { rows[seek].kind = 'fork'; })).rejects.toThrow('ordered checkpoint is inconsistent');
  });
});

describe('the projection and the reader leave it with the record', () => {
  it('history.at() and a reader say the move without the identity, and nothing is named as omitted', async () => {
    const history = await moved();
    const at = Array.from({ length: history.length }, (_, i) => history.at(i));
    const seeks = at.filter((act) => act.kind === 'seek');
    expect(seeks).toHaveLength(2);
    for (const act of seeks) expect(act).not.toHaveProperty('agentCall');

    const grant = { session: history.session, reader: 'reader', revision: 'policy', allows: () => true };
    const reader = openHistoryReader(history, memoryStore(), () => grant);
    expect(reader.qualify()).toBe('ready');
    const page = JSON.parse(reader.page(reader.issue()));
    const delivered = page.acts.filter((act) => act.kind === 'seek');
    expect(delivered).toHaveLength(2);
    for (const act of delivered) {
      expect(act).not.toHaveProperty('agentCall');
      expect(act).not.toHaveProperty('omitted');
    }
  });
});
