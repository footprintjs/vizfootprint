/**
 * THE JUDGE BENEATH `prepare` — `./refusalNow.ts`, asked directly. What a call of the agent port gets of it:
 * `../../../agent/judged.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../../../def/index.js';
import type { InteractionSession } from '../../index.js';
import { makeDashboardDef } from '../../dashboard.fixture.js';
import { everythingOf } from '../../everything.coverage.helpers.js';
import { refusalNow, type Asks, type RefusalNowOwner } from '../../refusalNow.js';

type Answer = { readonly ok?: unknown };
const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const fresh = (): InteractionSession => buildDashboard(makeDashboardDef()).createSession();
const judged = <A extends Answer>(session: InteractionSession, asks: Asks<A>) => (session as InteractionSession & RefusalNowOwner)[refusalNow](asks);
const pick = (viewId: string) => ({ verb: 'select', viewId, field: 'category', value: 'Formal', cause }) as const;
const landsIn = async (session: InteractionSession, path: string): Promise<void> => {
  const landed = await session.dispatch(pick('bar'), { as: 'user' });
  session.newPathAt((landed as { commit: { id: string } }).commit.id, path, 'user');
  await session.dispatch({ ...pick('bar'), value: 'Work' }, { as: 'user' });
  session.switchPath('main', 'user');
};

describe('the refusal that a call would meet now', () => {
  it('is asked for twice: with a yes and without a trace, then as the call stands, on the record', async () => {
    const session = fresh();
    const yeses: boolean[] = [];
    const refusal = await judged(session, async (on, withYes) => {
      yeses.push(withYes);
      expect(session.gaps()).toEqual([]);
      return on.dispatch(pick('ghost'));
    });
    expect(yeses).toEqual([true, false]);
    expect(refusal).toMatchObject({ ok: false, rejection: { code: 'needs-view' } });
    expect(session.gaps()).toEqual([(refusal as { rejection: unknown }).rejection]);
  });

  it.each<[string, Asks<Answer>]>([
    ['an act that would land', (on) => on.dispatch(pick('bar'))],
    ['an adopt that would land', (on) => on.adoptPath('side', { as: 'user' })],
    ['a read, which has nothing to land', async (on) => ({ ok: true, views: (await on.overview()).views.length })],
    ['an answer that says neither', async () => ({})],
    ['a call that throws: its land throws it too', () => Promise.reject(new Error('broken'))],
  ])('is none for %s, and nothing changed', async (_what, asks) => {
    const session = fresh();
    await landsIn(session, 'side');
    const before = everythingOf(session);
    expect(await judged(session, asks)).toBeUndefined();
    expect(everythingOf(session)).toEqual(before);
  });

  it('is told, and is none, on a session whose members the page made read-only', async () => {
    const session = fresh();
    for (const [name, value] of Object.entries({ dispatch: () => Promise.reject(new Error('the page has its own door')), onSessionChange: undefined }))
      Object.defineProperty(session, name, { value });
    const before = everythingOf(session);
    expect(await judged(session, (on) => on.dispatch(pick('bar')))).toBeUndefined();
    expect(everythingOf(session)).toEqual(before);
    expect(await judged(session, (on) => on.dispatch(pick('ghost')))).toMatchObject({ ok: false, rejection: { code: 'needs-view' } });
  });

  it('is none when the call could land by the time it is asked again, and the first refusal is on no record', async () => {
    const session = fresh();
    await landsIn(session, 'side');
    const before = everythingOf(session);
    let name = 'not yet';
    expect(await judged(session, async (on) => {
      const answer = await on.adoptPath(name, { as: 'user' });
      name = 'side';
      return answer;
    })).toBeUndefined();
    expect(everythingOf(session)).toEqual(before);
  });
});
