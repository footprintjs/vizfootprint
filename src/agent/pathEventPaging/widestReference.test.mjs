/**
 * Whether a paging overview is served or refused does not depend on the
 * number of path events.
 *
 * `pathEventsPage` grows with the count: `eventsTotal` and `tailFrom` gain a
 * byte for each decimal digit, and `after` is `null` until the cut has a page
 * and a 36-character continuation from then on. On main the overview was
 * planned with the reference as it was, so at a tight budget a reply that fit
 * at N events stopped fitting at N + 1, and since events only grow, stayed
 * refused for the rest of the session: `viz.paths rename` alone brought that
 * about. Now the overview is planned with the widest reference
 * (`packing.ts · widestReference`): whether it fits is decided there, and a
 * reply that is served is the one main served.
 *
 * "today" is main `ab17416`; "cap" is `overviewMaxBytes`; the numbers are the
 * test dashboard's, sessions grown by `viz.paths rename` as in the review.
 *
 * | case                                                                    | today                          | after                                      |
 * |-------------------------------------------------------------------------|--------------------------------|--------------------------------------------|
 * | `{ of: ['paths'] }`, cap 1684: 9 events, then 10                        | served, then refused for good  | refused at both (says the widest reference)|
 * | `{ of: ['paths'] }`, cap 1686 / 1688: 99 then 100 / 999 then 1,000      | served, then refused for good  | refused at both                            |
 * | `{}`, cap 1376 / 1378 / 1380: 9/10, 99/100, 999/1,000 events            | served, then refused for good  | refused at both                            |
 * | the smallest cap that serves 9, 99 or 999 events                        | 1684 / 1686 / 1688             | 1714 at every count from 1 on (`{}`: 1406) |
 * | that cap at 10, 100, 1,000 events, on a new port and after renames      | refused                        | served                                     |
 * | a fixed overview at 0 to 1,000,000 events, budgets around the edge, every argument shape (generated) | outcome moves with the count | one outcome |
 * | one session grown by renames from 1 to 1,000,000 events, the same ports (generated)            | outcome moves with the count | one outcome |
 * | a served reply                                                          | its bytes                      | the same bytes (`pager.ts` plans it with the reference as it is) |
 *
 * The cost, from this run: the widest reference is 152 bytes, so a budget up
 * to 64 bytes above the smallest one main served at 0 events (30 at 1 to 9
 * events, 2 fewer for each further digit of the count) now refuses.
 */
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../fdr/rng.js';
import { pathEventOverview } from '../../session/pathEventOverview.js';
import { SURFACE_PART_NAMES } from '../surfaceParts.js';
import { MIN_OVERVIEW_BYTES } from '../overviewBudget/wire.js';
import { refusalSentence } from '../overviewBudget/refusal.js';
import { openPathEventPager } from './pager.js';
import { widestReference } from './packing.js';
import { bytes, fixture, overview, pathsOnly } from './public.coverage.helpers.mjs';

const COUNTS = [0, 1, 9, 10, 99, 100, 999, 1000, 10_000, 1_000_000];
const PARTS = [...SURFACE_PART_NAMES];

/** What a caller can tell apart: served, or the refusal's code and words. */
const outcome = reply => reply.ok ? 'served' : JSON.stringify({ reason: reply.reason, detail: reply.detail });

/** One argument shape the port takes: `of` absent, empty, with or without `paths`; `since` absent or not. */
function drawShape(next) {
  const draw = (from, to) => from + Math.floor(next() * (to - from + 1));
  const shape = {};
  const of = draw(0, 3);
  if (of === 1) shape.of = [];
  if (of >= 2) shape.of = PARTS.filter(part => part === 'paths' ? of === 3 : next() < 0.25);
  if (draw(0, 2) === 0) shape.since = 'x'.repeat(draw(1, 38));
  return shape;
}

/** The smallest budget that serves `ask`, by bisection, and budgets on both sides of it. */
async function budgetsAround(serves, next) {
  let low = MIN_OVERVIEW_BYTES, high = 20_000;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (await serves(mid)) high = mid; else low = mid + 1;
  }
  const near = Array.from({ length: 17 }, (_, i) => low - 8 + i);
  const wider = Array.from({ length: 6 }, () => low - 300 + Math.floor(next() * 601));
  return [...new Set([...near, ...wider])].filter(cap => cap >= MIN_OVERVIEW_BYTES);
}

/** The agent's own way to grow the journal, between two names of one length so `paths.list` keeps its size. */
function renameTo(session, from, events) {
  let count = from;
  while (count < events) {
    const [name, next] = count % 2 ? ['main', 'nain'] : ['nain', 'main'];
    expect(session.renamePath(name, next).ok).toBe(true);
    count++;
  }
}

describe('the widest reference', () => {
  it('is 152 bytes: 16 digits for each count and a full continuation', () => {
    expect(bytes(widestReference(crypto.randomUUID()))).toBe(152);
    expect(String(widestReference('c').eventsTotal)).toHaveLength(16);
  });
});

