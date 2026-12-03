import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildDashboard } from 'vizfootprint/def';
import { vizAsTools } from 'vizfootprint/agent';
import { openHistoryReader, openOrderedHistory, ORDERED_ACT_KINDS, restoreOrderedHistory } from 'vizfootprint/session';

export const identity = { stream: 'undo-witness', generation: 'one', dataRevision: 'inline-1' };
export const optIn = { nativeUndo: true };
export const digest = body => createHash('sha256').update(body).digest('hex');
const user = { requestedBy: 'user', computedBy: 'user' };
const agent = { requestedBy: 'agent', computedBy: 'agent' };
const earlier = [60, 100], edited = [70, 90];
export const create = () => buildDashboard({
  data: { data: { rows: [{ id: 'a', price: 65, rating: 1, category: 'A' },
    { id: 'b', price: 80, rating: 2, category: 'B' }, { id: 'c', price: 95, rating: 3, category: 'B' }] } },
  defaultTable: 'data',
  actors: { scatter: { actor: 'user' }, other: { actor: 'user' } },
  encodings: [
    { viewId: 'scatter', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'price', y: 'rating' } },
    { viewId: 'other', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } },
  ],
}).createSession();
export const filter = (session, range, cause = user) =>
  session.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range, cause }, { as: cause.requestedBy });
export const other = (session, value = 'B') =>
  session.dispatch({ verb: 'select', viewId: 'other', field: 'category', value, cause: user }, { as: 'user' });

export function memoryStore(initial = []) {
  const rows = new Map(structuredClone(initial));
  return {
    snapshot: () => structuredClone([...rows]),
    holds: { name: 'viz.acts', version: 1 },
    transaction(key, operation) {
      const row = rows.get(key) ?? { state: undefined, receipts: {} };
      return operation({
        read: () => row.state,
        write: state => { row.state = state; rows.set(key, row); },
        accepted: id => row.receipts[id],
        rememberAcceptance: (id, receipt) => { row.receipts[id] = receipt; },
      });
    },
  };
}

export function bind(history, store, { mode = 'undo', filter, disclose = true, adjacent = false, applied = false } = {}) {
  const grant = { session: history.session, reader: 'reader', revision: 'scope', proofIdentity: 'verified',
    ...(adjacent && {discloseSamePageReversal: true}), ...(disclose && {discloseNativeUndo: true}), allows: () => true };
  const endpoint = {};
  const consumer = mode === 'undo' ? {
    format: 'native-undo', version: 1, receiver: endpoint, currentReceiver: () => endpoint,
    openPartition: (oldKey, key, sameStore) => oldKey !== key && sameStore === store,
    hasApplied: () => applied,
  } : undefined;
  return openHistoryReader(history, store, () => grant, filter, consumer);
}
export function issue(reader) {
  let result;
  do { result = reader.qualify(); } while (result === 'pending');
  assert.equal(result, 'ready');
  const id = reader.issue();
  assert.equal(typeof id, 'string');
  return id;
}
export async function response(history, reader, id) {
  const port = vizAsTools(history.session, { acts: reader });
  return port.call('viz.whats_here', { of: ['acts'] }, { toolCallId: 'fixture', historyDeliveryId: id });
}

