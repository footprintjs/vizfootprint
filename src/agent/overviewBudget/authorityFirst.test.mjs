/**
 * A refusal says why, by one rule: authority first, and an authority refusal
 * stays bare.
 *
 * Routes: B = `viz.whats_here` on a port with `overviewMaxBytes`; P = the
 * same tool on a port with `pathEventPaging`; E = `viz.paths { action:
 * 'events' }` on that port; O = a port with no option. "bare" is
 * `{ ok: false, reason }` and nothing else. "today" is main before this
 * change; every refusal of B, P and E was bare there.
 *
 * | route   | cause                                                                         | today                 | after                                                            |
 * |---------|-------------------------------------------------------------------------------|-----------------------|------------------------------------------------------------------|
 * | B, P, E | no grant: the callback returns nothing, throws, names another session, lacks `overviewPartSizes`, has an empty revision | bare | bare, the same bytes                                |
 * | P, E    | the grant lacks `pathEvents` and a well-formed request needs path events      | bare                  | bare; a malformed overview call is told its cause (the grant reads the other parts) |
 * | P, E    | a disposed registration                                                       | bare                  | bare                                                             |
 * | B, P, E | the grant is withdrawn or changed during the call                             | bare                  | bare                                                             |
 * | B, P, E | no grant, and each malformed input of the rows below                          | bare; B, P and E judged the arguments before they read the grant | bare; the grant is read first and the arguments are not judged |
 * | B, P    | the arguments are not one plain object (null, a string, a number, an array, a class instance, a Proxy that throws) | bare | `detail`: send JSON data                  |
 * | B, P    | an extra key                                                                  | bare                  | `detail`: which keys (quoted, at most five), and the keys taken   |
 * | B, P    | `since` is not a plain string, or is longer than a position (38)              | bare                  | `detail`: the rule for `since`                                   |
 * | B, P    | `since` of 39 to `overviewMaxBytes` code units (3,900 at 4,000 bytes)         | served when it fit, else bare | `detail`: the rule for `since`, not the budget sentence  |
 * | B, P    | `of` is not a plain list of strings                                           | bare                  | `detail`: the parts that exist                                   |
 * | B, P    | `of` names an unknown part                                                    | bare                  | `detail`: the name (quoted), and the parts that exist            |
 * | B, P    | the host's call context has no `toolCallId`                                   | bare, no gap row      | `detail`: only the host can correct it; no gap row               |
 * | E       | the host's call context is not a call identity, with or without a grant       | `PAYLOAD_INVALID`, the ordinary port's `detail`, a gap row; the grant not read | the same      |
 * | B, P    | the answer does not fit the budget (700 bytes, `{ of: ['asOf'] }`)            | bare                  | `detail`: the budget in bytes; only the host can raise it        |
 * | B, P    | the budget is smaller than the refusal with its sentence (from 50 bytes up)   | bare                  | bare: a refusal fits the budget too                              |
 * | B       | a delta from a held position does not fit the budget                          | bare                  | bare. Not covered here (`public.test.mjs` pins it)               |
 * | B, P    | an error while the reply is made                                              | bare                  | `detail`: ask again                                              |
 * | P       | the path journal is being changed, or is replaced, while the reply is made    | bare                  | `detail`: ask again (`../pathEventPaging/qualification.test.mjs`) |
 * | E       | an extra key; `after` is not a continuation; `max` is not 1 to 20             | bare                  | `detail`: which argument, and its rule                           |
 * | E       | `viz.paths` with no plain `action` value                                      | bare                  | `detail`: name an action                                         |
 * | E       | a continuation the port does not hold                                         | bare                  | `detail`: open a new cut                                         |
 * | E       | the journal was replaced after the cut was opened                             | bare                  | `detail`: open a new cut (`../pathEventPaging/delivery.test.mjs`) |
 * | E       | one event too large for a page                                                | bare `PATH_EVENT_TOO_LARGE` | the same code, with `detail` (`../pathEventPaging/limits.test.mjs`) |
 * | O       | each malformed input                                                          | `PAYLOAD_INVALID` and the ordinary port's sentence | the same, unchanged                 |
 * | acts    | `viz.whats_here { of: ['acts'] }`                                             | `{ status: 'unavailable' }` | the same, unchanged                                        |
 */
