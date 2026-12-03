/**
 * The budgeted door, `applySurfaceDelta(held, reply, { budgetedOverview: true })`: each refusal says its own
 * cause, and its advice, followed, leads somewhere (`./doorRefusal.ts`).
 *
 * "today" is main `becf69e`, where every refusal below was one sentence: "The held overview does not match
 * this reply. Request a fresh unrestricted overview." On a paging port, and on a budgeted port whose whole
 * answer is larger than its budget, following that advice gave the same refusal again (audit H3).
 *
 * | reply | held | today | after |
 * |-------|------|-------|-------|
 * | complete, no `since` | anything | accepted | accepted, the same bytes |
 * | complete, `since` `{ served: 'full', reason: 'not-held' }` | anything | accepted | accepted, the same bytes |
 * | complete, `since` `{ served: 'full', reason: 'delta-not-served' }` (new, `./heldPosition.test.mjs`) | anything | — | accepted, as `not-held` |
 * | a delta made from the held answer | that answer | accepted | accepted, the same bytes |
 * | `ok` is not `true` (a refusal, an acts page) | anything | the one sentence | not an answer; the held answer is as good as it was |
 * | partial, from a port with path-event paging (`pathEventsPage`) | anything | the one sentence | every reply of that port is partial; read each as it is, page the path events |
 * | partial, with "over-budget" rows (a delta over the budget, an overview larger than the budget) | anything | the one sentence | read as it is; the held answer is still good; when a whole answer comes; only the host raises the budget |
 * | partial, with "not-asked" rows, or none | anything | the one sentence | read as it is; the held answer is still good; when a whole answer comes |
 * | no `overviewCoverage` (the ordinary port) | anything | the one sentence | not this form's reply; hand it to the form without options |
 * | another `overviewCoverage` value | anything | the one sentence | read as it is |
 * | complete or delta, `basis`, `since` or `omitted` not as a port serves it | anything | the one sentence | which field; hand the door the reply as served |
 * | a delta | nothing, not a complete answer (also a partial reply that carries `since`), a complete reply with `since`, no `readPosition` | the one sentence | which of them; apply it to the answer read at that position, or ask again |
 * | a delta | another session, another revision of the same session, another position, another content | the one sentence | "The held overview does not match this reply", why (for a revision: the two revisions), and advice that works |
 * | a delta that names the held answer and does not lay over it | that answer | the one sentence | not a delta a port made from that answer |
 * | a delta whose `since.madeFrom` is a 3.x name, `a-<length>-<8 hex>` (4.0.0) | anything | the 3.x name was compared | made by an earlier version, never compared; ask the port again with no arguments |
 */
