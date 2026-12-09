import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { vizAsTools } from 'vizfootprint/agent';
import { openHistoryReader, openOrderedHistory, restoreOrderedHistory } from 'vizfootprint/session';
import { makeDashboardDef } from '../dashboard.fixture.js';
import { BranchRefs } from '../../branches/index.js';
import * as index from '../../log/recordIndex.js';

const identity = { stream: 'brushes', generation: 'one', dataRevision: 'fixtures' };
const create = () => buildDashboard(makeDashboardDef()).createSession();
const actor = { requestedBy: 'user', computedBy: 'user' };
const brush = (s, range = [60, 120], cause = actor) => s.dispatch({
  verb: 'filter', viewId: 'scatter', field: 'price', range, cause,
});
const pick = (s, value) => s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value, cause: actor });
const open = () => openOrderedHistory(create(), identity);
const bytes = s => new TextEncoder().encode(s).length;
const withoutId = ({ delivery, ...rest }) => rest;

function database(initial = []) {
  // Reopening owns a copy of the persisted checkpoint.
  const records = new Map(structuredClone(initial));
  return {
    snapshot: () => structuredClone([...records]),
    transaction(key, run) {
      const row = records.get(key) ?? { state: undefined, receipts: {} };
      return run({
        read: () => row.state,
        write: state => { row.state = state; records.set(key, row); },
        accepted: id => row.receipts[id],
        rememberAcceptance: (id, receipt) => { row.receipts[id] = receipt; },
      });
    },
  };
}

function bind(history, db, { disclose, revision = 'one', proofIdentity, filter, allows } = {}) {
  const grant = {
    session: history.session, reader: 'reader', revision, proofIdentity,
    allows: allows ?? (() => true), discloseSamePageReversal: disclose,
  };
  let current = grant;
  const reader = openHistoryReader(history, db, () => current, filter);
  const port = vizAsTools(history.session, { acts: reader });
  const call = id => port.call('viz.whats_here', { of: ['acts'] }, { toolCallId: 'one', historyDeliveryId: id });
  function issue() {
    expect(reader.qualify()).toBe('ready');
    const id = reader.issue();
    expect(id).toHaveLength(36);
    return id;
  }
  return { reader, grant, call, issue, revoke: () => { current = undefined; } };
}

async function pair(mode = 'clear') {
  const h = open();
  const first = await brush(h.session);
  expect(first.ok).toBe(true);
  if (mode === 'undo') {
    expect((await h.session.undo(first.commit.id, { as: 'user' })).ok).toBe(true);
  } else if (mode === 'replace') {
    expect(h.session.saveSelection('other', { conditions: [
      { viewId: 'bar', kind: 'point', field: 'category', value: 'Work' },
    ] }).ok).toBe(true);
    const applied = await h.session.applySaved('other', actor);
    expect(applied.ok && applied.cleared[0].cause.replacedBy).toBe('other');
  } else {
    if (mode === 'alternate') expect(h.session.newPathAt(first.commit.id, 'alternate', 'user').ok).toBe(true);
    if (mode === 'bookmark') expect(h.session.bookmark('marker', undefined, 'user').ok).toBe(true);
    expect((await brush(h.session, mode === 'same' ? [60, 120] : null,
      mode === 'same' ? { ...actor, intent: 'clear' } : actor)).ok).toBe(true);
  }
  return h;
}

async function restore(history) {
  const cp = await history.checkpoint();
  return restoreOrderedHistory(create, identity, cp.body, cp.sha256);
}

