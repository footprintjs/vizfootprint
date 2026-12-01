import { afterEach, expect, it, vi } from 'vitest';
import { BranchRefs } from 'vizfootprint/branches';
import { pathEventAt } from '../../branches/pathEventAccess.js';
import { bytes, fixture, nativeCounters, overview, page, refused, unavailable } from './public.coverage.helpers.mjs';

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

it('checks the native count before overview work and at the final capture', async () => {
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
  expect(counts.snapshot()).toEqual(work(2, 20));
  counts.reset();
  const undergoing = overview(port);
  expect(counts.snapshot()).toEqual(work(1));
  rename();
  expect(await undergoing).toStrictEqual(refused);
  expect(counts.snapshot()).toEqual(work(2));
  counts.reset();
  expect(await overview(port)).toStrictEqual(refused);
  expect(counts.snapshot()).toEqual(work(1));
  counts.reset();
  expect((await page(port, eligible.pathEventsPage.after, 1)).events).toHaveLength(1);
  expect(counts.snapshot()).toEqual(work(0, 1));
  console.log(JSON.stringify({ limit: 1024, overLimit: work(1), growthDuringBuild: work(2) }));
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
  expect(counts.snapshot()).toEqual(work(2));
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
  expect(await page(port, after)).toStrictEqual({ ok: false, reason: 'PATH_EVENT_TOO_LARGE' });
  expect(visits).toHaveBeenCalledTimes(1);
  bytesAdded = 'x'.repeat(8193);
  expect(await page(port, after)).toStrictEqual({ ok: false, reason: 'PATH_EVENT_TOO_LARGE' });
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
  expect(await page(port, first.next)).toStrictEqual({ ok: false, reason: 'PATH_EVENT_TOO_LARGE' });
  expect(visits.mock.calls).toStrictEqual([[1]]);
  expect(await page(port, after)).toStrictEqual(first);
});

it('rejects malformed and foreign positions before accessing the native prefix', async () => {
  const f = await fixture(25);
  const g = await fixture(25);
  const { after: token } = (await overview(f.port)).pathEventsPage;
  const counters = nativeCounters();
  const getter = vi.fn(() => { throw new Error('read'); });
  const malformed = [{ action: 'events', after: token, extra: true }, { action: 'events', after: token, max: 21 },
    { action: 'events', after: token, max: 0 }, { action: 'events', after: token, max: 1.5 },
    { action: 'events', after: 'x'.repeat(37) },
    { action: 'events', get after() { return getter(); } },
    { after: token },
    { get action() { return getter(); }, after: token },
    new Proxy({}, { getOwnPropertyDescriptor: getter })];
  for (const args of malformed) expect(await f.port.call('viz.paths', args)).toStrictEqual(unavailable);
  expect(getter).toHaveBeenCalledTimes(1);
  expect(await page(g.port, token)).toStrictEqual(unavailable);
  expect(counters.snapshot()).toEqual(work(0));
  expect((await f.port.call('viz.paths', { action: 'events', after: token })).events).toHaveLength(5);
});
