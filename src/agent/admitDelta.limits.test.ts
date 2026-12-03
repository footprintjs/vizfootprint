/**
 * Case q of the table in `admitDelta.test.ts`: what the door still admits and should not.
 *
 * A port opened without a read grant names the cursor, and it remembers the answers it served at
 * its last four positions (`overviewReader.ts · OverviewMemo`). Three ways two different answers
 * come to carry one position, each pinned here as it is today. For the one-port way, every act
 * that puts the cursor back on a commit counts: a fork, a new path, a discard, a path switch, a
 * seek in the host.
 */
import { describe, it, expect } from 'vitest';
import { buildDashboard, vizAsTools, applySurfaceDelta } from './index.js';
import type { VizToolsPort } from './index.js';
import type { InteractionSession } from '../session/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { act, basisOf, here, text, BAND, PICK, REBIND, type Answer } from './admitDelta.coverage.helpers.js';

describe('q · KNOWN LIMIT: without a read grant a position names the cursor, not the answer', () => {
  it('two ports: two answers read at one cursor through two ports of one session are not told apart (case o: a read grant tells them apart)', async () => {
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
    // one port that still remembers the position saw both answers there, and serves the whole answer instead of a delta
    const alone = vizAsTools(session);
    const seenEarly = await here(alone);
    await act(alone, 'viz.bookmark', { label: 'again' });
    await here(alone);
    expect((await here(alone, { since: seenEarly['asOf'] }))['since']).toMatchObject({ served: 'full', reason: 'not-held' });
  });

  /** One port: read at a commit, read at `between` other positions, move the answer beside the log, come back to that commit, read again. */
  async function oneForgetfulPort(between: number, way: Way): Promise<{ port: VizToolsPort; early: Answer; late: Answer }> {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const port = vizAsTools(session);
    const first = (await port.call('viz.dispatch', PICK)) as { ok: boolean; commit: { id: string } };
    expect(first.ok).toBe(true);
    await way.before?.(port, first.commit.id, session);
    const early = await here(port);
    for (let n = 0; n < between; n += 1) {
      await act(port, 'viz.dispatch', { ...BAND, range: [10 + n, 200 + n] });
      await here(port);
    }
    await act(port, 'viz.bookmark', { label: 'moves the answer, not the cursor' });
    expect(((await port.call('viz.compare', { a: 'nope', b: 'main' })) as { ok: boolean }).ok).toBe(false); // a gap row
    await way.back(port, first.commit.id, session);
    const late = await here(port);
    expect([late['asOf'], late['since']]).toEqual([early['asOf'], undefined]);
    expect([early['bookmarks'], early['gaps'], late['bookmarks'], late['gaps']]).toMatchObject([{ length: 0 }, 0, { length: 1 }, 1]);
    return { port, early, late };
  }
  type Step = (port: VizToolsPort, commitId: string, session: InteractionSession) => Promise<void>;
  /** One way back to the commit: `back` puts the cursor there again; `before` is what the way needs in place before the first read. */
  type Way = { readonly before?: Step; readonly back: Step };
  const BACK: Readonly<Record<string, Way>> = {
    'a fork': { back: (port, commitId) => act(port, 'viz.fork', { fromCommitId: commitId }) },
    'a new path': { back: (port, commitId) => act(port, 'viz.paths', { action: 'new', commitId, name: 'side' }) },
    'a discard': { back: (port, commitId) => act(port, 'viz.paths', { action: 'discard', commitId }) },
    'a path switch': {
      // a second path whose tip is that commit, made before the first read; the first read is on `main` again
      before: async (port, commitId) => {
        await act(port, 'viz.paths', { action: 'new', commitId, name: 'side' });
        await act(port, 'viz.paths', { action: 'switch', name: 'main' });
      },
      back: (port) => act(port, 'viz.paths', { action: 'switch', name: 'side' }),
    },
    'a seek in the host': { back: async (_port, commitId, session) => { session.seek(commitId); } },
  };

  for (const [way, comeBack] of Object.entries(BACK)) {
    it(`one port, by ${way}: after four other positions it has forgotten the first answer at that cursor, and the door admits a delta over it`, async () => {
      const { port, early, late } = await oneForgetfulPort(4, comeBack);
      await act(port, 'viz.dispatch', BAND);
      // the port holds one answer at that cursor now, the later one, and computes the delta from it
      const delta = await here(port, { since: late['asOf'] });
      expect(delta['since']).toEqual({ requested: late['asOf'], served: 'delta' });
      expect(delta['omitted']).toEqual(expect.arrayContaining([{ part: 'bookmarks', reason: 'unchanged-since' }, { part: 'gaps', reason: 'unchanged-since' }]));
      const truth = await here(port);
      expect(text(applySurfaceDelta(late, delta))).toBe(text({ ok: true, answer: truth }));
      // THE LIMIT: the earlier answer names the same position, so the door admits the delta over it too
      const mixed = applySurfaceDelta(early, delta);
      expect(mixed.ok && [mixed.answer['bookmarks'], mixed.answer['gaps']]).toMatchObject([{ length: 0 }, 0]);
      expect([truth['bookmarks'], truth['gaps']]).toMatchObject([{ length: 1 }, 1]);
    });

    it(`one port, by ${way}: after three other positions it still remembers, and serves the whole answer instead of a delta`, async () => {
      const { port, early, late } = await oneForgetfulPort(3, comeBack);
      await act(port, 'viz.dispatch', BAND);
      const reply = await here(port, { since: late['asOf'] });
      expect(reply['since']).toMatchObject({ served: 'full', reason: 'not-held' });
      expect(text(applySurfaceDelta(early, reply))).toBe(text({ ok: true, answer: await here(port) }));
    });
  }

  it('two dashboards: built from one definition they name their sessions, revisions and cursors alike', async () => {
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
