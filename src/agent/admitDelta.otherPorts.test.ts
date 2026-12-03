/** Cases l, l' and m of the table in `admitDelta.test.ts`: replies and held answers that carry `overviewCoverage`. */
import { describe, it, expect } from 'vitest';
import { buildDashboard, vizAsTools, applySurfaceDelta, openWalkSelectionReader } from './index.js';
import type { InteractionSession } from '../session/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { edges, selectWalk, walkSession } from './walkSelection/fixture.coverage.helpers.js';
import { act, basisOf, here, refusedWith, text, BAND, type Answer } from './admitDelta.coverage.helpers.js';

const strict = { budgetedOverview: true } as const;
const grantFor = (session: InteractionSession) => Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });

/** The whole sentence for a partial reply: it says what the reply is and gives no advice, because there is none to follow. */
const READ_AS_IT_IS = 'A reply with that value is read as it is: neither form of this door makes a whole answer from it. Nothing was applied.';

/** A partial reply is refused in that sentence, and the sentence is true: the budgeted form refuses it too, over anything. */
function readAsItIs(held: Answer, reply: Answer, coverage = '"partial"'): void {
  expect(applySurfaceDelta(held, reply)).toEqual({ ok: false, detail: `The reply carries \`overviewCoverage\`: ${coverage}. ${READ_AS_IT_IS}` });
  for (const base of [held, reply, undefined]) expect(applySurfaceDelta(base, reply, strict).ok).toBe(false);
}

describe('the ordinary door: a reply that carries `overviewCoverage`', () => {
  it('l · `complete` and `delta` come from a port opened with `overviewMaxBytes`: the sentence names the form that reads them, and that form takes them', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const grant = grantFor(session);
    const budgeted = vizAsTools(session, { overviewMaxBytes: 200_000, readPosition: () => grant });
    const complete = await here(budgeted);
    await act(budgeted, 'viz.dispatch', BAND);
    const delta = await here(budgeted, { since: basisOf(complete)['readPosition'] });
    for (const [reply, coverage] of [[complete, 'complete'], [delta, 'delta']] as const) {
      expect(applySurfaceDelta(complete, reply)).toEqual({
        ok: false,
        detail: `The reply carries \`overviewCoverage\`: "${coverage}", which a port opened with \`overviewMaxBytes\` serves and this form of the door does not read. ` +
          'Nothing was applied. The form that reads it is `applySurfaceDelta(held, reply, { budgetedOverview: true })`.',
      });
    }
    // the advice, followed: that form adopts the complete answer and rebuilds from the delta
    expect(applySurfaceDelta(undefined, complete, strict)).toEqual({ ok: true, answer: complete });
    expect(text(applySurfaceDelta(complete, delta, strict))).toBe(text({ ok: true, answer: await here(budgeted) }));
  });

  it('l’ · a partial reply is read as it is: a budgeted port asked with `of`, a port whose answer is over its budget, a walk-selection reader', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const grant = grantFor(session);
    const budgeted = vizAsTools(session, { overviewMaxBytes: 200_000, readPosition: () => grant });
    const complete = await here(budgeted);
    const asked = await here(budgeted, { of: ['asOf'] });
    expect(asked).toMatchObject({ overviewCoverage: 'partial', asOf: complete['asOf'] });
    readAsItIs(complete, asked);

    // a port whose whole answer has never fitted its budget serves partial replies to no arguments and to `since`: it never served a position to ask from
    const small = vizAsTools(session, { overviewMaxBytes: 4000, readPosition: () => grant });
    const over = await here(small);
    expect(over).toMatchObject({ ok: true, overviewCoverage: 'partial', asOf: complete['asOf'] });
    expect((await here(small))['overviewCoverage']).toBe('partial');
    readAsItIs(complete, over);
    readAsItIs(over, await here(small, { since: basisOf(complete)['readPosition'] }));

    // a walk-selection reader answers with one part, nothing on `omitted` and no `since`
    const walked = walkSession();
    await selectWalk(walked);
    const walkGrant = Object.freeze({ session: walked, reader: 'local reader', allows: () => true });
    const reader = openWalkSelectionReader(walked, { currentGrant: () => walkGrant, overviewMaxBytes: 16_000 });
    const walk = (await reader.call('viz.whats_here', JSON.stringify({ of: ['activeSelections'], viewId: edges }))) as Answer;
    expect(Object.keys(walk)).toEqual(['ok', 'overviewCoverage', 'activeSelections']);
    readAsItIs(await here(vizAsTools(walked)), walk);

    // any value that is not `complete` or `delta` is the same case, and is printed cut and escaped
    readAsItIs(complete, { ...complete, overviewCoverage: 'Complete' }, '"Complete"');
    readAsItIs(complete, { ...complete, overviewCoverage: 7 }, 'a value that is not a string');
    readAsItIs(complete, { ...complete, overviewCoverage: undefined }, 'none');
  });
});

describe('the ordinary door: a held answer that carries `overviewCoverage`', () => {
  it('m · it is refused under a delta that carries none, whatever the value, and the reply’s own port gives the way out', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const grant = grantFor(session);
    const ordinary = vizAsTools(session);
    const budgeted = vizAsTools(session, { overviewMaxBytes: 200_000, readPosition: () => grant });
    const held = await here(ordinary);
    const heldComplete = await here(budgeted);
    expect(heldComplete).toMatchObject({ overviewCoverage: 'complete', asOf: held['asOf'] });
    const heldPartial = await here(budgeted, { of: Object.keys(held).filter((key) => key !== 'ok' && key !== 'basis') });
    expect(heldPartial).toMatchObject({ overviewCoverage: 'partial', asOf: held['asOf'] });
    expect(heldPartial['omitted']).toBeUndefined();
    await act(ordinary, 'viz.dispatch', BAND);
    const delta = await here(ordinary, { since: held['asOf'] });
    for (const carrying of [heldComplete, heldPartial, { ...held, overviewCoverage: 'delta' }, { ...held, overviewCoverage: undefined }]) {
      refusedWith(applySurfaceDelta(carrying, delta),
        'The answer you hold carries `overviewCoverage`, which this form of the door does not read, so it cannot tell whether that answer is whole.',
        'Nothing was applied. Ask the port that made the reply again with no arguments and keep that whole answer.');
      // the advice, followed
      const whole = await here(ordinary);
      expect(applySurfaceDelta(carrying, whole)).toEqual({ ok: true, answer: whole });
    }
    expect(text(applySurfaceDelta(held, delta))).toBe(text({ ok: true, answer: await here(ordinary) }));
  });
});
