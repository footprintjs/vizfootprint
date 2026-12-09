/**
 * THE NAME OF AN ANSWER (`answerName.ts`): what it is made of, and the three values that always share one.
 * The door's use of it is in `admitDelta.names.test.ts`; a 3.x name at both doors is in `admitDelta.earlierName.test.ts`.
 *
 * | case                                                   | 3.x (`a-<length>-<8 hex>`, FNV-1a 32 over stableJson) | 4.0 (`a-sha256:<64 hex>`, `contentName('answer', …)`) |
 * |--------------------------------------------------------|--------------------------------------------------------|--------------------------------------------------------|
 * | one answer                                             | `a-48-ababcc1e`                                        | the SHA-256 of `vizfootprint:answer`, U+0000, its canonical text; no length part |
 * | equal answers, keys in another order, delivery keys on | one name                                               | one name                                               |
 * | two answers a chosen 10-character label makes collide  | one name (`a-61-e92e6936`)                             | two names                                              |
 * | an answer holding `NaN` and one holding `null`         | one name (both written `null`)                         | two names (`NaN` is its own token)                     |
 * | a value that is not plain data (a function, a `Map`)   | a name (`"[function f]"`, `{}`)                        | refused with a `TypeError`; the door says it in a sentence |
 * | `isAnswerName`                                         | the 3.x form                                           | the 4.0 form only                                      |
 * | `isEarlierAnswerName`                                  | (did not exist)                                        | the 3.x form only; the two never both hold             |
 */
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { buildDashboard, vizAsTools, applySurfaceDelta } from './index.js';
import type { VizToolsPort } from './index.js';
import type { InteractionSession } from '../session/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { canonicalText, contentName } from '../name/index.js';
import { oldCheck } from '../../test/historical-names/index.mjs';
import { stableJson } from '../source/stableJson.js';
import {
  ANSWER_NAME_PREFIX, BASIS_DELIVERY_KEYS, DELIVERY_KEYS, answerName, earlierAnswerName, isAnswerName, isEarlierAnswerName, printedName,
} from './answerName.js';
import { QUOTED_CHARACTERS } from './quoted.js';
import { act, basisOf, here, text, BAND, PICK, REBIND, type Answer } from './admitDelta.coverage.helpers.js';

/** The name 3.x wrote, worked out here from the old check, so a test can show two answers it gave one name. */
const earlier = (answer: Answer): string => {
  const stable = stableJson(answer);
  return `a-${stable.length}-${oldCheck(stable)}`;
};
/** The SHA-256 of the kind and the text, by Node's own crypto: a check made without the library's hash. */
const byNode = (text: string): string => `a-sha256:${createHash('sha256').update('vizfootprint:answer\u0000' + text, 'utf8').digest('hex')}`;

