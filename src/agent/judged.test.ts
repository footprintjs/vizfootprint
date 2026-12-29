/**
 * NOBODY IS ASKED IN VAIN — the laws of `./judged.ts`.
 *
 * | law                 | what holds                                                                                           |
 * |---------------------|------------------------------------------------------------------------------------------------------|
 * | the same answer     | a call refused at `prepare` has the answer, the gap and the journal row that `call` gives it           |
 * | no yes in vain      | a `ready` call that a person may be asked about lands when nothing changed, but for what only a run shows |
 * | no trace            | a `prepare` that is `ready` changes nothing at all; a refused one leaves its refusal, and nothing else   |
 * | nothing lands       | also when the page put its own door before the session's                                              |
 * | asked with a yes    | what needs a yes to land is not refused for having none: that is what the person is asked for            |
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools } from './index.js';
import type { VizPrepared, VizToolResult } from './index.js';
import { openOrderedHistory, type InteractionSession } from '../session/index.js';
import { refusalNow } from '../session/refusalNow.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { everythingOf } from '../session/everything.coverage.helpers.js';
import { anyCall, anyMove, MENU_OF_ANY_CALL, WORLDS, type AnyWorld } from './anyCall.coverage.helpers.js';
import { seeded } from './admitDelta.generated.coverage.helpers.js';
import { FORMAL, person } from './heldMenu.coverage.helpers.js';

type Options = Parameters<ReturnType<typeof buildDashboard>['createSession']>[0];
const fresh = (options?: Options): InteractionSession => buildDashboard(makeDashboardDef()).createSession(options);
const portOf = (session: InteractionSession, as: 'agent' | 'user' = 'agent') => vizAsTools(session, { ...MENU_OF_ANY_CALL, as });
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const text = (value: unknown): string => String(JSON.stringify(value)).replace(UUID, '<id>');
const ready = (prepared: VizPrepared) => {
  if (prepared.status !== 'ready') throw new Error(`expected a ready call, got ${text(prepared.result)}`);
  return prepared;
};
const GHOST = { ...FORMAL, viewId: 'ghost' };
/** A formula under the name of a column that the table has. */
const TAKEN = { analysisId: 'mine', def: { builtin: 'formula', table: 'data', name: 'price', expression: 'rating + 1' } };
const NEW = { analysisId: 'mine', def: { builtin: 'formula', table: 'data', name: 'better', expression: 'rating + 1' } };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-01-02T03:04:05Z'));
});
afterEach(() => vi.useRealTimers());

describe('any call, prepared on one session and called on its twin', () => {
  /** What a call answers, or what it throws, to compare the two ways. */
  const settled = async (run: () => Promise<VizToolResult>): Promise<VizToolResult> => run().catch((error: unknown) => ({ ok: 'threw', said: String(error) }) as unknown as VizToolResult);
  const opened = (world: AnyWorld) => openOrderedHistory(world.fresh(), { stream: 'any', generation: 'one', dataRevision: 'rows' });
  type History = ReturnType<typeof opened>;
  const journal = (history: History) => Array.from({ length: history.length }, (_, at) => history.at(at));
  const stateOf = (history: History) => text([everythingOf(history.session), journal(history)]).replaceAll(/sess\d+|\d{13}-\d{10}/g, '<run>');
  /** All that this version finds out only by running the analysis (`./README.md`): a column name that the record leaves to its kind, and a column that the other table has not. */
  const ONLY_A_RUN_SHOWS = [/would land column "cluster_id"/, /^BringOverError: .*, which has no such column/];
  const isShownByARun = ({ gap, said }: { readonly gap?: { readonly detail: string }; readonly said?: string }): boolean => ONLY_A_RUN_SHOWS.some((words) => words.test(gap?.detail ?? said ?? ''));

  for (const [name, world] of Object.entries(WORLDS)) {
    it.each([1, 2, 3, 4])(`${name}, seed %i: refused at prepare exactly as the call is refused, and a ready call is not refused after a yes`, async (seed) => {
      const random = seeded(seed);
      const [one, other] = [opened(world), opened(world)];
      const [vain, sum] = [[] as string[], { refused: 0, landed: 0 }];
      for (let n = 0; n < 80; n += 1) {
        if (random() < 0.2) {
          const same = Math.floor(random() * 2 ** 31);
          await anyMove(seeded(same), one.session, world);
          await anyMove(seeded(same), other.session, world);
        }
        const [tool, args] = anyCall(random, one.session, world);
        const where = `call ${n}: ${tool} ${text(args)}`;
        const before = stateOf(one);
        const prepared = await portOf(one.session).prepare(tool, args);
        const after = stateOf(one);
        const called = await settled(() => portOf(other.session).call(tool, args));
        if (prepared.status === 'refused') {
          sum.refused += 1;
          expect(text(prepared.result), where).toBe(text(called));
        } else {
          expect(after, where).toBe(before);
          if (called['ok'] === true) sum.landed += 1;
          else if (prepared.approvable && !isShownByARun(called)) vain.push(`${where} => ${text(called)}`);
          expect(text(await settled(() => prepared.land())), where).toBe(text(called));
        }
        expect(stateOf(one), where).toBe(stateOf(other));
      }
      expect(vain).toEqual([]);
      expect(Math.min(sum.refused, sum.landed)).toBeGreaterThan(3); // a run of one kind only would show nothing
    });
  }
});

