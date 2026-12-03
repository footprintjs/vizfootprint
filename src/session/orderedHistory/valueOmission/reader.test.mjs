import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { openHistoryReader, openOrderedHistory, openValueOmissionReader, restoreOrderedHistory } from 'vizfootprint/session';
import { registerRecordIndex } from '../../../log/recordIndex.js';
import { makeDashboardDef } from '../../dashboard.fixture.js';
import { memoryStore } from '../undo/public.fixture.mjs';

const identity = { stream: 'omission', generation: 'one', dataRevision: 'source' };
const create = () => buildDashboard(makeDashboardDef()).createSession();
const allowed = Object.freeze({ act: true, value: true, marker: true });
const unavailable = { status: 'unavailable' };
const oversized = '漢'.repeat(3000);

async function append(history, action, actor = 'user') {
  const reply = await history.session.dispatch({
    ...action, cause: { requestedBy: actor, computedBy: actor },
  }, { as: actor });
  expect(reply.ok).toBe(true);
  return reply.commit.id;
}

const select = (history, args) => append(history, { verb: 'select', viewId: 'bar', field: 'category', ...args });
async function analyze(history) {
  const reply = await history.session.dispatch({
    verb: 'analyze', analysisId: 'groupby', cause: { requestedBy: 'agent', computedBy: 'agent' },
  }, { as: 'agent' });
  expect(reply.ok).toBe(true);
  expect(reply.analysis.result.ok).toBe(true);
  return history.at(history.length - 1).id;
}
const decode = (reader, id) => JSON.parse(reader.page(id));

function qualifyAndIssue(reader) {
  expect(reader.qualify()).toBe('ready');
  const id = reader.issue();
  expect(id).toHaveLength(36);
  return id;
}

function position(store) {
  const records = store.snapshot();
  expect(records).toHaveLength(1);
  return records[0][1].state.position;
}

// This fixture models the independently applied inbox. The candidate uses the actual
// native journal and public reader. An in-memory reopen does not establish disk durability.
function host(inbox = new Map()) {
  let endpoint;
  let applications = 0;
  const calls = [];
  return {
    calls,
    applications: () => applications,
    apply(id, body) {
      if (inbox.has(id)) {
        expect(inbox.get(id)).toBe(body);
        return;
      }
      inbox.set(id, body);
      applications++;
    },
    open(history, store, decide = () => allowed, hooks = {}) {
      const receiver = {};
      endpoint = receiver;
      let current = Object.freeze({
        session: history.session, reader: 'fixture-reader', revision: 'policy-one', proofIdentity: 'attested-policy-one',
        decide(input) {
          expect(Reflect.ownKeys(input)).toEqual(['id']);
          expect(Object.isFrozen(input)).toBe(true);
          calls.push(input.id);
          return decide(input);
        },
      });
      const reader = openValueOmissionReader(history, store, () => {
        hooks.grant?.();
        return current;
      }, {
        format: 'value-omission', version: 1, inboxId: 'fixture-inbox', receiver,
        currentReceiver() {
          hooks.receiver?.();
          return endpoint;
        },
        hasApplied(id, body) {
          hooks.inbox?.(id, body);
          return inbox.get(id) === body;
        },
        openPartition: (oldKey, key, openedStore) => oldKey !== key && openedStore === store,
      });
      return { reader, revoke() { current = undefined; } };
    },
  };
}

// Instrument the test's private canonical index after native dispatch. The public
// writer still owns the rows and witnesses. Accessors and descriptor reads are tracked.
function valueReads(history) {
  const counts = new Map();
  const records = history.session.log.records.map(record => {
    const count = { reads: 0, descriptors: 0 };
    counts.set(record.id, count);
    return [record.id, new Proxy(record, {
      get(target, key, receiver) {
        if (key === 'value') count.reads++;
        return Reflect.get(target, key, receiver);
      },
      getOwnPropertyDescriptor(target, key) {
        if (key === 'value') count.descriptors++;
        return Reflect.getOwnPropertyDescriptor(target, key);
      },
    })];
  });
  registerRecordIndex(history.session.log, new Map(records));
  return counts;
}

async function reopen(history) {
  const { body, sha256 } = await history.checkpoint();
  return restoreOrderedHistory(create, identity, body, sha256);
}

