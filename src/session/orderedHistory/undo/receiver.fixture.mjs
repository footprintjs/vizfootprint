import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { MessageChannel, receiveMessageOnPort } from 'node:worker_threads';
import { openHistoryReader } from 'vizfootprint/session';
import { bind, digest, example, issue, memoryStore, reopen, response } from './public.fixture.mjs';

const no = { status: 'unavailable' };
const formats = { undo: 'native-undo-v1', ordinary: 'scalar' };
const scopeTag = 'viz.acts/native-undo-v1';

function decode(body, capable) {
  const page = JSON.parse(body);
  assert.equal(page.status, 'ready');
  const prior = new Set();
  for (const act of page.acts) {
    if (Object.hasOwn(act, 'undoOf')) {
      assert.ok(capable && act.kind === 'filter' && prior.has(act.undoOf));
    }
    prior.add(act.id);
  }
  return page;
}

class ReceiverHost {
  #db;
  #active;
  #keys = new WeakMap();
  #file;
  #channels = [];
  beforeCommit;
  afterCommit;

  constructor(file) {
    this.#file = file;
    this.#db = new DatabaseSync(file);
    this.#db.exec(`
      PRAGMA synchronous=FULL;
      CREATE TABLE route (generation INTEGER, decoder TEXT, permitted INTEGER, disclose INTEGER);
      INSERT INTO route VALUES(0,'none',0,0);
      CREATE TABLE reader (key TEXT PRIMARY KEY, revision INTEGER, state TEXT, digest TEXT);
      CREATE TABLE receipt (key TEXT,id TEXT,value TEXT, PRIMARY KEY(key,id));
      CREATE TABLE applied (key TEXT,id TEXT,digest TEXT, PRIMARY KEY(key,id));
      CREATE TABLE inbox (key TEXT,act TEXT,body TEXT, PRIMARY KEY(key,act));
    `);
  }

  #atomic(run) {
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      const outcome = run();
      this.#db.exec('COMMIT');
      return outcome;
    } catch (error) {
      this.#db.exec('ROLLBACK');
      throw error;
    }
  }

  connect(format = formats.undo, disclose = true) {
    const row = this.#atomic(() => this.#db.prepare('UPDATE route SET generation=generation+1, decoder=?, permitted=1, disclose=? RETURNING generation').get(format, Number(disclose)));
    const channel = new MessageChannel();
    const endpoint = Object.freeze({ format, channel, disclose, generation: row.generation });
    this.#channels.push(channel);
    this.#active = endpoint;
    return endpoint;
  }

  #current(endpoint) {
    if (endpoint !== this.#active) return false;
    const route = this.#db.prepare('SELECT * FROM route').get();
    return route.generation === endpoint.generation && route.decoder === endpoint.format && route.permitted === 1;
  }

  revoke() {
    this.#atomic(() => this.#db.exec('UPDATE route SET permitted=0, generation=generation+1'));
  }

  open(history, endpoint, crossedStore = false) {
    const grant = Object.freeze({ session: history.session, reader: 'undo-receiver', revision: 'scope',
      proofIdentity: 'same-authority', ...(endpoint.disclose && {discloseNativeUndo: true}), allows: () => true });
    let bound;
    const store = { transaction: (key, run) => {
      assert.equal(key, bound);
      const before = this.#db.prepare('SELECT revision,state FROM reader WHERE key=?').get(key);
      let state = before.state;
      let staged;
      const outcome = run({
        read: () => state === null ? undefined : JSON.parse(state),
        write: next => { state = JSON.stringify(next); },
        accepted: id => {
          const row = this.#db.prepare('SELECT value FROM receipt WHERE key=? AND id=?').get(key,id);
          return row ? JSON.parse(row.value) : undefined;
        },
        rememberAcceptance: (id, value) => { staged = { id, value }; },
      });
      this.beforeCommit?.();
      this.#atomic(() => {
        assert.ok(this.#current(endpoint), 'stale receiving generation');
        assert.equal(this.#db.prepare('SELECT revision FROM reader WHERE key=?').get(key).revision, before.revision);
        if (state === before.state && !staged) return;
        const body = state && JSON.parse(state).window?.pending?.body;
        this.#db.prepare('UPDATE reader SET revision=revision+1,state=?,digest=? WHERE key=?')
          .run(state, body ? digest(body) : null, key);
        if (staged) this.#db.prepare('INSERT INTO receipt VALUES(?,?,?)').run(key, staged.id, JSON.stringify(staged.value));
      });
      this.afterCommit?.();
      return outcome;
    } };
    const capability = {
      format: formats.undo, receiver: endpoint,
      currentReceiver: () => this.#current(endpoint) && endpoint.format === formats.undo ? endpoint : undefined,
      openPartition: (legacy, key, provided) => {
        if (provided !== store || !this.#current(endpoint) || endpoint.format !== formats.undo ||
            legacy === key || JSON.parse(key)[0] !== scopeTag) return false;
        this.#atomic(() => this.#db.prepare('INSERT OR IGNORE INTO reader VALUES(?,0,NULL,NULL)').run(key));
        bound = key;
        this.#keys.set(endpoint, key);
        return true;
      },
      hasApplied: (id, body) => this.#db.prepare('SELECT digest FROM applied WHERE key=? AND id=?').get(bound,id)?.digest === digest(body),
    };
    const reader = openHistoryReader(history, crossedStore ? { ...store } : store, () => this.#current(endpoint) ? grant : undefined, undefined, capability);
    return { reader, key: bound };
  }

  finalSend(endpoint, envelope) {
    if (!this.#current(endpoint) || envelope.generation !== endpoint.generation) return false;
    if (envelope.key && (endpoint.format !== formats.undo || this.#keys.get(endpoint) !== envelope.key || !endpoint.disclose)) return false;
    if (envelope.key && envelope.body !== undefined &&
        this.#db.prepare('SELECT digest FROM reader WHERE key=?').get(envelope.key)?.digest !== envelope.digest) return false;
    endpoint.channel.port1.postMessage(envelope);
    return true;
  }

  receive(endpoint) { return receiveMessageOnPort(endpoint.channel.port2)?.message; }

  apply(endpoint, envelope) {
    if (this.#keys.get(endpoint) !== envelope.key || envelope.generation !== endpoint.generation ||
        envelope.digest !== digest(envelope.body)) return false;
    const page = decode(envelope.body, endpoint.format === formats.undo);
    if (page.delivery !== envelope.id) return false;
    return this.#atomic(() => {
      if (!this.#current(endpoint) || endpoint.format !== formats.undo) return false;
      const prior = this.#db.prepare('SELECT digest FROM applied WHERE key=? AND id=?').get(envelope.key, envelope.id);
      if (prior) return prior.digest === envelope.digest;
      const row = this.#db.prepare('SELECT digest FROM reader WHERE key=?').get(envelope.key);
      if (row?.digest !== envelope.digest) return false;
      const insert = this.#db.prepare('INSERT INTO inbox VALUES(?,?,?)');
      for (const act of page.acts) insert.run(envelope.key, act.id, JSON.stringify(act));
      this.#db.prepare('INSERT INTO applied VALUES(?,?,?)').run(envelope.key, envelope.id, envelope.digest);
      return true;
    });
  }

  snapshot(key) {
    const reopened = new DatabaseSync(this.#file, {readOnly: true});
    try {
      const state = reopened.prepare('SELECT state,digest FROM reader WHERE key=?').get(key);
      const counts = ['receipt', 'applied', 'inbox'].map(table =>
        reopened.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE key=?`).get(key).n);
      return { position: JSON.parse(state.state)?.position ?? 0, digest: state.digest, counts };
    } finally { reopened.close(); }
  }

  close() {
    for (const {port1, port2} of this.#channels) { port1.close(); port2.close(); }
    this.#db.close();
  }
}