describe('ordered history reversal disclosure', () => {
  it('marks the ordinary clear but not native undo, and gives both the exact same ordinary view when disclosure is absent', async () => {
    const plain = [];
    for (const mode of ['clear', 'undo']) {
      const h = await pair(mode);
      const db = database();
      const ordinary = bind(h, db, { allows: act => !Object.hasOwn(act, 'nettedOut') });
      const id = ordinary.issue();
      plain.push(withoutId(await ordinary.call(id)));
      const authorized = bind(h, database(), { disclose: true });
      const ready = await authorized.call(authorized.issue());
      expect(ready.acts.some(act => Object.hasOwn(act, 'nettedOut'))).toBe(mode === 'clear');
      if (mode === 'clear') {
        expect(ready.acts).toMatchObject([{ kind: 'filter', nettedOut: true }, { kind: 'clear' }]);
        expect(ready.acts[1]).not.toHaveProperty('nettedOut');
      }
    }
    expect(plain[0]).toEqual(plain[1]);
  });

  it('carries a range with an end that leaves its value out to the ordinary reader as recorded, and nets it with its clear', async () => {
    const range = [60, { exclusive: 120 }];
    const h = open();
    expect((await brush(h.session, range)).ok).toBe(true);
    expect((await brush(h.session, null)).ok).toBe(true);
    const plain = bind(h, database());
    const page = await plain.call(plain.issue());
    expect(page.acts[0]).toMatchObject({ kind: 'filter', value: range });
    expect(page.acts[0]).not.toHaveProperty('omitted');
    const r = bind(h, database(), { disclose: true });
    const ready = await r.call(r.issue());
    expect(ready.acts).toMatchObject([{ kind: 'filter', value: range, nettedOut: true }, { kind: 'clear' }]);
  });

  it('does not net a range whose marker differs from the recorded one', async () => {
    const h = open();
    expect((await brush(h.session, [60, { exclusive: 120 }])).ok).toBe(true);
    expect((await brush(h.session, null)).ok).toBe(true);
    const log = h.session.log;
    const r = bind(h, database(), { disclose: true });
    const answer = await r.call(r.issue());
    expect(answer.acts[0]).toHaveProperty('nettedOut');
    // the same check, asked of a page whose brush carries the closed range instead
    const { annotateReversals } = await import('./reversal.ts');
    const asked = value => JSON.stringify({ acts: [{ ...answer.acts[0], nettedOut: undefined, value }, answer.acts[1]] });
    expect(annotateReversals(h, 0, asked([60, { exclusive: 120 }]), log)).toContain('nettedOut');
    expect(annotateReversals(h, 0, asked([60, 120]), log)).toBeUndefined();
    expect(annotateReversals(h, 0, asked([{ exclusive: 60 }, { exclusive: 120 }]), log)).toBeUndefined();
  });

  it.each(['replace', 'alternate', 'bookmark', 'same'])('leaves the %s case unmarked after a trusted restore', async mode => {
    const h = await restore(await pair(mode));
    const r = bind(h, database(), { disclose: true });
    const answer = await r.call(r.issue());
    expect(answer.status).toBe('ready');
    expect(answer.acts.length).toBeGreaterThanOrEqual(2);
    expect(answer.acts.every(act => !Object.hasOwn(act, 'nettedOut'))).toBe(true);
  });

  it('preserves filtered twins and avoids native reversal work even if the derived grant is present', async () => {
    const twins = [];
    for (const alternate of [false, true]) {
      const h = open();
      const first = await brush(h.session);
      if (alternate) expect(h.session.newPathAt(first.commit.id, 'alternate', 'agent').ok).toBe(true);
      else expect(h.session.bookmark('filtered bookmark', undefined, 'agent').ok).toBe(true);
      await brush(h.session, null);
      const db = database();
      const r = bind(h, db, { disclose: true, filter: { revision: 'agent', isOwn: a => a.by === 'agent' } });
      const id = r.issue();
      const lookup = vi.spyOn(index, 'recordById');
      try {
        const got = await r.call(id);
        expect(lookup.mock.calls).toHaveLength(2);
        expect(got.acts.map(a => a.kind)).toEqual(['filter', 'clear']);
        expect(got.acts[0]).not.toHaveProperty('nettedOut');
        expect(r.reader.accept(id)).toBe('accepted');
        twins.push([withoutId(got), db.snapshot()[0][1].state.position]);
      } finally { lookup.mockRestore(); }
    }
    expect(twins[0]).toEqual(twins[1]);
  });

  it('keeps a landed brush unmarked if routing failed before certifying it', async () => {
    const h = open();
    const noteCommit = BranchRefs.prototype.noteCommit;
    const lostResult = new Error('native route did not return');
    const router = vi.spyOn(BranchRefs.prototype, 'noteCommit').mockImplementationOnce(function (record) {
      noteCommit.call(this, record);
      throw lostResult;
    });
    try {
      await expect(brush(h.session)).rejects.toBe(lostResult);
    } finally { router.mockRestore(); }
    const first = h.session.log.records[0];
    expect(h.session.gaps().at(-1)).toMatchObject({ code: 'effect-failed', target: first.id });
    const clear = await brush(h.session, null);
    expect(clear.ok).toBe(true);
    expect(clear.commit.parent).toBe(first.id);

    for (const history of [h, await restore(h)]) {
      const r = bind(history, database(), { disclose: true });
      const answer = await r.call(r.issue());
      expect(answer.acts).toMatchObject([{ id: first.id, kind: 'filter' }, { id: clear.commit.id, kind: 'clear' }]);
      expect(answer.acts[0]).not.toHaveProperty('nettedOut');
    }
  });

  it('serves ordinary rows when exact native source proof is unavailable at the admitted position', async () => {
    const h = await pair();
    const r = bind(h, database(), { disclose: true });
    const id = r.issue();
    const original = index.recordById;
    const seen = new Map();
    const lookup = vi.spyOn(index, 'recordById').mockImplementation((log, recordId) => {
      const count = (seen.get(recordId) ?? 0) + 1;
      seen.set(recordId, count);
      return count === 1 ? original(log, recordId) : undefined;
    });
    try {
      const got = await r.call(id);
      expect(got.acts.map(a => a.kind)).toEqual(['filter', 'clear']);
      expect(got.acts[0]).not.toHaveProperty('nettedOut');
      expect(lookup.mock.calls.length).toBeGreaterThan(2);
    } finally { lookup.mockRestore(); }
  });

  it('fits 8192 UTF-8 bytes, falls back byte-for-byte above the cap, and ignores the spilled clear', async () => {
    async function sample(n, disclose = true) {
      const h = open();
      await pick(h.session, '漢'.repeat(1000) + 'a'.repeat(n));
      await brush(h.session);
      await brush(h.session, null);
      const db = database();
      const r = bind(h, db, { disclose });
      const id = r.issue();
      const lookup = vi.spyOn(index, 'recordById');
      try {
        const body = r.reader.page(id);
        const bodyWithoutId = body.replace(id, '<same-id>');
        const reads = lookup.mock.calls.map(([, recordID]) => recordID);
        return { history: h, store: db.snapshot(), id, body, byteLength: bytes(body), reply: JSON.parse(body), bodyWithoutId, reads };
      } finally { lookup.mockRestore(); }
    }
    const small = await sample(0);
    expect(small.reply.acts[1]).toHaveProperty('nettedOut', true);
    const n = 8192 - small.byteLength;
    const exact = await sample(n);
    expect(exact.byteLength).toBe(8192);
    expect(exact.reply.acts[1]).toHaveProperty('nettedOut', true);
    const overflow = await sample(n + 1);
    const plain = await sample(n + 1, false);
    expect(overflow.bodyWithoutId).toBe(plain.bodyWithoutId);
    expect(overflow.store[0][1].state.window.pending.through).toBe(plain.store[0][1].state.window.pending.through);

    // Both pages contain all three rows. Recovery depends on the actual saved
    // form, so falling back to the plain body also makes it ordinarily readable.
    for (const [sampled, needsDisclosure, byteLength] of [[exact, true, 8192], [overflow, false, 8171]]) {
      const restored = await restore(sampled.history);
      const saved = database(sampled.store);
      const ordinary = bind(restored, saved);
      if (needsDisclosure) {
        expect(ordinary.reader.qualify()).toBe('unavailable');
        expect(ordinary.reader.issue()).toBeUndefined();
        expect(await ordinary.call(sampled.id)).toEqual({ status: 'unavailable' });
        expect(saved.snapshot()).toEqual(sampled.store);
        expect(ordinary.reader.accept(sampled.id)).toBe('unavailable');
        expect(saved.snapshot()).toEqual(sampled.store);
      }
      const recovered = needsDisclosure ? bind(restored, saved, { disclose: true }) : ordinary;
      expect(sampled.reply.acts).toHaveLength(3);
      expect(sampled.byteLength).toBe(byteLength);
      expect(recovered.issue()).toBe(sampled.id);
      expect(recovered.reader.page(sampled.id)).toBe(sampled.body);
      expect(await recovered.call(sampled.id)).toEqual(sampled.reply);
      expect(recovered.reader.accept(sampled.id)).toBe('accepted');
      expect(recovered.reader.accept(sampled.id)).toBe('accepted');
      const after = saved.snapshot();
      expect(after[0][1].state.position).toBe(3);
      expect(ordinary.reader.accept(sampled.id)).toBe(needsDisclosure ? 'unavailable' : 'accepted');
      expect(saved.snapshot()).toEqual(after);
    }
    const spilled = await sample(n + (8192 - plain.byteLength) + 2);
    expect(spilled.reply).toMatchObject({ status: 'ready', boundary: 'open' });
    expect(spilled.reply.acts.map(a => a.kind)).toEqual(['select', 'filter']);
    expect(spilled.reply.acts[1]).not.toHaveProperty('nettedOut');
    expect(spilled.reads).toEqual(['s1', 's2', 's3']);
  });

  it('never annotates a pair split at the entry cap or into a future window', async () => {
    for (const future of [false, true]) {
      const h = open();
      await brush(h.session);
      if (!future) {
        for (let i = 0; i < 19; i++) expect(h.session.bookmark('note-' + i).ok).toBe(true);
        await brush(h.session, null);
      }
      const r = bind(h, database(), { disclose: true });
      const id = r.issue();
      const bytes = r.reader.page(id);
      if (future) await brush(h.session, null);
      const first = await r.call(id);
      expect(first.acts[0]).not.toHaveProperty('nettedOut');
      expect(r.reader.page(id)).toBe(bytes);
      expect(r.reader.accept(id)).toBe('accepted');
      const next = future ? r.issue() : r.reader.issue();
      expect((await r.call(next)).acts).toMatchObject([{ kind: 'clear' }]);
    }
  });

  it.each([undefined, 'equivalent-grant'])('recovers an annotated delivery exactly with proof identity %s', async proofIdentity => {
    const h = await pair();
    const db = database();
    const first = bind(h, db, { disclose: true, proofIdentity });
    const id = first.issue();
    const body = first.reader.page(id);
    expect(JSON.parse(body).acts[0]).toHaveProperty('nettedOut', true);
    await brush(h.session, [70, 100]);
    const restored = await restore(h);
    const reopened = bind(restored, database(db.snapshot()), { disclose: true, proofIdentity });
    expect(reopened.issue()).toBe(id);
    const lookup = vi.spyOn(index, 'recordById');
    try {
      expect(reopened.reader.page(id)).toBe(body);
      expect(lookup).not.toHaveBeenCalled();
    } finally { lookup.mockRestore(); }
    expect(reopened.reader.accept(id)).toBe('accepted');
    expect(reopened.reader.accept(id)).toBe('accepted');
    const later = await reopened.call(reopened.issue());
    expect(later.acts).toHaveLength(1);
    expect(later.acts[0]).not.toHaveProperty('nettedOut');
  });

  it('gives an authorized reader a positive pair from the native restored journal before any delivery exists', async () => {
    const h = await restore(await pair());
    const r = bind(h, database(), { disclose: true });
    expect((await r.call(r.issue())).acts[0]).toHaveProperty('nettedOut', true);
  });

  it('keeps legacy checkpoints readable and rejects incompatible route metadata', async () => {
    const h = await pair();
    const saved = await h.checkpoint();
    async function restoreEdited(edit) {
      const data = JSON.parse(saved.body);
      edit(data.entries);
      const body = JSON.stringify(data);
      return restoreOrderedHistory(create, identity, body, createHash('sha256').update(body).digest('hex'));
    }
    const legacy = await restoreEdited(rows => rows.forEach(row => { delete row.routed; }));
    const r = bind(legacy, database(), { disclose: true });
    const reply = await r.call(r.issue());
    expect(reply.acts.map(act => act.kind)).toEqual(['filter', 'clear']);
    expect(reply.acts[0]).not.toHaveProperty('nettedOut');
    await expect(restoreEdited(rows => { rows[1].routed = 'start'; })).rejects.toThrow(/inconsistent/);
  });

  it('keeps restricted retries opaque despite tampering with the trusted checkpoint position', async () => {
    const h = await pair();
    const db = database();
    const r = bind(h, db, { disclose: true, proofIdentity: 'checkpoint' });
    const id = r.issue();
    expect(JSON.parse(r.reader.page(id)).acts[0]).toHaveProperty('nettedOut', true);
    for (const edit of [
      p => { p.id = crypto.randomUUID(); },
      p => { p.from = 1; },
      p => { p.through = 0; },
      p => { p.through = 3; },
      p => { p.reversal.fromAnchor = 'other'; },
      p => { p.reversal.throughAnchor = 'other'; },
    ]) {
      const checkpoint = db.snapshot();
      edit(checkpoint[0][1].state.window.pending);
      const wrong = database(checkpoint);
      const reopen = bind(h, wrong, { disclose: true, proofIdentity: 'checkpoint' });
      expect(reopen.reader.qualify()).toBe('unavailable');
      expect(reopen.reader.issue()).toBeUndefined();
      expect(await reopen.call(id)).toEqual({ status: 'unavailable' });
      expect(reopen.reader.accept(id)).toBe('unavailable');
      expect(wrong.snapshot()).toEqual(checkpoint);
    }
  });

  it('rejects a derived permission change while preparing the annotated result', async () => {
    const h = await pair();
    const db = database();
    const r = bind(h, db, { disclose: true });
    const id = r.issue();
    const before = db.snapshot();
    let reads = 0;
    const original = index.recordById;
    const observed = vi.spyOn(index, 'recordById').mockImplementation((...args) => {
      if (++reads === 3) delete r.grant.discloseSamePageReversal;
      return original(...args);
    });
    try {
      expect(await r.call(id)).toEqual({ status: 'unavailable' });
      expect(db.snapshot()).toEqual(before);
    } finally { observed.mockRestore(); }
  });

  it('keeps a derived opt-in added after registration out of the ordinary page', async () => {
    const h = await pair();
    const r = bind(h, database());
    r.grant.discloseSamePageReversal = true;
    const got = await r.call(r.issue());
    expect(got.acts[0]).not.toHaveProperty('nettedOut');
  });

  it('keeps ordinary pages usable if the optional derived permission is unavailable', async () => {
    const h = await pair();
    const r = bind(h, database(), { disclose: true });
    const id = r.issue();
    Object.defineProperty(r.grant, 'discloseSamePageReversal', {
      get() { throw new Error('derived grant unavailable'); },
    });
    const got = await r.call(id);
    expect(got.status).toBe('ready');
    expect(got.acts[0]).not.toHaveProperty('nettedOut');
  });

  it('does not replace or acknowledge an unavailable annotated delivery or expose its accepted receipt', async () => {
    const h = await pair();
    const db = database();
    const initial = bind(h, db, { disclose: true, proofIdentity: 'attested' });
    const id = initial.issue();
    expect(JSON.parse(initial.reader.page(id)).acts[0]).toHaveProperty('nettedOut', true);
    const restored = await restore(h);
    const lost = database(db.snapshot());
    const restricted = bind(restored, lost, { proofIdentity: 'attested' });
    const original = lost.snapshot();
    expect(restricted.reader.qualify()).toBe('unavailable');
    expect(restricted.reader.issue()).toBeUndefined();
    expect(await restricted.call(id)).toEqual({ status: 'unavailable' });
    expect(restricted.reader.accept(id)).toBe('unavailable');
    expect(lost.snapshot()).toEqual(original);
    const revised = bind(restored, lost, { revision: 'restricted', proofIdentity: 'attested' });
    expect(await revised.call(id)).toEqual({ status: 'unavailable' });
    expect(revised.reader.accept(id)).toBe('unavailable');
    expect(initial.reader.accept(id)).toBe('accepted');
    const accepted = database(db.snapshot());
    const withoutDisclosure = bind(restored, accepted, { proofIdentity: 'attested' });
    const before = accepted.snapshot();
    expect(withoutDisclosure.reader.accept(id)).toBe('unavailable');
    expect(accepted.snapshot()).toEqual(before);
    expect(before[0][1].state.position).toBe(2);
  });

  it('does not rematerialize a previously plain delivery when a new grant can disclose', async () => {
    const h = await pair();
    const db = database();
    const ordinary = bind(h, db);
    const id = ordinary.issue();
    const body = ordinary.reader.page(id);
    const reopened = bind(await restore(h), database(db.snapshot()), { disclose: true });
    expect(reopened.issue()).toBe(id);
    expect(reopened.reader.page(id)).toBe(body);
    expect(JSON.parse(body).acts[0]).not.toHaveProperty('nettedOut');
  });

  it('does not admit actor callbacks writing derived data into the ordinary act', async () => {
    const h = await pair();
    const db = database();
    let mutate = false;
    const r = bind(h, db, {
      allows(act) {
        if (mutate) act.nettedOut = true;
        return true;
      },
    });
    const id = r.issue();
    mutate = true;
    expect(await r.call(id)).toEqual({ status: 'unavailable' });
    expect(db.snapshot()[0][1].state.window).not.toHaveProperty('pending');
  });

  it('withholds the delivery if the base grant changes during the derived grant read', async () => {
    const h = await pair();
    const db = database();
    const r = bind(h, db, { disclose: true });
    const id = r.issue();
    const before = db.snapshot();
    Object.defineProperty(r.grant, 'discloseSamePageReversal', {
      get() {
        r.revoke();
        return true;
      },
    });
    const record = vi.spyOn(index, 'recordById');
    try {
      expect(await r.call(id)).toEqual({ status: 'unavailable' });
      expect(record.mock.calls.map(([, id]) => id)).toEqual(['s1', 's2']);
      expect(db.snapshot()).toEqual(before);
    } finally { record.mockRestore(); }
  });

  it('withholds the plain fallback if the base grant changes during inconclusive native proof', async () => {
    const h = await pair();
    const db = database();
    const r = bind(h, db, { disclose: true });
    const id = r.issue();
    const before = db.snapshot();
    let count = 0;
    const original = index.recordById;
    const record = vi.spyOn(index, 'recordById').mockImplementation((log, recordID) => {
      if (++count === 3) {
        r.revoke();
        return undefined;
      }
      return original(log, recordID);
    });
    try {
      expect(await r.call(id)).toEqual({ status: 'unavailable' });
      expect(record.mock.calls.map(([, id]) => id)).toEqual(['s1', 's2', 's1', 's2']);
      expect(db.snapshot()).toEqual(before);
    } finally { record.mockRestore(); }
  });

  it('serves ordinary rows through an ordered history wrapper without native journal identity', async () => {
    const h = await pair();
    const wrapper = { ...h, get complete() { return h.complete; } };
    const ordinary = bind(wrapper, database());
    const optedIn = bind(wrapper, database(), { disclose: true });
    const plain = await ordinary.call(ordinary.issue());
    expect(plain.acts.map(act => act.kind)).toEqual(['filter', 'clear']);
    expect(plain.acts[0]).not.toHaveProperty('nettedOut');
    expect(withoutId(await optedIn.call(optedIn.issue()))).toEqual(withoutId(plain));
  });

  it('does not write delivery bytes when the base grant is revoked during admission', async () => {
    const h = await pair();
    const db = database();
    let active = false;
    const r = bind(h, db, {
      disclose: true,
      allows(act) {
        if (active && act.kind === 'clear') r.revoke();
        return true;
      },
    });
    const id = r.issue();
    const before = db.snapshot();
    active = true;
    expect(await r.call(id)).toEqual({ status: 'unavailable' });
    expect(db.snapshot()).toEqual(before);
  });
});
