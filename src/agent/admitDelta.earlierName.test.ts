/**
 * A 3.x ANSWER NAME AT THE DOOR — refused in one sentence that says so, never compared, never read as "another answer".
 *
 * 3.x wrote `since.madeFrom` as `a-<length>-<8 hex>` (FNV-1a, 32 bits). 4.0 writes `a-sha256:<64 hex>`. A delta stored or
 * in flight from a 3.x port reaches a 4.0 door with the old form.
 *
 * | # | the delta's `since.madeFrom`                                     | held                                  | door      | 3.x                         | 4.0                                                     |
 * |---|------------------------------------------------------------------|---------------------------------------|-----------|-----------------------------|---------------------------------------------------------|
 * | 1 | the 3.x name of exactly the held answer (an honest 3.x delta)    | the answer it was made from           | ordinary  | ok                          | refused: "made by an earlier version" + ask again       |
 * | 2 | the same                                                         | the answer it was made from           | budgeted  | ok                          | refused: the same first sentence + that form's advice   |
 * | 3 | a 3.x name of another answer                                     | anything (an answer, nothing, a refusal) | ordinary | refused: another name     | refused: "made by an earlier version", not "another"    |
 * | 4 | the same                                                         | the complete answer                   | budgeted  | refused: does not match     | refused: "made by an earlier version", not "does not match" |
 * | 5 | GENERATED: any string of the 3.x form                            | the answer it was made from           | both      | compared                    | refused in the earlier-name sentence, every one          |
 * | 6 | neither form (`a-sha256:` cut short, upper case, `a-0-…`, …)     | the answer it was made from           | both      | not a name                  | not a name: the sentence each form gave before           |
 * | 7 | the advice followed: ask again with no arguments                 | the answer held                       | both      | —                           | the whole answer is admitted (it carries no name)        |
 *
 * The budgeted form checks the name last, after session and position, as it checks every name; the ordinary form
 * checks it where it checks that the name is a name, before anything held is read.
 */
import { describe, it, expect } from 'vitest';
import { applySurfaceDelta, buildDashboard, vizAsTools } from './index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { oldCheck } from '../../test/historical-names/index.mjs';
import { stableJson } from '../source/stableJson.js';
import { DELIVERY_KEYS, answerName } from './answerName.js';
import { doorSentence } from './overviewBudget/doorRefusal.js';
import { act, auditWalk, basisOf, here, text, BAND, PICK, type Answer } from './admitDelta.coverage.helpers.js';

const FIRST = (name: string): string =>
  `The reply is a delta whose \`since.madeFrom\`, "${name}", is an answer name made by an earlier version of this library (3.x), ` +
  'which this version never compares with an answer, so it cannot tell which answer the reply was made from.';
const ORDINARY = (name: string): string => `${FIRST(name)} Nothing was applied. Ask again with no arguments and keep that whole answer.`;
const BUDGETED = (name: string): string =>
  `${FIRST(name)} Nothing was applied: ask the port that made the reply again with no arguments and, when that reply is complete, ` +
  'keep the `answer` this door hands back for it.';
/** The words of a comparison: a 3.x name must never reach one. */
const COMPARED = /another name|does not match|not that answer/;

/** The name a 3.x port gave this answer: the length and FNV-1a of the stable text of its content. */
function earlierName(answer: Answer): string {
  const content = Object.fromEntries(Object.entries(answer).filter(([key]) => !DELIVERY_KEYS.has(key)));
  const basis = content['basis'] as Answer;
  content['basis'] = Object.fromEntries(Object.entries(basis).filter(([key]) => key !== 'readPosition'));
  const stable = stableJson(content);
  return `a-${stable.length}-${oldCheck(stable)}`;
}
const withName = (delta: Answer, madeFrom: unknown): Answer => ({ ...delta, since: { ...(delta['since'] as Answer), madeFrom } });

async function budgetedWalk(): Promise<{ held: Answer; delta: Answer; port: ReturnType<typeof vizAsTools> }> {
  const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
  const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true as const });
  const port = vizAsTools(session, { overviewMaxBytes: 200_000, readPosition: () => grant });
  await act(port, 'viz.dispatch', PICK);
  const held = await here(port);
  await act(port, 'viz.dispatch', BAND);
  const delta = await here(port, { since: basisOf(held)['readPosition'] });
  expect([held['overviewCoverage'], delta['overviewCoverage']]).toEqual(['complete', 'delta']);
  return { held, delta, port };
}
const budgeted = { budgetedOverview: true } as const;

