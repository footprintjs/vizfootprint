/**
 * THE ORDINARY DOOR ADMITS A REPLY ONLY WHEN EVERY PART OF THE RESULT IS KNOWN
 * AT THE REPLY'S POSITION — `applySurfaceDelta(held, reply)` without options.
 *
 * "Before" is main at 04d827b, where the ordinary door laid any reply over any
 * held value, and refused only when a narrowed list named an entry that
 * neither side carried.
 *
 * | #  | held value                                         | reply                                              | before                                    | now                                              |
 * |----|----------------------------------------------------|----------------------------------------------------|-------------------------------------------|--------------------------------------------------|
 * | 1  | the answer read at position P                      | a delta asked `{ since: P }`                       | ok, equals the full answer                | the same                                         |
 * | 2  | anything                                           | a whole answer (no `since` delta, nothing omitted) | ok, the reply laid over the held value    | ok, the reply itself; the held value is not read |
 * | a  | an OLDER answer, read at A                         | a delta asked `{ since: B }`                       | ok, new `basis` over old parts            | refused, naming both positions                   |
 * | b  | the answer read at B                               | the reply to `{ since: B, of: ['asOf'] }`          | ok, parts not asked for keep old values   | refused, naming the parts not asked for          |
 * | c  | the answer read at A                               | the reply to `{ of: ['asOf'] }`                    | ok, the same mix                          | refused, in the same sentence                    |
 * | d  | an answer                                          | a refusal, `{ ok: false, … }`                      | `{ ok: true, answer: { ok: false, … } }`  | refused: the reply is not an answer              |
 * | e  | a refusal                                          | a delta                                            | ok, or a sentence about a missing view id | refused: the held value is not an answer         |
 * | f  | a partial answer (read with `of`) at P             | a delta asked `{ since: P }`                       | ok, without the parts it never held       | refused: the held answer is not whole            |
 * | g  | a delta that was never applied                     | a delta                                            | ok                                        | refused: the held value is itself a delta        |
 * | h  | an answer of ANOTHER session at the same cursor    | a delta                                            | ok, one session's parts under the other's | refused, naming both sessions                    |
 * | i  | an answer whose `basis` names no position          | a delta                                            | ok                                        | refused                                          |
 * | j  | the right answer with one part taken out           | a delta that calls that part unchanged             | ok, the part missing                      | refused, naming the part                         |
 * | k  | the answer at P, holding a part that is gone now   | a delta asked `{ since: P }`                       | ok, the stale part kept                   | ok, the part dropped: equals the full answer     |
 * | l  | anything                                           | a reply that carries `overviewCoverage`            | ok                                        | refused, naming the form that reads the field    |
 * | m  | an answer that carries `overviewCoverage`          | an ordinary delta                                  | ok                                        | refused                                          |
 * | n  | an answer                                          | a reply whose `omitted`, `since` or `basis` is not  | ok                                        | refused, naming the field                        |
 * |    |                                                    | what an ordinary port serves                       |                                           |                                                  |
 * | o  | the answer read at `readPosition` R (a read grant) | a delta asked `{ since: R }` / `{ since: R' }`     | ok / ok                                   | ok / refused                                     |
 * | p  | answer i of a generated walk                       | the delta asked since answer j                     | ok for pairs with i ≠ j too               | ok exactly when i = j, and then the full answer  |
 * |    | (`admitDelta.walks.test.ts`)                       |                                                    |                                           |                                                  |
 * | q  | with no read grant, two answers that carry ONE     | a delta computed from the other one                | ok, wrong part                            | STILL ok, wrong part: a known limit, pinned in   |
 * |    | position: one cursor read through two ports, or    |                                                    |                                           | the last describe block and told in the README   |
 * |    | two dashboards built from one definition           |                                                    |                                           |                                                  |
 * | r  | the budgeted form, `{ budgetedOverview: true }`    | every reply                                        | its own rule and its one sentence         | unchanged                                        |
 */
import { describe, it, expect, vi } from 'vitest';
import { buildDashboard, vizAsTools, applySurfaceDelta, openWalkSelectionReader } from './index.js';
import type { VizToolsPort } from './index.js';
import type { InteractionSession } from '../session/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { edges, selectWalk, walkSession } from './walkSelection/fixture.coverage.helpers.js';
import { act, basisOf, detailOf, here, refusedWith, text, untypedDef, BAND, PICK, REBIND, type Answer } from './admitDelta.coverage.helpers.js';

