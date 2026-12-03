import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { openOrderedHistory, restoreOrderedHistory } from 'vizfootprint/session';
import { bind, create, filter, identity, issue, memoryStore, optIn, other } from './public.fixture.mjs';

/** The trusted host owns the native queue and the only authoritative pointer write. */
class CheckpointHost {
  #db;
  #queue = Promise.resolve();
  history;
  constructor(file, history, checkpoint) {
    this.history = history;
    this.#db = new DatabaseSync(file);
    this.#db.exec(`
      PRAGMA synchronous=FULL;
      CREATE TABLE pointer(owner TEXT, epoch INTEGER, revision INTEGER, format INTEGER, digest TEXT, body TEXT);
    `);
    this.#db.prepare('INSERT INTO pointer VALUES(?,1,0,2,?,?)').run('host-before-upgrade', checkpoint.sha256, checkpoint.body);
  }
  pointer() { return this.#db.prepare('SELECT * FROM pointer').get(); }
  #ordered(run) {
    const work = this.#queue.then(run);
    this.#queue = work.catch(() => {});
    return work;
  }
  #write(expected, checkpoint, upgrade) {
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      const changes = this.#db.prepare(`
        UPDATE pointer SET owner=?, epoch=?, revision=revision+1, format=?, digest=?, body=?
        WHERE owner=? AND epoch=? AND revision=? AND format=? AND digest=?
      `).run(upgrade ? 'host-after-upgrade' : expected.owner, expected.epoch + Number(upgrade),
        upgrade ? 3 : expected.format, checkpoint.sha256, checkpoint.body,
        expected.owner, expected.epoch, expected.revision, expected.format, expected.digest).changes;
      this.#db.exec('COMMIT');
      return changes === 1;
    } catch (error) {
      this.#db.exec('ROLLBACK');
      throw error;
    }
  }
  admitOldWriter() {
    const expected = this.pointer();
    assert.equal(expected.format, 2);
    const sameSavedBytes = { sha256: expected.digest, body: expected.body };
    return () => this.#ordered(() => this.#write(expected, sameSavedBytes, false));
  }
  stage() {
    return this.#ordered(async () => {
      const pointer = this.pointer();
      assert.equal(pointer.format, 2);
      const source = await this.history.checkpoint();
      const successor = await restoreOrderedHistory(create, identity, source.body, source.sha256, optIn);
      const checkpoint = await successor.checkpoint();
      assert.equal(JSON.parse(checkpoint.body).version, 3);
      return { pointer, source, successor, checkpoint };
    });
  }
  changeLive() {
    return this.#ordered(() => this.history.session.bookmark('after staging', undefined, 'user'));
  }
  publish(ticket) {
    return this.#ordered(async () => {
      const fresh = await this.history.checkpoint();
      if (fresh.sha256 !== ticket.source.sha256 || fresh.body !== ticket.source.body) return false;
      if (!this.#write(ticket.pointer, ticket.checkpoint, true)) return false;
      this.history = ticket.successor;
      return true;
    });
  }
  close() { this.#db.close(); }
}

export async function checkpointOrders(directory) {
  const results = [];
  for (const order of ['old-save-first', 'cut-first', 'live-change']) {
    const history = openOrderedHistory(create(), identity);
    assert.ok((await filter(history.session, [60, 100])).ok);
    const edit = await filter(history.session, [70, 90]);
    assert.ok(edit.ok);
    assert.ok((await other(history.session)).ok);
    const v2 = await history.checkpoint();
    const outstanding = memoryStore(), ordinary = bind(history, outstanding, {mode:'ordinary'});
    const ordinaryId = issue(ordinary), ordinaryBody = ordinary.page(ordinaryId);
    const file = directory + '/' + order + '.sqlite';
    const host = new CheckpointHost(file, history, v2);
    let committed;
    try {
      const oldSave = host.admitOldWriter();
      const staged = await host.stage();
      if (order === 'old-save-first') {
        assert.equal(await oldSave(), true);
        const winner = host.pointer();
        assert.equal(winner.digest, staged.pointer.digest);
        assert.equal(winner.revision, staged.pointer.revision + 1);
        assert.equal(await host.publish(staged), false);
        assert.deepEqual(host.pointer(), winner);
        assert.equal(await host.publish(await host.stage()), true);
      } else if (order === 'cut-first') {
        assert.equal(await host.publish(staged), true);
        const winner = host.pointer();
        assert.equal(await oldSave(), false);
        assert.equal(await oldSave(), false);
        assert.deepEqual(host.pointer(), winner);
        const ordinaryNative = await restoreOrderedHistory(create, identity, v2.body, v2.sha256);
        const prior = bind(ordinaryNative, memoryStore(outstanding.snapshot()), {mode:'ordinary'});
        assert.equal(issue(prior), ordinaryId);
        assert.equal(prior.page(ordinaryId), ordinaryBody);
        assert.equal(prior.accept(ordinaryId), 'accepted');
        assert.deepEqual(host.pointer(), winner);
      } else {
        const pointer = host.pointer();
        assert.ok((await host.changeLive()).ok);
        assert.deepEqual(host.pointer(), pointer);
        assert.equal(await host.publish(staged), false);
        assert.deepEqual(host.pointer(), pointer);
        assert.equal(await host.publish(await host.stage()), true);
      }
      committed = host.pointer();
      assert.equal(committed.epoch, 2);
      assert.equal(committed.format, 3);
    } finally { host.close(); }
    const restarted = new DatabaseSync(file, {readOnly:true});
    try {
      const row = restarted.prepare('SELECT * FROM pointer').get();
      assert.deepEqual(row, committed);
      const restored = await restoreOrderedHistory(create, identity, row.body, row.digest, optIn);
      if (order !== 'live-change') {
        const undo = await restored.session.undo(edit.commit.id, {as:'user'});
        assert.ok(undo.ok);
        assert.equal(JSON.parse((await restored.checkpoint()).body).entries.at(-1).undo.target, edit.commit.id);
      } else {
        assert.equal(restored.session.bookmarks().at(-1).name, 'after staging');
      }
    } finally { restarted.close(); }
    results.push({ order, pointerRevision: committed.revision, epoch: committed.epoch, format: committed.format });
  }
  return results;
}

export async function checkpointRollback(directory) {
  const history = openOrderedHistory(create(), identity);
  assert.ok((await filter(history.session, [60, 100])).ok);
  const file = directory + '/rollback.sqlite';
  const host = new CheckpointHost(file, history, await history.checkpoint());
  const db = new DatabaseSync(file);
  try {
    const before = host.pointer();
    const ticket = await host.stage();
    db.exec(`CREATE TRIGGER refused_update BEFORE UPDATE ON pointer
      BEGIN SELECT RAISE(ABORT, 'fixture pointer refusal'); END;`);
    await assert.rejects(host.publish(ticket), /fixture pointer refusal/);
    assert.deepEqual(host.pointer(), before);
    assert.equal(host.history, history);

    db.exec('DROP TRIGGER refused_update');
    assert.equal(await host.publish(ticket), true);
    const after = host.pointer();
    assert.equal(after.revision, before.revision + 1);
    assert.equal(after.format, 3);
    assert.equal(after.digest, ticket.checkpoint.sha256);
  } finally {
    db.close();
    host.close();
  }
}