export async function receiverOrders(directory) {
  const checked = [];
  for (const order of ['enqueue', 'revoke-first', 'replace-first', 'accept-first', 'queued-reply']) {
    const host = new ReceiverHost(directory + '/' + order + '.sqlite');
    try {
      const { history, undo, target } = await example();
      const first = host.connect();
      assert.throws(() => host.open(history, first, true), /partition unavailable/);
      const {reader, key} = host.open(history, first);
      const id = issue(reader);
      const body = reader.page(id);
      assert.equal(JSON.stringify(await response(history, reader, id), null, 1), body);
      assert.deepEqual(decode(body, true).acts.filter(row => row.undoOf).map(row => [row.id, row.undoOf]), [[undo, target]]);
      const envelope = { key, body, id, digest: digest(body), generation: first.generation };
      const before = host.snapshot(key);
      assert.equal(reader.accept(id), 'unavailable');
      assert.deepEqual(host.snapshot(key), before);
      assert.equal(host.finalSend({ ...first }, envelope), false);
      assert.equal(host.finalSend(first, {...envelope, key: JSON.stringify([scopeTag, 'crossed'])}), false);
      assert.equal(host.finalSend(first, envelope), true);
      const delivered = host.receive(first);
      assert.deepEqual(delivered, envelope);

      if (order === 'enqueue') {
        host.revoke();
        assert.equal(host.apply(first, delivered), false);
        assert.deepEqual(host.snapshot(key), before);
      } else {
        assert.equal(host.apply(first, { ...delivered, digest: digest(body + ' ') }), false);
        assert.equal(host.apply(first, delivered), true);
        assert.deepEqual(host.snapshot(key).counts, [0, 1, 4]);
        if (order === 'revoke-first' || order === 'replace-first') {
          host.beforeCommit = () => order === 'revoke-first' ? host.revoke() : host.connect(formats.ordinary);
          assert.throws(() => reader.accept(id), /stale receiving generation/);
          host.beforeCommit = undefined;
          assert.equal(host.snapshot(key).position, 0);
          assert.deepEqual(host.snapshot(key).counts, [0, 1, 4]);
        } else if (order === 'queued-reply') {
          const result = reader.accept(id);
          assert.equal(result, 'accepted');
          host.revoke();
          assert.equal(host.finalSend(first, {key, id, result, generation: first.generation}), false);
        } else {
          host.afterCommit = () => host.revoke();
          assert.equal(reader.accept(id), 'unavailable');
          host.afterCommit = undefined;
          assert.equal(host.snapshot(key).position, 4);
          assert.deepEqual(host.snapshot(key).counts, [1, 1, 4]);
        }
      }

      const scalar = host.connect(formats.ordinary);
      assert.throws(() => host.open(history, scalar), /partition unavailable/);
      assert.equal(host.finalSend(first, envelope), false);
      assert.equal(host.finalSend(scalar, {...envelope, generation: scalar.generation}), false);
      assert.equal(host.receive(first), undefined);
      assert.equal(host.receive(scalar), undefined);
      assert.deepEqual(await response(history, reader, id), no);
      const plain = bind(history, memoryStore(), {mode: 'ordinary'});
      const ordinaryBody = plain.page(issue(plain));
      assert.equal(host.finalSend(scalar, {body: ordinaryBody, generation: scalar.generation}), true);
      assert.equal(decode(host.receive(scalar).body, false).acts.length, 4);

      const restored = await reopen(history);
      const withoutDisclosure = host.connect(formats.undo, false);
      const restricted = host.open(restored, withoutDisclosure);
      const saved = host.snapshot(key);
      assert.equal(restricted.reader.issue(), undefined);
      assert.deepEqual(await response(restored, restricted.reader, id), no);
      assert.equal(restricted.reader.accept(id), 'unavailable');
      assert.equal(host.finalSend(withoutDisclosure, {...envelope, generation: withoutDisclosure.generation}), false);
      assert.deepEqual(host.snapshot(key), saved);
      const current = host.connect();
      const recovery = host.open(restored, current);
      assert.equal(recovery.key, key);
      if (order !== 'accept-first' && order !== 'queued-reply') {
        assert.equal(issue(recovery.reader), id);
        assert.equal(recovery.reader.page(id), body);
        const retry = {...envelope, generation: current.generation};
        assert.equal(host.finalSend(current, retry), true);
        assert.equal(host.apply(current, host.receive(current)), true);
      }
      assert.equal(recovery.reader.accept(id), 'accepted');
      assert.equal(recovery.reader.accept(id), 'accepted');
      assert.deepEqual(host.snapshot(key).counts, [1, 1, 4]);
      assert.equal(host.snapshot(key).position, 4);
      checked.push({order, position: 4, receipts: 1, applications: 1, supersededMessages: 0});
    } finally { host.close(); }
  }
  return checked;
}