import { describe, expect, it } from 'vitest';
import { applySurfaceDelta, buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import { fixture, readAll } from '../pathEventPaging/public.coverage.helpers.mjs';
import { QUOTED_CHARACTERS } from '../quoted.js';
import { doorSentence } from './doorRefusal.js';

const opts = { budgetedOverview: true };
const text = JSON.stringify;
const OLD = 'The held overview does not match this reply. Request a fresh unrestricted overview.';
const refusedWith = cause => ({ ok: false, detail: doorSentence(cause) });

const KEPT = 'Nothing was applied, and the answer you hold, if any, is as good as it was.';
const WHOLE = 'A port opened with `overviewMaxBytes` and without `pathEventPaging` answers a call with no arguments with a complete answer when the whole answer fits its budget, ' +
  'and a call with `since` set to the `basis.readPosition` of a complete answer you hold with a delta from it while it still holds that position, ' +
  'when that delta fits and rebuilds the answer exactly; this form rebuilds a whole answer from either. A port with `pathEventPaging` serves partial replies only.';
const READ_AS_IT_IS = 'A partial reply is read as it is: neither form of this door makes a whole answer from it.';
const ASK = 'ask the port that made the reply again with no arguments and, when that reply is complete, keep the `answer` this door hands back for it';
const AS_SERVED = 'Nothing was applied. Hand this door the reply as the port served it.';
const SHAPED = field => `The reply is marked "complete" or "delta", and its \`${field}\` is not what such a reply of a port opened with \`overviewMaxBytes\` carries`;
const DELTA = 'The reply is a delta: it holds only what moved since position "r-1".';
const APPLY = `Nothing was applied. Apply it to the complete answer read at that position, or ${ASK}.`;
const DOES_NOT_MATCH = 'The held overview does not match this reply: the reply holds what moved since position "r-1", and';

const SENTENCES = [
  [{ why: 'not-answer' }, `The reply is not an answer: its \`ok\` is not \`true\` (a port's refusal carries \`ok: false\`, and says why in \`detail\` when it can). ${KEPT}`],
  [{ why: 'paging' }, 'The reply carries `pathEventsPage`, so it comes from a port with path-event paging, and every overview such a port serves is partial: ' +
    `no reply of that port rebuilds a whole answer, through this form or the form without options. ${KEPT} Read each reply as it is. ` +
    'Its path events that are not inline are read in pages: call the paths tool with `action` "events" and `after` set to `pathEventsPage.after`, ' +
    'then to each page\'s `next`, until it is null (when `pathEventsPage.after` is null, every event is inline).'],
  [{ why: 'partial', overBudget: ['views'], notAsked: 0 }, 'The reply is partial (`overviewCoverage` "partial"): it leaves out 1 part that did not fit ' +
    `the port's reply budget ("over-budget"): "views". ${READ_AS_IT_IS} ${KEPT} ${WHOLE} Only the host can raise the budget.`],
  [{ why: 'partial', overBudget: ['views', 'links'], notAsked: 3 }, 'The reply is partial (`overviewCoverage` "partial"): it leaves out 2 parts that did not fit ' +
    `the port's reply budget ("over-budget"): "views", "links", and 3 parts not asked for with \`of\` ("not-asked"). ${READ_AS_IT_IS} ${KEPT} ${WHOLE} Only the host can raise the budget.`],
  [{ why: 'partial', overBudget: [], notAsked: 1 }, 'The reply is partial (`overviewCoverage` "partial"): it leaves out 1 part not asked for with `of` ("not-asked"). ' +
    `${READ_AS_IT_IS} ${KEPT} ${WHOLE}`],
  [{ why: 'partial', overBudget: [], notAsked: 0 }, 'The reply is partial (`overviewCoverage` "partial"): it names no part "over-budget" or "not-asked", ' +
    `and a reply to a call with \`of\` is partial whatever it carries. ${READ_AS_IT_IS} ${KEPT} ${WHOLE}`],
  [{ why: 'coverage', present: false }, 'The reply carries no `overviewCoverage`, so it is not a reply of a port opened with `overviewMaxBytes`, the only replies this form reads. ' +
    'Nothing was applied. Hand such a reply to the form without options, `applySurfaceDelta(held, reply)`.'],
  [{ why: 'coverage', present: true, value: 'x' }, 'The reply\'s `overviewCoverage` is "x": this form rebuilds a whole answer only from "complete" and "delta", ' +
    `and any other reply is read as it is. ${KEPT}`],
  [{ why: 'shape', field: 'basis' }, `${SHAPED('basis')} (a \`readPosition\` this library issues, "r-" and a UUID, and a \`session\` and a \`revision\`, each a string). ${AS_SERVED}`],
  [{ why: 'shape', field: 'since' }, `${SHAPED('since')} (on a complete reply, no \`since\`, or one whose \`served\` is "full" and whose \`reason\` is "not-held" or "delta-not-served"; ` +
    `on a delta, \`served\` "delta" and on \`madeFrom\` the name of the answer it was made from). ${AS_SERVED}`],
  [{ why: 'shape', field: 'omitted' }, `${SHAPED('omitted')} (a complete reply has no \`omitted\`, and a delta lists there only parts "unchanged-since"). ${AS_SERVED}`],
  [{ why: 'held', requested: 'r-1', held: 'nothing' }, `${DELTA} You hold nothing to lay it over. ${APPLY}`],
  [{ why: 'held', requested: 'r-1', held: 'not-complete' }, `${DELTA} The value you hold is not a complete answer (one with \`ok: true\`, \`overviewCoverage\` "complete" ` +
    `and no \`omitted\`), so the delta cannot be laid over it. ${APPLY}`],
  [{ why: 'held', requested: 'r-1', held: 'reply' }, `${DELTA} The value you hold carries \`since\`, so it is a reply as the port served it, ` +
    `and a delta is laid only over the \`answer\` this door hands back for such a reply. ${APPLY}`],
  [{ why: 'held', requested: 'r-1', held: 'no-position' }, `${DELTA} The answer you hold names no \`basis.readPosition\` this library issues, ` +
    `so it cannot be shown to be the answer the delta was asked from. ${APPLY}`],
  [{ why: 'mismatch', requested: 'r-1', by: 'session', made: ['s1', 'v1'], holds: ['s2', 'v2'] }, `${DOES_NOT_MATCH} was made by session "s1", revision "v1"; ` +
    `the answer you hold names session "s2", revision "v2". A delta applies only to an answer of the session that made it. Nothing was applied: ${ASK}.`],
  [{ why: 'mismatch', requested: 'r-1', by: 'session', made: ['s1', 'v1'], holds: ['s1', 'v2'] }, `${DOES_NOT_MATCH} was made at revision "v1" of session "s1"; ` +
    `the answer you hold names revision "v2" of that session. A delta applies only to an answer of the revision that made it. Nothing was applied: ${ASK}.`],
  [{ why: 'mismatch', requested: 'r-1', by: 'position', heldAt: 'r-2' }, `${DOES_NOT_MATCH} the answer you hold was read at position "r-2". Nothing was applied. ` +
    'Apply the reply to the answer read at "r-1", or ask again with `since` set to "r-2" and no `of`.'],
  [{ why: 'mismatch', requested: 'r-1', by: 'content', base: 'a-1-0' }, `${DOES_NOT_MATCH} names the answer it was made from, "a-1-0". The answer you hold names that position too, ` +
    `but its content gives another name, so it is not that answer. Nothing was applied: apply the reply to the answer it was made from, or ${ASK}.`],
  [{ why: 'mismatch', requested: 'r-1', by: 'content', base: `a-sha256:${'0'.repeat(64)}` }, `${DOES_NOT_MATCH} names the answer it was made from, ` +
    `"a-sha256:${'0'.repeat(64)}". The answer you hold names that position too, but its content gives another name, so it is not that answer. ` +
    `Nothing was applied: apply the reply to the answer it was made from, or ${ASK}.`],
  [{ why: 'earlier-name', name: 'a-48-ababcc1e' }, 'The reply is a delta whose `since.madeFrom`, "a-48-ababcc1e", is an answer name made by an earlier version ' +
    'of this library (3.x), which this version never compares with an answer, so it cannot tell which answer the reply was made from. ' +
    `Nothing was applied: ${ASK}.`],
  [{ why: 'overlay' }, 'The reply is a delta that names the answer you hold as the one it was made from, and it still cannot be laid over it: it orders an entry ' +
    `that neither it nor that answer carries, so it is not a delta a port of this library made from that answer. ${KEPT} Ask the port again.`],
];

describe('the words, one by one', () => {
  it.each(SENTENCES)('%j', (cause, sentence) => expect(doorSentence(cause)).toBe(sentence));

  it('no two causes share a sentence, and none is the one sentence of before', () => {
    const all = SENTENCES.map(([cause]) => doorSentence(cause));
    expect(new Set(all).size).toBe(all.length);
    expect(all).not.toContain(OLD);
  });

  it('text that came in on a value is cut and escaped as the form without options prints it', () => {
    const long = 'x'.repeat(200_000);
    const cut = `"${'x'.repeat(QUOTED_CHARACTERS)}" (the first ${QUOTED_CHARACTERS} of 200000 characters)`;
    for (const cause of [
      { why: 'partial', overBudget: [long, long, long, long, long, long, long], notAsked: 0 },
      { why: 'coverage', present: true, value: long }, { why: 'held', requested: long, held: 'nothing' },
      { why: 'mismatch', requested: long, by: 'session', made: [long, long], holds: [long, long] },
      { why: 'mismatch', requested: long, by: 'position', heldAt: long }, { why: 'mismatch', requested: long, by: 'content', base: long },
    ]) {
      const sentence = doorSentence(cause);
      expect(sentence).toContain(cut);
      expect(sentence.length).toBeLessThan(2_500);
    }
    expect(doorSentence({ why: 'partial', overBudget: ['a‮b', 7], notAsked: 0 })).toContain('"a\\u202eb", a value that is not a string');
  });
});

/** A dashboard with a budgeted port whose whole answer fits, and a way to move it. */
async function dashboard(cap = 200_000, built = buildDashboard(makeDashboardDef())) {
  const session = built.createSession({ as: 'agent' });
  const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });
  const port = vizAsTools(session, { overviewMaxBytes: cap, readPosition: () => grant });
  const read = args => port.call('viz.whats_here', args ?? {});
  const move = async value => expect((await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value })).ok).toBe(true);
  return { session, grant, port, read, move };
}