import { describe, expect, it } from 'vitest';
import { vizAsTools } from 'vizfootprint/agent';
import { SURFACE_PARTS } from '../surfaceParts.js';
import { fixture, notHeld, overview, page, pathsOnly } from '../pathEventPaging/public.coverage.helpers.mjs';
import { refusalSentence } from './refusal.js';

const BARE_OVERVIEW = '{"ok":false,"reason":"OVERVIEW_REPLY_UNAVAILABLE"}';
const BARE_PAGE = '{"ok":false,"reason":"PATH_EVENTS_UNAVAILABLE"}';
const text = JSON.stringify;
const because = (bare, cause) => ({ ...JSON.parse(bare), detail: refusalSentence(cause) });
const THROWS = Symbol('a grant callback that throws');

/** One session, one host grant, and a port for each route. `grant(next)` is the host changing its mind. */
async function open(cap = 16000) {
  const f = await fixture(30);
  const readPosition = () => {
    const grant = f.current();
    if (grant === THROWS) throw new Error('private host failure');
    return grant;
  };
  const ports = {
    'B': vizAsTools(f.session, { overviewMaxBytes: cap, readPosition }),
    'B with acts': vizAsTools(f.session, { overviewMaxBytes: cap, readPosition, acts: f.ordered.acts }),
    'P': f.portFor(cap, readPosition),
  };
  return { ...f, ports, granted: f.current() };
}

const unreadable = { why: 'arguments' };
const list = { why: 'of' };
const since = { why: 'since', maxLength: 38 };
const extra = { why: 'unlisted', keys: ['bogus'], takes: ['of', 'since'] };
const throwing = () => new Proxy({}, { getPrototypeOf() { throw new Error('private'); } });
const accessorEntry = () => Object.defineProperty([], '0', { get: () => 'views', enumerable: true });

/** [what, the arguments (made fresh for each call), the cause; on a port with `acts` where that check reads them first]. */
const MALFORMED = [
  ['null', () => null, unreadable],
  ['a string', () => 'views', unreadable],
  ['a number', () => 7, unreadable],
  ['an array', () => [], unreadable],
  ['a class instance', () => new Date(0), unreadable],
  ['a Proxy that throws', throwing, unreadable],
  ['an extra key', () => ({ bogus: 1 }), extra],
  ['an extra key beside a part', () => ({ of: ['views'], bogus: 1 }), extra],
  ['`since` that is a number', () => ({ since: 7 }), since],
  ['`since` longer than a position', () => ({ since: 'x'.repeat(39) }), since],
  ['`since` longer than the budget', () => ({ since: 'x'.repeat(16001) }), since],
  ['`since` that is a getter', () => ({ get since() { return 'x'; } }), since],
  ['`of` that is a string', () => ({ of: 'views' }), list],
  ['`of` that is a getter', () => ({ get of() { return ['views']; } }), list, unreadable],
  ['`of` with a hole', () => ({ of: new Array(1) }), list],
  ['`of` with a number', () => ({ of: [7] }), list],
  ['`of` with a getter for an entry', () => ({ of: accessorEntry() }), list, unreadable],
  ['`of` with an unknown part', () => ({ of: ['bogus'] }), { why: 'part', sent: 'bogus' }],
];
const BAD_CONTEXTS = [
  ['an empty call context', {}], ['a call context with no `toolCallId`', { correlationId: 'turn-1' }],
  ['a call context that is not an object', 'call-1'], ['a call context that is an array', [{ toolCallId: 'call-1' }]],
  ['a blank `toolCallId`', { toolCallId: '   ' }], ['an empty `toolCallId`', { toolCallId: '' }],
  ['a `toolCallId` that is not a string', { toolCallId: 7 }],
  ['a blank `runId`', { toolCallId: 'call-1', runId: ' \t' }], ['a `runId` that is not a string', { toolCallId: 'call-1', runId: 7 }],
];
/** What the sentence for those says is accepted, and is. */
const GOOD_CONTEXTS = [{ toolCallId: ' call-1 ' }, { toolCallId: 'call-1', runId: undefined }, { toolCallId: 'call-1', runId: 'run-1' }];
const WELL_FORMED = [{}, pathsOnly, { of: ['asOf'] }, undefined];