describe('the name of an answer', () => {
  it('is the content name of kind `answer`: `a-sha256:` and the 64-hex SHA-256 of the kind and the canonical text, with no length part', () => {
    const answer = { views: [2, 1], ok: true, basis: { asOf: 'o-1' } };
    const canonical = '{"basis":{"asOf":"o-1"},"ok":true,"views":[2,1]}';
    expect(canonicalText(answer)).toBe(canonical);
    expect(answerName(answer)).toBe(contentName('answer', answer));
    expect(answerName(answer)).toBe(byNode(canonical));
    expect(answerName(answer)).toBe('a-sha256:f728a2ed235e9cf4e0d9cf76e71bc168b9e038a593186a5a8b2b3c0c476e606c');
    expect(answerName(answer)).toMatch(/^a-sha256:[0-9a-f]{64}$/);
    expect(answerName(answer)).toHaveLength(73);
    // the 3.x name of the same answer, for the record: a length and 8 hex, which is gone
    expect(earlier(answer)).toBe('a-48-ababcc1e');
    expect(answerName(answer)).not.toContain('48');
    expect(ANSWER_NAME_PREFIX).toBe('a-');
    expect(answerName(answer).startsWith(ANSWER_NAME_PREFIX)).toBe(true);
  });

  it('is named as an answer: the same content named as another kind has another name', () => {
    const answer = { ok: true };
    expect(answerName(answer)).toBe(contentName('answer', answer));
    expect(answerName(answer).slice(2)).not.toBe(contentName('revision', answer).slice(2));
  });

  it('leaves out the delivery keys, and nothing else', () => {
    const answer = { ok: true, asOf: 'o-1', views: [{ viewId: 'a' }], basis: { asOf: 'o-1', session: 'sess1', revision: 'r-1', data: {} } };
    const name = answerName(answer);
    expect([...DELIVERY_KEYS, ...BASIS_DELIVERY_KEYS]).toEqual(['since', 'omitted', 'overviewCoverage', 'attention', 'readPosition']);
    // how one reply was delivered: its narrowing, a budgeted port's coverage, the position a read grant issues
    expect(answerName({ ...answer, since: { requested: 'o-0', served: 'full' }, omitted: [], overviewCoverage: 'complete' })).toBe(name);
    expect(answerName({ ...answer, basis: { ...answer.basis, readPosition: 'r-1' } })).toBe(name);
    // and where the person's pointer was when it was made, which a port adds to a reply and keeps in no base
    expect(answerName({ ...answer, attention: { hover: { table: 'data', rows: 1, ids: ['d1'], more: 0 } } })).toBe(name);
    // every other key is content, the envelope's `ok` and each field of `basis` among them
    for (const other of [
      { ...answer, ok: false }, { ...answer, asOf: 'o-2' }, { ...answer, views: [] }, { ...answer, sample: 1 },
      { ...answer, basis: { ...answer.basis, asOf: 'o-2' } }, { ...answer, basis: { ...answer.basis, session: 'sess2' } },
      { ...answer, basis: { ...answer.basis, revision: 'r-2' } }, { ...answer, basis: { ...answer.basis, data: { data: 'v1' } } },
      // the same key names one level down are content: only the top level and `basis` carry delivery keys
      { ...answer, views: [{ viewId: 'a', since: 1 }] }, { ...answer, views: [{ viewId: 'a', readPosition: 'r-1' }] },
      { ...answer, views: [{ viewId: 'a', attention: 1 }] }, { ...answer, basis: { ...answer.basis, attention: 1 } },
    ]) expect(answerName(other)).not.toBe(name);
    // a `basis` that is not an object is named as it stands, and so is an answer with none
    expect(answerName({ ok: true, basis: 'text' })).not.toBe(answerName({ ok: true, basis: 'other text' }));
    expect(answerName({ ok: true })).toBe(byNode('{"ok":true}'));
  });

  it('does not depend on key order at any depth, and does depend on the order of a list', () => {
    const one = { ok: true, views: [{ viewId: 'a', label: 'A' }, { viewId: 'b' }], basis: { asOf: 'o-1', session: 's' } };
    const other = { basis: { session: 's', asOf: 'o-1' }, views: [{ label: 'A', viewId: 'a' }, { viewId: 'b' }], ok: true };
    expect(answerName(other)).toBe(answerName(one));
    expect(answerName({ ...one, views: [...one.views].reverse() })).not.toBe(answerName(one));
    // a key that is there and undefined is not there, as in JSON
    expect(answerName({ ...one, sample: undefined })).toBe(answerName(one));
  });

  it('two answers that 3.x gave one name by a chosen bookmark label have two names now', () => {
    // 'HOWaailaaa' was found in place of 'quarterly!' by meeting in the middle over the FNV-1a state, as the design note did
    const chosen = { ok: true, asOf: 'o-1', bookmarks: [{ label: 'quarterly!' }] };
    const forged = { ok: true, asOf: 'o-1', bookmarks: [{ label: 'HOWaailaaa' }] };
    expect([earlier(chosen), earlier(forged)]).toEqual(['a-61-e92e6936', 'a-61-e92e6936']);
    expect(answerName(forged)).not.toBe(answerName(chosen));
    // an answer holding NaN and one holding null shared a text, and so a name; NaN is its own token now
    expect(earlier({ ok: true, value: Number.NaN })).toBe(earlier({ ok: true, value: null }));
    const names = [Number.NaN, null, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY].map((value) => answerName({ ok: true, value }));
    expect(new Set(names).size).toBe(4);
  });

  it('refuses a value that is not plain data, with a TypeError naming where (the door turns it into a sentence)', () => {
    for (const value of [() => 1, new Map([[1, 2]]), Symbol('s'), 1n]) {
      expect(() => answerName({ ok: true, value })).toThrow(TypeError);
      expect(() => answerName({ ok: true, value })).toThrow('$.value');
    }
    const cycle: Record<string, unknown> = { ok: true };
    cycle['self'] = cycle;
    expect(() => answerName(cycle)).toThrow(TypeError);
  });

  it('a name is read as one only in the words `answerName` writes', () => {
    const hex = '0123456789abcdef'.repeat(4);
    for (const name of [`a-sha256:${hex}`, `a-sha256:${'0'.repeat(64)}`, answerName({ ok: true })]) expect([name, isAnswerName(name)]).toEqual([name, true]);
    for (const not of [undefined, null, 7, {}, [`a-sha256:${hex}`], '', 'a-', 'a-sha256:', `a-sha256:${hex.slice(1)}`, `a-sha256:${hex}0`,
      `a-sha256:${hex.toUpperCase()}`, `A-sha256:${hex}`, `a-SHA256:${hex}`, `a-sha512:${hex}`, `r-sha256:${hex}`, `a-sha256-${hex}`,
      ` a-sha256:${hex}`, `a-sha256:${hex} `, `a-sha256:${hex}\n`, `a-sha256:${hex.slice(0, -1)}g`,
      // the 3.x form is not a name of this one
      'a-1-00000000', 'a-48-ababcc1e', 'a-9007199254740991-0123abcd']) expect([not, isAnswerName(not)]).toEqual([not, false]);
    // a long string is not read to its end: 2,000,000 characters cost what 20 do
    const long = `a-sha256:${'9'.repeat(2_000_000)}`;
    const started = performance.now();
    for (let n = 0; n < 1_000; n += 1) expect(isAnswerName(long)).toBe(false);
    expect(performance.now() - started).toBeLessThan(1_000);
  });

  it('a 3.x name is known as one, in exactly the words 3.x wrote, and never as a name of this form', () => {
    for (const name of ['a-1-00000000', 'a-48-ababcc1e', 'a-1048576-ffffffff', 'a-9007199254740991-0123abcd', 'a-61-e92e6936']) {
      expect([name, isEarlierAnswerName(name), isAnswerName(name)]).toEqual([name, true, false]);
    }
    for (const not of [undefined, null, 7, {}, ['a-1-00000000'], '', 'a-', 'a-0-00000000', 'a-01-00000000', 'a-1-0000000', 'a-1-000000000', 'a-1-0000000G',
      'a-1-0000000A', 'A-1-00000000', 'o-00000000', ' a-1-00000000', 'a-1-00000000 ', 'a-1-00000000\n', 'a-12345678901234567-00000000',
      answerName({ ok: true })]) expect([not, isEarlierAnswerName(not)]).toEqual([not, false]);
    const long = `a-${'9'.repeat(2_000_000)}`;
    const started = performance.now();
    for (let n = 0; n < 1_000; n += 1) expect(isEarlierAnswerName(long)).toBe(false);
    expect(performance.now() - started).toBeLessThan(1_000);
  });

  it('the sentence for a 3.x name says what is true of it, and prints the name whole', () => {
    expect(earlierAnswerName('a-48-ababcc1e')).toBe(
      'The reply is a delta whose `since.madeFrom`, "a-48-ababcc1e", is an answer name made by an earlier version of this library (3.x), ' +
      'which this version never compares with an answer, so it cannot tell which answer the reply was made from.');
    expect(earlierAnswerName('a-9007199254740991-0123abcd')).toContain('"a-9007199254740991-0123abcd"');
  });

  it('a name of this form is printed whole in a sentence; any other value is quoted and cut as untrusted text', () => {
    const name = answerName({ ok: true });
    expect(name.length).toBeGreaterThan(QUOTED_CHARACTERS);
    expect(printedName(name)).toBe(`"${name}"`);
    expect(printedName(name.toUpperCase())).toBe(`"${name.toUpperCase().slice(0, QUOTED_CHARACTERS)}" (the first ${QUOTED_CHARACTERS} of 73 characters)`);
    expect(printedName(7)).toBe('a value that is not a string');
    expect(printedName('a\nb')).toBe('"a\\nb"');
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