/** The audit's walk: A, a filter, B, a re-encode — all through the real session and port. */
async function auditWalk(): Promise<{ port: VizToolsPort; session: InteractionSession; a: Answer; b: Answer }> {
  const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
  const port = vizAsTools(session);
  const a = await here(port);
  await act(port, 'viz.dispatch', BAND);
  await act(port, 'viz.dispatch', PICK);
  const b = await here(port);
  await act(port, 'viz.dispatch', REBIND);
  return { port, session, a, b };
}

describe('the ordinary door: what it still accepts', () => {
  it('1 · a delta applied to the answer it was asked from is the full answer, byte for byte', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    expect(delta['since']).toEqual({ requested: b['asOf'], served: 'delta' });
    const rebuilt = applySurfaceDelta(b, delta);
    expect(detailOf(rebuilt)).toMatch(/^ACCEPTED/);
    expect(text(rebuilt.ok && rebuilt.answer)).toBe(text(await here(port)));
  });

  it('2 · a whole reply becomes the answer and the held value is not read', async () => {
    const { port, a } = await auditWalk();
    const whole = await here(port);
    for (const held of [a, { ok: false }, { ok: true, omitted: [{ part: 'views', reason: 'not-asked' }] }, undefined as unknown as Answer]) {
      expect(applySurfaceDelta(held, whole)).toEqual({ ok: true, answer: whole });
    }
    // a position the port no longer holds is answered whole, and says so on `since`: still a whole answer
    const fallback = await here(port, { since: 'o-00000000' });
    expect(fallback['since']).toMatchObject({ served: 'full', reason: 'not-held' });
    const rebuilt = applySurfaceDelta(a, fallback);
    expect(text(rebuilt.ok && rebuilt.answer)).toBe(text(whole));
    // every part named in `of` is still every part: nothing is omitted, so it is whole too
    const named = await here(port, { of: Object.keys(whole).filter((key) => key !== 'ok' && key !== 'basis') });
    expect(named['omitted']).toBeUndefined();
    expect(text(applySurfaceDelta(a, named))).toBe(text({ ok: true, answer: whole }));
  });
});