const NO_GRANT = [
  ['the grant callback returns nothing', f => f.grant(undefined)],
  ['the grant callback throws', f => f.grant(THROWS)],
  ['the grant names another session', f => f.grant(Object.freeze({ ...f.granted, session: {} }))],
  ['the grant lacks `overviewPartSizes`', f => f.grant(Object.freeze({ ...f.granted, overviewPartSizes: undefined }))],
  ['the grant has an empty revision', f => f.grant(Object.freeze({ ...f.granted, revision: '' }))],
];

const pageArgs = token => [
  ['an extra key', { action: 'events', after: token, bogus: 1 }, { why: 'unlisted', keys: ['bogus'], takes: ['action', 'after', 'max'] }],
  ['no `after`', { action: 'events' }, { why: 'after' }],
  ['`after` that is not a continuation', { action: 'events', after: 'x' }, { why: 'after' }],
  ['`max` of 0', { action: 'events', after: token, max: 0 }, { why: 'max', most: 20 }],
  ['`max` of 21', { action: 'events', after: token, max: 21 }, { why: 'max', most: 20 }],
  ['`max` that is a string', { action: 'events', after: token, max: '3' }, { why: 'max', most: 20 }],
  ['no `action`', { after: token }, { why: 'action' }],
  ['`action` that is a getter', { get action() { return 'events'; }, after: token }, { why: 'action' }],
  ['a continuation never issued', { action: 'events', after: '11111111-1111-4111-8111-111111111111' }, 'not-held'],
  ['a Proxy that names `events` and throws when its keys are read', new Proxy({}, {
    getOwnPropertyDescriptor: (target, key) => key === 'action'
      ? { value: 'events', writable: true, enumerable: true, configurable: true } : Reflect.getOwnPropertyDescriptor(target, key),
    ownKeys() { throw new Error('private'); },
  }), { why: 'arguments' }],
];

