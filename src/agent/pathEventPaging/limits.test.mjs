import { afterEach, expect, it, vi } from 'vitest';
import { BranchRefs } from 'vizfootprint/branches';
import { pathEventAt } from '../../branches/pathEventAccess.js';
import { because, bytes, fixture, nativeCounters, notHeld, overview, page, refused, tooLarge, unavailable } from './public.coverage.helpers.mjs';

afterEach(() => vi.restoreAllMocks());

const work = (lengths, visits = 0) => ({ copies: 0, copiedRows: 0, lengths, visits });

it('does no native work under withheld permission or when paths are excluded', async () => {
  const [f, g] = [await fixture(30), await fixture(0)];
  const first = await overview(f.port);
  const issued = first.pathEventsPage.after;
  f.grant(Object.freeze({ ...f.current(), pathEvents: undefined }));
  g.grant(Object.freeze({ ...g.current(), pathEvents: undefined }));
  const counts = nativeCounters();
  expect(JSON.stringify(await overview(f.port))).toBe(JSON.stringify(await overview(g.port)));
  expect(await overview(f.port)).toStrictEqual(refused);
  expect(await page(f.port, issued)).toStrictEqual(unavailable);
  const permitted = await overview(f.port, { of: ['time'] });
  expect(permitted.ok).toBe(true);
  expect(permitted.pathEventsPage).toBeUndefined();
  expect(counts.snapshot()).toEqual(work(0));
});

it('reads the native count once, at the capture, whatever it is', async () => {
  const { session, port } = await fixture(1);
  let name = 'main';
  function rename() {
    const next = name === 'main' ? 'other' : 'main';
    expect(session.renamePath(name, next).ok).toBe(true);
    name = next;
  }
  for (let i = 0; i < 1023; i++) rename();
  const counts = nativeCounters();
  const eligible = await overview(port);
  expect(eligible.pathEventsPage.eventsTotal).toBe(1024);
  expect(counts.snapshot()).toEqual(work(1, 20));
  counts.reset();
  const undergoing = overview(port);
  expect(counts.snapshot()).toEqual(work(0));
  rename();
  // the cut is taken at the capture, so it covers the event that landed while the overview was built
  expect((await undergoing).pathEventsPage).toMatchObject({ eventsTotal: 1025, tailFrom: 1005 });
  expect(counts.snapshot()).toEqual(work(1, 20));
  counts.reset();
  expect((await overview(port)).pathEventsPage.eventsTotal).toBe(1025);
  expect(counts.snapshot()).toEqual(work(1, 20));
  counts.reset();
  expect((await page(port, eligible.pathEventsPage.after, 1)).events).toHaveLength(1);
  expect(counts.snapshot()).toEqual(work(0, 1));
});

it('publishes a reference with no indexed work when path metadata does not fit', async () => {
  const { session, ids, portFor } = await fixture(26);
  for (let i = 0; i < 60; i++) expect(session.newPathAt(ids.at(-1), 'path-' + i).ok).toBe(true);
  const counts = nativeCounters();
  const cap = 2400;
  const port = portFor(cap);
  const reply = await overview(port);
  expect(reply.ok).toBe(true);
  expect(reply.paths).toBeUndefined();
  expect(reply.pathEventsPage).toMatchObject({ eventsTotal: 86, tailFrom: 86 });
  expect(bytes(reply)).toBeLessThanOrEqual(cap);
  expect(counts.snapshot()).toEqual(work(1));
  expect((await page(port, reply.pathEventsPage.after)).events).toHaveLength(20);
  console.log(JSON.stringify({ noInlineTail: true, cap, overviewBytes: bytes(reply), rowVisits: 0 }));
});

it('charges the escaped whole envelope before serving an intact raw row', async () => {
  const { port } = await fixture(21);
  const { after } = (await overview(port)).pathEventsPage;
  const ordinary = BranchRefs.prototype[pathEventAt];
  const visits = vi.spyOn(BranchRefs.prototype, pathEventAt);
  const expected = await page(port, after);
  expect(expected.next).toBeNull();
  const room = 8192 - bytes(expected);
  const extra = '漢'.repeat(Math.floor((room - 2) / 3)) + '"' + 'a'.repeat((room - 2) % 3);
  let bytesAdded = extra;
  visits.mockImplementation(function (index) {
    const row = ordinary.call(this, index);
    return { ...row, at: row.at + bytesAdded };
  });
  visits.mockClear();
  const exact = await page(port, after);
  expect(exact.events[0].at).toBe(expected.events[0].at + extra);
  expect(bytes(exact)).toBe(8192);
  expect(visits).toHaveBeenCalledTimes(1);
  bytesAdded += 'a';
  visits.mockClear();
  expect(await page(port, after)).toStrictEqual(tooLarge(0));
  expect(visits).toHaveBeenCalledTimes(1);
  bytesAdded = 'x'.repeat(8193);
  expect(await page(port, after)).toStrictEqual(tooLarge(0));
  bytesAdded = extra;
  expect(await page(port, after)).toStrictEqual(exact);
  console.log(JSON.stringify({ exactEnvelopeBytes: bytes(exact), firstOversizeVisits: 1 }));
});