describe('the audit’s reproduction (H3): a port whose every reply is partial', () => {
  it('a paging port at 500,000 bytes: `{}` holds every part and is partial; the advice is to read it as it is and page the path events', async () => {
    const { port, session } = await fixture(3, 500_000);
    const reply = await port.call('viz.whats_here', {});
    expect(reply).toMatchObject({ ok: true, overviewCoverage: 'partial', pathEventsPage: { after: null } });
    expect(Object.hasOwn(reply, 'omitted')).toBe(false);
    for (const held of [undefined, reply]) expect(applySurfaceDelta(held, reply, opts)).toEqual(refusedWith({ why: 'paging' }));
    // the old advice, followed, gave the same refusal again: an unrestricted overview from this port is partial too
    expect((await port.call('viz.whats_here', {})).overviewCoverage).toBe('partial');
    // the advice followed: read as it is, every event is inline here and equals the ordinary port's
    expect(reply.paths.events).toStrictEqual((await vizAsTools(session).call('viz.whats_here', { of: ['paths'] })).paths.events);
  });

  it('a paging port with more path events than it carries inline: the pages, then the inline tail, are every event', async () => {
    const { port, session } = await fixture(1, 16_000);
    let name = 'main';
    for (let i = 0; i < 30; i++) {
      const next = name === 'main' ? 'm2' : 'main';
      expect((await port.call('viz.paths', { action: 'rename', name, newName: next })).ok).toBe(true);
      name = next;
    }
    const reply = await port.call('viz.whats_here', {});
    expect(reply.pathEventsPage.after).not.toBeNull();
    expect(applySurfaceDelta(undefined, reply, opts)).toEqual(refusedWith({ why: 'paging' }));
    const { events } = await readAll(port, reply);
    expect(events).toStrictEqual((await vizAsTools(session).call('viz.whats_here', { of: ['paths'] })).paths.events);
  });

  it('a budgeted port whose whole answer is larger than its budget: read as it is; the host raising the budget gives a whole answer', async () => {
    const { session, grant } = await dashboard();
    const tight = vizAsTools(session, { overviewMaxBytes: 8000, readPosition: () => grant });
    const reply = await tight.call('viz.whats_here', {});
    expect(reply.overviewCoverage).toBe('partial');
    const overBudget = reply.omitted.filter(row => row.reason === 'over-budget').map(row => row.part);
    expect(overBudget.length).toBeGreaterThan(0);
    expect(applySurfaceDelta(undefined, reply, opts)).toEqual(refusedWith({ why: 'partial', overBudget, notAsked: 0 }));
    expect((await tight.call('viz.whats_here', {})).overviewCoverage).toBe('partial');
    const raised = await vizAsTools(session, { overviewMaxBytes: 200_000, readPosition: () => grant }).call('viz.whats_here', {});
    expect(applySurfaceDelta(undefined, reply, opts).ok).toBe(false);
    expect(applySurfaceDelta(undefined, raised, opts)).toEqual({ ok: true, answer: raised });
  });
});

