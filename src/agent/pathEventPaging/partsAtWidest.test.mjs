/**
 * Which parts a served paging overview carries does not depend on the number
 * of path events.
 *
 * `pathEventsPage` grows with the count (a byte for each digit of
 * `eventsTotal` and of `tailFrom`, and `after` is `null` until a cut has a
 * page). Since `widestReference.test.mjs`, whether a reply is served is
 * decided with the reference at its widest; the parts it carried were still
 * chosen with the reference as it was. So at a budget where a part just fit,
 * the part was carried at a small count and left out for the budget at a
 * larger one, for the rest of the session, even when it was the only part
 * asked for. Now one plan, made with the reference at its widest
 * (`pager.ts` · `overview`), decides served or refused and which parts are
 * carried; the reply then states its own reference.
 *
 * "today" is main `becf69e`; "cap" is `overviewMaxBytes`; the numbers are the
 * test dashboard's, sessions grown by `viz.paths rename` between `main` and
 * `nain`.
 *
 * | case                                                                       | today                                              | after                                                 |
 * |----------------------------------------------------------------------------|----------------------------------------------------|-------------------------------------------------------|
 * | `{ of: ['paths'] }`, cap 1773: 1 to 9 events, then 10 and more             | `paths` carried, then `omitted: over-budget` for good | `omitted: over-budget` at every count               |
 * | `{ of: ['paths'] }`, the smallest cap that carries `paths`                 | 1773 at 1 to 9 events, 1775 at 10 to 99, 1777 at 100 to 999, 1779 at 1,000 | 1803 at every count (1866 since 4.0.0's revision, 63 bytes longer; the tests use the caps of today's head) |
 * | every argument shape, budgets around every part's edge, 0 to 2^53 − 1 events (generated) | parts and `omitted` move with the count | one set of parts, one `omitted`                       |
 * | one session grown by renames from 1 to 1,000,000 events, the same ports (generated)      | parts and `omitted` move with the count | one set of parts, one `omitted`                       |
 * | `pathEventsPage` of a served reply                                         | the true numbers of the moment                     | the true numbers of the moment                        |
 * | a served reply outside the band below                                      | its bytes                                          | the same bytes                                        |
 * | the band: a budget less than 30 bytes (1 to 9 events; 64 at 0, 2 fewer for each further digit) above one at which the parts carried before changed | a part carried | that part left out, at every count; another part may be carried in its place |
 *
 * The comparison against main that measures the band is in the pull request,
 * not here: it needs main's code.
 */
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../fdr/rng.js';
import { MIN_OVERVIEW_BYTES } from '../overviewBudget/wire.js';
import { asked, bytes, drawShape, fixture, overview, pathsOnly, renameTo, standIn } from './public.coverage.helpers.mjs';

const COUNTS = [0, 1, 9, 10, 99, 100, 999, 1000, 10_000, 1_000_000, Number.MAX_SAFE_INTEGER];
const ENVELOPE = new Set(['ok', 'basis', 'since', 'overviewCoverage', 'pathEventsPage', 'omitted']);

const carried = reply => Object.keys(reply).filter(key => !ENVELOPE.has(key));
/** What the plan decides: the refusal, or the parts carried and `omitted` with its reasons and sizes. */
const decided = reply => JSON.stringify(reply.ok
  ? { carried: carried(reply), omitted: reply.omitted ?? null }
  : { reason: reply.reason, detail: reply.detail });

/** The reference states the cut as it is: every event counted, the inline tail where it starts. */
function expectTrueReference(reply, events, context) {
  if (!reply.ok || !reply.pathEventsPage) return;
  const { eventsTotal, tailFrom, after } = reply.pathEventsPage;
  expect(eventsTotal, context).toBe(events);
  expect(tailFrom + (reply.paths?.events.length ?? 0), context).toBe(events);
  expect(after === null, context).toBe(tailFrom === 0);
}

/**
 * Every budget at which what `ask` decides changes, from the smallest that serves to the one that carries
 * every part. Each is an edge of a part (or of served and refused).
 */
async function edgesOf(ask) {
  let low = MIN_OVERVIEW_BYTES, high = 20_000;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if ((await ask(mid)).ok) high = mid; else low = mid + 1;
  }
  const top = bytes(await ask(20_000)) + 1;
  const edges = [low];
  let before = decided(await ask(low));
  for (let cap = low + 1; cap <= top; cap++) {
    const now = decided(await ask(cap));
    if (now !== before) edges.push(cap);
    before = now;
  }
  return edges;
}

