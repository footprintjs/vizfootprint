/**
 * A request that sends a held position is never refused for it, and carries the same parts as without it.
 *
 * B = `viz.whats_here` on a port with `overviewMaxBytes`; P = the same tool on a port with
 * `pathEventPaging`. "held" = `since` names a position this port issued and still holds.
 * "today" is main. "the reply without `since`" = the reply the same request gets without
 * `since`; "plus `since`" = that reply, the same parts and the same `omitted` list, with
 * `since` added, served only when it still fits the budget. The door's side of the same
 * theme is `./doorRefusal.test.mjs`.
 *
 * | route | request | held? | the delta fits? | today | after |
 * |-------|---------|-------|-----------------|-------|-------|
 * | B | `{ since }` | held | yes | the delta | the same bytes |
 * | B | `{ since }` | held | no; the whole answer with `since` fits | bare refusal | the whole answer plus `since: { served: 'full', reason: 'delta-not-served' }` |
 * | B | `{ since }` | held | no; the whole answer fits only without `since` | bare refusal | the whole answer as `{}` gets it, no `since` |
 * | B | `{ since }` | held | no; the partial `{}` gets fits with `since` too (audit E2) | bare refusal | that partial plus `since: { served: 'partial', reason: 'delta-not-served' }` |
 * | B | `{ since }` | held | no; the partial `{}` gets fits only without `since` (the review: `paths` would be dropped to make room) | bare refusal | the partial `{}` gets, no `since` |
 * | B | `{ since }` | held | no; `{}` is refused too | bare refusal | the budget sentence, the refusal `{}` gets |
 * | B | `{ since }` | held | a delta would not rebuild the answer (a part is gone) | bare refusal | as the rows above; `detail` says it would not rebuild |
 * | B | `{ since }` | not held | — | the whole answer with `reason: 'not-held'`, else a partial packed with `since` (it can carry a part fewer than `{}`), else the budget sentence | the reply `{}` gets, plus `since` (`'not-held'`) when that fits |
 * | B | `{ of, since }` | held or not | — | a partial packed with `since` (`'subset-requested'` / `'not-held'`), else the budget sentence | the reply `{ of }` gets, plus `since` when that fits |
 * | B | no `since` | — | — | as today | the same bytes |
 * | P | any `since` (a paging port issues no position, so none is held) | — | — | a partial packed with `since` (`'not-held'`), else the budget sentence | the reply without `since`, plus `since` (`'not-held'`) when that fits (`./since.test.mjs`) |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applySurfaceDelta, buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { mulberry32 } from '../../fdr/rng.js';
import { fixture } from '../pathEventPaging/public.coverage.helpers.mjs';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import { SURFACE_PART_NAMES } from '../surfaceParts.js';
import { doorSentence } from './doorRefusal.js';
import { refusalSentence } from './refusal.js';

afterEach(() => vi.restoreAllMocks());

const opts = { budgetedOverview: true };
const PARTS = [...SURFACE_PART_NAMES];
const bytes = value => Buffer.byteLength(JSON.stringify(value), 'utf8');
const text = JSON.stringify;
const budget = maxBytes => ({ ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE', detail: refusalSentence({ why: 'budget', maxBytes }) });
const DOES_NOT_FIT = 'A delta from the requested position does not fit the reply budget.';
const NOT_EXACT = 'A delta from the requested position would not rebuild this answer exactly.';
const grantFor = session => Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });
const portAt = (session, cap) => {
  const grant = grantFor(session);
  return vizAsTools(session, { overviewMaxBytes: cap, readPosition: () => grant });
};
/** The whole answer now, from a port whose budget it fits, without the position that port issued. */
async function wholeNow(session) {
  const { basis: { readPosition: _position, ...basis }, ...rest } = await portAt(session, 10_000_000).call('viz.whats_here', {});
  return text({ ...rest, basis });
}
const positionless = ({ basis: { readPosition: _position, ...basis }, ...rest }) => text({ ...rest, basis });
const caption = text => ({ verb: 'describe', viewId: 'bar', slot: 'caption',
  record: text === null ? null : { text, author: { kind: 'agent', model: 'm' }, basis: { columns: ['price'] } } });