describe('the ordinary door: the four inputs of the audit, through the real session and port', () => {
  it('the README example, word for word', async () => {
    const port = vizAsTools(buildDashboard(makeDashboardDef()).createSession({ as: 'agent' }));
    const a = await here(port);
    await act(port, 'viz.dispatch', BAND);
    const b = await here(port);
    await act(port, 'viz.dispatch', REBIND);
    const delta = await here(port, { since: b['asOf'] });
    expect(text(applySurfaceDelta(b, delta))).toBe(text({ ok: true, answer: await here(port) }));
    expect(applySurfaceDelta(a, delta)).toEqual({
      ok: false,
      detail: 'The reply holds what moved since position "o-0851b8c9", and the answer you hold was read at position "o-20fd0e45". ' +
        'Nothing was applied. Apply the reply to the answer read at "o-0851b8c9", or ask again with `since` set to "o-20fd0e45" and no `of`.',
    });
  });

  it('a · a delta asked since B is refused over the older answer A, and each piece of its advice works', async () => {
    const { port, a, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const truth = await here(port);
    // what the mix would have been: the current position over A's parts
    expect(a['filters']).toEqual({});
    expect(truth['filters']).not.toEqual({});
    expect(delta['omitted']).toContainEqual({ part: 'filters', reason: 'unchanged-since' });

    const refused = applySurfaceDelta(a, delta);
    refusedWith(refused, `since position "${String(b['asOf'])}"`, `was read at position "${String(a['asOf'])}"`, 'Nothing was applied.');
    // advice 1: apply the reply to the answer read at the requested position
    expect(text(applySurfaceDelta(b, delta))).toBe(text({ ok: true, answer: truth }));
    // advice 2: ask again with `since` set to the held position and no `of`
    const again = applySurfaceDelta(a, await here(port, { since: a['asOf'] }));
    expect(text(again)).toBe(text({ ok: true, answer: truth }));
  });

  it('b · a reply to `since` + `of` is refused over its own base, naming the parts not asked for', async () => {
    const { port, b } = await auditWalk();
    await act(port, 'viz.dispatch', { ...PICK, value: 'Casual' });
    const narrowed = await here(port, { since: b['asOf'], of: ['asOf'] });
    expect(narrowed['since']).toEqual({ requested: b['asOf'], served: 'delta' });
    const refused = applySurfaceDelta(b, narrowed);
    refusedWith(refused, 'activeSelections (not-asked)', 'whose value at its position is not known', 'Nothing was applied.');
    // the advice: ask again without `of`
    const truth = await here(port);
    expect(text(applySurfaceDelta(b, await here(port, { since: b['asOf'] })))).toBe(text({ ok: true, answer: truth }));
    // and a reader that wants only some parts asks with `of` and without `since`, and reads them off that reply
    expect((await here(port, { of: ['activeSelections'] }))['activeSelections']).toEqual(truth['activeSelections']);
  });

  it('c · a reply to `of` alone is refused in the same sentence, and asking without `of` is a whole answer', async () => {
    const { port, a } = await auditWalk();
    const narrowed = await here(port, { of: ['asOf'] });
    expect(narrowed['since']).toBeUndefined();
    const refused = applySurfaceDelta(a, narrowed);
    refusedWith(refused, 'filters (not-asked)', 'whose value at its position is not known', 'Ask again without `of`');
    const whole = await here(port);
    expect(applySurfaceDelta(a, whole)).toEqual({ ok: true, answer: whole });
  });

  it('d · a refusal is refused: it is not an answer, and nothing is applied', async () => {
    const { port, a } = await auditWalk();
    const refusal = await here(port, { since: 5 });
    expect(refusal).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    refusedWith(applySurfaceDelta(a, refusal), 'The reply is not an answer', '`ok` is not `true`', 'Nothing was applied.');
    // a reply that is no object at all is the same cause, never a throw
    for (const nothing of [undefined, null, 'text', []]) {
      refusedWith(applySurfaceDelta(a, nothing as unknown as Answer), 'The reply is not an answer');
    }
  });
});

describe('the ordinary door: the held value must be a whole answer of the same session, read at the requested position', () => {
  it('e · a held refusal is refused, and asking with no arguments is the way out', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    for (const held of [{ ok: false, reason: 'PAYLOAD_INVALID' }, undefined, null, 'text']) {
      refusedWith(applySurfaceDelta(held as unknown as Answer, delta), 'the value you hold is not an answer', 'Ask again with no arguments');
    }
    const whole = await here(port);
    expect(applySurfaceDelta({ ok: false }, whole)).toEqual({ ok: true, answer: whole });
  });

  it('f · a held partial answer is refused, naming the parts it left out', async () => {
    const { port } = await auditWalk();
    const partial = await here(port, { of: ['asOf', 'filters'] });
    await act(port, 'viz.dispatch', { ...PICK, value: 'Casual' });
    const delta = await here(port, { since: partial['asOf'] });
    expect(delta['since']).toMatchObject({ served: 'delta' });
    const refused = applySurfaceDelta(partial, delta);
    refusedWith(refused, 'The answer you hold is not whole', 'activeSelections (not-asked)', 'Ask again with no arguments');
    expect(detailOf(refused)).not.toContain('filters (not-asked)');
    // a held `omitted` that is not a list is not whole either
    refusedWith(applySurfaceDelta({ ...partial, omitted: 'views' }, delta), 'The answer you hold is not whole', 'its `omitted` is not a list');
    // …and a row that names no part is still a part left out
    refusedWith(applySurfaceDelta({ ...partial, omitted: ['views'] }, delta), 'it leaves out 1 part: a row with no name');
    // the way out the sentence gives
    const whole = await here(port);
    expect(applySurfaceDelta(partial, whole)).toEqual({ ok: true, answer: whole });
  });

  it('g · a held delta that was never applied is refused, and applying it first works', async () => {
    const { port, a, b } = await auditWalk();
    const first = await here(port, { since: a['asOf'] });
    await act(port, 'viz.dispatch', { ...PICK, value: 'Casual' });
    const current = await here(port, { since: first['asOf'] });
    expect(current['since']).toMatchObject({ served: 'delta' });
    refusedWith(applySurfaceDelta(first, current), 'The value you hold is itself a delta', 'Apply it to the answer it was asked from first');
    const applied = applySurfaceDelta(a, first);
    if (!applied.ok) throw new Error(applied.detail);
    expect(text(applySurfaceDelta(applied.answer, current))).toBe(text({ ok: true, answer: await here(port) }));
    expect(b['asOf']).not.toBe(first['asOf']);
  });

  it('h · an answer of another session standing at the same cursor is refused, naming both sessions', async () => {
    const dashboard = buildDashboard(makeDashboardDef());
    const one = vizAsTools(dashboard.createSession({ as: 'agent' }));
    const two = vizAsTools(dashboard.createSession({ as: 'agent' }));
    expect(((await one.call('viz.compare', { a: 'nope', b: 'main' })) as { ok: boolean }).ok).toBe(false); // a gap row in session one only
    const heldOfOne = await here(one);
    const heldOfTwo = await here(two);
    expect(heldOfOne['asOf']).toBe(heldOfTwo['asOf']);
    expect([heldOfOne['gaps'], heldOfTwo['gaps']]).toEqual([1, 0]);
    await act(two, 'viz.dispatch', BAND);
    const delta = await here(two, { since: heldOfTwo['asOf'] });
    expect(delta['omitted']).toContainEqual({ part: 'gaps', reason: 'unchanged-since' });
    refusedWith(applySurfaceDelta(heldOfOne, delta),
      `session "${basisOf(heldOfTwo)['session']}"`, `session "${basisOf(heldOfOne)['session']}"`, 'Ask the port that made the reply');
    expect(text(applySurfaceDelta(heldOfTwo, delta))).toBe(text({ ok: true, answer: await here(two) }));
    // a held answer with no `basis` names no session at all
    const { basis: _basis, ...bare } = heldOfTwo;
    refusedWith(applySurfaceDelta(bare, delta), 'names session none, revision none');

    // the same session NAME on another definition: every dashboard's first session is named alike, and both stand at the root
    const elsewhere = vizAsTools(buildDashboard(untypedDef()).createSession({ as: 'agent' }));
    const heldElsewhere = await here(elsewhere);
    const fresh = vizAsTools(buildDashboard(makeDashboardDef()).createSession({ as: 'agent' }));
    const heldFresh = await here(fresh);
    expect([basisOf(heldElsewhere)['session'], heldElsewhere['asOf']]).toEqual([basisOf(heldFresh)['session'], heldFresh['asOf']]);
    await act(fresh, 'viz.dispatch', BAND);
    refusedWith(applySurfaceDelta(heldElsewhere, await here(fresh, { since: heldFresh['asOf'] })),
      `revision "${basisOf(heldFresh)['revision']}"`, `revision "${basisOf(heldElsewhere)['revision']}"`, 'A delta applies only to an answer of the session that made it');
  });

  it('i · a held answer whose basis names no position is refused', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const { asOf: _asOf, ...noPosition } = basisOf(b);
    refusedWith(applySurfaceDelta({ ...b, basis: noPosition }, delta), 'names no position', 'neither `readPosition` nor `asOf`', 'Ask again with no arguments');
  });

  it('j · the right answer with a part taken out is refused when the reply calls that part unchanged', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    expect(delta['omitted']).toContainEqual({ part: 'filters', reason: 'unchanged-since' });
    const { filters: _filters, rules: _rules, ...stripped } = b;
    refusedWith(applySurfaceDelta(stripped, delta), '2 parts unchanged', '(rules, filters)', 'does not carry them', 'Ask again with no arguments');
    const { filters: _one, ...lessOne } = b;
    refusedWith(applySurfaceDelta(lessOne, delta), '1 part unchanged', '(filters)', 'does not carry it, so the rebuilt answer would lack it');
    // no part of a real answer is `undefined`, so "does not carry" and "carries nothing there" are the same thing
    expect(Object.entries(b).filter(([, value]) => value === undefined)).toEqual([]);
  });

  it('k · a part that is gone at the reply’s position is dropped, never kept stale', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const native = session.overview.bind(session);
    let show = true;
    vi.spyOn(session, 'overview').mockImplementation((async (...args: Parameters<typeof native>) => ({
      ...(await native(...args)), ...(show && { sample: 'a part that will be gone' }),
    })) as typeof session.overview);
    const port = vizAsTools(session);
    const held = await here(port);
    expect(held['sample']).toBe('a part that will be gone');
    show = false;
    await act(port, 'viz.dispatch', BAND);
    const delta = await here(port, { since: held['asOf'] });
    expect(delta['since']).toMatchObject({ served: 'delta' });
    // the reply neither carries the part nor lists it: the port lists every part it leaves out, so it is not in the answer now
    expect(text(delta)).not.toContain('sample');
    const rebuilt = applySurfaceDelta(held, delta);
    expect(text(rebuilt)).toBe(text({ ok: true, answer: await here(port) }));
    expect(rebuilt.ok && rebuilt.answer).not.toHaveProperty('sample');
  });
});