describe('a caller with no grant learns nothing: every answer is the same bare bytes', () => {
  describe.each(NO_GRANT)('%s', (_what, withdraw) => {
    it.each(['B', 'B with acts', 'P'])('%s: a malformed call is answered exactly as a well-formed one', async route => {
      const f = await open();
      withdraw(f);
      const port = f.ports[route];
      for (const args of WELL_FORMED) expect(text(await port.call('viz.whats_here', args))).toBe(BARE_OVERVIEW);
      for (const [what, args] of MALFORMED) expect(text(await port.call('viz.whats_here', args())), what).toBe(BARE_OVERVIEW);
      for (const [what, context] of BAD_CONTEXTS) expect(text(await port.call('viz.whats_here', {}, context)), what).toBe(BARE_OVERVIEW);
      expect(f.session.gaps()).toEqual([]);
    });

    it('E: a malformed page call is answered exactly as a well-formed one', async () => {
      const f = await open();
      const { after } = (await overview(f.ports.P)).pathEventsPage;
      withdraw(f);
      expect(text(await page(f.ports.P, after))).toBe(BARE_PAGE);
      for (const [what, args] of pageArgs(after)) expect(text(await f.ports.P.call('viz.paths', args)), what).toBe(BARE_PAGE);
    });
  });

  it('E: a call context that is not a call identity is refused before the grant is read, as on 3.0.0, with or without a grant', async () => {
    const f = await open();
    const { after } = (await overview(f.ports.P)).pathEventsPage;
    let reads = 0;
    const port = f.portFor(16000, () => { reads++; return f.current(); });
    const refusedIdentity = (detail, ts) => ({ ok: false, reason: 'PAYLOAD_INVALID', detail,
      gap: { code: 'guard-failed', op: 'toolCall', detail, target: 'viz.paths', ts } });
    const noToolCallId = 'agentCall must carry a non-empty toolCallId';
    for (const [withdrawn, start] of [[false, 0], [true, 3]]) {
      if (withdrawn) f.grant(undefined);
      expect(await port.call('viz.paths', { action: 'events', after }, {})).toStrictEqual(refusedIdentity(noToolCallId, start));
      expect(await port.call('viz.paths', { action: 'events', after }, { toolCallId: '   ' })).toStrictEqual(refusedIdentity(noToolCallId, start + 1));
      expect(await port.call('viz.paths', { action: 'events', after }, { toolCallId: 'c', runId: '' }))
        .toStrictEqual(refusedIdentity('agentCall.runId, if present, must be a non-empty string', start + 2));
    }
    expect(reads).toBe(0);
    expect(f.session.gaps()).toHaveLength(6);
  });

  it('P, E: a grant without `pathEvents` gets no path events and no word about a page call', async () => {
    const f = await open();
    const { after } = (await overview(f.ports.P)).pathEventsPage;
    f.grant(Object.freeze({ ...f.granted, pathEvents: undefined }));
    for (const args of [{}, pathsOnly, undefined]) expect(text(await f.ports.P.call('viz.whats_here', args))).toBe(BARE_OVERVIEW);
    expect(text(await page(f.ports.P, after))).toBe(BARE_PAGE);
    for (const [what, args] of pageArgs(after)) expect(text(await f.ports.P.call('viz.paths', args)), what).toBe(BARE_PAGE);
    // that grant still reads the parts that are not path events, so there it is a granted caller
    expect((await f.ports.P.call('viz.whats_here', { of: ['asOf'] })).ok).toBe(true);
    expect(await f.ports.P.call('viz.whats_here', { bogus: 1 })).toStrictEqual(because(BARE_OVERVIEW, extra));
    // a malformed call is told its cause even when it names `paths`: the grant reads the overview, so the caller holds one
    expect(await f.ports.P.call('viz.whats_here', { of: ['paths'], bogus: 1 })).toStrictEqual(because(BARE_OVERVIEW, extra));
  });

  it('P, E: a disposed registration answers every call bare', async () => {
    const f = await open();
    const { after } = (await overview(f.ports.P)).pathEventsPage;
    f.ports.P.pathEventPaging.dispose();
    for (const args of WELL_FORMED) expect(text(await f.ports.P.call('viz.whats_here', args))).toBe(BARE_OVERVIEW);
    for (const [what, args] of MALFORMED) expect(text(await f.ports.P.call('viz.whats_here', args())), what).toBe(BARE_OVERVIEW);
    expect(text(await page(f.ports.P, after))).toBe(BARE_PAGE);
    for (const [what, args] of pageArgs(after)) expect(text(await f.ports.P.call('viz.paths', args)), what).toBe(BARE_PAGE);
  });

  it.each(['B', 'B with acts', 'P'])('%s: a grant withdrawn while the arguments are read is answered bare', async route => {
    const f = await open();
    const args = new Proxy({ bogus: 1 }, { ownKeys(target) { f.grant(undefined); return Reflect.ownKeys(target); } });
    expect(text(await f.ports[route].call('viz.whats_here', args))).toBe(BARE_OVERVIEW);
  });

  it('E: a grant withdrawn while the arguments are read is answered bare', async () => {
    const f = await open();
    const { after } = (await overview(f.ports.P)).pathEventsPage;
    const args = new Proxy({ action: 'events', after, bogus: 1 }, { ownKeys(target) { f.grant(undefined); return Reflect.ownKeys(target); } });
    expect(text(await f.ports.P.call('viz.paths', args))).toBe(BARE_PAGE);
  });

  it('B: the arguments of a caller with no grant are not judged; the port reads them once, as it reads the call, whatever the grant', async () => {
    // What a call sent is held when the call is read (`prepare`), before any grant is asked, so a later change to it
    // changes nothing; the reader judges that copy only after its grant. So the caller's object is read the same
    // way with a grant and without one, and never again at the land: how it is read says nothing about the grant.
    const readsOf = async (granted) => {
      const f = await open();
      if (!granted) f.grant(undefined);
      let read = 0;
      const watched = new Proxy({}, {
        getPrototypeOf(target) { read++; return Reflect.getPrototypeOf(target); },
        ownKeys(target) { read++; return Reflect.ownKeys(target); },
      });
      const prepared = await f.ports.B.prepare('viz.whats_here', watched);
      const atPrepare = read;
      const answer = text(await prepared.land());
      expect(read).toBe(atPrepare);
      return { answer, read };
    };
    const without = await readsOf(false);
    expect(without.answer).toBe(BARE_OVERVIEW);
    const withGrant = await readsOf(true);
    expect(withGrant.answer).not.toBe(BARE_OVERVIEW);
    expect(without.read).toBe(withGrant.read);
  });
});

