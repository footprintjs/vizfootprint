/**
 * A 3.x REVISION ON AN ANSWER'S BASIS, AT THE DELTA DOOR — refused in one
 * sentence that says so, never compared, never read as "another revision".
 *
 * 3.x wrote `basis.revision` as `r-<8 hex>`; 4.0 writes `r-sha256:<64 hex>`. An answer kept from a 3.x port meets a
 * delta of a 4.0 port (or the reverse) only across an upgrade; the 3.x value is the one 3.2.0 made for the same def.
 *
 * | # | reply's `basis.revision` | held answer's `basis.revision` | door | 3.x | 4.0 |
 * |---|---|---|---|---|---|
 * | 1 | this release's | 3.x | ordinary | compared: "another revision", refused | refused: "The answer you hold names its definition by … (3.x)" + ask again |
 * | 2 | 3.x (a 4.0 `madeFrom`) | this release's | ordinary | compared, refused | refused: "The reply names its definition by … (3.x)" |
 * | 3 | 3.x | 3.x (equal) | ordinary | compared equal, went on | refused: the reply's 3.x sentence |
 * | 4 | the same three | | budgeted | compared | the same first sentence + that form's advice |
 * | 5 | a real 3.x pair: 3.x revision and a 3.x `madeFrom` | 3.x | ordinary / budgeted | applied | the earlier-NAME sentence (checked first there) / the revision sentence (checked before the name there): both say 3.x, neither compares |
 * | 6 | GENERATED: any `r-<8 hex>` on either side | | both | compared | the 3.x sentence, every one |
 * | 7 | neither form (cut short, upper case, a read position) | | both | compared | compared, as before: "another revision", printed through the 60-character quoting |
 * | 8 | the advice followed: ask again with no arguments | | both | — | the whole answer is admitted over the 3.x held answer |
 * | 9 | two revisions of this release that differ | | both | — | compared: each printed whole (73 characters), not cut at 60 |
 */
import { describe, expect, it } from 'vitest';
import { applySurfaceDelta, buildDashboard, vizAsTools } from './index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { revision3x } from '../def/revision.coverage.helpers.js';
import { act, auditWalk, here, BAND, PICK, type Answer } from './admitDelta.coverage.helpers.js';

const OLD = revision3x(makeDashboardDef());
const FIRST = (side: 'The reply' | 'The answer you hold', revision: string): string =>
  `${side} names its definition by the revision "${revision}", which an earlier version of this library (3.x) wrote. ` +
  'This version never compares such a revision with a revision, so it cannot tell whether the reply and the answer you hold come from one definition.';
const ORDINARY = (side: 'The reply' | 'The answer you hold', revision: string): string =>
  `${FIRST(side, revision)} Nothing was applied. Ask again with no arguments and keep that whole answer.`;
const BUDGETED = (side: 'The reply' | 'The answer you hold', revision: string): string =>
  `${FIRST(side, revision)} Nothing was applied: ask the port that made the reply again with no arguments and, when that reply is complete, ` +
  'keep the `answer` this door hands back for it.';
/** The words of a comparison: a 3.x revision must never reach one. */
const COMPARED = /another (name|revision)|does not match|applies only to an answer of the/;
const budgeted = { budgetedOverview: true } as const;

const withRevision = (answer: Answer, revision: unknown): Answer => ({ ...answer, basis: { ...(answer['basis'] as Answer), revision } });
const detailOf = (result: ReturnType<typeof applySurfaceDelta>): string => (result.ok ? 'admitted' : result.detail);

async function ordinaryWalk(): Promise<{ held: Answer; delta: Answer; port: ReturnType<typeof vizAsTools> }> {
  const { port, b } = await auditWalk();
  return { held: b, delta: await here(port, { since: b['asOf'] }), port };
}

async function budgetedWalk(): Promise<{ held: Answer; delta: Answer; port: ReturnType<typeof vizAsTools> }> {
  const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
  const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true as const });
  const port = vizAsTools(session, { overviewMaxBytes: 200_000, readPosition: () => grant });
  await act(port, 'viz.dispatch', PICK);
  const held = await here(port);
  await act(port, 'viz.dispatch', BAND);
  const delta = await here(port, { since: (held['basis'] as Answer)['readPosition'] });
  expect([held['overviewCoverage'], delta['overviewCoverage']]).toEqual(['complete', 'delta']);
  return { held, delta, port };
}

