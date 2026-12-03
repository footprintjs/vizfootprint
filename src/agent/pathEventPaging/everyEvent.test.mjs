/**
 * On a paging port the overview is never refused because of the number of
 * path events, and what the port holds stays bounded.
 *
 * "paging" is a port opened with `pathEventPaging: true`; "page" is
 * `viz.paths { action: 'events', after, max }` on it; "ordinary" is a port
 * with no option. "today" is main before this change.
 *
 * | case                                                                    | today                                              | after                                                         |
 * |-------------------------------------------------------------------------|----------------------------------------------------|---------------------------------------------------------------|
 * | paging overview, 1,024 path events                                      | served, `eventsTotal: 1024`                        | the same                                                      |
 * | paging overview, 1,025 path events (one `viz.paths rename` later)       | `OVERVIEW_REPLY_UNAVAILABLE`, for the rest of the session | served, `eventsTotal: 1025`                             |
 * | paging overview, 5,000 path events                                      | refused                                            | served; pages in order + the inline tail = the ordinary port's events |
 * | an event lands while the overview is built and takes the count past 1,024 | refused                                          | served; the cut covers it (`limits.test.mjs`)                 |
 * | ordinary overview, 1,025 or 5,000 path events                           | every event served                                 | the same, unchanged                                           |
 * | rows read to open a cut, at 1,000 and at 100,000 events                 | at most 20 (and no cut past 1,024)                 | at most 20 at both; the journal's count read once             |
 * | rows read to serve a page of `max` rows, at 1,000 and at 100,000 events | `max`                                              | `max` at both                                                 |
 * | 5,000 events paged one row at a time                                    | not reachable                                      | every page served; the port never holds more than 1,024 continuations of the cut |
 * | a retry of the page just served, at that bound                          | the same bytes                                     | the same bytes                                                |
 * | a continuation older than the newest 1,024 of its cut                   | not reachable                                      | refused `PATH_EVENTS_UNAVAILABLE` with `detail`: open a new cut |
 * | any number of events, page size and byte budget (generated)             |                                                    | a served cut reads back every event; a refusal is the budget's |
 *
 * The refusals and their `detail` are in `../overviewBudget/authorityFirst.test.mjs`
 * and `../overviewBudget/refusal.test.mjs`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { vizAsTools } from 'vizfootprint/agent';
import { mulberry32 } from '../../fdr/rng.js';
import { refusalSentence } from '../overviewBudget/refusal.js';
import { openPathEventPager } from './pager.js';
import { bytes, fixture, nativeCounters, notHeld, overview, page, pathsOnly, readAll, refused } from './public.coverage.helpers.mjs';

afterEach(() => vi.restoreAllMocks());

/** The agent's own way to grow the journal: one `viz.paths rename` is one path event. */
async function renameTimes(port, times, from = 'main') {
  let name = from;
  for (let i = 0; i < times; i++) {
    const next = name === 'main' ? 'm2' : 'main';
    expect((await port.call('viz.paths', { action: 'rename', name, newName: next })).ok).toBe(true);
    name = next;
  }
  return name;
}

/** A session that holds exactly `events` path events: one commit, then renames. */
async function sessionWith(events) {
  const f = await fixture(Math.min(events, 1));
  if (events > 1) await renameTimes(f.port, events - 1);
  return f;
}

const ordinaryEvents = async session => (await vizAsTools(session).call('viz.whats_here', pathsOnly)).paths.events;

describe('the overview is never refused because of the number of path events', () => {
  it('1,024 events are served, and one `viz.paths rename` later the overview is still served', async () => {
    const { session, port } = await fixture(1);
    const name = await renameTimes(port, 1023);
    const at1024 = await overview(port, {});
    expect(at1024.pathEventsPage).toMatchObject({ eventsTotal: 1024, tailFrom: 1004 });
    await renameTimes(port, 1, name);
    for (const args of [{}, pathsOnly]) {
      const reply = await overview(port, args);
      expect(reply.ok).toBe(true);
      expect(reply.pathEventsPage).toMatchObject({ eventsTotal: 1025, tailFrom: 1005 });
    }
    const native = await ordinaryEvents(session);
    expect(native).toHaveLength(1025);
    expect((await readAll(port, await overview(port))).events).toStrictEqual(native);
  });

  it.each([1024, 1025, 5000])('at %i events the pages in order, then the inline tail, are exactly the events the ordinary port serves', async events => {
    const { session, port } = await sessionWith(events);
    const native = await ordinaryEvents(session);
    expect(native).toHaveLength(events);
    const cut = await overview(port);
    expect(cut.pathEventsPage).toMatchObject({ eventsTotal: events, tailFrom: events - 20 });
    const all = await readAll(port, cut);
    expect(all.events).toStrictEqual(native);
    expect(all.pages).toHaveLength(Math.ceil((events - 20) / 20));
  });
});

