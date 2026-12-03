/** Case q of the table in `admitDelta.test.ts`: what the door still admits and should not. */
import { describe, it, expect } from 'vitest';
import { buildDashboard, vizAsTools, applySurfaceDelta } from './index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { act, basisOf, here, text, BAND, PICK, REBIND } from './admitDelta.coverage.helpers.js';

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
