/**
 * A MOVE NAMES ITS CALLER — KEPT BESIDE THE ROWS, NEVER ON ONE.
 *
 * | case                                         | what holds                                                              |
 * |----------------------------------------------|-------------------------------------------------------------------------|
 * | seek with `agentCall`                        | the row stays `{kind:'seek', to, …}`; the checkpoint's `moveCalls` part keys the identity by row id |
 * | seek without it                              | no part at all: the checkpoint is byte for byte what it always was      |
 * | a checkpoint with the part                   | restores, and checkpoints again to the same bytes (the log aside, which a replay marks) |
 * | seek with something that is not an identity  | refused before the cursor moves, in the words a dispatch uses           |
 * | a stored identity that is not strict         | the checkpoint is refused as inconsistent                               |
 * | a key naming no seek row, an empty part      | the checkpoint is refused as inconsistent                               |
 * | the projection and the reader                | neither carries it                                                      |
 * | a history that pairs moves with path events  | the identity survives its checkpoint too                                |
 * | the previous release restores the checkpoint | it restores, reads every act, never projects the identity, and loses the part at its next checkpoint |
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import * as current from 'vizfootprint/session';
import { openHistoryReader, openOrderedHistory, restoreOrderedHistory } from 'vizfootprint/session';
import { makeDashboardDef } from '../dashboard.fixture.js';
import { memoryStore } from './undo/public.fixture.mjs';

// The ordinary suite runs the rolled-back worker on this build. Supply the previous package's public entries
// (as `./nativeMatchUpgrade.test.mjs` does) to run it on the real previous release.
const legacy = process.env.VIZ_PREVIOUS_SESSION_ENTRY
  ? await import(/* @vite-ignore */ process.env.VIZ_PREVIOUS_SESSION_ENTRY) : current;
const legacyBuild = process.env.VIZ_PREVIOUS_DEF_ENTRY
  ? (await import(/* @vite-ignore */ process.env.VIZ_PREVIOUS_DEF_ENTRY)).buildDashboard : buildDashboard;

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
const SEEK_KEYS = ['at', 'by', 'id', 'kind', 'to', 'witness'];

describe('seek keeps the caller\'s identity beside its move', () => {
  it('writes one part keyed by the row id, the row as it always was, through a checkpoint and a restore', async () => {
    const history = await moved();
    const { body, sha256 } = await history.checkpoint();
    const seeks = entriesOf(body).filter((row) => row.kind === 'seek');
    for (const row of seeks) expect(Object.keys(row).sort()).toEqual(SEEK_KEYS);
    expect(JSON.parse(body).moveCalls).toEqual({ [seeks[0].id]: { toolCallId: 'call-7', runId: 'run-2' } });

    const cold = await restoreOrderedHistory(create, identity, body, sha256);
    expect(withoutLog((await cold.checkpoint()).body)).toBe(withoutLog(body));
  });

  it('keeps a toolCallId alone when no run is named', async () => {
    const history = openOrderedHistory(create(), identity);
    expect((await select(history.session, 'Work')).ok).toBe(true);
    const [first] = history.session.log.records.map((r) => r.id);
    expect(history.session.seek(first, 'agent', { agentCall: { toolCallId: 'call-1' } }).ok).toBe(true);
    const data = JSON.parse((await history.checkpoint()).body);
    expect(data.moveCalls).toEqual({ [data.entries.at(-1).id]: { toolCallId: 'call-1' } });
  });

  it('survives a history that pairs its moves with path events', async () => {
    const history = await moved({ pathEventOrigins: true });
    const data = JSON.parse((await history.checkpoint()).body);
    const seek = data.entries.find((row) => row.kind === 'seek');
    expect(seek.pathOrigin).toBeDefined();
    expect(seek).not.toHaveProperty('agentCall');
    expect(data.moveCalls).toEqual({ [seek.id]: { toolCallId: 'call-7', runId: 'run-2' } });
  });

  it('keeps nothing for a session with no ordered history', async () => {
    const session = create();
    expect((await select(session, 'Work')).ok).toBe(true);
    expect(session.seek(session.log.records[0].id, 'agent', { agentCall: { toolCallId: 'c' } }).ok).toBe(true);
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
    expect(JSON.parse(body)).not.toHaveProperty('moveCalls');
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

  it('a stored part that is not strict, or names a row that is not a seek, refuses the checkpoint', async () => {
    const history = await moved();
    const data = JSON.parse((await history.checkpoint()).body);
    const seekId = Object.keys(data.moveCalls)[0];
    const commitId = data.entries.find((row) => row.kind === 'commit').id;
    const tampered = (change) => {
      const copy = structuredClone(data);
      change(copy);
      const body = JSON.stringify(copy);
      return restoreOrderedHistory(create, identity, body, sha(body));
    };
    for (const change of [
      (d) => { d.moveCalls[seekId] = { toolCallId: '' }; },
      (d) => { d.moveCalls[seekId] = { toolCallId: 'c', note: 'x' }; },
      (d) => { d.moveCalls[seekId] = null; },
      (d) => { d.moveCalls = { [commitId]: { toolCallId: 'c' } }; },
      (d) => { d.moveCalls = { 'no-such-row': { toolCallId: 'c' } }; },
      (d) => { d.moveCalls = JSON.parse('{"__proto__":{"toolCallId":"c"}}'); },
      (d) => { d.moveCalls = {}; },
      (d) => { d.moveCalls = [{ toolCallId: 'c' }]; },
      (d) => { d.moveCalls = null; },
      (d) => { d.entries.find((row) => row.id === seekId).kind = 'fork'; },
    ]) await expect(tampered(change)).rejects.toThrow('ordered checkpoint is inconsistent');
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

describe('a rolled-back worker restores a checkpoint that names a move\'s caller', () => {
  it('restores it, reads every act, never projects the identity, and writes its next checkpoint without the part', async () => {
    const history = await moved();
    const { body, sha256 } = await history.checkpoint();
    const old = await legacy.restoreOrderedHistory(() => legacyBuild(makeDashboardDef()).createSession(), identity, body, sha256);
    const acts = Array.from({ length: old.length }, (_, i) => old.at(i));
    expect(acts.map((act) => act.kind)).toEqual(['select', 'select', 'select', 'seek', 'seek']);
    for (const act of acts) expect(JSON.stringify(act)).not.toContain('call-7');

    const grant = { session: old.session, reader: 'reader', revision: 'policy', allows: () => true };
    const reader = legacy.openHistoryReader(old, memoryStore(), () => grant);
    expect(reader.qualify()).toBe('ready');
    const id = reader.issue();
    const page = JSON.parse(reader.page(id));
    expect(page).toMatchObject({ status: 'ready', boundary: 'done' });
    expect(page.acts.map((act) => act.kind)).toEqual(['select', 'select', 'select', 'seek', 'seek']);
    expect(JSON.stringify(page)).not.toContain('call-7');
    expect(reader.accept(id)).toBe('accepted');

    // The one cost of a rollback: the previous release does not know the part, so its next checkpoint drops it.
    const next = JSON.parse((await old.checkpoint()).body);
    if (legacy !== current) expect(next).not.toHaveProperty('moveCalls');
    else expect(next.moveCalls).toEqual(JSON.parse(body).moveCalls);
    expect(next.entries.map(({ witness: _w, ...row }) => row)).toEqual(JSON.parse(body).entries.map(({ witness: _w, ...row }) => row));
  });
});