describe('no work grows with the number of events', () => {
  it.each([1000, 100_000])('at %i events a cut reads 20 rows and the count once, and a page reads the rows it serves', async events => {
    const { session, port } = await fixture(1);
    let name = 'main';
    for (let i = 1; i < events; i++) {
      const next = name === 'main' ? 'm2' : 'main';
      session.renamePath(name, next);
      name = next;
    }
    const counts = nativeCounters();
    const cut = await overview(port);
    expect(cut.pathEventsPage).toMatchObject({ eventsTotal: events, tailFrom: events - 20 });
    expect(counts.snapshot()).toEqual({ copies: 0, copiedRows: 0, visits: 20, lengths: 1 });
    counts.reset();
    const first = await page(port, cut.pathEventsPage.after);
    expect(first.events).toHaveLength(20);
    expect(counts.snapshot()).toEqual({ copies: 0, copiedRows: 0, visits: 20, lengths: 0 });
    counts.reset();
    expect((await page(port, first.next, 1)).events).toHaveLength(1);
    expect(counts.snapshot()).toEqual({ copies: 0, copiedRows: 0, visits: 1, lengths: 0 });
  });
});

describe('what a registration holds stays bounded, whatever the number of events', () => {
  it('5,000 events paged one row at a time: every event is served, and never more than 1,024 continuations are held', async () => {
    const { session, current } = await sessionWith(5000);
    const pager = openPathEventPager(session, current, 16000, false, 'viz.whats_here');
    const cut = await pager.overview(() => ({ of: new Set(['paths']) }));
    expect(cut.pathEventsPage).toMatchObject({ eventsTotal: 5000, tailFrom: 4980 });
    expect(pager.held()).toEqual({ cuts: 1, continuations: 1 });
    const one = after => pager.pageIfRequested({ action: 'events', after, max: 1 });
    const read = [];
    const tokens = [];
    let most = 0;
    let last;
    for (let token = cut.pathEventsPage.after; token !== null; token = last.next) {
      tokens.push(token);
      last = one(token);
      expect(last).toMatchObject({ ok: true, from: read.length });
      read.push(...last.events);
      most = Math.max(most, pager.held().continuations);
    }
    expect([...read, ...cut.paths.events]).toStrictEqual(await ordinaryEvents(session));
    expect(most).toBe(1024);
    expect(pager.held()).toEqual({ cuts: 1, continuations: 1024 });

    // a retry of the page just served, and of the one before it, is the same bytes
    expect(JSON.stringify(one(tokens.at(-1)))).toBe(JSON.stringify(last));
    expect(one(tokens.at(-2)).next).toBe(tokens.at(-1));
    // the newest 1,024 are held: the oldest of them still serves, the one before it was dropped
    expect(one(tokens.at(-1024))).toMatchObject({ ok: true, from: 4980 - 1024 });
    expect(one(tokens.at(-1025))).toStrictEqual(notHeld);
    expect(one(tokens[0])).toStrictEqual(notHeld);
    // "Open a new cut", as that refusal says, and the first page is there again
    const again = await pager.overview(() => ({ of: new Set(['paths']) }));
    expect(one(again.pathEventsPage.after)).toMatchObject({ ok: true, from: 0 });
    expect(pager.held()).toEqual({ cuts: 2, continuations: 1026 });
  });

  it('a page served again from the oldest continuation held, with another size, can be retried', async () => {
    const { session, current } = await sessionWith(2200);
    const pager = openPathEventPager(session, current, 16000, false, 'viz.whats_here');
    const cut = await pager.overview(() => ({ of: new Set(['paths']) }));
    const pageOf = (after, max) => pager.pageIfRequested({ action: 'events', after, max });
    const tokens = [];
    for (let token = cut.pathEventsPage.after; token !== null; token = pageOf(token, 2).next) tokens.push(token);
    expect(tokens).toHaveLength(1090);
    expect(pager.held().continuations).toBe(1024);
    // The oldest continuation held opens a page at an even index. One row from there ends at an odd
    // index, where no continuation was issued, so a new one is held and the oldest of the cut is dropped.
    const oldest = tokens.at(-1024);
    const narrower = pageOf(oldest, 1);
    expect(narrower.events).toHaveLength(1);
    expect(tokens).not.toContain(narrower.next);
    expect(JSON.stringify(pageOf(oldest, 1))).toBe(JSON.stringify(narrower));
    expect(pageOf(tokens.at(-1023), 2)).toStrictEqual(notHeld); // the one dropped in its place
    expect(pager.held().continuations).toBe(1024);
  });

  it('a page served again keeps the continuation it hands out, although that one was the oldest of the cut', async () => {
    const { session, current } = await sessionWith(2200);
    const pager = openPathEventPager(session, current, 16000, false, 'viz.whats_here');
    const cut = await pager.overview(() => ({ of: new Set(['paths']) }));
    const two = after => pager.pageIfRequested({ action: 'events', after, max: 2 });
    const tokens = [cut.pathEventsPage.after];
    while (tokens.length < 1024) tokens.push(two(tokens.at(-1)).next);
    expect(pager.held().continuations).toBe(1024);
    // the first page again: the continuation it hands out is the second issued, by now the oldest but one
    const first = two(tokens[0]);
    expect(first.next).toBe(tokens[1]);
    // two more positions are issued, so two continuations are dropped: neither is one of that page's two
    two(two(tokens.at(-1)).next);
    expect(pager.held().continuations).toBe(1024);
    expect(JSON.stringify(two(tokens[0]))).toBe(JSON.stringify(first));
    expect(two(tokens[1])).toMatchObject({ ok: true, from: 2 });
    expect(two(tokens[2])).toStrictEqual(notHeld);
    expect(two(tokens[3])).toStrictEqual(notHeld);
  });

  it('five cuts opened: the port holds four', async () => {
    const { session, current } = await sessionWith(40);
    const pager = openPathEventPager(session, current, 16000, false, 'viz.whats_here');
    for (let i = 0; i < 5; i++) await pager.overview(() => ({}));
    expect(pager.held()).toEqual({ cuts: 4, continuations: 4 });
    pager.dispose();
    expect(pager.held()).toEqual({ cuts: 0, continuations: 0 });
  });
});