describe('a page that put its own door before the session\'s', () => {
  it.each<[string, (inner: InteractionSession) => InteractionSession]>([
    ['on the session itself', (inner) => {
      const own = inner.dispatch.bind(inner);
      return Object.assign(inner, { dispatch: (...args: Parameters<typeof own>) => own(...args) });
    }],
    ['in a Proxy', (inner) => new Proxy(inner, { get: (target, key) => (key === 'dispatch' ? inner.dispatch.bind(inner) : Reflect.get(target, key, target)) })],
    ['on an object made from it', (inner) => Object.assign(Object.create(inner) as InteractionSession, { dispatch: inner.dispatch.bind(inner) })],
  ])('%s: prepare lands nothing, a refusal is still the answer, and a land goes through the page\'s door', async (_what, wrap) => {
    const inner = fresh();
    const session = wrap(inner);
    const door = vi.spyOn(session, 'dispatch');
    expect(await portOf(session).prepare('viz.dispatch', GHOST)).toMatchObject({ status: 'refused', result: { gap: { code: 'needs-view' } } });
    const prepared = ready(await portOf(session).prepare('viz.dispatch', FORMAL));
    expect([inner.log.records.length, inner.gaps().length]).toEqual([0, 1]);
    expect(await prepared.land()).toMatchObject({ ok: true });
    expect(inner.log.records).toHaveLength(1);
    // a Proxy answers with its own door whatever is put on it, so the spy sees only the other two
    expect(vi.isMockFunction(session.dispatch) ? door.mock.calls.length : 1).toBe(1);
  });
});

describe('what a refused call leaves', () => {
  it('a person\'s analysis is not registered by a prepare, refused or ready', async () => {
    const session = WORLDS['one table']!.fresh();
    const port = portOf(session, 'user');
    /** Everything but the gaps, which are counted beside it. */
    const besidesGaps = () => {
      const { publicReads, fields } = everythingOf(session) as Record<string, Record<string, unknown>>;
      return { publicReads: { ...publicReads, gaps: [] }, fields: { ...fields, gapLedger: [] } };
    };
    const unchanged = async (args: unknown, status: string): Promise<VizPrepared> => {
      const [before, gaps] = [besidesGaps(), session.gaps().length];
      const prepared = await port.prepare('viz.declare_analysis', args);
      expect([prepared.status, session.gaps().length - gaps]).toEqual([status, status === 'refused' ? 1 : 0]);
      expect(besidesGaps()).toEqual(before);
      return prepared;
    };
    await unchanged(TAKEN, 'refused');
    await ready(await unchanged(NEW, 'ready')).land();
    expect(session.analysisIds()).toContain('mine');
    await unchanged({ ...NEW, analysisId: 'other', def: { ...NEW.def, name: 'best' } }, 'ready');
  });

  const formula = (more: object) => ({ analysisId: 'mine', def: { builtin: 'formula', name: 'better', expression: 'size + 1', ...more } });
  const cut = { analysisId: 'mine', def: { builtin: 'aggregate', table: 'nodes', name: 'edges', ops: 1, groupBy: ['group'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'size' }] } }] }, table: 'nodes' };
  it.each([
    ['under the name of a column that the table has', formula({ table: 'nodes', name: 'group' }), 'would write column "group" over the declared source column "group" of table "nodes"'],
    ['into a table that is not here', formula({ table: 'ghost' }), 'no provider for table "ghost"'],
    ['into another table than the one it reads, where one of the two has no key', { ...formula({ table: 'edges' }), table: 'nodes' }, 'table "edges" declares no key'],
    ['into a table of its own under a name that a table has', cut, 'table "edges"'],
  ])('a calculation that would land %s is refused before it runs, by prepare and by call', async (_what, args, detail) => {
    const { fresh: open } = WORLDS['two tables, two layers']!;
    const [one, other] = [open(), open()];
    const prepared = await portOf(one).prepare('viz.declare_analysis', args);
    expect(prepared).toMatchObject({ status: 'refused', result: { ok: false, gap: { detail: expect.stringContaining(detail) } } });
    expect(text((prepared as { result: unknown }).result)).toBe(text(await portOf(other).call('viz.declare_analysis', args)));
    expect(other.log.records).toHaveLength(0);
  });

  it('words with no author are refused in the session\'s sentence, by prepare and by call', async () => {
    const words = { verb: 'describe', viewId: 'scatter', slot: 'title', record: { text: 'June' } };
    const [one, other] = [fresh(), fresh()];
    const prepared = await portOf(one).prepare('viz.dispatch', words);
    expect(prepared).toMatchObject({ status: 'refused', result: { ok: false, gap: { op: 'describe', detail: expect.stringContaining('author') } } });
    expect(text((prepared as { result: unknown }).result)).toBe(text(await portOf(other).call('viz.dispatch', words)));
  });
});

