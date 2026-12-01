import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { MessageChannel, receiveMessageOnPort } from 'node:worker_threads';
import { buildDashboard } from 'vizfootprint/def';
import { openRecentActs, vizAsTools } from 'vizfootprint/agent';
import { openHistoryReader, openOrderedHistory } from 'vizfootprint/session';
import { copyValue } from '../../../detach/copyValue.js';
import { registerRecordIndex } from '../../../log/recordIndex.js';
import { projectRecent } from './project.js';
import { unavailableRecent } from './wire.js';

const identity = { stream: 'recent-test', generation: 'one', dataRevision: 'one' };
const cause = { requestedBy: 'user', computedBy: 'user' };
const cleanups = [];
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup(); });

function historyFixture(field = 'category') {
  return openOrderedHistory(buildDashboard({
    data: { data: { rows: [{ id: 'a', price: 65, rating: 1, category: 'A', [field]: 'A' },
      { id: 'b', price: 80, rating: 2, category: 'B' }] } },
    defaultTable: 'data',
    actors: { scatter: { actor: 'user' }, other: { actor: 'user' } },
    encodings: [
      { viewId: 'scatter', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'price', y: 'rating' } },
      { viewId: 'other', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } },
    ],
  }).createSession(), identity);
}

async function select(h, value = 'A', field = 'category') {
  const result = await h.session.dispatch({ verb: 'select', viewId: 'other', field, value, cause }, { as: 'user' });
  expect(result.ok).toBe(true);
}
async function filter(h, range) {
  const result = await h.session.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range, cause }, { as: 'user' });
  expect(result.ok).toBe(true);
}

function cut(h, { count = true, from = 0, through = h.length, rows = {} } = {}) {
  return { from, through, fromWitness: h.witness(from), throughWitness: h.witness(through), count,
    rows: Array.from({ length: through - from }, (_, i) => ({
      witness: h.witness(from + i + 1), row: true, metadata: true, value: true,
      nullState: true, omission: true, ...rows[i],
    })) };
}

function endpoint() {
  const channel = new MessageChannel();
  cleanups.push(() => { channel.port1.close(); channel.port2.close(); });
  return { port: channel.port1, receive: () => receiveMessageOnPort(channel.port2)?.message };
}

function connect(h) {
  const host = openRecentActs(h);
  const connection = endpoint();
  const route = host.connect('agent', connection.port);
  return { host, route, connection };
}

function request(host, route, connection, limit) {
  const ticket = host.prepare(route, limit === undefined ? undefined : JSON.stringify({ limit }));
  expect(ticket).toEqual({});
  expect(host.send(ticket)).toBe(true);
  const body = connection.receive();
  expect(typeof body).toBe('string');
  return JSON.parse(body);
}

function replaceRecord(h, id, change) {
  const entries = new Map(h.session.log.records.map((record) => [record.id, record]));
  const record = { ...entries.get(id) };
  change(record);
  entries.set(id, record);
  registerRecordIndex(h.session.log, entries);
}

async function twentyTwo() {
  const h = historyFixture();
  await select(h); await select(h, 'B'); await select(h);
  for (let i = 0; i < 18; i++) expect(h.session.bookmark('side-' + i, undefined, 'user').ok).toBe(true);
  await select(h, 'B');
  return h;
}