describe('generated: one overview, the same in every part but the number of path events', () => {
  // The session's own overview, with the journal stood in for by a cut of `events` rows,
  // so nothing but the count differs between the counts compared, 0 included.
  async function standIn() {
    const { session, current } = await fixture(1);
    const own = session[pathEventOverview].bind(session);
    const cut = { events: 0 };
    session[pathEventOverview] = async (...args) => {
      const projection = await own(...args);
      if (!projection?.prefix) return projection;
      const row = { type: 'rename', from: 'main', to: 'nain', ts: 0 };
      return { ...projection, prefix: { end: cut.events, current: () => true, at: () => row } };
    };
    return { cut, pager: cap => openPathEventPager(session, current, cap, false, 'viz.whats_here') };
  }
  const asked = shape => () => ({
    ...(shape.of && { of: new Set(shape.of) }), ...(shape.since !== undefined && { since: shape.since }),
  });

  it.each(Array.from({ length: 16 }, (_, seed) => seed + 1))('seed %i', async seed => {
    const next = mulberry32(seed);
    const shape = drawShape(next);
    const { cut, pager } = await standIn();
    const ask = async cap => outcome(await pager(cap).overview(asked(shape)));
    const caps = await budgetsAround(async cap => await ask(cap) === 'served', next);
    const expected = [];
    for (const cap of caps) expected.push(await ask(cap));
    expect(expected, 'the edge is inside the budgets tried').toContain('served');
    for (const events of COUNTS.slice(1)) {
      cut.events = events;
      const seen = [];
      for (const cap of caps) seen.push(await ask(cap));
      expect(seen, JSON.stringify({ seed, shape, events, caps })).toStrictEqual(expected);
    }
  });
});

describe('generated: one session grown by `viz.paths rename`, asked on the same ports', () => {
  it('twelve drawn argument shapes, budgets around each edge, from 1 to 1,000,000 events', async () => {
    const next = mulberry32(101);
    const shapes = Array.from({ length: 12 }, () => drawShape(next));
    const { session, portFor } = await fixture(1);
    const asks = [];
    for (const shape of shapes) {
      for (const cap of await budgetsAround(async cap => (await overview(portFor(cap), shape)).ok, next)) {
        asks.push({ shape, cap, port: portFor(cap) });
      }
    }
    const expected = [];
    for (const { shape, port } of asks) expected.push(outcome(await overview(port, shape)));
    expect(expected).toContain('served');
    let events = 1;
    for (const target of COUNTS.slice(2)) {
      renameTo(session, events, target);
      events = target;
      const seen = [];
      for (const { shape, port } of asks) seen.push(outcome(await overview(port, shape)));
      expect(seen, JSON.stringify({ events, shapes })).toStrictEqual(expected);
    }
    const served = await overview(portFor(16_000));
    expect(served.pathEventsPage.eventsTotal).toBe(1_000_000);
  }, 60_000);
});

describe("the review's cases: a tight budget at 9/10, 99/100 and 999/1,000 events", () => {
  // The review grew its sessions between 'main' and 'm2', so a count's parity also changes a path name's length.
  function grow(session, n, from = 'main') {
    let name = from;
    for (let i = 0; i < n; i++) {
      const next = name === 'main' ? 'm2' : 'main';
      session.renamePath(name, next);
      name = next;
    }
    return name;
  }
  async function withEvents(n) {
    const f = await fixture(Math.min(n, 1));
    f.name = n > 1 ? grow(f.session, n - 1) : 'main';
    return f;
  }
  const smallestServing = async (f, args) => {
    let cap = 1200;
    while (!(await overview(f.portFor(cap), args)).ok) cap++;
    return cap;
  };

  it.each([
    [9, 10, pathsOnly, 1684], [99, 100, pathsOnly, 1686], [999, 1000, pathsOnly, 1688],
    [9, 10, {}, 1376], [99, 100, {}, 1378], [999, 1000, {}, 1380],
  ])('%i then %i events, %j: the cap that served only the smaller count now serves neither, and the edge does not move',
    async (a, b, args, reviewed) => {
      const fa = await withEvents(a);
      const fb = await withEvents(b);
      // the review's cap: served at `a` and refused at `b` on main; one outcome now, and it is the budget's
      const atA = await overview(fa.portFor(reviewed), args);
      expect(atA).toMatchObject({ ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE' });
      expect(await overview(fb.portFor(reviewed), args)).toStrictEqual(atA);
      // the smallest cap that serves `a` serves `b`, on a new port and on the same port after the renames
      const cap = await smallestServing(fa, args);
      expect(cap).toBe(args === pathsOnly ? 1714 : 1406);
      expect((await overview(fb.portFor(cap), args)).ok).toBe(true);
      const port = fa.portFor(cap);
      grow(fa.session, b - a, fa.name);
      expect((await overview(port, args)).ok).toBe(true);
    });

  it('the refusal says the widest reference, in bytes, and does not claim that no reply fits', async () => {
    // cap 1700, `{ of: ['paths'] }`, 9 events: main served 1,684 bytes here; the port keeps 152 bytes free for the reference
    const f = await withEvents(9);
    const reply = await overview(f.portFor(1700), pathsOnly);
    const reserved = bytes(widestReference(crypto.randomUUID()));
    expect(reserved).toBe(152);
    expect(reply).toStrictEqual({ ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE', detail: refusalSentence(
      { why: 'budget-reference', maxBytes: 1700, reservedBytes: reserved }) });
    expect(reply.detail).toContain(`once ${reserved} bytes are kept free`);
    expect(reply.detail).toContain('at its widest');
    // the same request, once the host has raised the budget by the 14 bytes it was short, is served
    expect((await overview(f.portFor(1714), pathsOnly)).ok).toBe(true);
  });

  it('from 1 event on, the smallest cap that serves is the same at every count', async () => {
    for (const args of [pathsOnly, {}]) {
      const edges = [];
      for (const n of [1, 9, 10, 99, 100, 999, 1000]) edges.push(await smallestServing(await withEvents(n), args));
      expect(new Set(edges).size).toBe(1);
    }
  });
});