/** Budgets on both sides of each edge: the two next to it, and four drawn up to 70 bytes below and 5 above. */
const budgetsAround = (edges, next) => [...new Set(edges.flatMap(edge => [edge - 1, edge,
  ...Array.from({ length: 4 }, () => edge - 70 + Math.floor(next() * 76))]))].filter(cap => cap >= MIN_OVERVIEW_BYTES);

describe('generated: one overview, the same in every part but the number of path events', () => {
  it.each(Array.from({ length: 12 }, (_, seed) => seed + 1))('seed %i', async seed => {
    const next = mulberry32(seed);
    const shape = drawShape(next);
    const { cut, pager } = await standIn();
    const ask = async cap => pager(cap).overview(asked(shape));
    cut.events = Number.MAX_SAFE_INTEGER;
    const caps = budgetsAround(await edgesOf(ask), next);
    cut.events = 0;
    const expected = [];
    for (const cap of caps) expected.push(decided(await ask(cap)));
    expect(expected.some(seen => seen.includes('"carried"')), 'a budget tried serves').toBe(true);
    for (const events of COUNTS) {
      cut.events = events;
      const seen = [];
      for (const cap of caps) {
        const reply = await ask(cap);
        expectTrueReference(reply, events, JSON.stringify({ seed, shape, events, cap }));
        seen.push(decided(reply));
      }
      expect(seen, JSON.stringify({ seed, shape, events })).toStrictEqual(expected);
    }
  });
});

describe('generated: one session grown by `viz.paths rename`, asked on the same ports', () => {
  it("the review's four argument shapes, budgets around each part's edge, from 1 to 1,000,000 events", async () => {
    const next = mulberry32(7);
    const shapes = [pathsOnly, {}, { of: ['paths', 'views'] }, { of: ['paths'], since: 'x'.repeat(38) }];
    const { session, portFor } = await fixture(1);
    const asks = [];
    for (const shape of shapes) {
      for (const cap of budgetsAround(await edgesOf(cap => overview(portFor(cap), shape)), next)) {
        asks.push({ shape, port: portFor(cap) });
      }
    }
    const expected = [];
    for (const { shape, port } of asks) expected.push(decided(await overview(port, shape)));
    let events = 1;
    for (const target of COUNTS.slice(2, -1)) {
      renameTo(session, events, target);
      events = target;
      const seen = [];
      for (const { shape, port } of asks) {
        const reply = await overview(port, shape);
        expectTrueReference(reply, events, JSON.stringify({ shape, events }));
        seen.push(decided(reply));
      }
      expect(seen, JSON.stringify({ events })).toStrictEqual(expected);
    }
  }, 60_000);
});

describe("the review's case: `{ of: ['paths'] }` at a budget where `paths` just fits", () => {
  const overBudget = reply => reply.omitted?.find(row => row.part === 'paths')?.reason;

  // Each cap here is 63 bytes above the one this case was reviewed at (the table above): 4.0.0's revision on `basis`
  // (`r-sha256:` and 64 hex) is 63 bytes longer than 3.x's `r-<8 hex>`, and every reply carries it.
  it('cap 1836: `paths` is left out for the budget at 1, 9, 10 and 1,000 events alike, and the reply is served', async () => {
    const { session, portFor } = await fixture(1);
    const port = portFor(1836);
    let events = 1;
    for (const target of [1, 9, 10, 99, 100, 999, 1000]) {
      renameTo(session, events, target);
      events = target;
      const reply = await overview(port, pathsOnly);
      expect(reply.ok, String(events)).toBe(true);
      expect(carried(reply), String(events)).toStrictEqual([]);
      expect(overBudget(reply), String(events)).toBe('over-budget');
      expectTrueReference(reply, events, String(events));
    }
  });

  it('cap 1866 carries `paths` at every count, and cap 1865 at none', async () => {
    const { session, portFor } = await fixture(1);
    const [carries, leaves] = [portFor(1866), portFor(1865)];
    let events = 1;
    for (const target of [1, 9, 10, 99, 100, 999, 1000]) {
      renameTo(session, events, target);
      events = target;
      const reply = await overview(carries, pathsOnly);
      expect(carried(reply), String(events)).toStrictEqual(['paths']);
      expectTrueReference(reply, events, String(events));
      expect(overBudget(await overview(leaves, pathsOnly)), String(events)).toBe('over-budget');
    }
  });
});