describe('a 3.x revision on either basis is refused at both doors, never compared', () => {
  it('1, 2, 3 · the ordinary door', async () => {
    const { held, delta } = await ordinaryWalk();
    expect(OLD).toBe('r-71db458e');
    expect(applySurfaceDelta(held, delta)).toMatchObject({ ok: true });
    expect(detailOf(applySurfaceDelta(withRevision(held, OLD), delta))).toBe(ORDINARY('The answer you hold', OLD));
    expect(detailOf(applySurfaceDelta(held, withRevision(delta, OLD)))).toBe(ORDINARY('The reply', OLD));
    expect(detailOf(applySurfaceDelta(withRevision(held, OLD), withRevision(delta, OLD)))).toBe(ORDINARY('The reply', OLD));
    expect(ORDINARY('The reply', OLD)).not.toMatch(COMPARED);
  });

  it('4 · the budgeted door', async () => {
    const { held, delta } = await budgetedWalk();
    expect(applySurfaceDelta(held, delta, budgeted)).toMatchObject({ ok: true });
    expect(detailOf(applySurfaceDelta(withRevision(held, OLD), delta, budgeted))).toBe(BUDGETED('The answer you hold', OLD));
    expect(detailOf(applySurfaceDelta(held, withRevision(delta, OLD), budgeted))).toBe(BUDGETED('The reply', OLD));
    expect(detailOf(applySurfaceDelta(withRevision(held, OLD), withRevision(delta, OLD), budgeted))).toBe(BUDGETED('The reply', OLD));
    expect(BUDGETED('The reply', OLD)).not.toMatch(COMPARED);
  });

  it('5 · a real 3.x pair (both revisions and the name 3.x): each form says 3.x, and neither compares', async () => {
    const plain = await ordinaryWalk();
    const ordinary = detailOf(applySurfaceDelta(withRevision(plain.held, OLD),
      withRevision({ ...plain.delta, since: { ...(plain.delta['since'] as Answer), madeFrom: 'a-11640-9ce8aaf9' } }, OLD)));
    expect(ordinary).toContain('is an answer name made by an earlier version of this library (3.x)');
    const bounded = await budgetedWalk();
    const result = detailOf(applySurfaceDelta(withRevision(bounded.held, OLD),
      withRevision({ ...bounded.delta, since: { ...(bounded.delta['since'] as Answer), madeFrom: 'a-11640-9ce8aaf9' } }, OLD), budgeted));
    expect(result).toBe(BUDGETED('The reply', OLD));
    for (const words of [ordinary, result]) expect(words).not.toMatch(COMPARED);
  });

  it('6 · GENERATED: every `r-<8 hex>` on either side, at both doors, gets the 3.x sentence and nothing else', async () => {
    const plain = await ordinaryWalk();
    const bounded = await budgetedWalk();
    let seed = 11;
    const next = (): number => { seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0; return seed; };
    for (let i = 0; i < 200; i++) {
      const revision = `r-${Array.from({ length: 8 }, () => (next() % 16).toString(16)).join('')}`;
      expect(detailOf(applySurfaceDelta(withRevision(plain.held, revision), plain.delta))).toBe(ORDINARY('The answer you hold', revision));
      expect(detailOf(applySurfaceDelta(plain.held, withRevision(plain.delta, revision)))).toBe(ORDINARY('The reply', revision));
      expect(detailOf(applySurfaceDelta(withRevision(bounded.held, revision), bounded.delta, budgeted))).toBe(BUDGETED('The answer you hold', revision));
      expect(detailOf(applySurfaceDelta(bounded.held, withRevision(bounded.delta, revision), budgeted))).toBe(BUDGETED('The reply', revision));
    }
  });

  it('7 · neither form is compared as before: "another revision", the value quoted and cut like untrusted text', async () => {
    const plain = await ordinaryWalk();
    const bounded = await budgetedWalk();
    for (const revision of ['r-71DB458E', 'r-71db458', 'r-71db458e0', 'r-00000000-0000-4000-8000-000000000000', (plain.held['basis'] as Answer)['revision'] + 'x']) {
      const ordinary = detailOf(applySurfaceDelta(withRevision(plain.held, revision), plain.delta));
      expect(ordinary).toContain('A delta applies only to an answer of the session that made it.');
      expect(ordinary).not.toContain('earlier version');
      const result = detailOf(applySurfaceDelta(withRevision(bounded.held, revision), bounded.delta, budgeted));
      expect(result).toContain('A delta applies only to an answer of the revision that made it.');
      expect(result).not.toContain('earlier version');
    }
    // a value past 60 characters that is not a revision of this release is cut, as all untrusted text is
    const long = `${(plain.held['basis'] as Answer)['revision'] as string}x`;
    expect(detailOf(applySurfaceDelta(withRevision(plain.held, long), plain.delta))).not.toContain(long);
  });

  it('8 · the advice, followed: the whole answer a port serves is admitted over the 3.x held answer at both doors', async () => {
    const plain = await ordinaryWalk();
    const whole = await here(plain.port);
    expect(applySurfaceDelta(withRevision(plain.held, OLD), whole)).toEqual({ ok: true, answer: whole });
    const bounded = await budgetedWalk();
    const complete = await here(bounded.port);
    expect(applySurfaceDelta(withRevision(bounded.held, OLD), complete, budgeted)).toMatchObject({ ok: true });
  });

  it('9 · two revisions of this release that differ are compared, and each is printed whole', async () => {
    const plain = await ordinaryWalk();
    const mine = (plain.held['basis'] as Answer)['revision'] as string;
    const other = mine.replace(/.$/, (last) => (last === '0' ? '1' : '0'));
    const words = detailOf(applySurfaceDelta(withRevision(plain.held, other), plain.delta));
    expect(words).toContain(`revision "${mine}", and the answer you hold names session`);
    expect(words).toContain(`revision "${other}". A delta applies only to an answer of the session that made it.`);
  });
});
