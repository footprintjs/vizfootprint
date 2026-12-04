/**
 * Case q of the table in `admitDelta.test.ts`: two answers that carry ONE position.
 *
 * A port opened without a read grant names the cursor, and it remembers the answers it served at
 * its last four positions (`overviewReader.ts · OverviewMemo`). Three ways two answers come to carry
 * one position: two ports of one session; one port that forgot the position and came back to it (a
 * fork, a new path, a discard, a path switch, a seek in the host); two dashboards built from one
 * definition. Until a delta named its base the door admitted a delta over either answer, and over
 * the wrong one it answered `ok` with a stale part.
 *
 * Now, for each of the three: the held answer whose content differs from the delta's base is
 * refused, an answer of equal content is admitted whichever port served it, and what is admitted is
 * the whole answer the delta's own port serves.
 */
import { describe, it, expect } from 'vitest';
import { buildDashboard, vizAsTools, applySurfaceDelta } from './index.js';
import type { VizToolsPort } from './index.js';
import type { InteractionSession } from '../session/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { answerName } from './answerName.js';
import { act, basisOf, here, text, BAND, PICK, REBIND, type Answer } from './admitDelta.coverage.helpers.js';

/** The door's whole sentence for a held answer that shares the delta's position and is not its base. */
const anotherAnswer = (delta: Answer): string => {
  const since = delta['since'] as { requested: string; madeFrom: string };
  return `The reply holds what moved since position "${since.requested}" and names the answer it was made from, "${since.madeFrom}". ` +
    'The answer you hold names that position too, but its content gives another name, so it is not that answer. Nothing was applied. ' +
    'Apply the reply to the answer it was made from, or ask the port that made the reply again with no arguments and keep that whole answer.';
};
/** The parts in which two answers differ. */
const moved = (one: Answer, other: Answer): string[] => Object.keys(other).filter((part) => text(one[part]) !== text(other[part]));