/**
 * A one-view session whose overview a test can change by hand: `sources` gives the basis a version of any
 * length (the basis rides on every reply, so it grows the smallest reply too), and `sample` is a part that
 * can be taken away (a delta cannot say a part is gone).
 */
function shaped() {
  const session = buildDashboard({
    data: { data: { rows: [{ category: 'A' }] } }, defaultTable: 'data',
    actors: { bar: { actor: 'user' } },
    encodings: [{ viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } }],
  }).createSession();
  const native = session.overview.bind(session);
  const state = { version: undefined, sample: undefined };
  vi.spyOn(session, 'overview').mockImplementation(async () => ({
    ...await native(),
    ...(state.version !== undefined && { sources: { data: { version: state.version } } }),
    ...(state.sample !== undefined && { sample: state.sample }),
  }));
  return { session, state };
}

describe('the audit’s reproduction (E2): a delta over the budget', () => {
  it('is answered with the partial a call without `since` gets, and says it is not a delta', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const cap = bytes(await portAt(session, 1_000_000).call('viz.whats_here', {})) + 40;
    const port = portAt(session, cap);
    const held = await port.call('viz.whats_here', {});
    // Two o-root stamps save eight bytes in the complete reply. The cap still leaves 40 bytes of room.
    expect([cap, held.overviewCoverage]).toEqual([11315, 'complete']);
    expect((await port.call('viz.dispatch', caption('あ'.repeat(3000)))).ok).toBe(true);

    const reply = await port.call('viz.whats_here', { since: held.basis.readPosition });
    const without = await port.call('viz.whats_here', {});
    expect(without.omitted).toEqual([{ part: 'views', reason: 'over-budget', bytes: 19205 }]);
    expect(reply.since).toEqual({ requested: held.basis.readPosition, served: 'partial', reason: 'delta-not-served', detail: DOES_NOT_FIT });
    const { since: _since, ...rest } = reply;
    expect(text(rest)).toBe(text(without));
    expect(bytes(reply)).toBeLessThanOrEqual(cap);

    // the door reads it as it is, and the held answer is still good: once the caption goes back, the delta from it fits and rebuilds
    expect(applySurfaceDelta(held, reply, opts)).toEqual({ ok: false, detail: doorSentence({ why: 'partial', overBudget: ['views'], notAsked: 0 }) });
    expect((await port.call('viz.dispatch', caption(null))).ok).toBe(true);
    const delta = await port.call('viz.whats_here', { since: held.basis.readPosition });
    expect(delta.overviewCoverage).toBe('delta');
    expect(positionless(applySurfaceDelta(held, delta, opts).answer)).toBe(await wholeNow(session));
  });
});

