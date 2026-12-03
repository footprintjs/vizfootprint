import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { MessageChannel, receiveMessageOnPort } from 'node:worker_threads';
import { openHistoryReader } from 'vizfootprint/session';

export class LinkHost {
  #db;
  #endpoint;
  #channels = [];
  #readers = new WeakMap();
  beforeReceiptRead;
  duringInboxLookup;

  constructor(file) {
    this.#db = new DatabaseSync(file);
    this.#db.exec(`
      PRAGMA synchronous=FULL;
      CREATE TABLE route (generation INTEGER NOT NULL, live INTEGER NOT NULL);
      INSERT INTO route VALUES (0,0);
      CREATE TABLE reader (partition TEXT PRIMARY KEY, state TEXT);
      CREATE TABLE receipt (partition TEXT,id TEXT,data TEXT, PRIMARY KEY(partition,id));
      CREATE TABLE inbox (partition TEXT,id TEXT,body TEXT, PRIMARY KEY(partition,id));
    `);
  }

  #commit(operation) {
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      const result = operation();
      this.#db.exec('COMMIT');
      return result;
    } catch (error) {
      this.#db.exec('ROLLBACK');
      throw error;
    }
  }

  connect() {
    const { generation } = this.#commit(() => this.#db.prepare('UPDATE route SET generation=generation+1,live=1 RETURNING generation').get());
    const channel = new MessageChannel();
    this.#channels.push(channel);
    const endpoint = Object.freeze({ generation, channel });
    this.#endpoint = endpoint;
    return endpoint;
  }

  revoke() {
    this.#commit(() => this.#db.exec('UPDATE route SET live=0, generation=generation+1'));
  }

  #current(endpoint) {
    const row = this.#db.prepare('SELECT generation,live FROM route').get();
    return endpoint === this.#endpoint && endpoint.generation === row.generation && row.live === 1;
  }

  open(history, endpoint, format = 'native-link', allowed = () => true) {
    const grant = Object.freeze({ session: history.session, reader: 'one-reader', revision: 'policy',
      proofIdentity: 'attested', allows: allowed });
    const current = () => this.#current(endpoint);
    let key;
    const bind = partition => {
      key = partition;
      this.#db.prepare('INSERT OR IGNORE INTO reader VALUES (?,NULL)').run(key);
    };
    const store = { holds: { name: 'viz.acts', version: 1 }, transaction: (partition, run) => {
      if (key === undefined) bind(partition);
      assert.equal(partition, key);
      const before = this.#db.prepare('SELECT state FROM reader WHERE partition=?').get(key).state;
      let after = before;
      let receipt;
      const result = run({
        read: () => before === null ? undefined : JSON.parse(before),
        write: state => { after = JSON.stringify(state); },
        accepted: id => {
          this.beforeReceiptRead?.();
          return this.#receipt(key, id);
        },
        rememberAcceptance: (id, data) => { receipt = { id, data }; },
      });
      if (before === after && receipt === undefined) return result;
      return this.#commit(() => {
        assert.ok(current());
        assert.equal(this.#db.prepare('SELECT state FROM reader WHERE partition=?').get(key).state, before);
        this.#db.prepare('UPDATE reader SET state=? WHERE partition=?').run(after,key);
        if (receipt) this.#db.prepare('INSERT INTO receipt VALUES (?,?,?)').run(key,receipt.id,JSON.stringify(receipt.data));
        return result;
      });
    }};
    const capability = format === 'ordinary' ? undefined : {
      format, version: 1, receiver: endpoint, currentReceiver: () => current() ? endpoint : undefined,
      openPartition: (legacy, partition, serving) => {
        if (legacy === partition || serving !== store || !current()) return false;
        assert.deepEqual(JSON.parse(partition).slice(0, 2), ['viz.acts', { format, version: 1 }]);
        bind(partition);
        return true;
      },
      hasApplied: (id, body) => {
        const confirmed = this.#inbox(key,id) === body;
        this.duringInboxLookup?.();
        return confirmed;
      },
    };
    const reader = openHistoryReader(history, store, () => current() ? grant : undefined, undefined, capability);
    this.#readers.set(reader,{endpoint, key: () => key, format});
    return {reader, get key() { return key; }};
  }

  #receipt(key,id) {
    const row = this.#db.prepare('SELECT data FROM receipt WHERE partition=? AND id=?').get(key,id);
    return row && JSON.parse(row.data);
  }

  #inbox(key,id) {
    return this.#db.prepare('SELECT body FROM inbox WHERE partition=? AND id=?').get(key,id)?.body;
  }

  sendPage(reader, endpoint, {id, body}) {
    const bound = this.#readers.get(reader);
    if (bound?.endpoint !== endpoint || !this.#current(endpoint)) return false;
    const expected = reader.page(id);
    if (expected !== body || JSON.parse(expected).status !== 'ready' || !this.#current(endpoint)) return false;
    endpoint.channel.port1.postMessage({ id, body });
    return true;
  }

  sendAcceptance(reader, endpoint, id) {
    if (this.#readers.get(reader)?.endpoint !== endpoint || !this.#current(endpoint) ||
        reader.accept(id) !== 'accepted' || !this.#current(endpoint)) return false;
    endpoint.channel.port1.postMessage({ id, status:'accepted' });
    return true;
  }

  receive(endpoint) { return receiveMessageOnPort(endpoint.channel.port2)?.message; }

  apply(reader, endpoint, {id, body}) {
    const bound = this.#readers.get(reader);
    if (bound?.endpoint !== endpoint || !this.#current(endpoint) ||
        reader.page(id) !== body || JSON.parse(body).delivery !== id) return false;
    return this.#commit(() => {
      if (!this.#current(endpoint)) return false;
      const duplicate = this.#inbox(bound.key(),id);
      if (duplicate !== undefined) return duplicate === body;
      this.#db.prepare('INSERT INTO inbox VALUES (?,?,?)').run(bound.key(),id,body);
      return true;
    });
  }

  replaceInbox(key,id,otherId,body) {
    this.#db.prepare('UPDATE inbox SET id=?,body=? WHERE partition=? AND id=?').run(otherId,body,key,id);
  }

  replaceReceipt(key,id,update) {
    this.#db.prepare('UPDATE receipt SET data=? WHERE partition=? AND id=?')
      .run(JSON.stringify(update(this.#receipt(key,id))),key,id);
  }

  snapshot(key) {
    const state = this.#db.prepare('SELECT state FROM reader WHERE partition=?').get(key)?.state;
    const receipts = this.#db.prepare('SELECT id,data FROM receipt WHERE partition=? ORDER BY rowid').all(key);
    const inbox = this.#db.prepare('SELECT id,body FROM inbox WHERE partition=? ORDER BY rowid').all(key);
    return {state: state && JSON.parse(state), receipts, inbox};
  }

  close() {
    for (const { port1, port2 } of this.#channels) { port1.close(); port2.close(); }
    this.#db.close();
  }
}