describe('a caller whose grant stands is told why', () => {
  it.each(['B', 'B with acts', 'P'])('%s: each malformed input, in one sentence that fits the budget', async route => {
    const f = await open();
    const port = f.ports[route];
    for (const [what, args, cause, behindActs] of MALFORMED) {
      const reply = await port.call('viz.whats_here', args());
      expect(reply, what).toStrictEqual(because(BARE_OVERVIEW, route === 'B' ? cause : behindActs ?? cause));
      expect(Buffer.byteLength(text(reply)), what).toBeLessThanOrEqual(16000);
    }
    for (const [what, context] of BAD_CONTEXTS) {
      expect(await port.call('viz.whats_here', {}, context), what).toStrictEqual(because(BARE_OVERVIEW, { why: 'context' }));
    }
    for (const context of GOOD_CONTEXTS) expect((await port.call('viz.whats_here', {}, context)).ok, JSON.stringify(context)).toBe(true);
    expect(f.session.gaps()).toEqual([]);
  });

  it('E: each malformed page call', async () => {
    const f = await open();
    const { after } = (await overview(f.ports.P)).pathEventsPage;
    for (const [what, args, cause] of pageArgs(after)) {
      expect(await f.ports.P.call('viz.paths', args), what).toStrictEqual(cause === 'not-held' ? notHeld : because(BARE_PAGE, cause));
    }
  });

  it.each(['B', 'P'])('%s: an answer that cannot fit says the budget, and a sentence that does not fit the budget is left out', async route => {
    const tight = (await open(700)).ports[route];
    const tooSmall = because(BARE_OVERVIEW, { why: 'budget', maxBytes: 700 });
    // a paging port decides a request that needs path events with their reference at its widest, and says so (152 bytes)
    const widest = because(BARE_OVERVIEW, { why: 'budget-reference', maxBytes: 700, reservedBytes: 152 });
    expect(tooSmall.detail).toContain('budget of 700 bytes');
    for (const args of [{ of: ['asOf'] }, {}, { of: [] }]) {
      const reply = await tight.call('viz.whats_here', args);
      expect(reply).toStrictEqual(route === 'P' && Object.keys(args).length === 0 ? widest : tooSmall);
      expect(Buffer.byteLength(text(reply))).toBeLessThanOrEqual(700);
    }
    // a malformed call on the same port is told its own cause, not the budget's
    expect(await tight.call('viz.whats_here', { bogus: 1 })).toStrictEqual(because(BARE_OVERVIEW, extra));
    // every reply fits the budget, a refusal too: where its sentence does not fit, the refusal is the bare one
    const fits = [];
    for (const cap of [50, 120, 200, 300, 420, 600]) {
      const port = (await open(cap)).ports[route];
      for (const [args, cause] of [[{ of: ['asOf'] }, { why: 'budget', maxBytes: cap }], [{ bogus: 1 }, extra], [null, unreadable]]) {
        const said = because(BARE_OVERVIEW, cause);
        const fitsHere = Buffer.byteLength(text(said)) <= cap;
        expect(await port.call('viz.whats_here', args)).toStrictEqual(fitsHere ? said : JSON.parse(BARE_OVERVIEW));
        fits.push(fitsHere);
      }
    }
    // at 50 bytes nothing but the bare refusal fits; at 600 every one of these sentences does
    expect(fits.slice(0, 3)).toEqual([false, false, false]);
    expect(fits.slice(-3)).toEqual([true, true, true]);
    // "Only the host can raise the budget": the same request on a port the host opened with more
    expect((await (await open(16000)).ports[route].call('viz.whats_here', { of: ['asOf'] })).ok).toBe(true);
  });

  it('B: a port without paging keeps its budget sentence, word for word', async () => {
    const reply = await (await open(700)).ports.B.call('viz.whats_here', {});
    expect(reply).toStrictEqual({ ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE', detail:
      'No reply to this request fits this port\'s reply budget of 700 bytes. ' +
      'A reply names in `omitted` every part it does not carry, each part that `of` does not ask for too, and each name costs bytes, ' +
      'so asking for fewer parts can make a reply larger: a request without `of` can carry a small part in place of naming it. ' +
      'Only the host can raise the budget (`overviewMaxBytes`).' });
    expect(reply.detail).not.toContain('widest');
  });

  it('B: at 1,400 bytes `{ of: ["asOf"] }` does not fit and `{}` does, for the reason the sentence gives', async () => {
    const port = (await open(1400)).ports.B;
    const refused = await port.call('viz.whats_here', { of: ['asOf'] });
    expect(refused).toStrictEqual(because(BARE_OVERVIEW, { why: 'budget', maxBytes: 1400 }));
    expect(refused.detail).toContain('a request without `of` can carry a small part in place of naming it');
    const served = await port.call('viz.whats_here', {});
    expect(served.ok).toBe(true);
    // `{}` carries the small parts and names only the large ones it leaves out ...
    expect(served.asOf).toBeTypeOf('string');
    expect(served.omitted.every(row => row.reason === 'over-budget')).toBe(true);
    // ... while a reply to `{ of: ['asOf'] }` names every other part as not asked. Served on a larger budget it carries
    // `asOf` (fewer bytes than naming it), so it is the smallest reply to that request, and it is over 1,400 bytes
    const roomy = (await open(16000)).ports.B;
    const parts = Object.keys(await roomy.call('viz.whats_here', {})).filter(key => !['ok', 'basis', 'overviewCoverage'].includes(key));
    const named = await roomy.call('viz.whats_here', { of: ['asOf'] });
    expect(named.omitted.map(row => row.part).sort()).toEqual(parts.filter(part => part !== 'asOf').sort());
    expect(named.omitted.every(row => row.reason === 'not-asked')).toBe(true);
    expect(named.asOf).toBe(served.asOf);
    expect(Buffer.byteLength(text(named))).toBeGreaterThan(1400);
  });
});