describe('value omission at the native ordered-reader genesis', () => {
  it('serves native analysis and oversized match markers before the later scalar and accepts the exact bytes once', async () => {
    const history = openOrderedHistory(create(), identity);
    const analysis = await analyze(history);
    const match = await select(history, { values: [oversized] });
    const scalar = await select(history, { value: 'Formal' });
    expect(history.at(0)).toMatchObject({ id: analysis, kind: 'analyze' });
    expect(history.at(1)).toMatchObject({ id: match, kind: 'select' });

    const store = memoryStore();
    const inbox = new Map();
    const transport = host(inbox);
    const { reader } = transport.open(history, store);
    const id = qualifyAndIssue(reader);
    const body = reader.page(id);
    expect(Buffer.byteLength(body)).toBeLessThanOrEqual(8192);
    expect(JSON.parse(body)).toMatchObject({ status: 'ready', delivery: id, boundary: 'done' });
    const { acts } = JSON.parse(body);
    expect(acts.slice(0, 2)).toEqual([
      { id: analysis, kind: 'analyze', valueOmitted: true },
      { id: match, kind: 'select', valueOmitted: true },
    ]);
    expect(acts[2]).toMatchObject({ id: scalar, kind: 'select', value: 'Formal' });
    expect(acts[2]).not.toHaveProperty('valueOmitted');
    expect(acts).toHaveLength(3);
    expect(reader.page(id)).toBe(body);
    expect(reader.accept(id)).toBe('unavailable');
    expect(position(store)).toBe(0);

    const restored = await reopen(history);
    const pendingStore = memoryStore(store.snapshot());
    const { reader: resumed } = transport.open(restored, pendingStore);
    expect(decode(reader, id)).toEqual(unavailable);
    expect(qualifyAndIssue(resumed)).toBe(id);
    expect(resumed.page(id)).toBe(body);
    expect(resumed.accept(crypto.randomUUID())).toBe('unavailable');
    // Crossed durable inbox evidence leaves the original reader position intact.
    inbox.set(id, body + ' ');
    expect(resumed.accept(id)).toBe('unavailable');
    expect(position(pendingStore)).toBe(0);
    inbox.delete(id);
    transport.apply(id, body);
    transport.apply(id, body);
    expect(position(pendingStore)).toBe(0);
    expect(resumed.accept(id)).toBe('accepted');
    expect(position(pendingStore)).toBe(3);

    const acceptedStore = memoryStore(pendingStore.snapshot());
    const { reader: readback, revoke } = transport.open(await reopen(restored), acceptedStore);
    expect(readback.accept(id)).toBe('accepted');
    expect(position(acceptedStore)).toBe(3);
    expect(Object.keys(acceptedStore.snapshot()[0][1].receipts)).toEqual([id]);
    expect(transport.applications()).toBe(1);
    revoke();
    expect(readback.accept(id)).toBe('unavailable');
    expect(position(acceptedStore)).toBe(3);
  });

  it.each([0, 1])('reads no value when act %i prevents qualification of the cut', async denied => {
    const history = openOrderedHistory(create(), identity);
    const ids = [await select(history, { value: 'Formal' }), await select(history, { value: 'Work' })];
    const counts = valueReads(history);
    const transport = host();
    const store = memoryStore();
    const { reader } = transport.open(history, store, ({ id }) => id === ids[denied] ? {} : allowed);
    const unrelated = crypto.randomUUID();
    expect(reader.qualify()).toBe('unavailable');
    expect(reader.issue()).toBeUndefined();
    expect(decode(reader, unrelated)).toEqual(unavailable);
    expect(reader.accept(unrelated)).toBe('unavailable');
    expect(transport.calls).toContain(ids[denied]);
    expect([...counts.values()]).toEqual([
      { reads: 0, descriptors: 0 }, { reads: 0, descriptors: 0 },
    ]);
    expect(store.snapshot().every(([, row]) => row.state.position === 0 && Object.keys(row.receipts).length === 0)).toBe(true);
  });

  it('withholds nullness and keeps ordinary null and valueless side acts distinct across retry and acknowledgement', async () => {
    const history = openOrderedHistory(create(), identity);
    const hiddenValue = await select(history, { value: 'Formal' });
    const hiddenNull = await select(history, { value: null });
    await select(history, { value: 'Party' });
    const visibleNull = await select(history, { value: null });
    expect(history.session.bookmark('kept', undefined, 'user').ok).toBe(true);
    const bookmark = history.at(4).id;
    const decide = ({ id }) => id === hiddenValue || id === hiddenNull
      ? { act: true, marker: true } : allowed;
    const store = memoryStore();
    const transport = host();
    const counts = valueReads(history);
    const { reader } = transport.open(history, store, decide);
    const id = qualifyAndIssue(reader);
    expect([...counts.values()].every(count => count.reads === 0 && count.descriptors === 0)).toBe(true);
    const body = reader.page(id);
    const { acts } = JSON.parse(body);
    expect(acts.slice(0, 2)).toEqual([
      { id: hiddenValue, valueOmitted: true },
      { id: hiddenNull, valueOmitted: true },
    ]);
    expect(acts[3]).toMatchObject({ id: visibleNull, kind: 'clear', value: null });
    expect(acts[3]).not.toHaveProperty('valueOmitted');
    expect(acts[4]).toMatchObject({ id: bookmark, kind: 'bookmark', name: 'kept' });
    expect(acts[4]).not.toHaveProperty('value');
    expect(acts[4]).not.toHaveProperty('valueOmitted');
    expect(counts.get(hiddenValue)).toEqual({ reads: 0, descriptors: 0 });
    expect(counts.get(hiddenNull)).toEqual({ reads: 0, descriptors: 0 });
    const positive = counts.get(visibleNull);
    expect(positive.reads + positive.descriptors).toBeGreaterThan(0);
    const afterProjection = structuredClone([...counts]);
    expect(reader.page(id)).toBe(body);
    transport.apply(id, body);
    expect(reader.accept(id)).toBe('accepted');
    expect([...counts]).toEqual(afterProjection);

    const restored = await reopen(history);
    const reopenedCounts = valueReads(restored);
    const { reader: resumed } = transport.open(restored, memoryStore(store.snapshot()), decide);
    expect(resumed.accept(id)).toBe('accepted');
    expect([...reopenedCounts.values()].every(count => count.reads === 0 && count.descriptors === 0)).toBe(true);
  });

  it('grants marker reasons and exact measured size separately', async () => {
    const history = openOrderedHistory(create(), identity);
    const analysis = await analyze(history);
    const match = await select(history, { values: [oversized] });
    const { reader } = host().open(history, memoryStore(), ({ id }) => ({
      ...allowed, ...(id === analysis ? { reason: true } : { size: true }),
    }));
    const { acts } = decode(reader, qualifyAndIssue(reader));
    expect(acts).toEqual([
      { id: analysis, kind: 'analyze', valueOmitted: true, valueOmissionReason: 'unsupported' },
      { id: match, kind: 'select', valueOmitted: true,
        valueBytes: Buffer.byteLength(JSON.stringify({ values: [oversized] })) },
    ]);
  });

  it('leaves an unread value with no marker permission and keeps the ordinary reader refusal', async () => {
    const history = openOrderedHistory(create(), identity);
    const id = await analyze(history);
    await select(history, { value: 'Formal' });
    const ordinaryStore = memoryStore();
    const grant = { session: history.session, reader: 'legacy', revision: 'policy-one', allows: () => true };
    const ordinary = openHistoryReader(history, ordinaryStore, () => grant);
    const ordinaryDelivery = qualifyAndIssue(ordinary);
    expect(decode(ordinary, ordinaryDelivery)).toEqual({ status: 'unavailable', reason: 'unsupported-value' });
    expect(ordinary.accept(ordinaryDelivery)).toBe('unavailable');
    expect(position(ordinaryStore)).toBe(0);

    const store = memoryStore();
    const { reader } = host().open(history, store, row => row.id === id ? { act: true } : allowed);
    const delivery = qualifyAndIssue(reader);
    expect(decode(reader, delivery)).toEqual(unavailable);
    expect(reader.issue()).toBe(delivery);
    expect(reader.accept(delivery)).toBe('unavailable');
    expect(position(store)).toBe(0);
    expect(store.snapshot()[0][1].state.window).not.toHaveProperty('pending');
  });

  it('carries a supported value intact to a fresh page when the prefix is full', async () => {
    const history = openOrderedHistory(create(), identity);
    const firstValue = '漢'.repeat(1700);
    const secondValue = '語'.repeat(1700);
    const first = await select(history, { value: firstValue });
    const second = await select(history, { value: secondValue });
    const store = memoryStore();
    const transport = host();
    const { reader } = transport.open(history, store);
    const firstId = qualifyAndIssue(reader);
    const firstBody = reader.page(firstId);
    expect(JSON.parse(firstBody)).toMatchObject({
      boundary: 'open', acts: [{ id: first, value: firstValue }],
    });
    expect(JSON.parse(firstBody).acts).toHaveLength(1);
    transport.apply(firstId, firstBody);
    expect(reader.accept(firstId)).toBe('accepted');
    expect(position(store)).toBe(1);

    const nextStore = memoryStore(store.snapshot());
    const { reader: resumed } = transport.open(await reopen(history), nextStore);
    const nextId = qualifyAndIssue(resumed);
    const nextBody = resumed.page(nextId);
    expect(Buffer.byteLength(nextBody)).toBeLessThanOrEqual(8192);
    expect(JSON.parse(nextBody)).toMatchObject({
      boundary: 'done', acts: [{ id: second, value: secondValue }],
    });
    expect(JSON.parse(nextBody).acts).toHaveLength(1);
    transport.apply(nextId, nextBody);
    expect(resumed.accept(nextId)).toBe('accepted');
    expect(position(nextStore)).toBe(2);
  });

  it('recovers an empty issued window at its original cutoff after a later append', async () => {
    const history = openOrderedHistory(create(), identity);
    const store = memoryStore();
    const transport = host();
    const { reader } = transport.open(history, store);
    const emptyId = qualifyAndIssue(reader);
    const appended = await select(history, { value: 'Formal' });

    const reopened = memoryStore(store.snapshot());
    const { reader: resumed } = transport.open(await reopen(history), reopened);
    expect(qualifyAndIssue(resumed)).toBe(emptyId);
    const body = resumed.page(emptyId);
    expect(JSON.parse(body)).toEqual({ status: 'ready', delivery: emptyId, boundary: 'done', acts: [] });
    expect(resumed.accept(emptyId)).toBe('unavailable');
    transport.apply(emptyId, body);
    expect(resumed.accept(emptyId)).toBe('accepted');
    expect(position(reopened)).toBe(0);

    const next = qualifyAndIssue(resumed);
    expect(next).not.toBe(emptyId);
    const nextBody = resumed.page(next);
    expect(JSON.parse(nextBody).acts.map(act => act.id)).toEqual([appended]);
    transport.apply(next, nextBody);
    expect(resumed.accept(next)).toBe('accepted');
    expect(position(reopened)).toBe(1);
  });

  it('rechecks marker facts for the exact pending bytes and accepted receipt', async () => {
    const history = openOrderedHistory(create(), identity);
    const id = await analyze(history);
    const counts = valueReads(history);
    let discloseReason = true;
    const store = memoryStore();
    const transport = host();
    const { reader } = transport.open(history, store, () =>
      ({ ...allowed, ...(discloseReason && { reason: true }) }));
    const delivery = qualifyAndIssue(reader);
    const body = reader.page(delivery);
    expect(JSON.parse(body).acts).toEqual([
      { id, kind: 'analyze', valueOmitted: true, valueOmissionReason: 'unsupported' },
    ]);
    const afterProjection = structuredClone([...counts]);
    transport.apply(delivery, body);
    discloseReason = false;
    expect(reader.issue()).toBeUndefined();
    expect(decode(reader, delivery)).toEqual(unavailable);
    expect(reader.accept(delivery)).toBe('unavailable');
    expect(position(store)).toBe(0);
    discloseReason = true;
    expect(reader.page(delivery)).toBe(body);
    expect(reader.accept(delivery)).toBe('accepted');
    discloseReason = false;
    expect(reader.accept(delivery)).toBe('unavailable');
    expect(position(store)).toBe(1);
    expect([...counts]).toEqual(afterProjection);
  });

  it('leaves the pending page intact when disposal wins before the acceptance write', async () => {
    const history = openOrderedHistory(create(), identity);
    await select(history, { value: 'Formal' });
    const store = memoryStore();
    const transport = host();
    let seenInbox;
    let recheckedAfterInbox = false;
    let disposedAtLastCheck = false;
    const { reader } = transport.open(history, store, () => {
      recheckedAfterInbox = seenInbox !== undefined;
      return allowed;
    }, {
      inbox(id, body) { seenInbox = { id, body }; },
      grant() {
        if (recheckedAfterInbox && !disposedAtLastCheck) {
          disposedAtLastCheck = true;
          reader.dispose();
        }
      },
    });
    const id = qualifyAndIssue(reader);
    const body = reader.page(id);
    expect(JSON.parse(body).status).toBe('ready');
    transport.apply(id, body);
    const before = store.snapshot();

    expect(reader.accept(id)).toBe('unavailable');
    expect(seenInbox).toEqual({ id, body });
    expect(disposedAtLastCheck).toBe(true);
    expect(store.snapshot()).toEqual(before);
    expect(before[0][1].state.window.pending.body).toBe(body);
    expect(before[0][1].receipts).toEqual({});

    const { reader: reopened } = transport.open(history, store);
    expect(reopened.page(id)).toBe(body);
    expect(reopened.accept(id)).toBe('accepted');
    expect(position(store)).toBe(1);
    expect(Object.keys(store.snapshot()[0][1].receipts)).toEqual([id]);
    expect(transport.applications()).toBe(1);
  });

  it.each([
    ['page', 'receiver'],
    ['accept', 'grant'],
  ])('withholds %s when the final %s lookup disposes the reader', async (operation, lookup) => {
    const history = openOrderedHistory(create(), identity);
    await select(history, { value: 'Formal' });
    const store = memoryStore();
    const transport = host();
    let armed = false;
    let afterTransaction = false;
    let finalLookups = 0;
    const observedStore = {
      holds: { name: 'viz.acts', version: 1 },
      transaction(key, apply) {
        const result = store.transaction(key, apply);
        afterTransaction = true;
        return result;
      },
    };
    const { reader } = transport.open(history, observedStore, undefined, {
      [lookup]() {
        if (armed && afterTransaction && ++finalLookups === 2) reader.dispose();
      },
    });

    const id = qualifyAndIssue(reader);
    const body = reader.page(id);
    expect(JSON.parse(body)).toMatchObject({ status: 'ready', delivery: id });
    expect(reader.page(id)).toBe(body);
    transport.apply(id, body);
    const before = store.snapshot();
    afterTransaction = false;
    armed = true;
    expect(reader[operation](id)).toBe(operation === 'page' ? JSON.stringify(unavailable, null, 1) : 'unavailable');
    expect(finalLookups).toBe(2);

    if (operation === 'page') expect(store.snapshot()).toEqual(before);
    else {
      expect(position(store)).toBe(1);
      expect(Object.keys(store.snapshot()[0][1].receipts)).toEqual([id]);
    }
    const { reader: reopened } = transport.open(history, store);
    expect(reopened.accept(id)).toBe('accepted');
    const accepted = store.snapshot();
    expect(reopened.accept(id)).toBe('accepted');
    expect(store.snapshot()).toEqual(accepted);
    expect(position(store)).toBe(1);
    expect(Object.keys(accepted[0][1].receipts)).toEqual([id]);
    expect(transport.applications()).toBe(1);
  });

  it('does not record a denied cut if the identity policy disposes the reader', async () => {
    const history = openOrderedHistory(create(), identity);
    await select(history, { value: 'Formal' });
    const store = memoryStore();
    const transport = host();
    let disposedInPolicy = false;
    const { reader } = transport.open(history, store, () => {
      disposedInPolicy = true;
      reader.dispose();
      return {};
    });
    expect(reader.qualify()).toBe('unavailable');
    expect(disposedInPolicy).toBe(true);
    expect(store.snapshot()).toEqual([]);

    const { reader: reopened } = transport.open(history, store);
    const id = qualifyAndIssue(reopened);
    expect(JSON.parse(reopened.page(id)).status).toBe('ready');
  });

  it('withholds the qualification result when disposal follows its store write', () => {
    const history = openOrderedHistory(create(), identity);
    const store = memoryStore();
    const observedStore = {
      holds: { name: 'viz.acts', version: 1 },
      transaction(key, apply) {
        const result = store.transaction(key, apply);
        reader.dispose();
        return result;
      },
    };
    const transport = host();
    const { reader } = transport.open(history, observedStore);
    expect(reader.qualify()).toBe('unavailable');
    const before = store.snapshot();
    expect(before[0][1].state.window).toMatchObject({ verified: 0, cut: 0, denied: false });
    expect(before[0][1].receipts).toEqual({});
    expect(reader.issue()).toBeUndefined();
    expect(store.snapshot()).toEqual(before);

    const { reader: reopened } = transport.open(history, store);
    const id = qualifyAndIssue(reopened);
    expect(JSON.parse(reopened.page(id)).status).toBe('ready');
  });

  it('does not issue a new empty delivery after the store read disposes the reader', () => {
    const history = openOrderedHistory(create(), identity);
    const store = memoryStore();
    let closeOnRead = false;
    const observedStore = {
      holds: { name: 'viz.acts', version: 1 },
      transaction(key, apply) {
        return store.transaction(key, tx => apply({
          ...tx,
          read() {
            if (closeOnRead) reader.dispose();
            return tx.read();
          },
        }));
      },
    };
    const transport = host();
    const { reader } = transport.open(history, observedStore);
    expect(reader.qualify()).toBe('ready');
    const before = store.snapshot();
    closeOnRead = true;
    expect(reader.issue()).toBeUndefined();
    expect(store.snapshot()).toEqual(before);

    const { reader: reopened } = transport.open(history, store);
    const id = qualifyAndIssue(reopened);
    expect(JSON.parse(reopened.page(id))).toEqual({ status: 'ready', delivery: id, boundary: 'done', acts: [] });
  });

  it('omits exact byte size when the value exceeds the bounded input allowance', async () => {
    const history = openOrderedHistory(create(), identity);
    const id = await select(history, { values: ['x'.repeat(9000)] });
    const { reader } = host().open(history, memoryStore(), () => ({ ...allowed, reason: true, size: true }));
    expect(decode(reader, qualifyAndIssue(reader)).acts).toEqual([
      { id, kind: 'select', valueOmitted: true, valueOmissionReason: 'too-large' },
    ]);
  });
});