describe('the ordinary door: only an ordinary port’s reply', () => {
  const grantFor = (session: InteractionSession) => Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });

  it('l · a reply that carries `overviewCoverage` is refused: budgeted complete, budgeted delta, partial, walk selection', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const grant = grantFor(session);
    const budgeted = vizAsTools(session, { overviewMaxBytes: 200_000, readPosition: () => grant });
    const complete = await here(budgeted);
    expect(complete['overviewCoverage']).toBe('complete');
    await act(budgeted, 'viz.dispatch', BAND);
    const delta = await here(budgeted, { since: basisOf(complete)['readPosition'] });
    expect(delta['overviewCoverage']).toBe('delta');
    const partial = await here(budgeted, { of: ['asOf'] });
    expect(partial['overviewCoverage']).toBe('partial');
    const phrases = ['The reply carries `overviewCoverage`', 'Nothing was applied.', '{ budgetedOverview: true }'];
    for (const reply of [complete, delta, partial]) refusedWith(applySurfaceDelta(complete, reply), ...phrases);
    // the form the sentence names reads the field: it rebuilds the delta and adopts the complete answer
    const strict = { budgetedOverview: true } as const;
    expect(text(applySurfaceDelta(complete, delta, strict))).toBe(text({ ok: true, answer: await here(budgeted) }));
    expect(applySurfaceDelta(undefined, complete, strict)).toEqual({ ok: true, answer: complete });
    expect(applySurfaceDelta(complete, partial, strict).ok).toBe(false);

    // a walk-selection reader answers with one part, nothing on `omitted` and no `since`: not a whole answer
    const walked = walkSession();
    await selectWalk(walked);
    const walkGrant = Object.freeze({ session: walked, reader: 'local reader', allows: () => true });
    const reader = openWalkSelectionReader(walked, { currentGrant: () => walkGrant, overviewMaxBytes: 16_000 });
    const walk = (await reader.call('viz.whats_here', JSON.stringify({ of: ['activeSelections'], viewId: edges }))) as Answer;
    expect(Object.keys(walk)).toEqual(['ok', 'overviewCoverage', 'activeSelections']);
    refusedWith(applySurfaceDelta(await here(vizAsTools(walked)), walk), ...phrases);
  });

  it('m · a held answer that carries `overviewCoverage` is refused under an ordinary delta', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const grant = grantFor(session);
    const ordinary = vizAsTools(session);
    const budgeted = vizAsTools(session, { overviewMaxBytes: 200_000, readPosition: () => grant });
    const held = await here(ordinary);
    const heldBudgeted = await here(budgeted, { of: Object.keys(held).filter((key) => key !== 'ok' && key !== 'basis') });
    expect(heldBudgeted).toMatchObject({ overviewCoverage: 'partial', asOf: held['asOf'] });
    expect(heldBudgeted['omitted']).toBeUndefined();
    await act(ordinary, 'viz.dispatch', BAND);
    const delta = await here(ordinary, { since: held['asOf'] });
    refusedWith(applySurfaceDelta(heldBudgeted, delta), 'The answer you hold carries `overviewCoverage`', 'Ask the port that made the reply');
    expect(text(applySurfaceDelta(held, delta))).toBe(text({ ok: true, answer: await here(ordinary) }));
  });

  it('n · a reply whose `omitted`, `since.requested` or `basis` is not what an ordinary port serves is refused, naming the field', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const whole = await here(port);
    const rows = delta['omitted'] as unknown[];
    for (const omitted of ['views', [...rows, 'views'], [...rows, { part: 7, reason: 'unchanged-since' }], [...rows, { part: 'views' }], [...rows, null]]) {
      refusedWith(applySurfaceDelta(b, { ...delta, omitted }), 'The reply’s `omitted` is not', 'Ask again with no arguments');
      refusedWith(applySurfaceDelta(b, { ...whole, omitted }), 'The reply’s `omitted` is not');
    }
    refusedWith(applySurfaceDelta(b, { ...delta, since: { served: 'delta' } }), 'The reply’s `since.requested` is not');
    const { session: _session, ...noSession } = basisOf(delta);
    const { revision: _revision, ...noRevision } = basisOf(delta);
    for (const basis of [undefined, noSession, noRevision]) {
      refusedWith(applySurfaceDelta(b, { ...delta, basis }), 'The reply’s `basis` is not');
    }
    // a reason no ordinary port gives is a part whose value is not known, like `not-asked`
    refusedWith(applySurfaceDelta(b, { ...delta, omitted: [...rows, { part: 'views', reason: 'over-budget' }] }), 'views (over-budget)');
    // `unchanged-since` on a reply that is not a delta has nothing to be unchanged since
    refusedWith(applySurfaceDelta(b, { ...whole, omitted: [{ part: 'views', reason: 'unchanged-since' }] }), 'views (unchanged-since)');
    // an empty list omits nothing
    expect(applySurfaceDelta(b, { ...whole, omitted: [] })).toEqual({ ok: true, answer: whole });
    expect(text(applySurfaceDelta(whole, { ...whole, since: 'not a disclosure' }))).toBe(text({ ok: true, answer: whole }));
  });

  it('o · with a read grant the position is `basis.readPosition`: the exact base is admitted and every other is refused', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const grant = { session, reader: 'reader', revision: '1' };
    const port = vizAsTools(session, { readPosition: () => grant });
    await act(port, 'viz.dispatch', PICK);
    const before = await here(port);
    await act(port, 'viz.bookmark', { label: 'the cursor does not move' });
    const after = await here(port);
    expect(before['asOf']).toBe(after['asOf']);
    expect(basisOf(before)['readPosition']).not.toBe(basisOf(after)['readPosition']);
    await act(port, 'viz.dispatch', BAND);
    const delta = await here(port, { since: basisOf(after)['readPosition'] });
    expect(delta['omitted']).toContainEqual({ part: 'bookmarks', reason: 'unchanged-since' });
    refusedWith(applySurfaceDelta(before, delta),
      `since position "${basisOf(after)['readPosition']}"`, `was read at position "${basisOf(before)['readPosition']}"`);
    expect(text(applySurfaceDelta(after, delta))).toBe(text({ ok: true, answer: await here(port) }));
  });
});

