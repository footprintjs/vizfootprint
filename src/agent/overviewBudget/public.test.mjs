import { describe, it, expect, vi } from 'vitest';
import { applySurfaceDelta, buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { makeDashboard, REALISTIC } from '../../../bench/surface/shapes.js';
import { doorSentence } from './doorRefusal.js';
import { refusalSentence } from './refusal.js';

const cap = 16000;
const opts = { budgetedOverview: true };
const refusal = { ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE' };
/** A refusal that says why. The sentences are pinned word for word in `./refusal.test.mjs`. */
const because = cause => ({ ...refusal, detail: refusalSentence(cause) });
const bytes = value => Buffer.byteLength(JSON.stringify(value), 'utf8');
const text = JSON.stringify;
const small = () => buildDashboard({
  data: { data: { rows: [{ category: 'A' }] } }, defaultTable: 'data',
  actors: { bar: { actor: 'user' } },
  encodings: [{ viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } }],
}).createSession();
const grantFor = (session, extra = {}) => Object.freeze({
  session, reader: 'reader', revision: session.revision, overviewPartSizes: true, ...extra,
});
const make = (session = small(), limits = cap) => {
  const grant = grantFor(session);
  const port = vizAsTools(session, { overviewMaxBytes: limits, readPosition: () => grant });
  return { session, port, read: args => port.call('viz.whats_here', args) };
};
const pick = async port => {
  const reply = await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'A' });
  expect(reply.ok).toBe(true);
};
const bookmark = async port => expect((await port.call('viz.bookmark', { label: 'back here' })).ok).toBe(true);