describe('what a refusal says to do can be done', () => {
  it('B, P: the call sent again without the argument it names, or with a part it lists, is served', async () => {
    const f = await open();
    for (const route of ['B', 'P']) {
      const port = f.ports[route];
      expect((await port.call('viz.whats_here', { bogus: 1 })).detail).toContain('Send it again without it.');
      expect((await port.call('viz.whats_here', {})).ok).toBe(true);
      expect((await port.call('viz.whats_here', { since: 7 })).detail).toContain('or without `since`');
      expect((await port.call('viz.whats_here', { since: 'a string this port never issued' })).ok).toBe(true);
      expect((await port.call('viz.whats_here', null)).detail).toContain('for example {}');
      // every part the sentence lists is a part this port takes
      const listed = /The parts are: (.*)\.$/.exec((await port.call('viz.whats_here', { of: ['bogus'] })).detail)[1].split(', ');
      expect(listed).toEqual(SURFACE_PARTS.map(row => row.part));
      for (const part of listed) expect((await port.call('viz.whats_here', { of: [part] })).ok, part).toBe(true);
      expect((await port.call('viz.whats_here', {}, { toolCallId: 'call-1' })).ok).toBe(true);
    }
  });

  it('E: an action, a continuation from the overview, and a `max` from 1 to 20 are served', async () => {
    const f = await open();
    const port = f.ports.P;
    expect((await port.call('viz.paths', {})).detail).toContain('{ "action": "list" }');
    expect((await port.call('viz.paths', { action: 'list' })).ok).toBe(true);
    const { after } = (await overview(port)).pathEventsPage;
    expect((await port.call('viz.paths', { action: 'events', after: 'x' })).detail).toContain('`pathEventsPage.after`');
    for (const max of [1, 20]) expect((await page(port, after, max)).events).toHaveLength(Math.min(max, 10));
    // a continuation that is not held: "Open a new cut with viz.whats_here { "of": ["paths"] }."
    const stranger = await f.portFor(16000).call('viz.paths', { action: 'events', after });
    expect(stranger).toStrictEqual(notHeld);
    expect(stranger.detail).toContain('Open a new cut with viz.whats_here { "of": ["paths"] }.');
    const reopened = await f.portFor(16000).call('viz.whats_here', { of: ['paths'] });
    expect(reopened.pathEventsPage.after).not.toBeNull();
  });

  it('P: the sentence names the overview tool as this port serves it', async () => {
    const f = await open();
    const port = vizAsTools(f.session, { namespace: 'desk', overviewMaxBytes: 16000, pathEventPaging: true, readPosition: f.current });
    const reply = await port.call('desk.paths', { action: 'events', after: '11111111-1111-4111-8111-111111111111' });
    expect(reply.detail).toContain('Open a new cut with desk.whats_here { "of": ["paths"] }.');
    expect((await port.call('desk.whats_here', { of: ['paths'] })).ok).toBe(true);
  });
});