describe('q · KNOWN LIMIT: without a read grant a position names the cursor, not the answer', () => {
  it('two answers read at one cursor through two ports are not told apart (case o: a read grant tells them apart)', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const first = vizAsTools(session);
    const second = vizAsTools(session);
    await act(first, 'viz.dispatch', PICK);
    const early = await here(first);
    await act(first, 'viz.bookmark', { label: 'moves the answer, not the cursor' });
    const late = await here(second);
    expect(early['asOf']).toBe(late['asOf']);
    expect([early['bookmarks'], late['bookmarks']]).toMatchObject([{ length: 0 }, { length: 1 }]);
    await act(first, 'viz.dispatch', BAND);
    // the second port served one answer at that cursor, so it computes a delta from it; `bookmarks` did not move since
    const delta = await here(second, { since: late['asOf'] });
    expect(delta['omitted']).toContainEqual({ part: 'bookmarks', reason: 'unchanged-since' });
    const truth = await here(second);
    expect(text(applySurfaceDelta(late, delta))).toBe(text({ ok: true, answer: truth }));
    // THE LIMIT: the earlier answer names the same position, so the door admits the delta over it and the bookmark is missing
    const mixed = applySurfaceDelta(early, delta);
    expect(mixed.ok && mixed.answer['bookmarks']).toHaveLength(0);
    expect(truth['bookmarks']).toHaveLength(1);
    // one port alone does not have it: it saw both answers at that cursor and serves the whole answer instead of a delta
    const alone = vizAsTools(session);
    const seenEarly = await here(alone);
    await act(alone, 'viz.bookmark', { label: 'again' });
    await here(alone);
    expect((await here(alone, { since: seenEarly['asOf'] }))['since']).toMatchObject({ served: 'full', reason: 'not-held' });
  });

  it('two dashboards built from one definition name their sessions, revisions and cursors alike', async () => {
    const one = vizAsTools(buildDashboard(makeDashboardDef()).createSession({ as: 'agent' }));
    const other = vizAsTools(buildDashboard(makeDashboardDef()).createSession({ as: 'agent' }));
    await act(one, 'viz.dispatch', PICK);
    await act(other, 'viz.dispatch', BAND);
    const heldOfOne = await here(one);
    const heldOfOther = await here(other);
    const { data: _one, ...nameOfOne } = basisOf(heldOfOne);
    const { data: _other, ...nameOfOther } = basisOf(heldOfOther);
    expect(nameOfOne).toEqual(nameOfOther);
    await act(other, 'viz.dispatch', REBIND);
    const delta = await here(other, { since: heldOfOther['asOf'] });
    // THE LIMIT again: the door admits the other dashboard's delta, and the result keeps this dashboard's selection
    const mixed = applySurfaceDelta(heldOfOne, delta);
    expect(mixed.ok && mixed.answer['filters']).toEqual(heldOfOne['filters']);
    expect((await here(other))['filters']).not.toEqual(heldOfOne['filters']);
  });
});