describe('each refusal, its advice followed', () => {
  it('not an answer: the held answer is as good as it was, and still takes the delta asked from it', async () => {
    const { read, move } = await dashboard();
    const held = await read();
    const refusal = await read({ of: ['no such part'] });
    expect(refusal.ok).toBe(false);
    expect(applySurfaceDelta(held, refusal, opts)).toEqual(refusedWith({ why: 'not-answer' }));
    await move('Formal');
    expect(applySurfaceDelta(held, await read({ since: held.basis.readPosition }), opts)).toEqual({ ok: true, answer: await read() });
  });

  it('partial, asked with `of`: asked with no arguments, the reply is complete and the door keeps it', async () => {
    const { read } = await dashboard();
    const held = await read();
    const some = await read({ of: ['views', 'filters'] });
    const notAsked = some.omitted.filter(row => row.reason === 'not-asked').length;
    expect(applySurfaceDelta(held, some, opts)).toEqual(refusedWith({ why: 'partial', overBudget: [], notAsked }));
    const all = await read();
    expect(applySurfaceDelta(held, all, opts)).toEqual({ ok: true, answer: all });
  });

  it('partial that carries every part asked for: the same sentence path, and `{}` is complete', async () => {
    const { read } = await dashboard();
    const parts = (await read()).parts.map(row => row.part);
    const every = await read({ of: parts });
    expect([every.overviewCoverage, Object.hasOwn(every, 'omitted')]).toEqual(['partial', false]);
    expect(applySurfaceDelta(undefined, every, opts)).toEqual(refusedWith({ why: 'partial', overBudget: [], notAsked: 0 }));
  });

  it('a partial whose `omitted` is not a list of rows names no part, and is still read as it is', async () => {
    const { read } = await dashboard();
    const some = await read({ of: ['views'] });
    for (const omitted of ['views', [7, null, { part: 'views' }]]) {
      expect(applySurfaceDelta(undefined, { ...some, omitted }, opts)).toEqual(refusedWith({ why: 'partial', overBudget: [], notAsked: 0 }));
    }
  });

  it('no `overviewCoverage`: the form without options reads the ordinary port’s reply', async () => {
    const { session, grant } = await dashboard();
    // a port with no budget, and one with a read grant, whose `basis` carries a `readPosition`
    for (const port of [vizAsTools(session), vizAsTools(session, { readPosition: () => grant })]) {
      const reply = await port.call('viz.whats_here');
      expect(applySurfaceDelta(undefined, reply, opts)).toEqual(refusedWith({ why: 'coverage', present: false }));
      expect(applySurfaceDelta(reply, reply)).toMatchObject({ ok: true });
    }
  });

  it('another `overviewCoverage`: read as it is, and the held answer still takes its delta', async () => {
    const { read, move } = await dashboard();
    const held = await read();
    const other = { ok: true, overviewCoverage: 'neighbourhood', activeSelections: [] };
    expect(applySurfaceDelta(held, other, opts)).toEqual(refusedWith({ why: 'coverage', present: true, value: 'neighbourhood' }));
    await move('Party');
    expect(applySurfaceDelta(held, await read({ since: held.basis.readPosition }), opts).ok).toBe(true);
  });

  it('a field not as a port serves it: the reply as served is taken', async () => {
    const { read, move } = await dashboard();
    const held = await read();
    await move('Work');
    const delta = await read({ since: held.basis.readPosition });
    const { readPosition: _position, ...basis } = delta.basis;
    const complete = await read();
    const cases = [
      [{ ...delta, basis }, 'basis'], [{ ...complete, basis: { ...complete.basis, session: 7 } }, 'basis'],
      [{ ...complete, since: { requested: 'r-1', served: 'partial' } }, 'since'], [{ ...delta, since: { ...delta.since, served: 'full' } }, 'since'],
      [{ ...complete, omitted: [] }, 'omitted'], [{ ...delta, omitted: [{ part: 'views', reason: 'over-budget', bytes: 1 }] }, 'omitted'],
    ];
    for (const [reply, field] of cases) expect(applySurfaceDelta(held, reply, opts)).toEqual(refusedWith({ why: 'shape', field }));
    expect(applySurfaceDelta(held, delta, opts)).toEqual({ ok: true, answer: complete });
    expect(applySurfaceDelta(held, complete, opts)).toEqual({ ok: true, answer: complete });
  });

  it('a delta and no complete answer under it: applied to the answer read at its position, it rebuilds', async () => {
    const { read, move } = await dashboard();
    const held = await read();
    const subset = await read({ of: ['views'] });
    await move('Summer');
    const delta = await read({ since: held.basis.readPosition });
    const requested = held.basis.readPosition;
    const { readPosition: _position, ...positionless } = held.basis;
    const cases = [
      [undefined, 'nothing'], [subset, 'not-complete'], [{ ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE' }, 'not-complete'],
      [{ ...held, since: { requested: 'r-x', served: 'full', reason: 'not-held', detail: 'x' } }, 'reply'],
      [{ ...held, basis: positionless }, 'no-position'],
    ];
    for (const [value, what] of cases) expect(applySurfaceDelta(value, delta, opts)).toEqual(refusedWith({ why: 'held', requested, held: what }));
    expect(applySurfaceDelta(held, delta, opts)).toEqual({ ok: true, answer: await read() });
  });

  it('a held partial reply that carries `since`: it is not a complete answer, and the advice, followed, rebuilds', async () => {
    const { read, move } = await dashboard();
    const held = await read();
    const requested = held.basis.readPosition;
    const partial = await read({ of: ['views'], since: requested });
    expect(partial).toMatchObject({ overviewCoverage: 'partial', since: { requested, served: 'partial', reason: 'subset-requested' } });
    await move('Summer');
    const delta = await read({ since: requested });
    // the cause is that the value is not complete; that it carries `since` too says nothing a reader can act on, since no `answer` comes back for it
    expect(applySurfaceDelta(partial, delta, opts)).toEqual(refusedWith({ why: 'held', requested, held: 'not-complete' }));
    expect(applySurfaceDelta(undefined, partial, opts).ok).toBe(false);
    // "Apply it to the complete answer read at that position"
    expect(applySurfaceDelta(held, delta, opts)).toEqual({ ok: true, answer: await read() });
    // "or ask the port that made the reply again with no arguments and, when that reply is complete, keep the `answer` this door hands back for it"
    const again = await read();
    expect(again.overviewCoverage).toBe('complete');
    expect(applySurfaceDelta(undefined, again, opts)).toEqual({ ok: true, answer: again });
  });

  it('a held reply that carries `since`: the `answer` the door hands back for it takes the delta', async () => {
    const { read, move } = await dashboard();
    const reply = await read({ since: 'r-00000000-0000-4000-8000-000000000000' });
    expect(reply.since).toMatchObject({ served: 'full', reason: 'not-held' });
    await move('Casual');
    const delta = await read({ since: reply.basis.readPosition });
    expect(applySurfaceDelta(reply, delta, opts)).toEqual(refusedWith({ why: 'held', requested: reply.basis.readPosition, held: 'reply' }));
    const kept = applySurfaceDelta(undefined, reply, opts).answer;
    expect(applySurfaceDelta(kept, delta, opts)).toEqual({ ok: true, answer: await read() });
  });

  it('another session: its port, asked with no arguments, gives a complete answer the door keeps', async () => {
    const built = buildDashboard(makeDashboardDef());
    const one = await dashboard(200_000, built);
    const two = await dashboard(200_000, built);
    const theirs = await two.read();
    const held = await one.read();
    await one.move('Formal');
    const delta = await one.read({ since: held.basis.readPosition });
    expect(applySurfaceDelta(theirs, delta, opts)).toEqual(refusedWith({ why: 'mismatch', requested: held.basis.readPosition, by: 'session',
      made: [delta.basis.session, delta.basis.revision], holds: [theirs.basis.session, theirs.basis.revision] }));
    const again = await one.read();
    expect(applySurfaceDelta(theirs, again, opts)).toEqual({ ok: true, answer: again });
  });

  it('the same session at another revision: the sentence names the two revisions, and a complete answer asked for again is kept', async () => {
    const { read, move } = await dashboard();
    const held = await read();
    await move('Formal');
    const delta = await read({ since: held.basis.readPosition });
    // another revision of this release's form (73 characters), which the sentence prints whole
    const other = held.basis.revision.replace(/.$/, last => (last === '0' ? '1' : '0'));
    const elsewhere = { ...held, basis: { ...held.basis, revision: other } };
    const refusal = applySurfaceDelta(elsewhere, delta, opts);
    expect(refusal).toEqual(refusedWith({ why: 'mismatch', requested: held.basis.readPosition, by: 'session',
      made: [delta.basis.session, delta.basis.revision], holds: [held.basis.session, elsewhere.basis.revision] }));
    expect(refusal.detail).toContain(`was made at revision "${delta.basis.revision}" of session`);
    expect(refusal.detail).toContain(`the answer you hold names revision "${other}" of that session`);
    expect(refusal.detail).not.toContain('of the session that made it');
    const again = await read();
    expect(applySurfaceDelta(elsewhere, again, opts)).toEqual({ ok: true, answer: again });
  });

  it('another position: asked again with `since` set to the held answer’s position, the delta rebuilds it', async () => {
    const { read, move } = await dashboard();
    const earlier = await read();
    await move('Formal');
    const later = await read();
    await move('Party');
    const delta = await read({ since: later.basis.readPosition });
    expect(applySurfaceDelta(earlier, delta, opts)).toEqual(refusedWith({ why: 'mismatch', requested: later.basis.readPosition, by: 'position',
      heldAt: earlier.basis.readPosition }));
    const fromEarlier = await read({ since: earlier.basis.readPosition });
    expect(fromEarlier.overviewCoverage).toBe('delta');
    expect(applySurfaceDelta(earlier, fromEarlier, opts)).toEqual({ ok: true, answer: await read() });
  });

  it('another content at the same position: asked with no arguments, the complete reply is kept', async () => {
    const { read, move } = await dashboard();
    const held = await read();
    await move('Work');
    const delta = await read({ since: held.basis.readPosition });
    const { rules: _rules, ...edited } = held;
    expect(applySurfaceDelta(edited, delta, opts)).toEqual(refusedWith({ why: 'mismatch', requested: held.basis.readPosition, by: 'content',
      base: delta.since.madeFrom }));
    const again = await read();
    expect(applySurfaceDelta(edited, again, opts)).toEqual({ ok: true, answer: again });
  });
});

describe('what the door took on main it takes, byte for byte', () => {
  it('a complete reply, with no `since` or with `since` "not-held", and a delta made from the held answer', async () => {
    const { read, move } = await dashboard();
    const held = await read();
    const notHeld = await read({ since: 'r-00000000-0000-4000-8000-000000000000' });
    await move('Formal');
    const delta = await read({ since: held.basis.readPosition });
    const { since: _since, ...answer } = notHeld;
    expect(text(applySurfaceDelta(undefined, held, opts))).toBe(text({ ok: true, answer: held }));
    expect(text(applySurfaceDelta(held, notHeld, opts))).toBe(text({ ok: true, answer }));
    expect(text(applySurfaceDelta(held, delta, opts))).toBe(text({ ok: true, answer: await read() }));
  });

  it('and the complete reply served in place of a delta (`since.reason` "delta-not-served") the same way', async () => {
    const { read } = await dashboard();
    const held = await read();
    const reply = { ...held, since: { requested: 'r-1', served: 'full', reason: 'delta-not-served', detail: 'x' } };
    expect(text(applySurfaceDelta(undefined, reply, opts))).toBe(text({ ok: true, answer: held }));
  });
});
