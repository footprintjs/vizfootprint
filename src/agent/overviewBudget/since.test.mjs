/**
 * A `since` is at most as long as a position, and a longer one is refused for
 * what it is.
 *
 * A reply repeats `since` (`since.requested`), and every position a port
 * issues is "r-" and a UUID, 38 UTF-16 code units (`./position.ts`). On main
 * a `since` of up to `overviewMaxBytes` code units was admitted, so a long one
 * could never fit and was answered with the budget sentence, whose cause and
 * hint were wrong for it. Now admission refuses a `since` longer than a
 * position, in the words of the `since` rule.
 *
 * B = `viz.whats_here` on a port with `overviewMaxBytes`; P = the same tool on
 * a port with `pathEventPaging`. "today" is main `ab17416`.
 *
 * | route | case                                                              | today                                   | after                                        |
 * |-------|-------------------------------------------------------------------|-----------------------------------------|----------------------------------------------|
 * | B, P  | 4,000 bytes, `{ since: 'x' × 3,900 }`, also with `of: ['asOf']`   | refused, the budget sentence            | refused, the `since` sentence                |
 * | P     | 16,000 bytes, `{ of: ['paths'], since: 'x' × 15,900 }`            | refused, the budget sentence            | refused, the `since` sentence                |
 * | B, P  | `since` of 39 code units                                          | served (`since.reason: 'not-held'`)     | refused, the `since` sentence                |
 * | B, P  | `since` of 38 code units                                          | served                                  | served, the same                             |
 * | B, P  | the advice followed: no `since`; a string of 38; B: a position it issued | served                           | served                                       |
 * | B, P  | no grant, a long `since`                                          | bare                                    | bare, the same bytes                         |
 * | B     | every position the port issues                                    | 38 code units                           | 38 code units                                |
 * | B, P  | a `since` of at most 38 at a budget it alone does not fit         | refused, the budget sentence            | P: the same. B: the reply the request gets without `since` (`./heldPosition.test.mjs`) |
 */
import { describe, expect, it } from 'vitest';
import { vizAsTools } from 'vizfootprint/agent';
import { fixture } from '../pathEventPaging/public.coverage.helpers.mjs';
import { newPosition, POSITION_LENGTH } from './position.js';
import { refusalSentence } from './refusal.js';

const refused = { ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE' };
const sinceRule = { ...refused, detail: refusalSentence({ why: 'since', maxLength: 38 }) };
const budget = maxBytes => ({ ...refused, detail: refusalSentence({ why: 'budget', maxBytes }) });

async function ports(cap) {
  const f = await fixture(5);
  return { ...f, B: vizAsTools(f.session, { overviewMaxBytes: cap, readPosition: f.current }), P: f.portFor(cap) };
}

describe('a position is 38 code units, and `since` is bounded by it', () => {
  it('every position is "r-" and a UUID', () => {
    expect(POSITION_LENGTH).toBe(38);
    for (let i = 0; i < 1000; i++) expect(newPosition()).toMatch(/^r-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('B: every position the port issues is that long', async () => {
    const { B, select } = await ports(16000);
    for (let i = 0; i < 20; i++) {
      const reply = await B.call('viz.whats_here', {});
      expect(reply.basis.readPosition).toHaveLength(POSITION_LENGTH);
      await select(i % 2 ? 'A' : 'B');
    }
  });
});

describe("the review's cases: a `since` no reply can repeat is refused for what it is", () => {
  it.each([
    ['B', 4000, { since: 'x'.repeat(3900) }], ['P', 4000, { since: 'x'.repeat(3900) }],
    ['B', 4000, { of: ['asOf'], since: 'x'.repeat(3900) }], ['P', 4000, { of: ['asOf'], since: 'x'.repeat(3900) }],
    ['P', 16000, { of: ['paths'], since: 'x'.repeat(15900) }],
  ])('%s at %i bytes, a `since` of 3,900 or 15,900', async (route, cap, args) => {
    const f = await ports(cap);
    const reply = await f[route].call('viz.whats_here', args);
    expect(reply).toStrictEqual(sinceRule);
    expect(reply.detail).not.toBe(budget(cap).detail);
  });

  it.each(['B', 'P'])('%s: 38 code units are admitted and 39 are refused', async route => {
    const f = await ports(4000);
    const at38 = await f[route].call('viz.whats_here', { since: 'x'.repeat(38) });
    expect(at38).toMatchObject({ ok: true, since: { requested: 'x'.repeat(38), reason: 'not-held' } });
    expect(await f[route].call('viz.whats_here', { since: 'x'.repeat(39) })).toStrictEqual(sinceRule);
  });
});

describe('what the `since` sentence says to do can be done', () => {
  it.each(['B', 'P'])('%s: sent again without `since`, or with a string of 38 code units, the call is served', async route => {
    const f = await ports(4000);
    for (const args of [{ since: 'x'.repeat(3900) }, { of: ['asOf'], since: 'x'.repeat(3900) }]) {
      expect((await f[route].call('viz.whats_here', args)).detail).toContain('Send it again with such a string, or without `since`.');
      const { since: _, ...without } = args;
      expect((await f[route].call('viz.whats_here', without)).ok).toBe(true);
      expect((await f[route].call('viz.whats_here', { ...without, since: 'y'.repeat(38) })).ok).toBe(true);
    }
  });

  it('B: a position the port issued, sent as `since`, gives the delta from it', async () => {
    const { B, select } = await ports(16000);
    const first = await B.call('viz.whats_here', {});
    await select('B');
    const delta = await B.call('viz.whats_here', { since: first.basis.readPosition });
    expect(delta).toMatchObject({ ok: true, since: { requested: first.basis.readPosition, served: 'delta' } });
  });
});

describe('authority first', () => {
  it.each(['B', 'P'])('%s: a caller with no grant and a long `since` is refused bare', async route => {
    const f = await ports(4000);
    f.grant(undefined);
    expect(JSON.stringify(await f[route].call('viz.whats_here', { since: 'x'.repeat(3900) }))).toBe(JSON.stringify(refused));
  });
});

describe('a `since` at a budget that serves the request only without it', () => {
  it.each(['B', 'P'])('%s: a `since` of 38 code units', async route => {
    const f = await ports(16000);
    const args = { of: ['asOf'] };
    const portAt = cap => route === 'B' ? vizAsTools(f.session, { overviewMaxBytes: cap, readPosition: f.current }) : f.portFor(cap);
    let cap = 1200;
    while (!(await portAt(cap).call('viz.whats_here', args)).ok) cap++;
    const port = portAt(cap);
    expect((await port.call('viz.whats_here', args)).ok).toBe(true);
    const asked = await port.call('viz.whats_here', { ...args, since: 'x'.repeat(38) });
    if (route === 'B') {
      // a `since` never costs a reply on this port: the reply is the one the request gets without it, and carries no `since`
      expect(JSON.stringify(asked)).toBe(JSON.stringify(await port.call('viz.whats_here', args)));
    } else {
      // a paging port issues no position, so no reader holds one; no reply to the request with `since` fits there
      expect(asked).toStrictEqual(budget(cap));
    }
  });
});
