import { describe, expect, it } from 'vitest';
import { nativeEntries } from './nativeEntries.js';
import { registerRecordIndex } from '../../log/recordIndex.js';
import { openHistoryReader, openOrdinaryCutReader } from './reader.js';
import { nameHistory } from './readerRecords.js';

const refused = { status: 'unavailable' };
const act = (value, by = 'user') => ({ kind: 'select', by, value });

// The history and store are the host's two inputs. Both are deliberately inspectable so
// tests can reopen a reader, change field grants, and model the loss of a stored delivery.
function host(acts = []) {
  const state = new Map();
  const receipts = new Map();
  const session = { revision: 'dashboard-v1' };
  const history = {
    session, identity: { stream: 'stream', generation: 'one', dataRevision: 'data' },
    lineage: 'lineage', complete: true,
    get length() { return acts.length; },
    at: i => acts[i],
    witness: i => i <= acts.length ? 'anchor-' + i : undefined,
  };
  // The journal names every history it makes, and a reader door refuses any other. This hand-built one is named the same way.
  nameHistory(session, history.lineage, false);
  const store = { transaction: (key, run) => run({
    read: () => state.get(key),
    write: next => state.set(key, next),
    accepted: id => receipts.get(key + id),
    rememberAcceptance: (id, rec) => receipts.set(key + id, rec),
  }) };
  const grant = { session, reader: 'reader', revision: 'policy', allows: () => true };
  const open = (live = () => grant, filter, consumer) => openHistoryReader(history, store, live, filter, consumer);
  return { history, state, receipts, grant, open, store };
}
function issue(reader) {
  expect(reader.qualify()).toBe('ready');
  const id = reader.issue();
  expect(id).toHaveLength(36);
  return id;
}
const page = (r, id) => JSON.parse(r.page(id));

it('opens the public reader with the original methods and without reading the store', () => {
  const { history, grant } = host();
  let grantReads = 0;
  const store = { transaction: () => { throw Error('opening must not read the store'); } };
  const current = () => { grantReads++; return grant; };
  const publicReader = openHistoryReader(history, store, current);
  expect(Object.keys(publicReader)).toEqual(['qualify', 'issue', 'page', 'accept', 'dispose']);
  expect(grantReads).toBe(1);
  const privateReader = openOrdinaryCutReader(history, store, current);
  expect(Object.keys(privateReader.reader)).toEqual(Object.keys(publicReader));
  expect(typeof privateReader.cut).toBe('function');
  expect(grantReads).toBe(2);
});

it('exposes a drained native cut only with a current ordinary attested grant', () => {
  const { history, state, store, grant } = host([act('one')]);
  const unproved = openOrdinaryCutReader(history, store, () => grant);
  const id = issue(unproved.reader);
  expect(page(unproved.reader, id).status).toBe('ready');
  expect(unproved.reader.accept(id)).toBe('accepted');
  expect(state.size).toBe(1);
  expect(unproved.cut()).toBeUndefined();

  const attested = { ...grant, proofIdentity:'reader-proof' };
  let current = attested;
  const ordinary = openOrdinaryCutReader(history, store, () => current);
  expect(ordinary.cut()).toMatchObject({ position:1, anchor:'anchor-1', proofIdentity:'reader-proof' });
  current = undefined;
  expect(ordinary.cut()).toBeUndefined();
});

