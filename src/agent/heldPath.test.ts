/**
 * A YES TO ADOPT A PATH IS FOR THE STEPS THAT IT HAD when the call was prepared.
 *
 * | meanwhile, with the session back where it stood | `stale()` | a land with a yes          | a land without one |
 * |-------------------------------------------------|-----------|----------------------------|--------------------|
 * | nothing                                         | false     | lands                      | lands              |
 * | another path got the name                       | true      | refused, and nothing lands | adopts that one    |
 * | a person added a step to it                     | true      | refused, and nothing lands | adopts that too    |
 * | the name is gone, or is there only now          | true      | refused, and nothing lands | as it is now       |
 * | it was hidden, or renamed and named back        | false     | lands                      | lands              |
 *
 * Each holds through a port that pages path events too: that one reads its arguments again at the land.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, type DashboardDef } from '../def/index.js';
import type { InteractionSession } from '../session/index.js';
import { vizAsTools, type VizPrepared } from './index.js';

type Ready = Extract<VizPrepared, { status: 'ready' }>;
const KIM = { approval: { by: 'user', approver: 'Kim' } } as const;

const DEF: DashboardDef = {
  data: { sales: { rows: [{ id: 'a', day: 'Mon' }, { id: 'b', day: 'Tue' }, { id: 'c', day: 'Wed' }], key: 'id' } },
  defaultTable: 'sales',
  actors: { bars: { actor: 'user', label: 'Bars' }, dots: { actor: 'user', label: 'Dots' } },
  encodings: ['bars', 'dots'].map((viewId) => ({ viewId, chartKind: 'bar', channels: ['x'], initial: { x: 'day' } })),
};
const click = (on: InteractionSession, viewId: string, value: string) => on.dispatch({ verb: 'select', viewId, field: 'day', value, cause: { requestedBy: 'user', computedBy: 'user' } });

/** Two paths beside the one that the person is on: `side` picked Tue, and `third` picked Wed. */
async function session(): Promise<InteractionSession> {
  const on = buildDashboard(DEF).createSession();
  await click(on, 'bars', 'Mon');
  for (const [name, day] of [['side', 'Tue'], ['third', 'Wed']] as const) {
    on.newPathAt('s1', name);
    await click(on, 'dots', day);
  }
  on.switchPath('main');
  return on;
}

const PORTS: [string, (on: InteractionSession) => Parameters<typeof vizAsTools>[1]][] = [
  ['a plain port', () => ({})],
  ['a port that pages path events', (on) => {
    const grant = Object.freeze({ session: on, reader: 'reader', revision: on.revision, overviewPartSizes: true, pathEvents: true } as const);
    return { overviewMaxBytes: 1_000_000, pathEventPaging: true, readPosition: () => grant };
  }],
];

/** What the call landed: who said yes to it, and what it picked. */
const adopted = (on: InteractionSession) => on.commits('anywhere').filter(({ cause }) => cause.requestedBy === 'agent').map(({ approval, viewId, value }) => [approval?.approver, viewId, value]);

describe.each(PORTS)('through %s', (_, options) => {
  async function held(name = 'side') {
    const on = await session();
    const call = await vizAsTools(on, options(on)).prepare('viz.paths', { action: 'adopt', name });
    if (call.status !== 'ready') throw new Error(JSON.stringify(call));
    return { on, call: call as Ready };
  }

  it('lands when nothing happened', async () => {
    const { on, call } = await held();
    expect(call.stale!()).toBe(false);
    expect(await call.land(KIM)).toMatchObject({ ok: true, applied: 1 });
    expect(adopted(on)).toEqual([['Kim', 'dots', 'Tue']]);
    expect(call.stale!()).toBe(true); // it moved the session itself
  });

  /** Everything here leaves the session standing where it stood. */
  const CHANGES: [string, (on: InteractionSession) => unknown, string, unknown[]][] = [
    ['another path that got its name', (on) => (on.renamePath('side', 'old'), on.renamePath('third', 'side')), 'does not end where it ended', [[undefined, 'dots', 'Wed']]],
    ['a step that a person added to it', async (on) => { on.switchPath('side'); await click(on, 'bars', 'Wed'); on.switchPath('main'); }, 'does not end where it ended', [[undefined, 'dots', 'Tue'], [undefined, 'bars', 'Wed']]],
    ['a name that is gone', (on) => on.renamePath('side', 'old'), 'no path named', []],
  ];
  it.each(CHANGES)('refuses the yes for %s, and lands it without one as always', async (_what, change, words, without) => {
    const [first, second] = [await held(), await held()];
    for (const { on, call } of [first, second]) {
      const stood = on.cursor();
      await change(on);
      expect([on.cursor() === stood, call.stale!()]).toEqual([true, true]);
    }
    const answer = await first.call.land(KIM);
    expect(answer).toMatchObject({ ok: false, gap: { code: 'guard-failed', op: 'adoptPath', target: 'side' } });
    expect([JSON.stringify(answer).includes(words), adopted(first.on)]).toEqual([true, []]);
    expect(first.call.decline!({ by: 'user' })).toMatchObject({ reason: 'DECLINED' }); // nothing of it landed
    await second.call.land();
    expect(adopted(second.on)).toEqual(without);
  });

  it('refuses the yes for a path that is there only now', async () => {
    const { on, call } = await held('new');
    on.renamePath('side', 'new');
    expect([call.stale!(), (await call.land(KIM))['ok'], adopted(on)]).toEqual([true, false, []]);
  });

  it.each<[string, (on: InteractionSession) => unknown]>([
    ['hidden', (on) => on.archivePath('side')],
    ['renamed and named back', (on) => (on.renamePath('side', 'old'), on.renamePath('old', 'side'))],
  ])('lands with the yes when the path was %s: it has the same steps', async (_what, change) => {
    const { on, call } = await held();
    change(on);
    expect(call.stale!()).toBe(false);
    expect(await call.land(KIM)).toMatchObject({ ok: true, applied: 1 });
    expect(adopted(on)).toEqual([['Kim', 'dots', 'Tue']]);
  });

  it('refuses the yes as a move when the session stands elsewhere, also when the path changed', async () => {
    for (const renames of [false, true]) {
      const { on, call } = await held();
      await click(on, 'bars', 'Tue');
      if (renames) on.renamePath('side', 'old');
      expect([call.stale!(), await call.land(KIM), adopted(on)]).toMatchObject([true, { ok: false, reason: 'POSITION_MOVED' }, []]);
    }
  });
});