describe('generated: the number of events, the page size and the byte budget', () => {
  it.each(Array.from({ length: 48 }, (_, seed) => seed + 1))('seed %i', async seed => {
    const next = mulberry32(seed);
    const draw = (from, to) => from + Math.floor(next() * (to - from + 1));
    const events = [0, 1, 19, 20, 21, 40, draw(0, 300), draw(0, 300)][draw(0, 7)];
    const max = draw(1, 20);
    const cap = [draw(50, 1400), draw(1400, 3000), draw(3000, 16000)][draw(0, 2)];
    const args = draw(0, 1) ? pathsOnly : {};
    const { session, portFor } = await sessionWith(events);
    const port = portFor(cap);
    const reply = await overview(port, args);
    const drawn = JSON.stringify({ seed, events, max, cap, args });
    expect(bytes(reply), drawn).toBeLessThanOrEqual(cap);
    if (!reply.ok) {
      // never the number of events: the only refusal a granted, well-formed request can get here is the budget's,
      // said with the path-event reference at its widest (152 bytes), the way this port decides
      const why = { ...refused, detail: refusalSentence({ why: 'budget-reference', maxBytes: cap, reservedBytes: 152 }) };
      expect(reply, drawn).toStrictEqual(bytes(why) <= cap ? why : refused);
      return;
    }
    expect(reply.pathEventsPage.eventsTotal, drawn).toBe(events);
    const all = await readAll(port, reply, max);
    expect(all.events, drawn).toStrictEqual(await ordinaryEvents(session));
  });
});