describe('authorized reader delivery', () => {
  it('freezes 257 acts, recovers a lost response, and leaves a later append for the next window', () => {
    const acts = Array.from({ length: 257 }, (_, i) => act(i));
    const { open } = host(acts);
    const r = open();
    expect(r.issue()).toBeUndefined();
    expect(r.qualify()).toBe('pending');
    expect(r.issue()).toBeUndefined();
    const first = issue(r);
    const body = r.page(first);
    acts.push(act('later'));
    const reopened = open();
    expect(reopened.qualify()).toBe('pending');
    expect(issue(reopened)).toBe(first);
    expect(reopened.page(first)).toBe(body);
    const seen = [];
    let id = first;
    for (;;) {
      const answer = page(reopened, id);
      expect(answer.status).toBe('ready');
      expect(answer.acts.length).toBeLessThanOrEqual(20);
      seen.push(...answer.acts.map(a => a.value));
      expect(reopened.accept(id)).toBe('accepted');
      if (answer.boundary === 'done') break;
      id = reopened.issue();
    }
    expect(seen).toEqual(Array.from({ length: 257 }, (_, i) => i));
    expect(page(reopened, issue(reopened)).acts).toEqual([act('later')]);
    expect(reopened.accept(first)).toBe('accepted');
  });

  it('recovers the same acceptance under equivalent authority attested by the host', () => {
    const h = host([act('recorded')]);
    h.grant.proofIdentity = 'same-approved-fields';
    const r = h.open();
    const id = issue(r);
    expect(page(r, id).acts).toEqual([act('recorded')]);
    expect(r.accept(id)).toBe('accepted');
    let checks = 0;
    const equivalent = { ...h.grant, allows: () => { checks++; return true; } };
    expect(h.open(() => equivalent).accept(id)).toBe('accepted');
    expect(checks).toBe(0);
    const different = { ...equivalent, proofIdentity: 'different-fields' };
    expect(h.open(() => different).accept(id)).toBe('accepted');
    expect(checks).toBe(1);
  });

  it('requires the original outstanding delivery to recover an unaccepted page', () => {
    const h = host([act('old')]);
    const reader = h.open();
    const id = issue(reader);
    expect(page(reader, id).acts).toEqual([act('old')]);
    const [[key, { position, anchor }]] = h.state;
    h.state.set(key, { position, anchor });
    const reopened = h.open();
    expect(reopened.qualify()).toBe('ready');
    expect(page(reopened, id)).toEqual(refused);
    expect(reopened.issue()).not.toBe(id);
    expect(reopened.accept(id)).toBe('unavailable');
  });

  it('scopes a reader to a live grant and filter revision', () => {
    const h = host();
    for (const invalid of [undefined, { ...h.grant, session: {} }, { ...h.grant, reader: '' },
      { ...h.grant, revision: 'x'.repeat(257) }, { ...h.grant, proofIdentity: '' }]) {
      expect(() => h.open(() => invalid)).toThrow(/grant/);
    }
    expect(() => h.open(undefined, { revision: '' })).toThrow(/filter/);
    const filter = { revision: 'one', isOwn: () => false };
    for (const invalidate of [
      () => { filter.revision = 'two'; }, () => { h.grant.reader = 'someone'; },
      () => { h.grant.revision = 'new'; }, () => { h.grant.session = {}; },
      () => { h.grant.proofIdentity = 'different'; }, () => { h.history.complete = false; },
    ]) {
      Object.assign(h.grant, { session: h.history.session, reader: 'reader', revision: 'policy', proofIdentity: undefined });
      filter.revision = 'one';
      const r = h.open(undefined, filter);
      invalidate();
      expect(r.issue()).toBeUndefined();
    }
    h.history.complete = true;
    let live = true;
    h.grant.session = h.history.session;
    const r = h.open(() => { if (!live) throw Error('grant lookup failed'); return h.grant; });
    live = false;
    expect(r.qualify()).toBe('unavailable');
    expect(page(r, '')).toEqual(refused);
    expect(r.accept('')).toBe('unavailable');
    live = true;
    r.dispose();
    expect(r.issue()).toBeUndefined();
  });

  it('refuses missing evidence, changed anchors and withdrawals during qualification', () => {
    for (const allows of [() => false, () => { throw Error('field grant unavailable'); }]) {
      const h = host([act(1)]);
      h.grant.allows = allows;
      const r = h.open();
      expect(r.qualify()).toBe('unavailable');
      expect(r.qualify()).toBe('unavailable');
      expect(r.issue()).toBeUndefined();
    }
    const h = host([act(1)]);
    let live = h.grant;
    const r = h.open(() => live);
    h.grant.allows = () => { live = undefined; return true; };
    expect(r.qualify()).toBe('unavailable');
    live = h.grant;
    h.grant.allows = () => true;
    issue(r);
    const [[key, s]] = h.state;
    h.state.set(key, { ...s, anchor: 'other' });
    expect(r.qualify()).toBe('unavailable');
    h.state.set(key, { ...s, window: { ...s.window, witness: 'other' } });
    expect(r.qualify()).toBe('unavailable');
    expect(r.issue()).toBeUndefined();
    const missing = host([undefined]).open();
    expect(missing.qualify()).toBe('unavailable');
  });

  it('rechecks the grant during page construction, recovery and acceptance', () => {
    for (const value of [1, {}, '漢'.repeat(4000)]) {
      const h = host([act(value)]);
      let live = h.grant;
      const r = h.open(() => live);
      const id = issue(r);
      h.grant.allows = () => { live = undefined; return true; };
      expect(page(r, id)).toEqual(refused);
    }
    const h = host([act(1)]);
    const r = h.open();
    const id = issue(r);
    h.grant.allows = () => false;
    expect(page(r, id)).toEqual(refused);
    h.grant.allows = () => true;
    expect(r.accept(id)).toBe('unavailable');
    expect(r.accept(null)).toBe('unavailable');
    expect(r.accept('short')).toBe('unavailable');
    expect(page(r, '')).toEqual(refused);
    expect(page(r, id).acts).toEqual([act(1)]);
    expect(r.accept(crypto.randomUUID())).toBe('unavailable');
    const [[key, s]] = h.state;
    h.state.set(key, { ...s, position: 1 });
    expect(r.accept(id)).toBe('unavailable');
    h.state.set(key, s);
    expect(r.accept(id)).toBe('accepted');
    const [[k, receipt]] = h.receipts;
    for (const patch of [{ from: NaN }, { position: NaN }, { from: -1 }, { position: -1 },
      { position: 257 }, { anchor: 'other' }]) {
      h.receipts.set(k, { ...receipt, ...patch });
      expect(r.accept(id)).toBe('unavailable');
    }
    h.receipts.set(k, receipt);
    const reopened = h.open();
    h.grant.allows = () => false;
    expect(reopened.accept(id)).toBe('unavailable');
    h.grant.allows = () => true;
    expect(reopened.accept(id)).toBe('accepted');
  });

  it('checks authority again when loading an already stored page and accepting its result', () => {
    const h = host([act(1)]);
    let reads = 0;
    let revokeAt = Infinity;
    const r = h.open(() => ++reads === revokeAt ? undefined : h.grant);
    const id = issue(r);
    expect(page(r, id).acts).toEqual([act(1)]);
    revokeAt = reads + 2;
    expect(page(r, id)).toEqual(refused);
    revokeAt = reads + 2;
    expect(r.accept(id)).toBe('unavailable');
    expect(r.accept(id)).toBe('accepted');
  });

  it('retains unknown actors under an own-acts filter and reports filter failures', () => {
    const h = host([act(null, 'unknown'), act(true, 'agent')]);
    const filter = { revision: 'v1', isOwn: a => a.by === 'agent' };
    const r = h.open(undefined, filter);
    const id = issue(r);
    filter.isOwn = () => { throw Error('filter unavailable'); };
    expect(page(r, id)).toEqual(refused);
    filter.isOwn = a => a.by === 'agent';
    expect(page(r, id)).toMatchObject({ acts: [act(null, 'unknown')], omittedOwn: 1 });
  });

  it('projects only native match data and refuses malformed polarity, members or source records', () => {
    const cases = [
      { kind:'match', value:{values:['A'], exclude:false, extra:'private'}, expected:{values:['A'], exclude:false} },
      { kind:'match', value:{values:['A']}, verb:'describe' },
      { kind:'match', value:{values:'A'} },
      { kind:'match', value:{values:Array(2)} },
      { kind:'match', value:{values:[NaN]} },
      { kind:'match', value:{values:[-0]} },
      { kind:'match', value:{values:['A']}, entry:{kind:'commit',id:'another'} },
      { kind:'match', value:{values:['A']}, entry:{kind:'refused',id:'s1'} },
      { kind:'match', value:{values:['A']}, entry:null },
      { kind:'match', value:{values:['A'],exclude:'yes'} },
      { kind:'match', value:{values:[[1]]} },
      { kind:'match', value:{values:['A']}, copy:true },
      { kind:'point', value:{values:['A']} },
    ];
    for (const {kind,value,verb,copy,expected,entry} of cases) {
      // Supply an indexed record directly for malformed cases the native selection writer itself refuses.
      const log = {};
      const record = {id:'s1',kind,value};
      registerRecordIndex(log, new Map([[record.id, record]]));
      const row = {id:record.id,kind:verb ?? 'select',by:'user',value:copy ? structuredClone(record.value) : record.value};
      const fixture = host([row]);
      fixture.history.session.log = log;
      if (entry !== null) nativeEntries.set(fixture.history,[entry ?? {kind:'commit',id:record.id}]);
      const receiver = {};
      let application;
      const reader = fixture.open(undefined,undefined,{format:'native-match',version:1,openPartition:()=>true,receiver,
        currentReceiver:()=>receiver,hasApplied:(id,body)=>application?.id===id && application.body===body});
      const id = issue(reader);
      if (expected) {
        const body=reader.page(id);
        expect(JSON.parse(body).acts).toEqual([{...row,value:expected}]);
        application={id,body};
        expect(reader.accept(id)).toBe('accepted');
      } else {
        // A value the receiver cannot decode is left out and named; the act is still delivered and accepted.
        const body=reader.page(id);
        const {value:_, ...rest}=row;
        expect(JSON.parse(body).acts).toEqual([{...rest,omitted:{value:'unsupported-value'}}]);
        application={id,body};
        expect(reader.accept(id)).toBe('accepted');
      }
    }
  });

  it('delivers a value it cannot carry as a named omission after a preceding good act, and reading goes on', () => {
    for (const [value, reason] of [
      [NaN, 'unsupported-value'], [-0, 'unsupported-value'], [1n, 'unsupported-value'],
      [{}, 'unsupported-value'], [[NaN], 'unsupported-value'], [[-0], 'unsupported-value'],
      [[[1]], 'unsupported-value'], [Array(8193).fill(null), 'too-large'],
      [['x'.repeat(8192)], 'too-large'], ['x'.repeat(8193), 'too-large'],
      // fits the per-value check, but not a page on its own: only its identity is delivered
      ['漢'.repeat(4000), 'too-large'],
    ]) {
      const good = act([null, false, 1, 'ok']);
      const after = act('after');
      const r = host([good, act(value), after]).open();
      const delivered = [];
      for (let round = 0; round < 3 && delivered.length < 3; round++) {
        const id = issue(r);
        delivered.push(...page(r, id).acts);
        expect(r.accept(id)).toBe('accepted');
      }
      expect(delivered).toEqual([good, { kind: 'select', by: 'user', omitted: { value: reason } }, after]);
    }
    // An act whose identity cannot be carried, or does not fit a page even alone, is still refused.
    for (const [row, reason] of [
      [{ ...act(1), id: 'x'.repeat(8193) }, 'entry-too-large'],
      [{ ...act(1), by: NaN }, 'unsupported-value'],
      [{ ...act(1), id: 'x'.repeat(5000), at: 'x'.repeat(5000) }, 'entry-too-large'],
    ]) {
      const r = host([row]).open();
      expect(page(r, issue(r))).toEqual({ status: 'unavailable', reason });
    }
    const h = host([{ ...act(true), optional: undefined }]);
    const r = h.open();
    expect(page(r, issue(r)).acts).toEqual([act(true)]);
  });

  it.each([
    ['cannot be carried', { ...act(1), by: NaN }],
    ['does not fit a page even alone', { ...act(1), id: 'x'.repeat(5000), at: 'x'.repeat(5000) }],
  ])('an act whose identity %s, met after authority was lost, answers unavailable with no reason', (_name, row) => {
    const h = host([row]);
    let revoked = false;
    const r = h.open(() => (revoked ? undefined : h.grant));
    const id = issue(r);
    // the grant is withdrawn while the act is being judged: the refusal must not say why, only that it is unavailable
    h.grant.allows = () => { revoked = true; return true; };
    expect(page(r, id)).toEqual(refused);
  });
});
