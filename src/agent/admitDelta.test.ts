/**
 * THE ORDINARY DOOR ADMITS A REPLY ONLY WHEN IT CAN CHECK IT AGAINST THE HELD
 * ANSWER — `applySurfaceDelta(held, reply)` without options.
 *
 * "Before" is main at 04d827b, where the ordinary door laid any reply over any
 * held value, and refused only when a narrowed list named an entry that
 * neither side carried. Rows q, u, v and w are the name check: a delta names
 * the answer it was made from, and the door rebuilds only from that answer
 * (their own table, against main at cedc811, is at the top of
 * `admitDelta.names.test.ts`).
 *
 * | #  | held value                                         | reply                                              | before                                    | now                                              |
 * |----|----------------------------------------------------|----------------------------------------------------|-------------------------------------------|--------------------------------------------------|
 * | 1  | the answer read at position P                      | a delta asked `{ since: P }`                       | ok, equals the full answer                | the same                                         |
 * | 2  | anything                                           | a whole answer (no `since` delta, nothing omitted) | ok, the reply laid over the held value    | ok, the reply itself; the held value is not read |
 * | a  | an OLDER answer, read at A                         | a delta asked `{ since: B }`                       | ok, new `basis` over old parts            | refused, naming both positions                   |
 * | b  | the answer read at B                               | the reply to `{ since: B, of: [all but one part] }` | ok, the part not asked for keeps its old  | refused, naming the part not asked for           |
 * |    |                                                    |                                                    | value                                     |                                                  |
 * | c  | the answer read at A                               | the reply to `{ of: ['asOf'] }`                    | ok, the same mix                          | refused, in the same sentence: five parts named, |
 * |    |                                                    |                                                    |                                           | the rest counted                                 |
 * | d  | an answer                                          | a refusal, `{ ok: false, … }`; a reply with no     | `{ ok: true, answer: { ok: false, … } }`  | refused: the reply is not an answer              |
 * |    |                                                    | `ok` (the acts page `viz.whats_here` serves)       |                                           |                                                  |
 * | e  | a refusal, an answer with no `ok`, a list          | a delta                                            | ok, or a sentence about a missing view id | refused: the held value is not an answer         |
 * | f  | a partial answer (read with `of`) at P             | a delta asked `{ since: P }`                       | ok, without the parts it never held       | refused: the held answer is not whole            |
 * | g  | a delta that was never applied                     | a delta                                            | ok                                        | refused: the held value is itself a delta        |
 * | h  | an answer of ANOTHER session at the same cursor    | a delta                                            | ok, one session's parts under the other's | refused, naming both sessions                    |
 * | i  | an answer whose `basis` gives no position that is  | a delta                                            | ok                                        | refused                                          |
 * |    | a string (none, `asOf: 7`, `readPosition: 7`)      |                                                    |                                           |                                                  |
 * | j  | the right answer with one part taken out, or a     | a delta that calls that part unchanged             | ok, the part missing                      | refused, naming the part                         |
 * |    | part it only inherits (`toString`)                 |                                                    |                                           |                                                  |
 * | k  | the answer at P, holding a part that is gone now   | a delta asked `{ since: P }`                       | ok, the stale part kept                   | ok, the part dropped: equals the full answer     |
 * | l  | anything                                           | a reply whose `overviewCoverage` is `complete` or  | ok                                        | refused, naming the form that reads the field;   |
 * |    |                                                    | `delta` (a port opened with `overviewMaxBytes`)    |                                           | that form then takes it                          |
 * | l' | anything                                           | a reply with any other `overviewCoverage`: a       | ok                                        | refused: read as it is, no whole answer from it  |
 * |    |                                                    | partial reply of a budgeted port, of a paging      |                                           | by either form, and no advice (both forms are    |
 * |    |                                                    | port, of a walk-selection reader                   |                                           | shown to refuse it)                              |
 * | m  | an answer that carries `overviewCoverage`, any     | a delta that carries none                          | ok                                        | refused: ask the reply's port for a whole answer |
 * |    | value                                              |                                                    |                                           |                                                  |
 * | n  | an answer                                          | a reply whose `omitted`, `since` or `basis` is not  | ok                                        | refused, naming the field                        |
 * |    |                                                    | what this door reads                               |                                           |                                                  |
 * | o  | the answer read at `readPosition` R (a read grant) | a delta asked `{ since: R }` / `{ since: R' }`     | ok / ok                                   | ok / refused                                     |
 * | p  | answer i of a generated walk                       | the delta asked since answer j                     | ok for pairs with i ≠ j too               | ok exactly when i = j, and then the full answer  |
 * |    | (`admitDelta.walks.test.ts`)                       |                                                    |                                           |                                                  |
 * | q  | with no read grant, two answers that carry ONE     | a delta made from the other one                    | ok, wrong part                            | refused when their content differs; ok, and the  |
 * |    | position: one cursor read through two ports; one   |                                                    |                                           | whole answer, when it is equal                   |
 * |    | port that forgot the position and came back to it  |                                                    |                                           | (`admitDelta.onePosition.test.ts`, and generated |
 * |    | (by any act that puts the cursor there again); two |                                                    |                                           | in `admitDelta.names.test.ts`)                   |
 * |    | dashboards built from one definition               |                                                    |                                           |                                                  |
 * | r  | the budgeted form, `{ budgetedOverview: true }`    | every reply                                        | its own rule and its one sentence         | its own rule, the same name check, its one       |
 * |    |                                                    |                                                    |                                           | sentence (`overviewBudget/public.test.mjs`); a   |
 * |    |                                                    |                                                    |                                           | read that throws: the sentence of case s         |
 * | s  | a value with a getter where the door reads data,   | the same                                           | the getter ran; a throw left the door     | refused in a sentence; no getter runs            |
 * |    | or a Proxy that throws (`admitDelta.hostile…`)     |                                                    |                                           |                                                  |
 * | t  | names, reasons, positions of any length; any       | the same                                           | (the sentences are new)                   | a sentence names at most 5, each cut to 60       |
 * |    | number of rows                                     |                                                    |                                           | characters and escaped, and counts the rest      |
 * | u  | anything                                           | a delta with no `since.madeFrom`, or with one that | ok                                        | refused: the reply does not name its base        |
 * |    |                                                    | is not a name                                      |                                           |                                                  |
 * | v  | the answer at P, with a part changed, added or     | a delta asked `{ since: P }`                       | ok, the edit kept or lost                 | refused: not the answer the reply names          |
 * |    | (where the reply carries it) taken out by hand     |                                                    |                                           |                                                  |
 * | w  | the answer at P with its keys in another order, or | a delta asked `{ since: P }`                       | ok                                        | ok: key order and delivery keys are not content  |
 * |    | with delivery keys on it (`since`, `omitted: []`)  |                                                    |                                           |                                                  |
 */
