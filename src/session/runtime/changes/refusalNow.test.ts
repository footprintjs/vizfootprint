/**
 * THE JUDGE BENEATH `prepare` — `./refusalNow.ts`, asked directly. What a call of the agent port gets of it:
 * `../../../agent/judged.test.ts`.
 */
import { describe, expect, it, vi } from 'vitest';
import { buildDashboard } from '../../../def/index.js';
import type { InteractionSession } from '../../index.js';
import { clearAllAction } from '../../clearAll.js';
import { makeDashboardDef } from '../../dashboard.fixture.js';
import type { LiveSession } from '../state.js';
import { functionsOf } from './refusalNow.js';
import { everythingOf } from '../../everything.coverage.helpers.js';
import { refusalNow, type Asks } from '../../refusalNow.js';

type Answer = { readonly ok?: unknown };
const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const fresh = (): InteractionSession => buildDashboard(makeDashboardDef()).createSession();
const pick = (viewId: string) => ({ verb: 'select', viewId, field: 'category', value: 'Formal', cause }) as const;
const landsIn = async (session: InteractionSession, path: string): Promise<void> => {
  const landed = await session.dispatch(pick('bar'), { as: 'user' });
  session.newPathAt((landed as { commit: { id: string } }).commit.id, path, 'user');
  await session.dispatch({ ...pick('bar'), value: 'Work' }, { as: 'user' });
  session.switchPath('main', 'user');
};

it('the functions of a class: its own and the ones it has from another, by a name or a symbol, and no getter is run', () => {
  const secret = Symbol('secret');
  class Base { both() { return 'base'; } base() {} }
  class Own extends Base { override both() { return 'own'; } [secret]() {} get broken(): never { throw new Error('run'); } }
  const written = functionsOf(Own);
  expect(Reflect.ownKeys(written)).toEqual(['both', 'base', secret]);
  expect(written['both']).toBe(Own.prototype.both);
});

describe('the refusal that a call would meet now', () => {
  it('is asked for twice: with a yes and without a trace, then as the call stands, on the record', async () => {
    const session = fresh();
    const yeses: boolean[] = [];
    const refusal = await refusalNow(session, async (on, withYes) => {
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
    expect(await refusalNow(session, asks)).toBeUndefined();
    expect(everythingOf(session)).toEqual(before);
  });

  it('is told, and is none, on a session that the page froze', async () => {
    const session = Object.freeze(fresh());
    const before = everythingOf(session);
    expect(await refusalNow(session, (on) => on.dispatch(pick('bar')))).toBeUndefined();
    expect(everythingOf(session)).toEqual(before);
    expect(await refusalNow(session, (on) => on.dispatch(pick('ghost')))).toMatchObject({ ok: false, rejection: { code: 'needs-view' } });
  });

  it('is asked of no session whose function the page took away', async () => {
    const session = Object.defineProperty(fresh(), 'onSessionChange', { value: undefined });
    const asks = vi.fn((on: InteractionSession) => on.dispatch(pick('ghost')));
    expect(await refusalNow(session, asks)).toBeUndefined();
    expect([asks.mock.calls.length, session.gaps()]).toEqual([0, []]);
  });

  it('is asked of no session on which the page forbids a function, so that even a read of it throws', async () => {
    const session = Object.defineProperty(fresh(), 'replay', { get: () => { throw new Error('The page does not permit a replay.'); } });
    const asks = vi.fn((on: InteractionSession) => on.dispatch(pick('ghost')));
    expect(await refusalNow(session, asks)).toBeUndefined();
    expect([asks.mock.calls.length, session.gaps()]).toEqual([0, []]);
  });

  it('uses up no id of a commit: a clear of two selections is judged, and the next commit has the id that it would have had', async () => {
    const [judged, twin] = [fresh(), fresh()];
    for (const session of [judged, twin]) {
      await session.dispatch(pick('bar'), { as: 'user' });
      await session.dispatch(pick('scatter'), { as: 'user' });
    }
    const clear = clearAllAction(cause);
    expect(await refusalNow(judged, (on) => on.dispatch(clear, { as: 'user' }))).toBeUndefined();
    const [one, other] = [await judged.dispatch(clear, { as: 'user' }), await twin.dispatch(clear, { as: 'user' })];
    expect(one).toMatchObject({ ok: true, commit: { viewId: clear.viewId } });
    expect((one as { commit: { id: string } }).commit.id).toBe((other as { commit: { id: string } }).commit.id);
  });

  it('a door that forgets to say where its judging ends still lands nothing: its commit stops it', async () => {
    const session = fresh();
    const before = everythingOf(session);
    const forgets = vi.fn(async (on: InteractionSession) => {
      (on as LiveSession).openPublication().commit({ viewId: 'bar', kind: 'point', field: 'category', value: 'Formal', cause } as never);
      return { ok: false };
    });
    expect(await refusalNow(session, forgets)).toBeUndefined();
    expect([forgets.mock.calls.length, everythingOf(session)]).toEqual([1, before]);
  });

  it('what a door writes before its act lands stays with the one that judges', async () => {
    const session = fresh() as LiveSession;
    const [module, own] = [{} as never, { module: {} as never, actor: 'user' as const, ended: false }];
    session.broughtBy.set('mine', own);
    await refusalNow(session, async (on) => {
      const judging = on as LiveSession;
      judging.localAnalyses.set('new', module);
      judging.localDeclaredBy.set('new', null);
      judging.broughtBy.get('mine')!.ended = true;
      return {};
    });
    expect([session.localAnalyses.has('new'), session.localDeclaredBy.has('new'), own.ended]).toEqual([false, false, false]);
  });

  it('a door that the page puts on the session meanwhile is not called: the act that is judged ends at the library\'s own', async () => {
    const session = fresh();
    const door = vi.fn(session.dispatch.bind(session));
    const answer = await refusalNow(session, async (on) => {
      session.dispatch = door;
      return on.dispatch(pick('bar'));
    });
    expect([answer, door.mock.calls.length, session.log.records]).toEqual([undefined, 0, []]);
  });

  it('is none when the call could land by the time it is asked again, and the first refusal is on no record', async () => {
    const session = fresh();
    await landsIn(session, 'side');
    const before = everythingOf(session);
    let name = 'not yet';
    expect(await refusalNow(session, async (on) => {
      const answer = await on.adoptPath(name, { as: 'user' });
      name = 'side';
      return answer;
    })).toBeUndefined();
    expect(everythingOf(session)).toEqual(before);
  });
});