export async function example(mode = 'native', { native = true, pad = 0, wide, split = false, detached = false, routeMismatch = false, reenter = false, beforeUndoDispatch } = {}) {
  const history = openOrderedHistory(create(), identity, native ? optIn : undefined);
  const session = history.session;
  if (split) {
    assert.ok((await other(session)).ok);
    for (let i = 0; i < 16; i++) assert.ok(session.bookmark('first-page-' + i, undefined, 'user').ok);
  }
  if (wide !== undefined) {
    assert.ok((await filter(session, [55, 100])).ok);
    assert.ok((await filter(session, null)).ok);
    assert.ok((await other(session, '漢'.repeat(1000) + 'a'.repeat(wide))).ok);
  }
  assert.ok((await filter(session, earlier)).ok);
  const target = await filter(session, edited, agent);
  assert.ok(target.ok);
  const intervening = await other(session);
  assert.ok(intervening.ok);
  for (let i = 0; i < pad; i++) assert.ok(session.bookmark('pad-' + i, undefined, 'user').ok);
  if (detached) assert.ok(session.seek(intervening.commit.id, 'user').ok);
  const dispatch = session.dispatch.bind(session);
  if (routeMismatch) {
    const route = session.refs.noteCommit.bind(session.refs);
    session.refs.noteCommit = record => ({ ...route(record), name: 'different route' });
  }
  let reentered;
  if (reenter) session.log.port.listen(() => {
    if (!reentered) reentered = other(session, 'A');
  });
  if (mode === 'copied') session.dispatch = (action, opts) => dispatch({ ...action }, opts);
  if (beforeUndoDispatch) {
    session.dispatch = (action, opts) => {
      beforeUndoDispatch(session, action);
      return dispatch(action, opts);
    };
  }
  const outcome = mode === 'native' || mode === 'copied'
    ? await session.undo(target.commit.id, { as: 'user' })
    : await filter(session, earlier, mode === 'matching-cause' ? { ...user, revertOf: target.commit.id } : user);
  assert.ok(outcome.ok);
  if (reentered) assert.ok((await reentered).ok);
  assert.equal(outcome.commit.parent, intervening.commit.id);
  assert.deepEqual(outcome.commit.value, earlier);
  assert.equal(outcome.commit.cause.revertOf, mode === 'redraw' ? undefined : target.commit.id);
  return { history, target: target.commit.id, undo: outcome.commit.id };
}

const withoutId = ({ delivery, ...page }) => page;
const getPage = (h, opts) => {
  const reader = bind(h, memoryStore(), opts);
  return JSON.parse(reader.page(issue(reader)));
};
const marked = page => page.acts.filter(act => Object.hasOwn(act, 'undoOf'));
export async function reopen(h, options = optIn) {
  const { body, sha256 } = await h.checkpoint();
  return restoreOrderedHistory(create, identity, body, sha256, options);
}

export function privateIssuerSurface() {
  const session = create();
  assert.equal(typeof session.undo, 'function');
  assert.equal(typeof session.dispatch, 'function');
  for (const name of ['executePlan', 'actionForRecipe', 'doProbe', 'landRecord']) {
    assert.equal(Reflect.has(session, name), false, name);
    assert.equal(Object.getOwnPropertyDescriptor(Object.getPrototypeOf(session), name), undefined, name);
  }
  return { nativeUndo: true, ordinaryDispatch: true, privateIssuer: true };
}

export async function nativeAndPages() {
  const positive = await example();
  const v2 = await example('native', { native: false });
  const checkpoint = await positive.history.checkpoint();
  const persisted = JSON.parse(checkpoint.body);
  assert.equal(persisted.version, 3);
  assert.equal(persisted.entries.at(-1).undo.target, positive.target);
  const ordinary = getPage(positive.history, {mode: 'ordinary'});
  assert.deepEqual(withoutId(getPage(v2.history, {mode: 'ordinary'})), withoutId(ordinary));
  assert.equal(JSON.parse((await v2.history.checkpoint()).body).version, 2);
  assert.throws(() => bind(v2.history, memoryStore()), /partition unavailable/);
  const unmodifiedV2 = await v2.history.checkpoint();
  await assert.rejects(restoreOrderedHistory(create, identity, checkpoint.body, checkpoint.sha256), /identity mismatch/);
  const promoted = await restoreOrderedHistory(create, identity, unmodifiedV2.body, unmodifiedV2.sha256, optIn);
  const twice = await reopen(await reopen(positive.history));
  assert.equal(twice.session.log.records.at(-1).cause.replayed, true);
  for (const history of [positive.history, twice]) {
    const page = getPage(history);
    assert.deepEqual(marked(page).map(row => [row.id, row.undoOf]), [[positive.undo, positive.target]]);
    assert.deepEqual(withoutId({...page, acts: page.acts.map(({undoOf, ...row}) => row)}), withoutId(ordinary));
  }
  const filterOwn = { revision: 'omit-agent', isOwn: act => act.by === 'agent' };
  const baselineFiltered = getPage(v2.history, {mode: 'ordinary', filter: filterOwn});
  const histories = [positive.history];
  for (const mode of ['redraw', 'matching-cause', 'copied']) {
    const { history } = await example(mode);
    assert.deepEqual(withoutId(getPage(history)), withoutId(ordinary));
    assert.equal(marked(getPage(await reopen(history))).length, 0);
    histories.push(history);
  }
  for (const history of histories) {
    const filtered = getPage(history, {mode: 'ordinary', filter: filterOwn});
    assert.deepEqual(withoutId(filtered), withoutId(baselineFiltered));
    assert.equal(filtered.omittedOwn, 1);
    assert.equal(filtered.acts.length, 3);
    assert.equal(marked(filtered).length, 0);
  }
  for (const branch of [{ detached: true }, { pad: 17 }, { routeMismatch: true }]) {
    const {history} = await example('native', branch);
    assert.ok(JSON.parse((await history.checkpoint()).body).entries.every(entry => entry.undo === undefined));
  }
  assert.equal(marked(getPage(promoted)).length, 0);
  const split = await example('native', { split: true });
  assert.ok(JSON.parse((await split.history.checkpoint()).body).entries.at(-1).undo);
  const splitReader = bind(split.history, memoryStore(), { applied: true });
  const firstId = issue(splitReader), firstPage = JSON.parse(splitReader.page(firstId));
  assert.equal(firstPage.acts.length, 20);
  assert.ok(firstPage.acts.some(row => row.id === split.target));
  assert.equal(marked(firstPage).length, 0);
  assert.equal(splitReader.accept(firstId), 'accepted');
  const secondPage = JSON.parse(splitReader.page(issue(splitReader)));
  assert.deepEqual(secondPage.acts.map(row => row.id), [split.undo]);
  assert.equal(marked(secondPage).length, 0);
  const observed = await example('native', { reenter: true });
  assert.equal(observed.history.length, 5);
  assert.deepEqual(marked(getPage(observed.history)).map(row => [row.id, row.undoOf]), [[observed.undo, observed.target]]);
  const crossed = structuredClone(persisted);
  crossed.entries.at(-1).undo.targetWitness = crossed.entries[0].witness;
  const invalid = JSON.stringify(crossed);
  await assert.rejects(restoreOrderedHistory(create, identity, invalid, digest(invalid), optIn), /inconsistent/);
  return { undo: positive.undo, original: positive.target, twiceReopened: true, unmarkedControls: 3, filteredOmissions: 1, splitPages: [20, 1] };
}