describe('whole-reply overview budget', () => {
  it('caps the nine-view public reply including omission metadata and leaves ordinary bytes and history routing intact', async () => {
    const session = makeDashboard(REALISTIC).createSession();
    const { port, read } = make(session);
    const ordinary = vizAsTools(session);
    const released = await ordinary.call('viz.whats_here');
    // 49,055 before 4.0.0's revision, `r-sha256:` and 64 hex on `basis`, 63 bytes longer than `r-<8 hex>`
    expect(bytes(released)).toBe(49118);
    expect(port.tools()).toEqual(ordinary.tools());
    const reply = await read();
    expect(reply.overviewCoverage).toBe('partial');
    expect(bytes(reply)).toBeLessThanOrEqual(16000);
    expect(reply.basis).toEqual(released.basis);
    expect(reply.omitted).toEqual([
      { part: 'links', reason: 'over-budget', bytes: 20511 },
      { part: 'views', reason: 'over-budget', bytes: 19514 },
    ]);
    for (const [part, value] of Object.entries(released)) {
      if (part !== 'views' && part !== 'links') expect(reply[part]).toEqual(value);
    }
    const cold = await read({ since: 'foreign-position' });
    expect(cold.since).toMatchObject({ served: 'partial', reason: 'not-held' });
    expect(cold.basis.readPosition).toBeUndefined();
    expect(bytes(cold)).toBeLessThanOrEqual(cap);
    expect(text(await ordinary.call('viz.whats_here'))).toBe(text(released));

    const acts = { page: vi.fn(() => text({ status: 'ready', acts: ['test-only history fixture'] })) };
    const history = vizAsTools(session, { overviewMaxBytes: 50, readPosition: () => grantFor(session), acts });
    const context = { toolCallId: 'owner-call', historyDeliveryId: 'd'.repeat(36) };
    expect(await history.call('viz.whats_here', { of: ['acts'] }, context)).toEqual(
      await vizAsTools(session, { acts }).call('viz.whats_here', { of: ['acts'] }, context),
    );
    expect(await history.call('viz.whats_here', { of: ['acts'] })).toEqual({ status: 'unavailable' });
    expect(await history.call('viz.whats_here', { get of() { throw Error('hidden'); } })).toEqual(refusal);
  });

  it('requires authorization and bounds malformed arguments and the minimum envelope', async () => {
    const session = small();
    const grant = grantFor(session);
    expect(() => vizAsTools(session, { overviewMaxBytes: cap })).toThrow();
    for (const limit of [49, 50.5, Number.MAX_SAFE_INTEGER + 1, NaN]) {
      expect(() => vizAsTools(session, { overviewMaxBytes: limit, readPosition: () => grant })).toThrow();
    }
    expect(bytes(refusal)).toBe(50);
    expect(await make(session, 50).read()).toEqual(refusal);
    const ungranted = vizAsTools(session, {
      overviewMaxBytes: cap, readPosition: () => grantFor(session, { overviewPartSizes: undefined }),
    });
    expect(await ungranted.call('viz.whats_here')).toEqual(refusal);
    const thrown = vizAsTools(session, { overviewMaxBytes: cap, readPosition: () => { throw Error('private'); } });
    expect(await thrown.call('viz.whats_here')).toEqual(refusal);
    const { port, read } = make(session);
    const since = { why: 'since', maxLength: 38 };
    for (const [args, cause] of [
      [{ since: 'é'.repeat(17000) }, since], [{ of: ['a'.repeat(17000)] }, { why: 'part', sent: 'a'.repeat(17000) }],
      [{ of: ['unknown'] }, { why: 'part', sent: 'unknown' }],
      [{ of: 'views' }, { why: 'of' }], [{ since: 7 }, since],
      [{ maxBytes: cap }, { why: 'unlisted', keys: ['maxBytes'], takes: ['of', 'since'] }], [[], { why: 'arguments' }],
      [{ get since() { throw Error('getter'); } }, since], [{ of: new Array(1) }, { why: 'of' }],
    ]) {
      const reply = await read(args);
      expect(reply).toEqual(because(cause));
      expect(bytes(reply)).toBeLessThan(1200); // bounded, whatever the caller sent
    }
    expect(await port.call('viz.whats_here', {}, {})).toEqual(because({ why: 'context' }));
  });

  it('admits data-only overview parts and bounds unreadable runtime inputs', async () => {
    const { port, read } = make();
    const revocable = Proxy.revocable({}, {});
    revocable.revoke();
    expect(await port.call('viz.whats_here', {}, revocable.proxy)).toEqual(because({ why: 'context' }));
    const inaccessible = new Proxy({}, { getPrototypeOf() { throw Error('private argument'); } });
    const getter = vi.fn(() => 'views');
    const accessorPart = [];
    Object.defineProperty(accessorPart, '0', { get: getter });
    const invalidLength = length => ({ of: new Proxy([], {
      get(target, key, receiver) { return key === 'length' ? length : Reflect.get(target, key, receiver); },
    }) });
    const unreadable = { why: 'arguments' };
    for (const [bad, cause] of [[null, unreadable], ['views', unreadable], [Object.create(Date.prototype), unreadable],
      [inaccessible, unreadable], [{ of: accessorPart }, { why: 'of' }], [{ get of() { return getter(); } }, { why: 'of' }],
      [invalidLength(-1), { why: 'of' }], [invalidLength(1.5), { why: 'of' }]]) {
      expect(await read(bad)).toEqual(because(cause));
    }
    expect(getter).not.toHaveBeenCalled();
    const partial = await read(Object.assign(Object.create(null), { of: ['views'], since: 'prior' }));
    expect(partial.overviewCoverage).toBe('partial');
    expect(partial.since).toMatchObject({ requested: 'prior', reason: 'not-held' });
    expect(partial.views).toHaveLength(1);
    expect(partial.basis.readPosition).toBeUndefined();
  });

  it('returns fixed bytes when the authorized native projection fails', async () => {
    const { session, read } = make();
    const prior = await read();
    vi.spyOn(session, 'overview').mockRejectedValueOnce(new Error('private projection failure'));
    expect(await read({ since: prior.basis.readPosition })).toEqual(because({ why: 'failed' }));
    const current = await read({ since: prior.basis.readPosition });
    expect(current.overviewCoverage).toBe('delta');
    expect(text(applySurfaceDelta(prior, current, opts).answer)).toBe(text(prior));
  });

  it('admits a real 16000-byte reply and rejects whole-value delivery at 16001 bytes', async () => {
    const { session, read } = make();
    const overview = session.overview.bind(session);
    let data = '';
    vi.spyOn(session, 'overview').mockImplementation(async () => ({ ...await overview(), sample: data }));
    const blank = await read();
    const remainder = cap - bytes(blank);
    data = 'é'.repeat(Math.floor(remainder / 2)) + 'a'.repeat(remainder % 2);
    const exact = await read();
    expect(exact.overviewCoverage).toBe('complete');
    expect(bytes(exact)).toBe(16000);
    const exactField = data;
    data += 'a';
    expect(bytes({ ...exact, sample: data })).toBe(16001);
    const over = await read();
    expect(over.overviewCoverage).toBe('partial');
    expect(over.basis.readPosition).toBeUndefined();
    expect(over.omitted).toContainEqual({ part: 'sample', reason: 'over-budget', bytes: bytes(data) });
    expect(over.sample).toBeUndefined();
    expect(bytes(over)).toBeLessThanOrEqual(cap);
    data = exactField;
    expect((await read()).basis.readPosition).toBe(exact.basis.readPosition);
  });

  it('answers oversized native bookmark changes with the partial a call without `since` gets, and keeps the earlier complete position', async () => {
    const { port, read } = make();
    await pick(port);
    const first = await read();
    for (let i = 0; i < 36; i++) {
      const result = await port.call('viz.bookmark', { label: '界'.repeat(150) + i });
      expect(result.ok).toBe(true);
    }
    const reply = await read({ since: first.basis.readPosition });
    expect(reply.since).toEqual({ requested: first.basis.readPosition, served: 'partial', reason: 'delta-not-served',
      detail: 'A delta from the requested position does not fit the reply budget.' });
    const { since: _since, ...withoutSince } = reply;
    expect(text(withoutSince)).toBe(text(await read()));
    expect(applySurfaceDelta(first, reply, opts)).toEqual({ ok: false, detail: doorSentence({
      why: 'partial', overBudget: ['bookmarks'], notAsked: 0 }) });
    const retained = await read({ since: first.basis.readPosition, of: [] });
    expect(retained.since.reason).toBe('subset-requested');
    expect(retained.basis.readPosition).toBeUndefined();
    const now = await read();
    expect(now.omitted.find(row => row.part === 'bookmarks').bytes).toBeGreaterThan(cap);
  });

  it('holds reply bytes constant when only a concealed optional value changes', async () => {
    const session = small();
    const native = session.overview.bind(session);
    let concealed = 'one';
    vi.spyOn(session, 'overview').mockImplementation(async options => ({
      ...await native(options), ...(options?.selectionActors && { concealed }),
    }));
    const { read } = make(session);
    const first = await read({ of: [] });
    concealed = '界'.repeat(20000);
    expect(text(await read({ of: [] }))).toBe(text(first));
    expect(first.omitted.some(row => row.part === 'concealed')).toBe(false);
  });
});