function forwardStore() {
  const dir = mkdtempSync(join(tmpdir(), 'viz-recent-forward-'));
  const db = new DatabaseSync(join(dir, 'store.sqlite'));
  cleanups.push(() => { db.close(); rmSync(dir, { recursive: true }); });
  db.exec('CREATE TABLE state(key TEXT PRIMARY KEY, body TEXT); CREATE TABLE receipt(key TEXT, id TEXT, body TEXT, PRIMARY KEY(key, id)); CREATE TABLE inbox(id TEXT PRIMARY KEY, body TEXT);');
  let transactions = 0;
  return {
    snapshot: () => ({
      transactions, state: db.prepare('SELECT * FROM state').all(), receipts: db.prepare('SELECT * FROM receipt').all(),
      inbox: db.prepare('SELECT * FROM inbox').all(),
    }),
    transaction(key, task) {
      transactions++;
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = task({
          read: () => JSON.parse(db.prepare('SELECT body FROM state WHERE key = ?').get(key)?.body ?? 'null') ?? undefined,
          write: value => db.prepare('INSERT OR REPLACE INTO state VALUES (?,?)').run(key, JSON.stringify(value)),
          accepted: id => JSON.parse(db.prepare('SELECT body FROM receipt WHERE key = ? AND id = ?').get(key, id)?.body ?? 'null') ?? undefined,
          rememberAcceptance: (id, value) => db.prepare('INSERT INTO receipt VALUES (?,?,?)').run(key, id, JSON.stringify(value)),
        });
        db.exec('COMMIT');
        return result;
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  };
}

describe('native newest-first preview', () => {
  it('keeps one cut and the trusted host route, with exactly 256 indexed visits', async () => {
    const h = await twentyTwo();
    const { host, route, connection } = connect(h);
    const original = cut(h);
    expect(host.descriptor().name).toBe('viz.recent_acts');
    expect(vizAsTools(h.session).tools().some(row => row.name === 'viz.recent_acts')).toBe(false);
    expect(host.authorize(route, original)).toBe(true);
    const initial = request(host, route, connection, 3);
    expect(initial.acts.map(row => row.kind)).toEqual(['select', 'bookmark', 'bookmark']);
    expect(initial.acts[0].id).toBe('s4');
    expect(initial.remaining).toEqual({ kind: 'exact', count: 19 });
    await select(h);
    expect(request(host, route, connection, 3)).toEqual(initial);
    expect(h.at(h.length - 1).id).toBe('s5');
    expect(host.authorize(route, cut(h))).toBe(true);
    expect(request(host, route, connection, 1).acts[0].id).toBe('s5');
    while (h.length < 257) expect(h.session.bookmark('extra-' + h.length, undefined, 'user').ok).toBe(true);
    const bounded = projectRecent(h, cut(h, { through: 256 }), 20);
    expect(bounded.work).toMatchObject({ inspected: 256, projected: 20 });
    expect(JSON.parse(bounded.body).acts).toHaveLength(20);
    expect(projectRecent(h, cut(h), 1)).toMatchObject({ body: unavailableRecent, work: { inspected: 0, valueSlots: 0 } });
    expect(projectRecent(h, cut(h, { through: 0 }), 1)).toMatchObject({ work: { inspected: 0, projected: 0 } });
  });

  it('authorizes the complete native cut before materializing anything', async () => {
    const h = historyFixture();
    await select(h); await select(h, 'B');
    let touches = 0;
    replaceRecord(h, 's1', row => Object.defineProperty(row, 'value', { get() { touches++; throw Error('must stay unread'); } }));
    const oldDenied = projectRecent(h, cut(h, { rows: { 0: { row: false } } }), 1);
    const newDenied = projectRecent(h, cut(h, { rows: { 1: { row: false } } }), 1);
    const unknown = projectRecent(h, cut(h, { count: false }), 1);
    expect(oldDenied).toMatchObject({ body: unavailableRecent, work: { inspected: 2, projected: 0, valueSlots: 0 } });
    expect(newDenied).toMatchObject({ body: unavailableRecent, work: { inspected: 1, projected: 0, valueSlots: 0 } });
    expect(unknown.work).toMatchObject({ inspected: 2, projected: 1, valueSlots: 1 });
    expect(JSON.parse(unknown.body).remaining).toEqual({ kind: 'unknown' });
    expect(projectRecent(h, cut(h, { rows: { 0: { witness: h.witness(2) } } }), 1).body).toBe(unavailableRecent);
    expect(projectRecent(h, cut(h), 2).body).toContain('"status":"omitted"');
    expect(touches).toBe(0);
  });

  it('preserves scalar, native flat array and null distinctions and withholds unowned values', async () => {
    const h = historyFixture();
    await filter(h, [60, 90]); await filter(h, null);
    const both = projectRecent(h, cut(h), 2);
    expect(both.work).toMatchObject({ valueSlots: 2, members: 2 });
    expect(JSON.parse(both.body).acts.map(row => row.kind)).toEqual(['clear', 'filter']);
    expect(JSON.parse(both.body).acts.map(row => row.value)).toEqual([
      { status: 'present', data: null }, { status: 'present', data: [60, 90] },
    ]);
    const withheld = projectRecent(h, cut(h, { rows: { 0: { nullState: false }, 1: { nullState: false } } }), 2);
    expect(withheld.work.valueSlots).toBe(0);
    expect(JSON.parse(withheld.body).acts.map(row => [row.kind, row.value])).toEqual([
      ['filter', { status: 'omitted' }], ['filter', { status: 'omitted' }],
    ]);
    let touched = 0;
    const array = new Proxy([], { getOwnPropertyDescriptor() { touched++; throw Error('unowned'); } });
    replaceRecord(h, 's2', row => { row.value = array; });
    expect(projectRecent(h, cut(h), 1).work.members).toBe(0);
    expect(touched).toBe(0);
    replaceRecord(h, 's2', row => { row.value = copyValue(Array(8193).fill(0)); });
    expect(projectRecent(h, cut(h), 1).work.members).toBe(0);
    replaceRecord(h, 's2', row => { row.value = copyValue(Array(2)); });
    expect(JSON.parse(projectRecent(h, cut(h), 1).body).acts[0].value.status).toBe('omitted');
    expect(projectRecent(h, cut(h, { rows: { 1: { value: false, omission: false } } }), 1).body).toBe(unavailableRecent);
  });

  it('caps full UTF-8 envelopes through escapes without allocating the oversized token', async () => {
    const h = historyFixture();
    await select(h);
    const read = value => {
      replaceRecord(h, 's1', row => { row.value = value; });
      return projectRecent(h, cut(h), 1);
    };
    const sample = '漢😀é\u0000\n\\\"\ud800';
    const fixed = Buffer.byteLength(read(sample).body);
    const exact = read(sample + 'a'.repeat(8192 - fixed));
    expect(Buffer.byteLength(exact.body)).toBe(8192);
    expect(exact.work.wireBytes).toBe(8192);
    const overflow = read(sample + 'a'.repeat(8193 - fixed));
    expect(JSON.parse(overflow.body).acts[0].value.status).toBe('omitted');
    const escaped = read('\0'.repeat(8192));
    expect(Buffer.byteLength(JSON.stringify('\0'.repeat(8192)))).toBe(49154);
    expect(escaped.work.escapeUnits).toBeLessThan(1600);
    expect(escaped.work.scratchBytes).toBeLessThanOrEqual(8192);
    expect(JSON.parse(escaped.body).remaining.count).toBe(0);
    expect(read('x'.repeat(8193)).work.rawValueUnits).toBe(0);
    replaceRecord(h, 's1', row => { row.field = 'x'.repeat(8193); });
    expect(projectRecent(h, cut(h), 1)).toMatchObject({ body: unavailableRecent, work: { valueSlots: 0 } });
  });

  it.each([8192, 8193])('keeps a fitting prefix before a permitted %i-unit native value', async (length) => {
    const h = historyFixture();
    await select(h, 'x'.repeat(length));
    await select(h, 'B');
    const { host, route, connection } = connect(h);
    const read = (options = {}) => {
      expect(host.authorize(route, cut(h, options))).toBe(true);
      return request(host, route, connection, 2);
    };
    const newer = { id: 's2', value: { status: 'present', data: 'B' } };
    const noMarker = { rows: { 0: { omission: false } } };

    const withMarker = read();
    expect(withMarker).toMatchObject({ status: 'ready', acts: [
      newer, { id: 's1', value: { status: 'omitted' } },
    ], remaining: { kind: 'exact', count: 0 } });
    const prefix = read(noMarker);
    expect(prefix).toMatchObject({ status: 'ready', acts: [newer], remaining: { kind: 'exact', count: 1 } });
    expect(read({ ...noMarker, count: false })).toEqual({ ...prefix, remaining: { kind: 'unknown' } });

    const unavailable = JSON.parse(unavailableRecent);
    expect(read({ ...noMarker, through: 1 })).toEqual(unavailable);
    expect(read({ rows: { 0: { value: false, omission: false } } })).toEqual(unavailable);
    if (length === 8193) {
      const bounded = projectRecent(h, cut(h, { ...noMarker, through: 1 }), 1);
      expect(bounded.work.rawValueUnits).toBe(0);
    }
  });

  it.each([8, 8193])('applies value and clear permissions before sizing a %i-unit native field', async (length) => {
    const field = 'f'.repeat(length);
    const h = historyFixture(field);
    await select(h, 'A', field);
    await select(h, 'B');
    expect(h.at(0).field).toBe(field);
    const { host, route, connection } = connect(h);
    const newer = { id: 's2', value: { status: 'present', data: 'B' } };
    const read = (grant = {}) => {
      const snapshot = cut(h, { count: false, rows: { 0: { omission: false, ...grant } } });
      expect(host.authorize(route, snapshot)).toBe(true);
      return request(host, route, connection, 2);
    };

    const allowed = read();
    const older = { id: 's1', field, value: { status: 'present', data: 'A' } };
    expect(allowed).toMatchObject({ status: 'ready',
      acts: length === 8 ? [newer, older] : [newer], remaining: { kind: 'unknown' } });
    const unavailable = JSON.parse(unavailableRecent);
    for (const permission of ['value', 'nullState']) {
      expect(read({ [permission]: false })).toEqual(unavailable);
      const omission = read({ [permission]: false, omission: true });
      expect(omission).toMatchObject({ status: 'ready',
        acts: length === 8 ? [newer, { id: 's1', field, value: { status: 'omitted' } }] : [newer],
        remaining: { kind: 'unknown' } });
      const denied = cut(h, { rows: { 0: { [permission]: false, omission: true } } });
      expect(projectRecent(h, denied, 2).work).toMatchObject({ valueSlots: 1, rawValueUnits: 1, members: 0 });
    }
  });

  it('requires no value permission or omission grant for a native side row', async () => {
    const h = historyFixture();
    await select(h);
    expect(h.session.bookmark('saved', undefined, 'user').ok).toBe(true);
    await select(h, 'B');
    const { host, route, connection } = connect(h);
    expect(host.authorize(route, cut(h, { from: 1, rows: {
      0: { value: false, nullState: false, omission: false },
    } }))).toBe(true);
    expect(request(host, route, connection, 2)).toMatchObject({ status: 'ready', acts: [
      { id: 's2', value: { status: 'present', data: 'B' } },
      { kind: 'bookmark', value: { status: 'none' } },
    ], remaining: { kind: 'exact', count: 0 } });
  });

  it('declines invalid or crossed inputs before any value projection', async () => {
    const h = historyFixture(), other = historyFixture();
    await select(h); await select(other);
    const { host, route, connection } = connect(h);
    expect(() => openRecentActs({ ...h })).toThrow('recent acts host unavailable');
    expect(() => host.connect('agent', {})).toThrow('recent acts route unavailable');
    expect(host.authorize(route, cut(other))).toBe(false);
    expect(request(host, route, connection).status).toBe('unavailable');
    expect(host.authorize(route, cut(h))).toBe(true);
    const args = ['{', 'null', '[]', '{"limit":0}', '{"limit":21}', '{"limit":1.5}',
      '{"limit":1,"cursor":0}', ' '.repeat(65)];
    for (const invalid of args) {
      const ticket = host.prepare(route, invalid);
      expect(host.prepare(route)).toBeUndefined();
      expect(host.send({})).toBe(false);
      expect(host.send(ticket)).toBe(true);
      expect(connection.receive()).toBe(unavailableRecent);
    }
    const valid = host.prepare(route, '{}');
    expect(host.send(valid)).toBe(true);
    expect(JSON.parse(connection.receive()).acts[0].id).toBe('s1');
    const reversed = new Proxy(cut(h), {
      getOwnPropertyDescriptor(target, key) {
        host.revoke(route);
        return Reflect.getOwnPropertyDescriptor(target, key);
      },
    });
    expect(host.authorize(route, reversed)).toBe(false);
    expect(request(host, route, connection).status).toBe('unavailable');
  });

  it('orders actual sends against grant change and replacement, without touching durable forward state', async () => {
    const h = await twentyTwo();
    const store = forwardStore();
    const grant = { session: h.session, reader: 'catch-up', revision: 'one', allows: () => true };
    const forward = openHistoryReader(h, store, () => grant);
    expect(forward.qualify()).toBe('ready');
    const originalId = forward.issue();
    const originalBytes = forward.page(originalId);
    const saved = structuredClone(store.snapshot());
    const { host, route, connection } = connect(h);
    const full = cut(h);
    expect(host.authorize(route, full)).toBe(true);
    const baseline = request(host, route, connection, 3);
    expect(request(host, route, connection, 3)).toEqual(baseline);
    expect(request(host, route, connection, 1).remaining.count).toBe(21);
    for (const narrowed of [
      cut(h, { count: false }), cut(h, { rows: { 21: { metadata: false } } }),
      cut(h, { rows: { 21: { value: false } } }), cut(h, { rows: { 0: { row: false } } }),
      cut(h),
    ]) {
      expect(host.authorize(route, full)).toBe(true);
      const old = host.prepare(route, '{"limit":3}');
      expect(host.authorize(route, narrowed)).toBe(true);
      expect(host.send(old)).toBe(true);
      expect(connection.receive()).toBe(unavailableRecent);
      expect(host.send(old)).toBe(false);
    }
    expect(host.authorize(route, cut(h, { count: false }))).toBe(true);
    expect(request(host, route, connection, 3).remaining).toEqual({ kind: 'unknown' });
    expect(host.authorize(route, cut(h, { rows: { 21: { value: false } } }))).toBe(true);
    expect(request(host, route, connection, 3).acts[0].value.status).toBe('omitted');
    expect(host.authorize(route, cut(h, { rows: { 0: { row: false } } }))).toBe(true);
    expect(request(host, route, connection, 1).status).toBe('unavailable');
    expect(host.authorize(route, full)).toBe(true);
    const allowed = host.prepare(route, '{"limit":3}');
    expect(host.send(allowed)).toBe(true);
    host.revoke(route);
    expect(JSON.parse(connection.receive())).toEqual(baseline);
    expect(connection.receive()).toBeUndefined();
    expect(host.authorize(route, full)).toBe(true);
    const stale = host.prepare(route, '{"limit":3}');
    const replacement = endpoint();
    const newRoute = host.connect('agent', replacement.port);
    expect(host.authorize(newRoute, full)).toBe(true);
    expect(host.send(stale)).toBe(false);
    expect(connection.receive()).toBeUndefined();
    expect(replacement.receive()).toBeUndefined();
    expect(request(host, newRoute, replacement, 3)).toEqual(baseline);
    expect(store.snapshot()).toEqual(saved);
    expect(forward.page(originalId)).toBe(originalBytes);
    expect(forward.accept(originalId)).toBe('accepted');
    expect(forward.accept(originalId)).toBe('accepted');
    const after = store.snapshot();
    expect(after.receipts).toHaveLength(1);
    expect(JSON.parse(after.state[0].body).position).toBe(20);
    expect(JSON.parse(forward.page(forward.issue())).acts.map(row => row.kind)).toEqual(['bookmark', 'select']);
  });
});