it('stops at the first later row that fails packing and retains its exact position', async () => {
  const { port } = await fixture(24);
  const { after } = (await overview(port)).pathEventsPage;
  const ordinary = BranchRefs.prototype[pathEventAt];
  const visits = vi.spyOn(BranchRefs.prototype, pathEventAt).mockImplementation(function (index) {
    const row = ordinary.call(this, index);
    return index === 1 ? { ...row, at: '漢'.repeat(4000) } : row;
  });
  const first = await page(port, after);
  expect(visits.mock.calls).toStrictEqual([[0], [1]]);
  expect(first.events).toHaveLength(1);
  expect(first.next).not.toBeNull();
  visits.mockClear();
  expect(await page(port, first.next)).toStrictEqual(tooLarge(1));
  expect(visits.mock.calls).toStrictEqual([[1]]);
  expect(await page(port, after)).toStrictEqual(first);
});

it('rejects malformed and foreign positions before accessing the native prefix', async () => {
  const f = await fixture(25);
  const g = await fixture(25);
  const { after: token } = (await overview(f.port)).pathEventsPage;
  const counters = nativeCounters();
  const getter = vi.fn(() => { throw new Error('read'); });
  const takes = ['action', 'after', 'max'];
  const malformed = [
    [{ action: 'events', after: token, extra: true }, { why: 'unlisted', keys: ['extra'], takes }],
    [{ action: 'events', after: token, max: 21 }, { why: 'max', most: 20 }],
    [{ action: 'events', after: token, max: 0 }, { why: 'max', most: 20 }],
    [{ action: 'events', after: token, max: 1.5 }, { why: 'max', most: 20 }],
    [{ action: 'events', after: 'x'.repeat(37) }, { why: 'after' }],
    [{ action: 'events', get after() { return getter(); } }, { why: 'after' }],
    [{ after: token }, { why: 'action' }],
    [{ get action() { return getter(); }, after: token }, { why: 'action' }],
    [new Proxy({}, { getOwnPropertyDescriptor: getter }), { why: 'action' }],
  ];
  for (const [args, cause] of malformed) expect(await f.port.call('viz.paths', args)).toStrictEqual(because(unavailable, cause));
  // no getter runs: an accessor is refused as one, and the Proxy lists no key, so the port's held copy of it
  // (taken when the call is read) never asks its descriptor trap; it is refused as `action`, as before
  expect(getter).not.toHaveBeenCalled();
  expect(await page(g.port, token)).toStrictEqual(notHeld);
  expect(counters.snapshot()).toEqual(work(0));
  expect((await f.port.call('viz.paths', { action: 'events', after: token })).events).toHaveLength(5);
});

it('a grant rotated between the two reads of one ask: a malformed ask is refused bare, on the overview and on a page', async () => {
  // The host's grant callback answers a new grant object on every call, as a host that rotates its grant would:
  // the ask is judged under the grant read first, and its reason is told only if the grant still stands after.
  const f = await fixture(5);
  const rotating = () => Object.freeze({ ...f.current() });
  const port = f.portFor(16000, rotating);
  const malformedOverview = { of: ['paths'], bogus: 1 };
  const malformedPage = { action: 'events', after: 'x'.repeat(37) };
  expect(await port.call('viz.whats_here', malformedOverview)).toStrictEqual(refused);
  expect(await port.call('viz.paths', malformedPage)).toStrictEqual(unavailable);
  // under a grant that stands, the same asks are told why
  expect(await f.port.call('viz.whats_here', malformedOverview)).toMatchObject({ ...refused, detail: expect.any(String) });
  expect(await f.port.call('viz.paths', malformedPage)).toStrictEqual(because(unavailable, { why: 'after' }));
});