import { describe, it, expect, vi } from 'vitest';
import { buildDashboard, vizAsTools, applySurfaceDelta } from './index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { answerName } from './answerName.js';
import { act, auditWalk, basisOf, detailOf, here, refusedWith, text, untypedDef, BAND, PICK, REBIND, type Answer } from './admitDelta.coverage.helpers.js';

describe('the ordinary door: what it still accepts', () => {
  it('1 · a delta applied to the answer it was asked from is the full answer, byte for byte', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    // the delta names the answer it was made from, which is the answer this reader holds
    expect(delta['since']).toEqual({ requested: b['asOf'], served: 'delta', madeFrom: answerName(b) });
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

  it('b · a reply to `since` + `of` is refused over its own base, naming the part not asked for', async () => {
    const { port, b } = await auditWalk();
    await act(port, 'viz.dispatch', { ...PICK, value: 'Casual' });
    const allBut = Object.keys(b).filter((key) => key !== 'ok' && key !== 'basis' && key !== 'activeSelections');
    const narrowed = await here(port, { since: b['asOf'], of: allBut });
    expect(narrowed['since']).toEqual({ requested: b['asOf'], served: 'delta', madeFrom: answerName(b) });
    const refused = applySurfaceDelta(b, narrowed);
    refusedWith(refused, 'leaves out 1 part whose value at its position is not known: "activeSelections" ("not-asked").', 'Nothing was applied.');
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
    const rows = narrowed['omitted'] as { part: string }[];
    const firstFive = rows.slice(0, 5).map((row) => `"${row.part}" ("not-asked")`).join(', ');
    refusedWith(refused, `leaves out ${rows.length} parts whose value at its position is not known: ${firstFive}, and ${rows.length - 5} more.`, 'Ask again without `of`');
    const whole = await here(port);
    expect(applySurfaceDelta(a, whole)).toEqual({ ok: true, answer: whole });
  });

  it('d · a refusal is refused: it is not an answer, and nothing is applied', async () => {
    const { port, a } = await auditWalk();
    const refusal = await here(port, { since: 5 });
    expect(refusal).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    refusedWith(applySurfaceDelta(a, refusal), 'The reply is not an answer', '`ok` is not `true`', 'Nothing was applied.', 'Keep the answer you hold.');
    // the advice: the held answer is as good as it was, and the delta asked from it still rebuilds
    expect(text(applySurfaceDelta(a, await here(port, { since: a['asOf'] })))).toBe(text({ ok: true, answer: await here(port) }));
    // a reply that is no object at all, or a list dressed as an answer, is the same cause, never a throw
    const whole = await here(port);
    for (const nothing of [undefined, null, 'text', [], Object.assign([], whole)]) {
      refusedWith(applySurfaceDelta(a, nothing as unknown as Answer), 'The reply is not an answer');
    }
    // a reply with no `ok` is no answer either: `viz.whats_here` serves two such shapes for `of: ['acts']`
    // (the real page is in `admitDelta.pagedPorts.test.mjs`)
    for (const page of [{ status: 'unavailable' }, { status: 'ready', delivery: {}, boundary: {}, acts: [] }, { ...whole, ok: undefined }]) {
      refusedWith(applySurfaceDelta(a, page), 'The reply is not an answer');
    }
  });
});

describe('the ordinary door: the held value must be a whole answer of the same session, read at the requested position', () => {
  it('e · a held refusal is refused, and asking with no arguments is the way out', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const { ok: _ok, ...noOk } = b;
    for (const held of [{ ok: false, reason: 'PAYLOAD_INVALID' }, undefined, null, 'text', noOk, Object.assign([], b)]) {
      refusedWith(applySurfaceDelta(held as unknown as Answer, delta), 'the value you hold is not an answer', 'Ask again with no arguments');
    }
    const whole = await here(port);
    expect(applySurfaceDelta({ ok: false }, whole)).toEqual({ ok: true, answer: whole });
  });

  it('f · a held partial answer is refused, naming the parts it left out; so is a held `omitted` that is not a list of rows', async () => {
    const { port } = await auditWalk();
    const partial = await here(port, { of: Object.keys(await here(port)).filter((key) => !['ok', 'basis', 'activeSelections', 'views'].includes(key)) });
    await act(port, 'viz.dispatch', { ...PICK, value: 'Casual' });
    const delta = await here(port, { since: partial['asOf'] });
    expect(delta['since']).toMatchObject({ served: 'delta' });
    const refused = applySurfaceDelta(partial, delta);
    const leftOut = (partial['omitted'] as { part: string }[]).map((row) => `"${row.part}" ("not-asked")`);
    expect(leftOut).toHaveLength(2);
    refusedWith(refused, `The answer you hold is not whole (it leaves out 2 parts: ${leftOut.join(', ')})`, 'Ask again with no arguments');
    expect(detailOf(refused)).not.toContain('"filters"');
    // a held `omitted` that is not a list of rows is not whole either
    for (const omitted of ['views', ['views'], [{ part: 'views' }], undefined]) {
      refusedWith(applySurfaceDelta({ ...partial, omitted }, delta), 'The answer you hold is not whole (its `omitted` is not a list of `{ part, reason }` rows)');
    }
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

  it('i · a held answer whose basis gives no position that is a string is refused', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const { asOf: _asOf, ...noPosition } = basisOf(b);
    const phrases = ['names no position: what its `basis` gives (`readPosition` when it has one, else `asOf`) is not a string', 'Ask again with no arguments'];
    // no position at all; an `asOf` that is not a string; a `readPosition` that is not a string, which `asOf` does not stand in for
    for (const basis of [noPosition, { ...noPosition, asOf: 7 }, { ...basisOf(b), readPosition: 7 }, { ...basisOf(b), readPosition: null }]) {
      refusedWith(applySurfaceDelta({ ...b, basis }, delta), ...phrases);
    }
    // a `readPosition` that is not there is not there, however the key is spelled
    expect(applySurfaceDelta({ ...b, basis: { ...basisOf(b), readPosition: undefined } }, delta).ok).toBe(true);
  });

  it('j · the right answer with a part taken out is refused when the reply calls that part unchanged', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    expect(delta['omitted']).toContainEqual({ part: 'filters', reason: 'unchanged-since' });
    const { filters: _filters, rules: _rules, ...stripped } = b;
    refusedWith(applySurfaceDelta(stripped, delta), '2 parts unchanged', '("rules", "filters")', 'does not carry them', 'Ask again with no arguments');
    const { filters: _one, ...lessOne } = b;
    refusedWith(applySurfaceDelta(lessOne, delta), '1 part unchanged', '("filters")', 'does not carry it, so the rebuilt answer would lack it');
    // a part the held answer only inherits is not a part it carries
    const inherited = { ...delta, omitted: [...(delta['omitted'] as unknown[]), { part: 'toString', reason: 'unchanged-since' }] };
    refusedWith(applySurfaceDelta(b, inherited), '1 part unchanged', '("toString")', 'does not carry it');
    // no part of a real answer is `undefined`, so "does not carry" and "carries nothing there" are the same thing
    expect(Object.entries(b).filter(([, value]) => value === undefined)).toEqual([]);
  });

  it('k · a part that is gone at the reply’s position is dropped, never kept stale', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const native = session.overview.bind(session);
    let show = true;
    vi.spyOn(session, 'overview').mockImplementation((async (...args: Parameters<typeof native>) => ({
      ...(await native(...args)), ...(show && { sample: 'a part that will be gone', toString: 'one named like a member every object inherits' }),
    })) as typeof session.overview);
    const port = vizAsTools(session);
    const held = await here(port);
    expect([held['sample'], held['toString']]).toEqual(['a part that will be gone', 'one named like a member every object inherits']);
    show = false;
    await act(port, 'viz.dispatch', BAND);
    const delta = await here(port, { since: held['asOf'] });
    expect(delta['since']).toMatchObject({ served: 'delta' });
    // the reply neither carries the part nor lists it: the port lists every part it leaves out, so it is not in the answer now
    expect(text(delta)).not.toContain('sample');
    expect(Object.hasOwn(delta, 'toString')).toBe(false);
    const rebuilt = applySurfaceDelta(held, delta);
    expect(text(rebuilt)).toBe(text({ ok: true, answer: await here(port) }));
    expect(rebuilt.ok && [Object.hasOwn(rebuilt.answer, 'sample'), Object.hasOwn(rebuilt.answer, 'toString')]).toEqual([false, false]);
  });
});

describe('the ordinary door: a port opened with a read grant', () => {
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