describe('strict overview reconstruction', () => {
  it('admits the genuine HCI bookmark pair only against the exact held position', async () => {
    const session = small();
    const grant = grantFor(session);
    const native = vizAsTools(session, { readPosition: () => grant });
    const { port, read } = make(session);
    await pick(port);
    const oldOrdinary = await native.call('viz.whats_here');
    const earlier = await read();
    await bookmark(port);
    const ordinary = await native.call('viz.whats_here');
    const current = await read();
    const uncappedDelta = await native.call('viz.whats_here', { since: ordinary.basis.readPosition });
    // 1,904 bytes before a delta named its base; the name on `since.madeFrom` is the other 87 (29 while it was `a-<length>-<8 hex>`);
    // both 63 bytes more than before 4.0.0's revision on `basis` (`r-sha256:` and 64 hex, where 3.x wrote `r-<8 hex>`)
    expect(bytes(uncappedDelta)).toBe(1991);
    expect(bytes({ ...uncappedDelta, since: { requested: uncappedDelta.since.requested, served: 'delta' } })).toBe(1904);
    // the ordinary door refuses the older answer too: with a read grant its position is `basis.readPosition`
    expect(oldOrdinary.asOf).toBe(ordinary.asOf);
    expect(applySurfaceDelta(oldOrdinary, uncappedDelta)).toMatchObject({ ok: false, detail: expect.stringContaining(oldOrdinary.basis.readPosition) });
    expect(text(applySurfaceDelta(ordinary, uncappedDelta).answer)).toBe(text(ordinary));

    const delta = await read({ since: current.basis.readPosition });
    expect(delta.overviewCoverage).toBe('delta');
    expect(earlier.asOf).toBe(current.asOf);
    expect(earlier.basis.readPosition).not.toBe(current.basis.readPosition);
    expect(current.bookmarks).toHaveLength(1);
    const exact = applySurfaceDelta(current, delta, opts);
    expect(exact.ok).toBe(true);
    expect(text(exact.answer)).toBe(text(current));

    const unchanged = text(earlier);
    expect(applySurfaceDelta(earlier, delta, opts).ok).toBe(false); // token-check negative control
    expect(text(earlier)).toBe(unchanged);
    const other = vizAsTools(session, { overviewMaxBytes: cap, readPosition: () => grantFor(session, { reader: 'other' }) });
    expect(applySurfaceDelta(await other.call('viz.whats_here'), delta, opts).ok).toBe(false);
    const { overviewCoverage, activeSelections, ...subset } = current;
    expect(applySurfaceDelta(subset, delta, opts).ok).toBe(false);
    const { readPosition, ...withoutPosition } = current.basis;
    expect(applySurfaceDelta({ ...current, basis: withoutPosition }, delta, opts).ok).toBe(false);
    for (const made of [{ session: 'another session' }, { revision: 'another revision' }]) {
      expect(applySurfaceDelta({ ...current, basis: { ...current.basis, ...made } }, delta, opts).ok).toBe(false);
    }
    expect(applySurfaceDelta(current, { ...delta, omitted: [{ part: 'bookmarks', reason: 'over-budget', bytes: 123 }] }, opts).ok).toBe(false);
    // an `omitted` that is there and is not a list is refused, however it is filled; an empty list omits nothing
    for (const omitted of ['bookmarks', undefined, null, { part: 'bookmarks', reason: 'unchanged-since' }]) {
      expect(applySurfaceDelta(current, { ...delta, omitted }, opts).ok).toBe(false);
    }
    expect(text(applySurfaceDelta(current, { ...delta, omitted: [] }, opts))).toBe(text(applySurfaceDelta(current, delta, opts)));
    expect(applySurfaceDelta(current, delta, opts).ok).toBe(true);
    // this form's position is `basis.readPosition` alone: a delta said to be asked since the held `asOf` is refused
    expect(applySurfaceDelta(current, { ...delta, since: { ...delta.since, requested: current.basis.asOf } }, opts).ok).toBe(false);
    // this form runs the ordinary form's name check: the delta names the answer it was made from, and only that answer is a base.
    // A held answer with a part taken out, which this form took before a delta named its base, is another answer now.
    const { rules, ...stripped } = current;
    expect(rules).toBeDefined();
    expect(delta.omitted).toContainEqual({ part: 'rules', reason: 'unchanged-since' });
    const mismatch = { ok: false, detail: doorSentence({ why: 'mismatch', requested: current.basis.readPosition, by: 'content', base: delta.since.madeFrom }) };
    expect(applySurfaceDelta(stripped, delta, opts)).toEqual(mismatch);
    expect(applySurfaceDelta({ ...current, rules: [...rules, 'one more'] }, delta, opts)).toEqual(mismatch);
    const { madeFrom, ...unnamed } = delta.since;
    const unnamedBase = { ok: false, detail: doorSentence({ why: 'shape', field: 'since' }) };
    for (const since of [unnamed, { ...unnamed, madeFrom: 7 }]) expect(applySurfaceDelta(current, { ...delta, since }, opts)).toEqual(unnamedBase);
    // a name a 3.x port wrote is refused in its own sentence at both forms, never compared and never "does not match"
    const oldName = 'a-1841-0123abcd';
    expect(applySurfaceDelta(current, { ...delta, since: { ...unnamed, madeFrom: oldName } }, opts)).toEqual({ ok: false,
      detail: doorSentence({ why: 'earlier-name', name: oldName }) });
    const plainRefusal = applySurfaceDelta(ordinary, { ...uncappedDelta, since: { ...uncappedDelta.since, madeFrom: oldName } });
    expect(plainRefusal.ok).toBe(false);
    expect(plainRefusal.detail).toContain(`"${oldName}", is an answer name made by an earlier version of this library (3.x)`);
    expect(plainRefusal.detail).not.toMatch(/another name|does not match/);
    const otherBase = madeFrom.replace(/.$/, last => (last === '0' ? '1' : '0'));
    expect(applySurfaceDelta(current, { ...delta, since: { ...unnamed, madeFrom: otherBase } }, opts)).toEqual({ ok: false,
      detail: doorSentence({ why: 'mismatch', requested: current.basis.readPosition, by: 'content', base: otherBase }) });
    // key order is not content: the same answer with its keys the other way round is still the base
    const reversed = Object.fromEntries(Object.entries(current).reverse());
    expect(applySurfaceDelta(reversed, delta, opts).ok).toBe(true);
    const missingView = {
      ...delta, views: { delta: 'by-id', by: 'viewId', order: ['absent-view'], changed: [] },
    };
    expect(applySurfaceDelta(current, missingView, opts)).toEqual({ ok: false, detail: doorSentence({ why: 'overlay' }) });
    expect(applySurfaceDelta(current, refusal, opts)).toEqual({ ok: false, detail: doorSentence({ why: 'not-answer' }) });
  });

  it('keeps the nine-view delta at 2,022 bytes and the name of its base, and reconstructs its budgeted counterpart', async () => {
    const session = makeDashboard(REALISTIC).createSession();
    const grant = grantFor(session);
    const ordinary = vizAsTools(session, { readPosition: () => grant });
    const { port, read } = make(session, 64000);
    expect((await port.call('viz.dispatch', {
      verb: 'select', viewId: 'bar_01', field: 'dim_01', value: 'dim_01_v1',
    })).ok).toBe(true);
    const old = await ordinary.call('viz.whats_here');
    const held = await read();
    expect(held.overviewCoverage).toBe('complete');
    expect((await port.call('viz.bookmark', { label: 'budget fixture' })).ok).toBe(true);
    const releasedDelta = await ordinary.call('viz.whats_here', { since: old.basis.readPosition });
    const { madeFrom, ...unnamed } = releasedDelta.since;
    expect(madeFrom).toMatch(/^a-sha256:[0-9a-f]{64}$/);
    // [1959, 2046] before 4.0.0's revision on `basis`, 63 bytes longer
    expect([bytes({ ...releasedDelta, since: unnamed }), bytes(releasedDelta)]).toEqual([2022, 2109]);
    const ordinaryFull = await ordinary.call('viz.whats_here');
    expect(text(applySurfaceDelta(old, releasedDelta).answer)).toBe(text(ordinaryFull));

    const boundedDelta = await read({ since: held.basis.readPosition });
    const current = await read();
    expect(boundedDelta.overviewCoverage).toBe('delta');
    expect(text(applySurfaceDelta(held, boundedDelta, opts).answer)).toBe(text(current));
    const { bookmarks, ...withoutChange } = boundedDelta;
    expect(applySurfaceDelta(held, {
      ...withoutChange, omitted: [...boundedDelta.omitted, { part: 'bookmarks', reason: 'over-budget', bytes: bytes(bookmarks) }],
    }, opts).ok).toBe(false);
  });

  it('takes a complete not-held replacement and actually removes a formerly present field', async () => {
    const { session, read } = make();
    const native = session.overview.bind(session);
    let show = true;
    vi.spyOn(session, 'overview').mockImplementation(async () => ({
      ...await native(), ...(show && { sample: 'old optional field' }),
    }));
    const previous = await read();
    expect(previous.sample).toBe('old optional field');
    show = false;
    // a delta cannot say that a part is gone, so none is served: the whole answer is, and `since` says why
    const whole = await read({ since: previous.basis.readPosition });
    expect(whole.since).toEqual({ requested: previous.basis.readPosition, served: 'full', reason: 'delta-not-served',
      detail: 'A delta from the requested position would not rebuild this answer exactly.' });
    expect(applySurfaceDelta(previous, whole, opts).answer).not.toHaveProperty('sample');
    const full = await read({ since: 'unknown-token' });
    expect(full.since).toMatchObject({ served: 'full', reason: 'not-held' });
    const replacement = applySurfaceDelta(previous, full, opts);
    expect(replacement.ok).toBe(true);
    expect(replacement.answer).not.toHaveProperty('sample');
    expect(text(replacement.answer)).toBe(text(await read()));
    expect(applySurfaceDelta(undefined, full, opts)).toEqual(replacement);
    const partial = await read({ of: [], since: full.basis.readPosition });
    expect(partial.since).toMatchObject({ served: 'partial', reason: 'subset-requested' });
    expect(applySurfaceDelta(previous, partial, opts).ok).toBe(false);
    expect(partial.basis.readPosition).toBeUndefined();
  });
});

