import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import * as sessionExports from 'vizfootprint/session';
import { buildDashboard } from 'vizfootprint/def';
import { makeDashboardDef } from '../../dashboard.fixture.js';
import { restoreVerifiedColumnHistory } from '../journal.js';
import { openJoinedValueOmissionReader } from '../reader.js';
import { historyReaderKey } from '../readerKey.js';
import { memoryStore } from '../undo/public.fixture.mjs';
import { omissionJoinSeed } from './joinAdmission.js';

const { openOrderedHistory, openValueOmissionReader, restoreOrderedHistory } = sessionExports;
const format = 'value-omission';
const originalIdentity = { stream: 'join', generation: 'one', dataRevision: 'original' };
const successorIdentity = { ...originalIdentity, dataRevision: 'wider' };
const create = () => buildDashboard(makeDashboardDef()).createSession();
const readerName = 'same-logical-recipient';
const revision = 'policy-two';
const proofIdentity = 'joined-authority';
const inboxId = 'fresh-inbox';
const allowed = Object.freeze({ act: true, value: true, marker: true });
const unavailable = { status: 'unavailable' };

async function dispatch(history, action, by = 'user') {
  const result = await history.session.dispatch({ ...action, cause: { requestedBy: by, computedBy: by } }, { as: by });
  expect(result.ok).toBe(true);
}
const select = (history, value) => dispatch(history, { verb: 'select', viewId: 'bar', field: 'category', value });

async function fixture({ suffix = true } = {}) {
  const old = openOrderedHistory(create(), originalIdentity);
  await select(old, 'Formal');
  expect(old.session.seek(old.at(0).id, 'user').ok).toBe(true);
  expect(old.session.bookmark('kept', undefined, 'user').ok).toBe(true);
  expect(old.length).toBe(3);
  const original = await old.checkpoint();
  const history = await restoreVerifiedColumnHistory(create, originalIdentity, successorIdentity, old.session.revision, original);
  const joined = await history.checkpoint();
  const transition = Object.freeze({
    transitionId: 'committed-join', sourceReaderKey: historyReaderKey(old, readerName, 'policy-one'),
    sourceCheckpoint: original.sha256, targetReaderKey: historyReaderKey(history, readerName, revision, undefined, format),
    targetCheckpoint: joined.sha256, position: 3, anchor: history.witness(3), inboxId, proofIdentity,
  });
  expect(transition.anchor).toBe(old.witness(3));
  if (suffix) {
    await dispatch(history, { verb: 'analyze', analysisId: 'groupby' }, 'agent');
    await dispatch(history, { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 100] });
    expect(history.length).toBe(5);
  }
  return { history, transition };
}

function saved(transition, changes = {}) {
  return [[transition.targetReaderKey, { state: { ...omissionJoinSeed(transition), ...changes }, receipts: {} }]];
}

// This models only the trusted host's installed row and current transition query.
function host(transition) {
  const inbox = new Map();
  let active = transition;
  let endpoint;
  const admissions = [];
  const policyIds = [];
  return {
    admissions, policyIds, inbox,
    apply(history, id, body) {
      inbox.set(id, {key:transition.targetReaderKey, id, body, from:3, through:5,
        fromAnchor:history.witness(3), anchor:history.witness(5)});
    },
    bind(history, expected = transition) {
      const receiver = {};
      endpoint = receiver;
      const grant = Object.freeze({
        session: history.session, reader: readerName, revision, proofIdentity,
        decide(row) {
          expect(Reflect.ownKeys(row)).toEqual(['id']);
          policyIds.push(row.id);
          return allowed;
        },
      });
      return {
        current: () => grant,
        consumer: {
          format: 'value-omission', version: 1, receiver, inboxId, currentReceiver: () => endpoint,
          hasApplied: (id, body) => inbox.get(id)?.body === body,
          openPartition: () => { admissions.push('genesis'); return true; },
        },
        recovery: {
          hasApplied: page => isDeepStrictEqual(inbox.get(page.id), page),
          mayCreatePage: () => { throw Error('joined pages use omission admission'); },
        },
        custody: {
          transition: expected,
          readCurrent(id, recipient) { return active?.transitionId === id && recipient === endpoint ? active : undefined; },
        },
      };
    },
    publish(record) { active = record; },
    retireEndpoint() { endpoint = {}; },
  };
}

function open(history, store, { current, consumer, custody, recovery }) {
  return openJoinedValueOmissionReader(history, store, current, consumer, custody, recovery);
}
const state = store => store.snapshot()[0][1];