describe('each way a delta from a held position is not served', () => {
  /** A port at `cap` holding the whole answer read before `change`; the reference port measures sizes with no budget to speak of. */
  async function holding(cap, before, change) {
    const { session, state } = shaped();
    before(state);
    const port = portAt(session, cap);
    const held = await port.call('viz.whats_here', {});
    expect(held.overviewCoverage).toBe('complete');
    change(state);
    return { port, held, since: held.basis.readPosition };
  }
  const measure = async (set) => {
    const { session, state } = shaped();
    set(state);
    return bytes(await portAt(session, 1_000_000).call('viz.whats_here', {}));
  };

  it('a part is gone, so no delta can say so: the whole answer, with `since` saying why', async () => {
    const { port, held, since } = await holding(20000, state => { state.sample = 'a part taken away'; }, state => { state.sample = undefined; });
    const reply = await port.call('viz.whats_here', { since });
    expect(reply.since).toEqual({ requested: since, served: 'full', reason: 'delta-not-served', detail: NOT_EXACT });
    const { since: _since, ...rest } = reply;
    expect(text(rest)).toBe(text(await port.call('viz.whats_here', {})));
    expect(applySurfaceDelta(held, reply, opts).answer).not.toHaveProperty('sample');
  });

  it('the whole answer fits only without `since`: it is the reply `{}` gets, byte for byte', async () => {
    // `sample` costs 13 bytes; `since` would cost more than that, so at the held answer's size only the bare whole answer fits
    const cap = await measure(state => { state.sample = 'x'; });
    expect(cap - await measure(() => {})).toBe(13);
    const { port, since } = await holding(cap, state => { state.sample = 'x'; }, state => { state.sample = undefined; });
    const reply = await port.call('viz.whats_here', { since });
    expect(reply.overviewCoverage).toBe('complete');
    expect(text(reply)).toBe(text(await port.call('viz.whats_here', {})));
  });

  it.each([
    ['with `since` too: that partial plus `since`', 3500, true],
    ['only without `since`: that partial, with no `since`', 4700, false],
  ])('the basis grows past the whole answer, and the partial `{}` gets fits %s', async (_name, length, withSince) => {
    const { port, since } = await holding(6000, () => {}, state => { state.version = 'v'.repeat(length); });
    const reply = await port.call('viz.whats_here', { since });
    const without = await port.call('viz.whats_here', {});
    expect([reply.overviewCoverage, without.overviewCoverage]).toEqual(['partial', 'partial']);
    if (withSince) {
      expect(reply.since).toEqual({ requested: since, served: 'partial', reason: 'delta-not-served', detail: DOES_NOT_FIT });
      const { since: _since, ...rest } = reply;
      expect(text(rest)).toBe(text(without));
    } else {
      expect(text(reply)).toBe(text(without));
    }
  });

  it('a partial reply that repeats `since` has its keys in the port\u2019s order: `ok`, `basis`, `since`, then the rest', async () => {
    const { port, since } = await holding(6000, () => {}, state => { state.version = 'v'.repeat(3500); });
    const reply = await port.call('viz.whats_here', { since });
    const without = await port.call('viz.whats_here', {});
    expect([reply.overviewCoverage, reply.since?.served]).toEqual(['partial', 'partial']);
    const { ok, basis, ...rest } = without;
    const said = { requested: since, served: 'partial', reason: 'delta-not-served', detail: DOES_NOT_FIT };
    // the whole text, not `toEqual`: `since` after `basis` and before the rest is what a port served before this change
    expect(text(reply)).toBe(text({ ok, basis, since: said, ...rest }));
    expect(Object.keys(reply).slice(0, 3)).toEqual(['ok', 'basis', 'since']);
  });

  it('the review’s input: repeating `since` would cost `paths`, so the reply is the partial `{}` gets, with no `since`', async () => {
    const { port, since } = await holding(6000, () => {}, state => { state.version = 'v'.repeat(3749); });
    const reply = await port.call('viz.whats_here', { since });
    const without = await port.call('viz.whats_here', {});
    expect(without.omitted.map(row => [row.part, row.reason])).toEqual([['sources', 'over-budget'], ['parts', 'over-budget']]);
    expect(without).toHaveProperty('paths');
    expect(text(reply)).toBe(text(without));
    // there is no room to say why: that partial with `since` added is over the budget
    const said = { ok: true, basis: without.basis,
      since: { requested: since, served: 'partial', reason: 'delta-not-served', detail: DOES_NOT_FIT }, ...without };
    expect(bytes(said)).toBeGreaterThan(6000);
  });

  it('no reply fits, with `since` or without it: the budget sentence, the refusal `{}` gets', async () => {
    const { port, since } = await holding(6000, () => {}, state => { state.version = 'v'.repeat(7000); });
    expect(await port.call('viz.whats_here', {})).toStrictEqual(budget(6000));
    expect(await port.call('viz.whats_here', { since })).toStrictEqual(budget(6000));
  });
});