export async function actKindsWithUndo() {
  const {history, undo, target} = await example();
  assert.ok((await filter(history.session, null)).ok);
  assert.ok(history.session.bookmark('after undo', undefined, 'user').ok);
  const reopened = await reopen(await reopen(history));
  const kinds = Array.from({length: reopened.length}, (_, index) => reopened.at(index).kind);
  assert.deepEqual(kinds, ['filter', 'filter', 'select', 'filter', 'clear', 'bookmark']);
  assert.ok(kinds.every(kind => ORDERED_ACT_KINDS.includes(kind)));
  assert.equal(ORDERED_ACT_KINDS.includes('undo'), false);

  const ordinary = getPage(reopened, {mode: 'ordinary'});
  const protectedPage = getPage(reopened);
  assert.deepEqual(ordinary.acts.map(row => row.kind), kinds);
  assert.deepEqual(protectedPage.acts.map(row => row.kind), kinds);
  assert.deepEqual(marked(ordinary), []);
  assert.deepEqual(marked(protectedPage).map(row => [row.id, row.kind, row.undoOf]), [[undo, 'filter', target]]);
  return { kindCount: ORDERED_ACT_KINDS.length, projectedKinds: kinds, undo, target };
}

export async function byteBoundary() {
  const sample = async wide => {
    const {history} = await example('native', {wide});
    const read = (disclose) => {
      const reader = bind(history, memoryStore(), { disclose, adjacent: true });
      const id = issue(reader);
      const body = reader.page(id);
      return { body, page: JSON.parse(body) };
    };
    return { marked: read(true), plain: read(false) };
  };
  const seed = await sample(0);
  assert.equal(marked(seed.marked.page).length, 1);
  const expected = 8192 - Buffer.byteLength(seed.marked.body);
  const exact = await sample(expected);
  const spill = await sample(expected + 1);
  assert.equal(Buffer.byteLength(exact.marked.body), 8192);
  assert.equal(marked(exact.marked.page).length, 1);
  assert.equal(marked(spill.marked.page).length, 0);
  assert.equal(spill.marked.body.replace(spill.marked.page.delivery, spill.plain.page.delivery), spill.plain.body);
  assert.equal(spill.plain.page.acts[0].nettedOut, true);
  assert.equal(exact.marked.page.acts.length, spill.marked.page.acts.length);
  return { exactBytes: 8192, overflowFallbackBytes: Buffer.byteLength(spill.marked.body), retainedAdjacent: true };
}