describe('ordered omission admitted by a committed join', () => {
  it('admits a position-3 row and delivers only the suffix, preserving original seed custody after acknowledgement', async () => {
    const { history, transition } = await fixture();
    const store = memoryStore(saved(transition));
    const transport = host(transition);
    const connection = transport.bind(history);
    expect(() => open(history, store, { ...connection, recovery: undefined }))
      .toThrow('joined omission transition unavailable');
    expect(store.snapshot()).toEqual(saved(transition));
    const reader = open(history, store, connection);
    expect(transport.admissions).toEqual([]);
    expect(reader.qualify()).toBe('ready');
    const id = reader.issue();
    expect(id).toHaveLength(36);
    const body = reader.page(id);
    expect(JSON.parse(body)).toMatchObject({ boundary: 'done', acts: [
      { id: history.at(3).id, kind: 'analyze', valueOmitted: true },
      { id: history.at(4).id, kind: 'filter' },
    ] });
    expect(new Set(transport.policyIds)).toEqual(new Set([history.at(3).id, history.at(4).id]));
    expect(reader.page(id)).toBe(body);
    expect(state(store).state.position).toBe(3);
    transport.apply(history, id, body + ' ');
    expect(reader.accept(id)).toBe('unavailable');
    expect(state(store).receipts).toEqual({});
    transport.apply(history, id, body);
    expect(reader.accept(id)).toBe('accepted');
    expect(state(store).state).toMatchObject({ position: 5, anchor: history.witness(5), omissionTransition: transition.transitionId });
    expect(Object.keys(state(store).receipts)).toEqual([id]);

    const { body: checkpoint, sha256 } = await history.checkpoint();
    const resumed = await restoreOrderedHistory(create, successorIdentity, checkpoint, sha256);
    const restoredStore = memoryStore(store.snapshot());
    const readback = open(resumed, restoredStore, transport.bind(resumed));
    expect(reader.accept(id)).toBe('unavailable');
    expect(readback.accept(id)).toBe('accepted');
    expect(restoredStore.snapshot()).toEqual(store.snapshot());
    expect([...transport.inbox.keys()]).toEqual([id]);
    expect(transport.inbox.get(id).body).toBe(body);
  });

  it.each([
    ['source format', { sourceReaderKey: '["viz.acts",{"format":"native-match","version":1}]' }],
    ['source partition', t => ({ sourceReaderKey: JSON.stringify(
      Object.assign(JSON.parse(t.sourceReaderKey), { 1: { format: 'native-match', version: 1 } })) })],
    ['source records name', t => ({ sourceReaderKey: JSON.stringify(Object.assign(JSON.parse(t.sourceReaderKey), { 0: 'other' })) })],
    ['source key, spelled as before the rename', t => ({ sourceReaderKey: JSON.stringify(
      ['viz.acts/1', ...JSON.parse(t.sourceReaderKey).slice(2)]) })],
    ['witness', { anchor: 'other-witness' }],
    ['target key', { targetReaderKey: 'other-key' }],
    ['fresh inbox binding', { inboxId: 'used-inbox' }],
    ['authority proof', { proofIdentity: 'other-policy' }],
  ])('rejects an attestation with the wrong %s even if the host echoes it', async (_name, change) => {
    const { history, transition } = await fixture({ suffix: false });
    const crossed = Object.freeze({ ...transition, ...(typeof change === 'function' ? change(transition) : change) });
    const transport = host(crossed);
    const store = memoryStore(saved(transition));
    const before = store.snapshot();
    expect(() => open(history, store, transport.bind(history))).toThrow('joined omission transition unavailable');
    expect(store.snapshot()).toEqual(before);
    expect(transport.admissions).toEqual([]);
  });

  it.each(['missing', 'crossed', 'retired recipient'])('refuses a %s current handoff before admission', async problem => {
    const { history, transition } = await fixture({ suffix: false });
    const transport = host(transition);
    const seed = saved(transition);
    const store = memoryStore(seed);
    const connection = transport.bind(history);
    if (problem === 'missing') transport.publish(undefined);
    if (problem === 'crossed') transport.publish({ ...transition, sourceCheckpoint: 'f'.repeat(64) });
    if (problem === 'retired recipient') transport.retireEndpoint();
    expect(() => open(history, store, connection)).toThrow();
    expect(store.snapshot()).toEqual(seed);
    expect(transport.admissions).toEqual([]);
  });

  it.each(['missing', 'unattested', 'below cut'])('never creates or accepts a %s joined partition', async problem => {
    const { history, transition } = await fixture({ suffix: false });
    const changes = problem === 'unattested'
      ? { omissionTransition: undefined }
      : { position: 2, anchor: history.witness(2) };
    const seed = problem === 'missing' ? [] : saved(transition, changes);
    const transport = host(transition);
    const store = memoryStore(seed);
    expect(() => open(history, store, transport.bind(history))).toThrow('joined omission partition unavailable');
    expect(store.snapshot()).toEqual(seed);
    expect(transport.admissions).toEqual([]);
  });

  it('fences a live pending page after the committed transition stops being current', async () => {
    const { history, transition } = await fixture();
    const transport = host(transition);
    const store = memoryStore(saved(transition));
    const reader = open(history, store, transport.bind(history));
    expect(reader.qualify()).toBe('ready');
    const id = reader.issue();
    const body = reader.page(id);
    expect(JSON.parse(body).status).toBe('ready');
    transport.apply(history, id, body);
    const before = store.snapshot();
    transport.publish({ ...transition, targetCheckpoint: 'e'.repeat(64) });
    expect(JSON.parse(reader.page(id))).toEqual(unavailable);
    expect(reader.accept(id)).toBe('unavailable');
    expect(store.snapshot()).toEqual(before);
    transport.publish(transition);
    expect(reader.page(id)).toBe(body);
    expect(reader.accept(id)).toBe('accepted');
    expect(state(store).state.position).toBe(5);
  });

  it('keeps the joined opener private and blocks the standalone reader on a joined row and receipt', async () => {
    const { history, transition } = await fixture();
    const transport = host(transition);
    const store = memoryStore(saved(transition));
    const reader = open(history, store, transport.bind(history));
    expect(reader.qualify()).toBe('ready');
    const id = reader.issue();
    const body = reader.page(id);
    expect(JSON.parse(body).status).toBe('ready');
    transport.apply(history, id, body);
    expect(reader.accept(id)).toBe('accepted');
    const before = store.snapshot();

    expect(sessionExports.openJoinedValueOmissionReader).toBeUndefined();
    const { current, consumer } = transport.bind(history);
    const standalone = openValueOmissionReader(history, store, current, consumer);
    expect(standalone.qualify()).toBe('unavailable');
    expect(standalone.accept(id)).toBe('unavailable');
    expect(store.snapshot()).toEqual(before);
  });
});

