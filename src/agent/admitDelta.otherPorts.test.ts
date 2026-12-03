/** Cases l and m of the table in `admitDelta.test.ts`: replies and held answers of ports that are not ordinary. */
import { describe, it, expect } from 'vitest';
import { buildDashboard, vizAsTools, applySurfaceDelta, openWalkSelectionReader } from './index.js';
import type { InteractionSession } from '../session/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { edges, selectWalk, walkSession } from './walkSelection/fixture.coverage.helpers.js';
import { act, basisOf, here, refusedWith, text, BAND, type Answer } from './admitDelta.coverage.helpers.js';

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
});