describe('overview grant lifetime', () => {
  it.each(['same-reader', 'actor-reduced', 'size-revoked'])('refuses a held projection on %s retirement', async change => {
    const session = small();
    let grant = grantFor(session, { selectionActors: true });
    const port = vizAsTools(session, { overviewMaxBytes: cap, readPosition: () => grant, selectionActors: true });
    const read = args => port.call('viz.whats_here', args);
    await pick(port);
    const previous = await read();
    const pendingPosition = previous.basis.readPosition;
    const native = session.overview.bind(session);
    let release;
    let entered;
    const waiting = new Promise(resolve => { release = resolve; });
    const started = new Promise(resolve => { entered = resolve; });
    vi.spyOn(session, 'overview').mockImplementationOnce(async value => {
      entered();
      await waiting;
      return native(value);
    });
    const held = read({ since: pendingPosition });
    await started;
    grant = grantFor(session, {
      selectionActors: change === 'actor-reduced' ? undefined : true,
      overviewPartSizes: change === 'size-revoked' ? undefined : true,
    });
    release();
    expect(await held).toEqual(refusal);
    const fresh = await read({ since: pendingPosition });
    if (change === 'size-revoked') expect(fresh).toEqual(refusal);
    else {
      expect(fresh.since).toMatchObject({ served: 'full', reason: 'not-held' });
      expect(fresh.basis.readPosition).not.toBe(pendingPosition);
      if (change === 'actor-reduced') expect(fresh.activeSelections[0]).not.toHaveProperty('requestedBy');
    }
  });

  it('checks retirement after serialization before a proposed position is remembered', async () => {
    const session = small();
    let grant = grantFor(session);
    let checks = 0;
    const port = vizAsTools(session, { overviewMaxBytes: cap, readPosition: () => {
      if (++checks === 3) grant = grantFor(session);
      return grant;
    } });
    const uuid = '7047d91c-c07c-4c24-8287-f7d795de3b4a';
    const allocate = vi.spyOn(globalThis.crypto, 'randomUUID').mockReturnValueOnce(uuid);
    try {
      expect(await port.call('viz.whats_here')).toEqual(refusal);
      expect(allocate).toHaveBeenCalledOnce();
      const fresh = await port.call('viz.whats_here', { since: 'r-' + uuid });
      expect(fresh.since).toMatchObject({ served: 'full', reason: 'not-held' });
      expect(fresh.basis.readPosition).not.toBe('r-' + uuid);
    } finally {
      allocate.mockRestore();
    }
  });
});