describe('what is not changed', () => {
  it('O: the ordinary port answers each malformed input in its own words, as before', async () => {
    const { session } = await open();
    const ordinary = vizAsTools(session);
    expect(await ordinary.call('viz.whats_here', { bogus: 1 })).toStrictEqual({
      ok: false, reason: 'PAYLOAD_INVALID',
      detail: 'viz.whats_here does not take the argument "bogus". It takes only: of, since. The call was refused and nothing was changed.',
    });
    expect(await ordinary.call('viz.whats_here', null)).toStrictEqual({
      ok: false, reason: 'PAYLOAD_INVALID',
      detail: 'viz.whats_here takes its arguments as one plain object and received null. The call was refused and nothing was changed.',
    });
    expect((await ordinary.call('viz.whats_here', { of: ['bogus'] })).detail)
      .toMatch(/^whats_here `of` names "bogus", which is not a part of this answer — the parts are /);
    expect((await ordinary.call('viz.whats_here', { since: 7 })).detail)
      .toBe('whats_here `since` must be a string: an `asOf` from an earlier whats_here answer');
    expect(await ordinary.call('viz.paths', { action: 'events', after: 'x' })).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
  });

  it('acts: an acts page keeps its answer, with or without a grant for the overview', async () => {
    const f = await open();
    for (const withdraw of [() => {}, () => f.grant(undefined)]) {
      withdraw();
      for (const route of ['B with acts', 'P']) {
        expect(await f.ports[route].call('viz.whats_here', { of: ['acts'] })).toStrictEqual({ status: 'unavailable' });
        expect(await f.ports[route].call('viz.whats_here', { of: ['acts'], bogus: 1 })).toStrictEqual({ status: 'unavailable' });
      }
    }
  });

  it('a served reply has no `detail`, and a served page keeps its five keys', async () => {
    const f = await open();
    const reply = await overview(f.ports.P);
    expect(reply).not.toHaveProperty('detail');
    expect(Object.keys(await page(f.ports.P, reply.pathEventsPage.after))).toEqual(['ok', 'cut', 'from', 'events', 'next']);
    expect(await f.ports.B.call('viz.whats_here')).not.toHaveProperty('detail');
  });
});