it('refuses a malformed source key without admitting a partition', async () => {
  const { history, transition } = await fixture({ suffix: false });
  const hostWithUnreadableKey = host({ ...transition, sourceReaderKey: '{' });
  const store = memoryStore(saved(transition));
  expect(() => open(history, store, hostWithUnreadableKey.bind(history)))
    .toThrow('joined omission transition unavailable');
  expect(store.snapshot()).toEqual(saved(transition));
});

it('refuses a lost joined row during qualification and accepted receipt recovery', async () => {
  const { history, transition } = await fixture();
  const transport = host(transition);
  const original = memoryStore(saved(transition));
  let active = original;
  const store = { holds: { name: 'viz.acts', version: 1 }, transaction: (...args) => active.transaction(...args) };
  const reader = open(history, store, transport.bind(history));
  const missing = memoryStore();
  active = missing;
  expect(reader.qualify()).toBe('unavailable');
  expect(missing.snapshot()).toEqual([]);
  active = original;
  expect(reader.qualify()).toBe('ready');
  const id = reader.issue();
  const body = reader.page(id);
  transport.apply(history, id, body);
  expect(reader.accept(id)).toBe('accepted');

  const accepted = original.snapshot();
  const [key, durable] = accepted[0];
  for (const replacement of [
    undefined,
    { ...durable.state, position: transition.position, anchor: transition.anchor },
  ]) {
    active = memoryStore([[key, { ...durable, state: replacement }]]);
    const before = active.snapshot();
    expect(reader.accept(id)).toBe('unavailable');
    expect(active.snapshot()).toEqual(before);
  }
  active = original;
  expect(reader.accept(id)).toBe('accepted');
  expect(original.snapshot()).toEqual(accepted);
});

it('withholds a denied joined cut when the decision ends its current custody', async () => {
  const { history, transition } = await fixture();
  const transport = host(transition);
  const store = memoryStore(saved(transition));
  const connection = transport.bind(history);
  let suspend = false;
  const grant = { ...connection.current(), decide() {
    if (suspend) {
      transport.publish(undefined);
      return {};
    }
    return allowed;
  } };
  const reader = open(history, store, { ...connection, current:() => grant });
  const before = store.snapshot();
  suspend = true;
  expect(reader.qualify()).toBe('unavailable');
  expect(store.snapshot()).toEqual(before);
  suspend = false;
  transport.publish(transition);
  expect(reader.qualify()).toBe('ready');
});

it('does not issue a new empty joined window if custody ends during the store read', async () => {
  const { history, transition } = await fixture({ suffix:false });
  const transport = host(transition);
  const original = memoryStore(saved(transition));
  let suspend = false;
  const store = { holds: { name: 'viz.acts', version: 1 }, transaction(key, apply) {
    return original.transaction(key, tx => apply({ ...tx, read() {
      if (suspend) transport.publish(undefined);
      return tx.read();
    } }));
  } };
  const reader = open(history, store, transport.bind(history));
  expect(reader.qualify()).toBe('ready');
  const before = original.snapshot();
  suspend = true;
  expect(reader.issue()).toBeUndefined();
  expect(original.snapshot()).toEqual(before);
  suspend = false;
  transport.publish(transition);
  const id = reader.issue();
  expect(JSON.parse(reader.page(id))).toMatchObject({status:'ready', delivery:id, acts:[]});
});
