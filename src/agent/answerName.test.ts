/**
 * THE NAME OF AN ANSWER (`answerName.ts`): what it is made of, and the three values that always share one.
 * The door's use of it is in `admitDelta.names.test.ts`.
 */
import { describe, it, expect } from 'vitest';
import { buildDashboard, vizAsTools, applySurfaceDelta } from './index.js';
import type { VizToolsPort } from './index.js';
import type { InteractionSession } from '../session/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { fnv1a } from '../source/hash.js';
import { ANSWER_NAME_PREFIX, BASIS_DELIVERY_KEYS, DELIVERY_KEYS, answerName, isAnswerName } from './answerName.js';
import { act, basisOf, here, text, BAND, PICK, REBIND, type Answer } from './admitDelta.coverage.helpers.js';

describe('the name of an answer', () => {
  it('is the length of the content’s stable text and the repository’s one hash over it', () => {
    const stable = '{"basis":{"asOf":"o-1"},"ok":true,"views":[2,1]}';
    expect(answerName({ views: [2, 1], ok: true, basis: { asOf: 'o-1' } })).toBe(`a-${stable.length}-${fnv1a(stable)}`);
    expect(answerName({ views: [2, 1], ok: true, basis: { asOf: 'o-1' } })).toBe('a-48-ababcc1e');
    expect(ANSWER_NAME_PREFIX).toBe('a-');
  });

  it('leaves out the delivery keys, and nothing else', () => {
    const answer = { ok: true, asOf: 'o-1', views: [{ viewId: 'a' }], basis: { asOf: 'o-1', session: 'sess1', revision: 'r-1', data: {} } };
    const name = answerName(answer);
    expect([...DELIVERY_KEYS, ...BASIS_DELIVERY_KEYS]).toEqual(['since', 'omitted', 'overviewCoverage', 'readPosition']);
    // how one reply was delivered: its narrowing, a budgeted port's coverage, the position a read grant issues
    expect(answerName({ ...answer, since: { requested: 'o-0', served: 'full' }, omitted: [], overviewCoverage: 'complete' })).toBe(name);
    expect(answerName({ ...answer, basis: { ...answer.basis, readPosition: 'r-1' } })).toBe(name);
    // every other key is content, the envelope's `ok` and each field of `basis` among them
    for (const other of [
      { ...answer, ok: false }, { ...answer, asOf: 'o-2' }, { ...answer, views: [] }, { ...answer, sample: 1 },
      { ...answer, basis: { ...answer.basis, asOf: 'o-2' } }, { ...answer, basis: { ...answer.basis, session: 'sess2' } },
      { ...answer, basis: { ...answer.basis, revision: 'r-2' } }, { ...answer, basis: { ...answer.basis, data: { data: 'v1' } } },
      // the same key names one level down are content: only the top level and `basis` carry delivery keys
      { ...answer, views: [{ viewId: 'a', since: 1 }] }, { ...answer, views: [{ viewId: 'a', readPosition: 'r-1' }] },
    ]) expect(answerName(other)).not.toBe(name);
    // a `basis` that is not an object is named as it stands, and so is an answer with none
    expect(answerName({ ok: true, basis: 'text' })).not.toBe(answerName({ ok: true, basis: 'other text' }));
    expect(answerName({ ok: true })).toBe('a-11-' + fnv1a('{"ok":true}'));
  });

  it('does not depend on key order at any depth, and does depend on the order of a list', () => {
    const one = { ok: true, views: [{ viewId: 'a', label: 'A' }, { viewId: 'b' }], basis: { asOf: 'o-1', session: 's' } };
    const other = { basis: { session: 's', asOf: 'o-1' }, views: [{ label: 'A', viewId: 'a' }, { viewId: 'b' }], ok: true };
    expect(answerName(other)).toBe(answerName(one));
    expect(answerName({ ...one, views: [...one.views].reverse() })).not.toBe(answerName(one));
    // a key that is there and undefined is not there, as in JSON
    expect(answerName({ ...one, sample: undefined })).toBe(answerName(one));
  });

  it('a name is read as one only in the words `answerName` writes', () => {
    for (const name of ['a-1-00000000', 'a-48-ababcc1e', 'a-1048576-ffffffff', 'a-9007199254740991-0123abcd']) expect([name, isAnswerName(name)]).toEqual([name, true]);
    for (const not of [undefined, null, 7, {}, ['a-1-00000000'], '', 'a-', 'a-0-00000000', 'a-01-00000000', 'a-1-0000000', 'a-1-000000000', 'a-1-0000000G', 'a-1-0000000A', 'A-1-00000000',
      'o-00000000', ' a-1-00000000', 'a-1-00000000 ', 'a-1-00000000\n', 'a-12345678901234567-00000000']) expect([not, isAnswerName(not)]).toEqual([not, false]);
    // a long string is not read to its end: 2,000,000 characters cost what 20 do
    const long = `a-${'9'.repeat(2_000_000)}`;
    const started = performance.now();
    for (let n = 0; n < 1_000; n += 1) expect(isAnswerName(long)).toBe(false);
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});

describe('one answer, one name: the whole reply as served, the base its port keeps, and the answer the door rebuilt', () => {
  const grantFor = (session: InteractionSession) => Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true as const });
  const PORTS: Readonly<Record<string, (session: InteractionSession) => { port: VizToolsPort; budgeted: boolean }>> = {
    'a plain port': (session) => ({ port: vizAsTools(session), budgeted: false }),
    'a plain port with actors': (session) => ({ port: vizAsTools(session, { selectionActors: true }), budgeted: false }),
    'a port with a read grant': (session) => { const grant = grantFor(session); return { port: vizAsTools(session, { readPosition: () => grant }), budgeted: false }; },
    'a port with a byte budget': (session) => { const grant = grantFor(session); return { port: vizAsTools(session, { overviewMaxBytes: 200_000, readPosition: () => grant }), budgeted: true }; },
  };

  it.each(Object.keys(PORTS))('%s', async (kind) => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const { port, budgeted } = PORTS[kind]!(session);
    const apply = (held: Answer, reply: Answer) => (budgeted ? applySurfaceDelta(held, reply, { budgetedOverview: true }) : applySurfaceDelta(held, reply));
    const positionOf = (answer: Answer): string => (basisOf(answer)['readPosition'] ?? answer['asOf']) as string;
    const baseNamedBy = (delta: Answer): string => (delta['since'] as { served: string; madeFrom: string }).madeFrom;

    await act(port, 'viz.dispatch', PICK);
    const served = await here(port);
    // a whole answer carries no name and no new field: the name is nowhere in it
    expect(text(served)).not.toContain('madeFrom');
    expect(text(served)).not.toContain(answerName(served));

    await act(port, 'viz.dispatch', BAND);
    const first = await here(port, { since: positionOf(served) });
    // 1 = 2: the base the port kept for that whole reply has the reply's own name
    expect(baseNamedBy(first)).toBe(answerName(served));
    const rebuilt = apply(served, first);
    if (!rebuilt.ok) throw new Error(rebuilt.detail);

    await act(port, 'viz.dispatch', REBIND);
    await act(port, 'viz.bookmark', { label: 'beside the log' });
    const second = await here(port, { since: positionOf(rebuilt.answer) });
    expect(second['since']).toMatchObject({ served: 'delta' });
    // 2 = 3: the answer the door rebuilt has the name of the base the port kept at that position
    expect(baseNamedBy(second)).toBe(answerName(rebuilt.answer));
    const again = apply(rebuilt.answer, second);
    // and all three name the whole answer the port serves there (a plain port and a read grant serve it; so does this budget)
    const whole = await here(port);
    expect([again.ok, again.ok && answerName(again.answer)]).toEqual([true, answerName(whole)]);
    expect(again.ok && again.answer).toEqual(whole);
  });

  it('equal content has one name whichever port served it, and actors are content', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const ports = Object.fromEntries(Object.entries(PORTS).map(([kind, open]) => [kind, open(session).port]));
    await act(ports['a plain port']!, 'viz.dispatch', PICK);
    const names = Object.fromEntries(await Promise.all(Object.entries(ports).map(async ([kind, port]) => [kind, answerName(await here(port))] as const)));
    expect(names['a port with a read grant']).toBe(names['a plain port']);
    expect(names['a port with a byte budget']).toBe(names['a plain port']);
    // the same session with `selectionActors` says who made each selection: another answer
    expect(names['a plain port with actors']).not.toBe(names['a plain port']);
  });
});