describe('generated: with `since`, a reply is a delta or the reply the same call without it gets, the same parts and the same `omitted`', () => {
  const SEEDS = 400;

  async function oneCase(next) {
    const draw = (from, to) => from + Math.floor(next() * (to - from + 1));
    const { session, state } = shaped();
    const cap = draw(2000, 12000);
    const port = portAt(session, cap);
    if (next() < 0.5) state.sample = 's'.repeat(draw(1, 400));
    const held = await port.call('viz.whats_here', {});
    if (held.overviewCoverage !== 'complete') return 'nothing held';
    if (next() < 0.7) state.version = 'v'.repeat(draw(0, 12000));
    if (next() < 0.4) state.sample = next() < 0.5 ? undefined : 's'.repeat(draw(1, 4000));
    if (next() < 0.4) expect((await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'A' })).ok).toBe(true);
    const of = [undefined, undefined, [], PARTS.filter(() => next() < 0.3)][draw(0, 3)];
    const since = next() < 0.75 ? held.basis.readPosition : `r-${crypto.randomUUID()}`;
    const request = of === undefined ? {} : { of };
    const reply = await port.call('viz.whats_here', { ...request, since });
    const without = await port.call('viz.whats_here', request);
    if (!without.ok) {
      expect(reply).toStrictEqual(without);
      return 'refused, as without `since`';
    }
    expect(reply.ok).toBe(true);
    expect(bytes(reply)).toBeLessThanOrEqual(cap);
    if (reply.overviewCoverage === 'delta') {
      expect(reply.since).toMatchObject({ requested: since, served: 'delta' });
      expect(positionless(applySurfaceDelta(held, reply, opts).answer)).toBe(await wholeNow(session));
      return 'delta';
    }
    // not a delta: the parts and the `omitted` list (each reason) the call without `since` gets
    expect(PARTS.filter(part => Object.hasOwn(reply, part))).toEqual(PARTS.filter(part => Object.hasOwn(without, part)));
    expect(text(reply.omitted)).toBe(text(without.omitted));
    const { since: said, ...rest } = reply;
    expect(text(rest)).toBe(text(without));
    if (said === undefined) return `the reply without \`since\` (${reply.overviewCoverage})`;
    expect(said.requested).toBe(since);
    expect(['full', 'partial']).toContain(said.served);
    expect(reply.overviewCoverage).toBe(said.served === 'full' ? 'complete' : 'partial');
    return `${reply.overviewCoverage}, \`since.reason\` ${said.reason}`;
  }

  it(`${SEEDS} seeded cases`, async () => {
    const next = mulberry32(20261203);
    const seen = new Map();
    for (let i = 0; i < SEEDS; i++) {
      const outcome = await oneCase(next);
      seen.set(outcome, (seen.get(outcome) ?? 0) + 1);
    }
    // the generator reaches every kind of reply this law speaks of
    expect([...seen.keys()]).toEqual(expect.arrayContaining([
      'delta', 'refused, as without `since`', 'the reply without `since` (partial)',
      'partial, `since.reason` delta-not-served', 'complete, `since.reason` delta-not-served',
      'partial, `since.reason` not-held', 'partial, `since.reason` subset-requested',
    ]));
  }, 60_000);
});

describe('generated, P: a paging port’s reply to a `since` carries the parts and the `omitted` list it carries without one', () => {
  it('every budget from 1,200 to 4,000 bytes, step 7, with and without `of`', async () => {
    const f = await fixture(5);
    const carried = reply => PARTS.filter(part => Object.hasOwn(reply, part));
    const seen = new Map();
    for (let cap = 1200; cap <= 4000; cap += 7) {
      const port = f.portFor(cap);
      for (const request of [{}, { of: ['asOf', 'views', 'time', 'columns'] }]) {
        const reply = await port.call('viz.whats_here', { ...request, since: `r-${crypto.randomUUID()}` });
        const without = await port.call('viz.whats_here', request);
        expect(reply.ok).toBe(without.ok);
        if (!without.ok) {
          expect(reply).toStrictEqual(without);
          continue;
        }
        expect(carried(reply)).toEqual(carried(without));
        expect(text(reply.omitted)).toBe(text(without.omitted));
        const outcome = reply.since === undefined ? 'no `since`' : `\`since.reason\` ${reply.since.reason}`;
        seen.set(outcome, (seen.get(outcome) ?? 0) + 1);
      }
    }
    expect([...seen.keys()].sort()).toEqual(['`since.reason` not-held', 'no `since`']);
  }, 60_000);
});