describe('a call is judged with the yes that a person would give', () => {
  it('a session that requires an offer: an act with none is ready, and lands with a yes', async () => {
    const session = fresh({ requireOffer: true });
    const prepared = ready(await portOf(session).prepare('viz.dispatch', FORMAL));
    expect(session.gaps()).toEqual([]);
    expect(await prepared.land({ approval: { by: 'user' } })).toMatchObject({ ok: true });
  });

  it('…and one that would be refused even then is refused in the words of the call as it stands', async () => {
    const [session, twin] = [fresh({ requireOffer: true }), fresh({ requireOffer: true })];
    const prepared = await portOf(session).prepare('viz.dispatch', GHOST);
    expect(text((prepared as { result: unknown }).result)).toBe(text(await portOf(twin).call('viz.dispatch', GHOST)));
    expect(text(session.gaps())).toBe(text(twin.gaps()));
  });

  it('a note whose words a person wrote is ready: their yes is what the host asks for', async () => {
    const session = fresh();
    await session.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', record: { text: 'Mine.', author: { kind: 'humanEdited' } }, cause: { requestedBy: 'user', computedBy: 'user' } } as never, { as: 'user' });
    const prepared = ready(await portOf(session).prepare('viz.note', { id: 'n1', text: 'Prices fell.' }));
    expect(session.gaps()).toEqual([]);
    expect(await prepared.land({ approval: { by: 'user' } })).toMatchObject({ ok: true, note: 'n1' });
  });
});

describe('what is not judged before the land', () => {
  it('a call that no person is asked about: its land answers', async () => {
    const session = fresh();
    const prepared = ready(await portOf(session).prepare('viz.fork', { fromCommitId: 's9' }));
    expect([prepared.approvable, session.gaps()]).toEqual([false, []]);
    expect(await prepared.land()).toMatchObject({ ok: false });
  });

  it('any call on a session that the library did not build', async () => {
    const inner = fresh();
    const other = new Proxy(inner, { has: (target, key) => key !== refusalNow && key in target });
    const prepared = ready(await portOf(other).prepare('viz.dispatch', GHOST));
    expect(inner.gaps()).toEqual([]);
    expect(await prepared.land()).toMatchObject({ ok: false, gap: { code: 'needs-view' } });
  });

  it('what changes after the prepare: a path that was there is renamed, and the land says so', async () => {
    const session = fresh();
    await person(session);
    session.newPathAt(session.log.records[0]!.id, 'side', 'user');
    session.switchPath('main', 'user');
    const prepared = ready(await portOf(session).prepare('viz.paths', { action: 'adopt', name: 'side' }));
    session.renamePath('side', 'elsewhere');
    expect(await prepared.land()).toMatchObject({ ok: false, gap: { op: 'adoptPath' } });
  });
});