describe('a 3.x name on `since.madeFrom` is refused at both doors, in a sentence that says it is from an earlier version', () => {
  it('1, 3 · the ordinary door: the honest 3.x name of the held answer, and one of another answer, whatever is held', async () => {
    const { port, a, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const honest = earlierName(b);
    expect(honest).toMatch(/^a-[1-9][0-9]*-[0-9a-f]{8}$/);
    // the delta this release serves names the same answer in the new form, and is admitted
    expect(text(applySurfaceDelta(b, delta))).toBe(text({ ok: true, answer: await here(port) }));
    for (const name of [honest, earlierName(a), 'a-1-00000000']) {
      for (const held of [b, a, undefined as unknown as Answer, { ok: false }]) {
        const result = applySurfaceDelta(held, withName(delta, name));
        expect([name, result]).toEqual([name, { ok: false, detail: ORDINARY(name) }]);
        expect(ORDINARY(name)).not.toMatch(COMPARED);
      }
    }
  });

  it('2, 4 · the budgeted door: the honest 3.x name of the held answer, and one of another answer', async () => {
    const { held, delta } = await budgetedWalk();
    expect(applySurfaceDelta(held, delta, budgeted)).toMatchObject({ ok: true });
    const honest = earlierName(held);
    for (const name of [honest, 'a-11640-9ce8aaf9']) {
      const result = applySurfaceDelta(held, withName(delta, name), budgeted);
      expect(result).toEqual({ ok: false, detail: BUDGETED(name) });
      expect(result).toEqual({ ok: false, detail: doorSentence({ why: 'earlier-name', name }) });
      expect(BUDGETED(name)).not.toMatch(COMPARED);
    }
  });

  it('5 · GENERATED: every string of the 3.x form, at both doors, gets the earlier-name sentence and nothing else', async () => {
    const { port, b } = await auditWalk();
    const plain = await here(port, { since: b['asOf'] });
    const { held, delta } = await budgetedWalk();
    let seed = 7;
    const next = (): number => { seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0; return seed; };
    const names = Array.from({ length: 300 }, () => {
      const digits = 1 + (next() % 16);
      const length = String(1 + (next() % 9)) + Array.from({ length: digits - 1 }, () => String(next() % 10)).join('');
      const hex = Array.from({ length: 8 }, () => (next() % 16).toString(16)).join('');
      return `a-${length}-${hex}`;
    });
    for (const name of names) {
      expect([name, applySurfaceDelta(b, withName(plain, name))]).toEqual([name, { ok: false, detail: ORDINARY(name) }]);
      expect([name, applySurfaceDelta(held, withName(delta, name), budgeted)]).toEqual([name, { ok: false, detail: BUDGETED(name) }]);
    }
  });

  it('6 · neither form: a malformed name keeps the sentence each form gave before', async () => {
    const { port, b } = await auditWalk();
    const plain = await here(port, { since: b['asOf'] });
    const { held, delta } = await budgetedWalk();
    const real = answerName(b);
    for (const name of [real.slice(0, -1), real.toUpperCase(), `${real}0`, 'a-0-00000000', 'a-01-00000000', 'a-1-0000000', 'a-1-0000000G',
      `a-${'1'.repeat(17)}-00000000`, ' a-1-00000000', 'a-1-00000000\n', 'a-sha256:00000000', 'r-1-00000000']) {
      const ordinary = applySurfaceDelta(b, withName(plain, name));
      expect(ordinary.ok).toBe(false);
      expect(!ordinary.ok && ordinary.detail).toContain('not the name of the answer it was made from');
      expect(!ordinary.ok && ordinary.detail).not.toContain('earlier version');
      expect(applySurfaceDelta(held, withName(delta, name), budgeted)).toEqual({ ok: false, detail: doorSentence({ why: 'shape', field: 'since' }) });
    }
  });

  it('7 · the advice, followed: the whole answer a port serves carries no name and is admitted at both doors', async () => {
    const { port, b } = await auditWalk();
    const whole = await here(port);
    expect(whole).not.toHaveProperty('since');
    expect(applySurfaceDelta(b, whole)).toEqual({ ok: true, answer: whole });
    const { held, port: bounded } = await budgetedWalk();
    const complete = await here(bounded);
    expect(complete['overviewCoverage']).toBe('complete');
    expect(applySurfaceDelta(held, complete, budgeted)).toMatchObject({ ok: true });
  });
});
