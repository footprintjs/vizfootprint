import assert from 'node:assert/strict';
import { it } from 'vitest';
import { openHistoryReader, restoreOrderedHistory } from 'vizfootprint/session';
import { recordById } from '../../../log/recordIndex.js';
import { nativeEntries } from '../nativeEntries.js';
import { prepareUndoLanding } from '../recording.js';
import { takeNativeUndo } from './operation.js';
import { annotateNativeUndo } from './projection.js';
import { undoPrefix } from './proof.js';
import { bind, create, digest, example, identity, issue, memoryStore, optIn } from './public.fixture.mjs';

function readerControls(history) {
  const memory = memoryStore();
  const endpoint = {};
  const baseGrant = { session: history.session, reader: 'undo-boundary', revision: 'fixture',
    proofIdentity: 'current', allows: () => true };
  const state = { afterCommit: () => {}, disclose: () => true, current: true, applied: () => true };
  const grant = Object.defineProperty(baseGrant, 'discloseNativeUndo', { get: () => state.disclose() });
  const store = { transaction(key, operation) {
    const result = memory.transaction(key, operation);
    state.afterCommit();
    return result;
  } };
  const consumer = { format: 'native-undo', version: 1, receiver: endpoint, currentReceiver: () => endpoint,
    openPartition: (oldKey, newKey, actualStore) => oldKey !== newKey && actualStore === store,
    hasApplied: (id, body) => state.applied(id, body) };
  const reader = openHistoryReader(history, store, () => state.current ? grant : undefined, undefined, consumer);
  return { reader, state, snapshot: memory.snapshot };
}

const unavailable = { status: 'unavailable' };
const linked = body => JSON.parse(body).acts.some(row => Object.hasOwn(row, 'undoOf'));

it('omits the optional link if the derived permission provider throws', async () => {
  const { history } = await example();
  const { reader, state } = readerControls(history);
  const id = issue(reader);
  state.disclose = () => { throw new Error('fixture authority unavailable'); };
  const body = reader.page(id);
  assert.equal(JSON.parse(body).status, 'ready');
  assert.equal(linked(body), false);
  state.disclose = () => true;
  assert.equal(reader.page(id), body);
});

it.each(['base grant', 'derived grant'])('checks the %s again while sealing a newly annotated page', async (kind) => {
  const { history } = await example();
  const { reader, state, snapshot } = readerControls(history);
  const id = issue(reader);
  const before = snapshot();
  let checks = 0;
  state.disclose = () => {
    if (kind === 'base grant') {
      state.current = false;
      return true;
    }
    return checks++ === 0;
  };
  assert.deepEqual(JSON.parse(reader.page(id)), unavailable);
  assert.deepEqual(snapshot(), before);
  state.current = true;
  state.disclose = () => true;
  assert.equal(linked(reader.page(id)), true);
});

it.each(['issue', 'page'])('withholds a sealed page when disclosure expires after the %s transaction', async (entry) => {
  const { history } = await example();
  const { reader, state, snapshot } = readerControls(history);
  const id = issue(reader);
  const original = reader.page(id);
  assert.equal(linked(original), true);
  const before = snapshot();
  state.afterCommit = () => { state.disclose = () => false; };
  if (entry === 'issue') assert.equal(reader.issue(), undefined);
  else assert.deepEqual(JSON.parse(reader.page(id)), unavailable);
  assert.deepEqual(snapshot(), before);
  state.afterCommit = () => {};
  state.disclose = () => true;
  assert.equal(reader.issue(), id);
  assert.equal(reader.page(id), original);
});

it('leaves the original page pending when disclosure expires during the durable application check', async () => {
  const { history } = await example();
  const { reader, state, snapshot } = readerControls(history);
  const id = issue(reader);
  const body = reader.page(id);
  const before = snapshot();
  state.applied = (checkedId, checkedBody) => {
    assert.equal(checkedId, id);
    assert.equal(checkedBody, body);
    state.disclose = () => false;
    return true;
  };
  assert.equal(reader.accept(id), 'unavailable');
  assert.deepEqual(snapshot(), before);
  state.disclose = () => true;
  state.applied = (checkedId, checkedBody) => checkedId === id && checkedBody === body;
  assert.equal(reader.accept(id), 'accepted');
});

it('lands an ordinary undo without a link when another journal act changes its offered prefix', async () => {
  const { history } = await example('native', { beforeUndoDispatch: session => {
    assert.ok(session.bookmark('between preparation and append', undefined, 'user').ok);
  } });
  const checkpoint = JSON.parse((await history.checkpoint()).body);
  assert.equal(checkpoint.entries.at(-2).kind, 'bookmark');
  assert.equal(checkpoint.entries.at(-1).undo, undefined);
  const reader = bind(history, memoryStore());
  assert.equal(linked(reader.page(issue(reader))), false);
});

it('cannot prepare an undo witness for a session with no admitted journal', async () => {
  const foreign = create();
  let checked = false;
  const { history } = await example('native', { beforeUndoDispatch: (session, action) => {
    const issued = takeNativeUndo(session, action);
    assert.ok(issued);
    const record = session.log.records.at(-1);
    assert.equal(prepareUndoLanding(foreign, record, issued, issued.ref, record.id), undefined);
    checked = true;
  } });
  assert.equal(checked, true);
  assert.equal(JSON.parse((await history.checkpoint()).body).entries.at(-1).undo, undefined);
});

it('annotates only an owned page with matching native rows and the exact recorded witness', async () => {
  const { history } = await example();
  const ordinary = bind(history, memoryStore(), { mode: 'ordinary' });
  const body = ordinary.page(issue(ordinary));
  assert.equal(linked(annotateNativeUndo(history, 0, body)), true);
  assert.equal(annotateNativeUndo({ ...history }, 0, body), undefined);
  const crossed = JSON.parse(body);
  [crossed.acts[1], crossed.acts[2]] = [crossed.acts[2], crossed.acts[1]];
  assert.equal(annotateNativeUndo(history, 0, JSON.stringify(crossed)), undefined);

  const rows = nativeEntries.get(history);
  const altered = structuredClone(rows);
  altered.at(-1).undo.targetWitness = 'crossed witness';
  nativeEntries.set(history, altered);
  assert.equal(annotateNativeUndo(history, 0, body), undefined);
  nativeEntries.set(history, rows);
  assert.equal(linked(annotateNativeUndo(history, 0, body)), true);
});

it('withholds a prefix missing a native record and refuses a malformed checkpoint witness', async () => {
  const { history } = await example();
  const rows = nativeEntries.get(history);
  const lookup = id => recordById(history.session.log, id);
  assert.ok(undoPrefix(rows, 3, lookup));
  assert.equal(undoPrefix(rows, 3, id => id === rows[2].id ? undefined : lookup(id)), undefined);
  const checkpoint = JSON.parse((await history.checkpoint()).body);
  checkpoint.entries.at(-1).undo = null;
  const body = JSON.stringify(checkpoint);
  await assert.rejects(restoreOrderedHistory(create, identity, body, digest(body), optIn), /inconsistent/);
});

it('offers no undo proof for a range with an end that leaves its value out: the proof reads closed number pairs only', async () => {
  const { numericRange, equalRange } = await import('./proof.js');
  assert.equal(numericRange([20, 30]), true);
  assert.equal(numericRange([20, { exclusive: 30 }]), false);
  assert.equal(numericRange([{ exclusive: 20 }, 30]), false);
  assert.equal(equalRange([20, { exclusive: 30 }], [20, { exclusive: 30 }]), false);
});