it('validates the enrolled native input and the exact durable window policy', async () => {
  const history = openOrderedHistory(create(), identity);
  await select(history, { value: 'Formal' });
  const store = memoryStore();
  const transport = host();
  const endpoint = {};
  const consumer = {
    format: 'value-omission', version: 1, inboxId: 'inbox', receiver: endpoint,
    currentReceiver: () => endpoint, hasApplied: () => false, openPartition: () => true,
  };
  expect(() => openValueOmissionReader(history, store, () => undefined, { ...consumer, format: 'wrong' }))
    .toThrow("This reader does not write the receiver's format.");
  expect(() => openValueOmissionReader(history, store, () => undefined, { ...consumer, format: 'native-match' }))
    .toThrow('value omission receiver format unavailable');
  expect(() => openValueOmissionReader(history, store, () => undefined, consumer))
    .toThrow('value omission grant or native history unavailable');

  let allows = true;
  const { reader } = transport.open(history, store, () => allows ? allowed : {});
  expect(reader.qualify()).toBe('ready');
  allows = false;
  expect(reader.issue()).toBeUndefined();
  allows = true;
  const id = reader.issue();
  const body = reader.page(id);
  transport.apply(id, body);
  expect(reader.accept(id)).toBe('accepted');
  const done = store.snapshot();
  const [key, durable] = done[0];

  const crossed = memoryStore([[key, {
    ...durable,
    receipts: { ...durable.receipts, [id]: {
      ...durable.receipts[id], omissionApplication: { id, body: '{}' },
    } },
  }]]);
  const after = crossed.snapshot();
  expect(transport.open(history, crossed).reader.accept(id)).toBe('unavailable');
  expect(crossed.snapshot()).toEqual(after);
});
