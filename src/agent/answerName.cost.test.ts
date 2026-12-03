/**
 * HOW OFTEN AN ANSWER IS NAMED — the cost row of the pull request, as a test.
 *
 * Naming reads a whole answer (a stable text and one hash over it), so it is paid only where a delta is: never when a
 * whole answer is served, once by an ordinary port per delta it serves, twice by a budgeted port (once for the name
 * and once in its own check of the delta it is about to send), and once by either form of the door, as its last
 * check, for a delta that passed every other one.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./answerName.js', async (original) => {
  const real = await original<typeof import('./answerName.js')>();
  return { ...real, answerName: vi.fn(real.answerName) };
});

import { buildDashboard, vizAsTools, applySurfaceDelta } from './index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { answerName } from './answerName.js';
import { act, basisOf, here, BAND, PICK, REBIND } from './admitDelta.coverage.helpers.js';

const named = vi.mocked(answerName);
const count = async <T>(work: () => T | Promise<T>): Promise<{ result: T; times: number }> => {
  const before = named.mock.calls.length;
  const result = await work();
  return { result, times: named.mock.calls.length - before };
};

describe('how often an answer is named', () => {
  beforeEach(() => { named.mockClear(); });

  it('an ordinary port: never for a whole answer, once per delta; the door: once, and only as its last check', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const grant = Object.freeze({ session, reader: 'reader', revision: session.revision });
    for (const [port, positionOf] of [
      [vizAsTools(session), (answer: Record<string, unknown>) => answer['asOf']],
      [vizAsTools(session, { readPosition: () => grant }), (answer: Record<string, unknown>) => basisOf(answer)['readPosition']],
    ] as const) {
      const older = await count(() => here(port));
      await act(port, 'viz.dispatch', PICK);
      const whole = await count(() => here(port));
      const partial = await count(() => here(port, { of: ['asOf'] }));
      const miss = await count(() => here(port, { since: 'o-00000000' }));
      expect([older.times, whole.times, partial.times, miss.times]).toEqual([0, 0, 0, 0]);

      await act(port, 'viz.dispatch', BAND);
      const delta = await count(() => here(port, { since: positionOf(whole.result) }));
      expect(delta.result['since']).toMatchObject({ served: 'delta' });
      expect(delta.times).toBe(1);

      // the door: a whole reply is taken without a name; a delta refused by an earlier check is refused without one
      expect((await count(() => applySurfaceDelta(whole.result, whole.result))).times).toBe(0);
      const wrongPosition = await count(() => applySurfaceDelta(older.result, delta.result));
      expect([wrongPosition.result.ok, wrongPosition.times]).toEqual([false, 0]);
      const applied = await count(() => applySurfaceDelta(whole.result, delta.result));
      expect([applied.result.ok, applied.times]).toEqual([true, 1]);
    }
  });

  it('a budgeted port: never for a complete or a partial reply, twice per delta; its form of the door: once', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true as const });
    const port = vizAsTools(session, { overviewMaxBytes: 200_000, readPosition: () => grant });
    const strict = { budgetedOverview: true } as const;
    const complete = await count(() => here(port));
    const partial = await count(() => here(port, { of: ['asOf'] }));
    expect([complete.result['overviewCoverage'], complete.times, partial.result['overviewCoverage'], partial.times]).toEqual(['complete', 0, 'partial', 0]);
    await act(port, 'viz.dispatch', REBIND);
    const delta = await count(() => here(port, { since: basisOf(complete.result)['readPosition'] }));
    expect([delta.result['overviewCoverage'], delta.times]).toEqual(['delta', 2]);
    expect((await count(() => applySurfaceDelta(undefined, complete.result, strict))).times).toBe(0);
    const applied = await count(() => applySurfaceDelta(complete.result, delta.result, strict));
    expect([applied.result.ok, applied.times]).toEqual([true, 1]);
  });
});