describe('q · two answers at one position: the delta names its base, and the door rebuilds only from that answer', () => {
  it('two ports of one session: the answer read before a bookmark is refused, and the advice of the sentence works', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const first = vizAsTools(session);
    const second = vizAsTools(session);
    await act(first, 'viz.dispatch', PICK);
    const early = await here(first);
    await act(first, 'viz.bookmark', { label: 'moves the answer, not the cursor' });
    const late = await here(second);
    expect(early['asOf']).toBe(late['asOf']);
    expect(moved(early, late)).toEqual(['bookmarks', 'time']);
    await act(first, 'viz.dispatch', BAND);
    // the second port served one answer at that cursor, so it computes a delta from it and names it; `bookmarks` did not move since
    const delta = await here(second, { since: late['asOf'] });
    expect(delta['since']).toEqual({ requested: late['asOf'], served: 'delta', madeFrom: answerName(late) });
    expect(delta['omitted']).toContainEqual({ part: 'bookmarks', reason: 'unchanged-since' });
    // BEFORE: `ok: true` with no bookmark. NOW: refused, in a sentence that names the base
    expect(applySurfaceDelta(early, delta)).toEqual({ ok: false, detail: anotherAnswer(delta) });
    const truth = await here(second);
    expect(truth['bookmarks']).toHaveLength(1);
    // advice 1: apply the reply to the answer it was made from
    expect(text(applySurfaceDelta(late, delta))).toBe(text({ ok: true, answer: truth }));
    // advice 2: ask the port that made the reply again with no arguments and keep that whole answer
    expect(applySurfaceDelta(early, await here(second))).toEqual({ ok: true, answer: truth });
  });

  it('the README example, word for word', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const one = vizAsTools(session);
    const two = vizAsTools(session);
    await act(one, 'viz.dispatch', PICK);
    const early = await here(one);
    // a comparison that is refused files a gap row: the answer moves (`gaps`), the cursor does not
    expect(await one.call('viz.compare', { a: 'no such path', b: 'main' })).toMatchObject({ ok: false });
    const late = await here(two);
    expect([early['asOf'], early['gaps'], late['gaps']]).toEqual([late['asOf'], 0, 1]);
    await act(one, 'viz.dispatch', BAND);
    const delta = await here(two, { since: late['asOf'] });
    expect(delta['since']).toEqual({ requested: 'o-0851b8c9', served: 'delta', madeFrom: 'a-sha256:38b505b6714a7f3082e77831767a2bca70931ffbf467d1918ba80125ad947073' });
    expect(text(applySurfaceDelta(late, delta))).toBe(text({ ok: true, answer: await here(two) }));
    expect(applySurfaceDelta(early, delta)).toEqual({
      ok: false,
      detail: 'The reply holds what moved since position "o-0851b8c9" and names the answer it was made from, "a-sha256:38b505b6714a7f3082e77831767a2bca70931ffbf467d1918ba80125ad947073". ' +
        'The answer you hold names that position too, but its content gives another name, so it is not that answer. Nothing was applied. ' +
        'Apply the reply to the answer it was made from, or ask the port that made the reply again with no arguments and keep that whole answer.',
    });
  });

  it('two ports of one session: with nothing moved in between the two answers are one answer, and either is the base', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const first = vizAsTools(session);
    const second = vizAsTools(session);
    await act(first, 'viz.dispatch', PICK);
    const ofFirst = await here(first);
    const ofSecond = await here(second);
    expect(text(ofFirst)).toBe(text(ofSecond));
    await act(first, 'viz.dispatch', BAND);
    const delta = await here(second, { since: ofSecond['asOf'] });
    expect(delta['since']).toMatchObject({ served: 'delta', madeFrom: answerName(ofFirst) });
    const truth = await here(second);
    for (const held of [ofFirst, ofSecond]) expect(text(applySurfaceDelta(held, delta))).toBe(text({ ok: true, answer: truth }));
  });

  /** One port: read at a commit, read at `between` other positions, optionally move the answer beside the log, come back to that commit, read again. */
  async function oneForgetfulPort(between: number, way: Way): Promise<{ session: InteractionSession; port: VizToolsPort; early: Answer; late: Answer }> {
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
    return { session, port, early, late };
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
    it(`one port, by ${way}: after four other positions it has forgotten the first answer at that cursor, and the door refuses a delta over it`, async () => {
      const { session, port, early, late } = await oneForgetfulPort(4, comeBack);
      // a second port reads the same answer the first one just served: equal content, another port
      const twin = await here(vizAsTools(session));
      expect(text(twin)).toBe(text(late));
      await act(port, 'viz.dispatch', BAND);
      // the port holds one answer at that cursor now, the later one, and computes the delta from it
      const delta = await here(port, { since: late['asOf'] });
      expect(delta['since']).toEqual({ requested: late['asOf'], served: 'delta', madeFrom: answerName(late) });
      expect(delta['omitted']).toEqual(expect.arrayContaining([{ part: 'bookmarks', reason: 'unchanged-since' }, { part: 'gaps', reason: 'unchanged-since' }]));
      const truth = await here(port);
      expect([truth['bookmarks'], truth['gaps']]).toMatchObject([{ length: 1 }, 1]);
      // BEFORE: `ok: true` with no bookmark and no gap. NOW: the earlier answer names the same position and is refused
      expect(applySurfaceDelta(early, delta)).toEqual({ ok: false, detail: anotherAnswer(delta) });
      // the base, and an answer of equal content from another port, are admitted, and the result is the whole answer
      for (const held of [late, twin]) expect(text(applySurfaceDelta(held, delta))).toBe(text({ ok: true, answer: truth }));
      // the other advice of the sentence: the port's whole answer, asked with no arguments
      expect(applySurfaceDelta(early, truth)).toEqual({ ok: true, answer: truth });
    });

    it(`one port, by ${way}: after three other positions it still remembers, and serves the whole answer instead of a delta`, async () => {
      const { port, early, late } = await oneForgetfulPort(3, comeBack);
      await act(port, 'viz.dispatch', BAND);
      const reply = await here(port, { since: late['asOf'] });
      expect(reply['since']).toMatchObject({ served: 'full', reason: 'not-held' });
      expect(text(applySurfaceDelta(early, reply))).toBe(text({ ok: true, answer: await here(port) }));
    });

    it(`one port, by ${way}: the way back itself moves the answer, so the answer read before it is never the base`, async () => {
      // every way back is written on `paths` (and a fork or a seek on `time`): with no bookmark and no gap row the two answers still differ
      const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
      const port = vizAsTools(session);
      const first = (await port.call('viz.dispatch', PICK)) as { commit: { id: string } };
      await comeBack.before?.(port, first.commit.id, session);
      const early = await here(port);
      for (let n = 0; n < 4; n += 1) {
        await act(port, 'viz.dispatch', { ...BAND, range: [10 + n, 200 + n] });
        await here(port);
      }
      await comeBack.back(port, first.commit.id, session);
      const late = await here(port);
      expect(late['asOf']).toBe(early['asOf']);
      expect(moved(early, late)).toEqual(expect.arrayContaining(['paths']));
      await act(port, 'viz.dispatch', BAND);
      const delta = await here(port, { since: late['asOf'] });
      expect(applySurfaceDelta(early, delta)).toEqual({ ok: false, detail: anotherAnswer(delta) });
      expect(text(applySurfaceDelta(late, delta))).toBe(text({ ok: true, answer: await here(port) }));
    });
  }

  it('two dashboards built from one definition: after different acts their answers differ, and the other dashboard’s delta is refused', async () => {
    const one = vizAsTools(buildDashboard(makeDashboardDef()).createSession({ as: 'agent' }));
    const other = vizAsTools(buildDashboard(makeDashboardDef()).createSession({ as: 'agent' }));
    await act(one, 'viz.dispatch', PICK);
    await act(other, 'viz.dispatch', BAND);
    const heldOfOne = await here(one);
    const heldOfOther = await here(other);
    // their sessions, revisions and cursors are named alike
    const { data: _one, ...nameOfOne } = basisOf(heldOfOne);
    const { data: _other, ...nameOfOther } = basisOf(heldOfOther);
    expect(nameOfOne).toEqual(nameOfOther);
    await act(other, 'viz.dispatch', REBIND);
    const delta = await here(other, { since: heldOfOther['asOf'] });
    // BEFORE: `ok: true`, and the result kept this dashboard's selection under the other's position. NOW: refused
    expect(applySurfaceDelta(heldOfOne, delta)).toEqual({ ok: false, detail: anotherAnswer(delta) });
    expect(text(applySurfaceDelta(heldOfOther, delta))).toBe(text({ ok: true, answer: await here(other) }));
  });

  it('two dashboards built from one definition: after the same acts their answers are one answer, and either is the base', async () => {
    const one = vizAsTools(buildDashboard(makeDashboardDef()).createSession({ as: 'agent' }));
    const other = vizAsTools(buildDashboard(makeDashboardDef()).createSession({ as: 'agent' }));
    for (const port of [one, other]) await act(port, 'viz.dispatch', PICK);
    const heldOfOne = await here(one);
    const heldOfOther = await here(other);
    expect(text(heldOfOne)).toBe(text(heldOfOther));
    await act(other, 'viz.dispatch', REBIND);
    const delta = await here(other, { since: heldOfOther['asOf'] });
    // equal content is the same answer, whichever dashboard served it: the result is the other dashboard's whole answer
    expect(text(applySurfaceDelta(heldOfOne, delta))).toBe(text({ ok: true, answer: await here(other) }));
  });
});
