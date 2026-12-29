/**
 * NOBODY IS ASKED IN VAIN — the laws of `./judged.ts`.
 *
 * | law                 | what holds                                                                                           |
 * |---------------------|------------------------------------------------------------------------------------------------------|
 * | the same answer     | a call refused at `prepare` has the answer, the gap and the journal row that `call` gives it           |
 * | no yes in vain      | a `ready` call that a person may be asked about lands when nothing changed, but for what only a run shows |
 * | no trace            | a `prepare` that is `ready` changes nothing at all; a refused one leaves its refusal, and nothing else   |
 * | nothing lands       | also when the page put its own door before the session's: nothing is said for such a door at `prepare`  |
 * | asked with a yes    | what needs a yes to land is not refused for having none: that is what the person is asked for            |
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools } from './index.js';
import type { VizPrepared, VizToolResult } from './index.js';
import { openOrderedHistory, type InteractionSession } from '../session/index.js';
import { allCalculations } from '../calculations/index.js';
import { makeNetworkDef, NETWORK_RELATIONS, NODES } from '../def/network.fixture.js';
import { providerOf } from '../session/runtime/read/providers.js';
import type { LiveSession } from '../session/runtime/state.js';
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
  /** All that this version finds out only by running the analysis (`./README.md`): a column that the other table has not. */
  const ONLY_A_RUN_SHOWS = [/^BringOverError: .*, which has no such column/];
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
          // two faults, and each way meets another one first: its run throws, and its record says that it has nowhere to land
          if (called['ok'] === 'threw' as unknown) break;
          expect(text(prepared.result), where).toBe(text(called));
          // an analysis that its call refuses after the run has moved the clock of the tests; nothing ran at prepare
          (one.session as LiveSession).testClock = (other.session as LiveSession).testClock;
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
  type Door = InteractionSession['dispatch'];
  /** Every way to stand before a session, each with the page's own `dispatch`. */
  const WAYS: readonly [string, (inner: InteractionSession, door: Door) => InteractionSession][] = [
    ['on the session itself', (inner, dispatch) => Object.assign(inner, { dispatch })],
    ['on the session itself, read-only', (inner, dispatch) => Object.defineProperty(inner, 'dispatch', { value: dispatch })],
    ['beneath the session, on an object of its own', (inner, dispatch) => Object.setPrototypeOf(inner, Object.assign(Object.create(Object.getPrototypeOf(inner) as object) as object, { dispatch })) as InteractionSession],
    ['in a Proxy', (inner, dispatch) => new Proxy(inner, { get: (target, key) => (key === 'dispatch' ? dispatch : Reflect.get(target, key, target)) })],
    ['in a Proxy that binds what it hands out', (inner, dispatch) => new Proxy(inner, {
      get: (target, key) => { const own = Reflect.get(target, key, target) as unknown; return key === 'dispatch' ? dispatch : typeof own === 'function' ? own.bind(target) as unknown : own; },
    })],
    ['on an object made from it', (inner, dispatch) => Object.assign(Object.create(inner) as InteractionSession, { dispatch })],
  ];
  /** The page's doors: one that hands on the act, one that hands on another act, and one that allows none. */
  const handsOn = (own: Door): Door => (...args) => own(...args);
  const translates = (own: Door): Door => (action, ...rest) => own('viewId' in action && action.viewId === 'sales' ? { ...action, viewId: 'bar' } as typeof action : action, ...rest);
  const permitsNone: Door = () => Promise.resolve({ ok: false, verb: 'select', rejection: { code: 'guard-failed', op: 'select', detail: 'The page does not permit this.', ts: 0 } } as unknown as Awaited<ReturnType<Door>>);

  it.each(WAYS)('%s: nothing is said for it at prepare, nothing lands, and a land goes through it', async (_what, wrap) => {
    const inner = fresh();
    const door = vi.fn(handsOn(inner.dispatch.bind(inner)));
    const port = portOf(wrap(inner, door));
    const [good, wrong] = [ready(await port.prepare('viz.dispatch', FORMAL)), ready(await port.prepare('viz.dispatch', GHOST))];
    expect([door.mock.calls.length, inner.log.records.length, inner.gaps().length]).toEqual([0, 0, 0]);
    expect(await wrong.land({ approval: { by: 'user' } })).toMatchObject({ ok: false, gap: { code: 'needs-view' } });
    expect(await good.land()).toMatchObject({ ok: true });
    expect([door.mock.calls.length, inner.log.records.length, inner.log.records[0]!.approval]).toEqual([2, 1, undefined]);
  });

  it.each(WAYS)('%s: an act that it hands on as another one lands, and one that it does not permit is answered in its own words', async (_what, wrap) => {
    const [one, other] = [fresh(), fresh()];
    const sales = ready(await portOf(wrap(one, translates(one.dispatch.bind(one)))).prepare('viz.dispatch', { ...FORMAL, viewId: 'sales' }));
    expect(await sales.land()).toMatchObject({ ok: true, commit: { viewId: 'bar' } });
    const hidden = ready(await portOf(wrap(other, permitsNone)).prepare('viz.dispatch', { ...FORMAL, field: 'pric' }));
    expect(await hidden.land()).toMatchObject({ ok: false, gap: { detail: 'The page does not permit this.' } });
    expect([one.gaps(), other.gaps()]).toEqual([[], []]); // the guard stood before the session, so nothing was said of the column
  });

  it('for every session at once, where all of them have it from: nothing lands by a prepare', async () => {
    const session = fresh();
    const every = Object.getPrototypeOf(session) as InteractionSession;
    const own = every.dispatch;
    try {
      every.dispatch = own.bind(session);
      ready(await portOf(session).prepare('viz.dispatch', FORMAL));
      ready(await portOf(session).prepare('viz.dispatch', GHOST));
    } finally { every.dispatch = own; }
    expect([session.log.records, session.gaps()]).toEqual([[], []]);
  });
});

/** Two tables, and `nodes` has a column under the default name of a clustering too. */
const network = (edges: object = {}): InteractionSession => {
  const def = makeNetworkDef(undefined, { relations: [...NETWORK_RELATIONS], capabilities: [{ viewId: 'net', canProbe: true, encodings: ['point', 'neighbourhood'] }] });
  const nodes = { ...def.data['nodes']!, rows: NODES.map((node) => ({ ...node, cluster_id: 0 })), columns: { ...def.data['nodes']!.columns, cluster_id: { role: 'dimension' } } };
  return buildDashboard({ ...def, data: { ...def.data, nodes, edges: { ...def.data['edges'], ...edges } } } as typeof def, { analyses: allCalculations }).createSession();
};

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

  const layout = (more: object) => ({ analysisId: 'mine', def: { builtin: 'layout', table: 'nodes', edges: 'edges', algo: 'layered', ...more }, table: 'nodes' });
  const formula = (more: object) => ({ analysisId: 'mine', def: { builtin: 'formula', name: 'better', expression: 'size + 1', ...more } });
  const cut = { analysisId: 'mine', def: { builtin: 'aggregate', table: 'nodes', name: 'edges', ops: 1, groupBy: ['group'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'size' }] } }] }, table: 'nodes' };
  it.each([
    ['under the name of a column that the table has', formula({ table: 'nodes', name: 'group' }), 'would write column "group" over the declared source column "group" of table "nodes"'],
    ['into a table that is not here', formula({ table: 'ghost' }), 'no provider for table "ghost"'],
    ['into another table than the one it reads, where one of the two has no key', { ...formula({ table: 'edges' }), table: 'nodes' }, 'table "edges" declares no key'],
    ['into a table of its own under a name that a table has', cut, 'table "edges"'],
    ['over the rows of a table that is not here', { ...formula({ table: 'nodes' }), table: 'ghost' }, 'no provider for table "ghost"'],
    ['its answer only, over the rows of a table that is not here', { analysisId: 'mine', def: { builtin: 'regression', x: 'size', y: 'size' }, table: 'ghost' }, 'no provider for table "ghost"'],
    ['two columns under names that the table has', layout({ xColumn: 'size', yColumn: 'group' }), 'would write column "group" over the declared source column'],
    ['under the default name of its kind, which the table has', { analysisId: 'mine', def: { builtin: 'clustering', table: 'nodes', column: 'size', k: 1 } }, 'would write column "cluster_id" over the declared source column'],
  ])('a calculation that would land %s is refused at prepare as its call is after the run, and nothing runs', async (_what, args, detail) => {
    const [one, other] = [network(), network()];
    const prepared = await portOf(one).prepare('viz.declare_analysis', args);
    expect(prepared).toMatchObject({ status: 'refused', result: { ok: false, gap: { detail: expect.stringContaining(detail) } } });
    expect(text((prepared as { result: unknown }).result)).toBe(text(await portOf(other).call('viz.declare_analysis', args)));
    expect(other.log.records).toHaveLength(0);
  });

  it('a calculation whose default name another one holds is refused at prepare in the words of its call', async () => {
    const [one, other] = [WORLDS['one table']!.fresh(), WORLDS['one table']!.fresh()];
    const held = { analysisId: 'mine', def: { builtin: 'clustering', table: 'data', column: 'price', k: 1 } };
    for (const session of [one, other]) await session.declareAnalysis('clustering', { as: 'user' }); // the name is its own from here on
    const prepared = await portOf(one).prepare('viz.declare_analysis', held);
    expect(prepared).toMatchObject({ status: 'refused', result: { gap: { detail: expect.stringContaining('would land column "cluster_id" on table "data", which analysis "clustering" holds') } } });
    expect(text((prepared as { result: unknown }).result)).toBe(text(await portOf(other).call('viz.declare_analysis', held)));
  });

  it('a calculation whose answer goes into no table is ready, and lands, also over a table with no key', async () => {
    const def = makeDashboardDef();
    const { rows } = def.data['data'] as { rows: readonly object[] };
    const session = buildDashboard({ ...def, data: { ...def.data, copy: { rows: [...rows] } } } as typeof def, { analyses: allCalculations }).createSession();
    const prepared = ready(await portOf(session).prepare('viz.declare_analysis', { analysisId: 'mine', def: { builtin: 'regression', x: 'price', y: 'rating' }, table: 'copy' }));
    expect([session.gaps(), session.log.records]).toEqual([[], []]);
    expect(await prepared.land({ approval: { by: 'user' } })).toMatchObject({ ok: true });
    expect(session.log.records).toHaveLength(1);
  });

  it('a calculation that lands one of its two columns is ready, and lands that one', async () => {
    const session = network();
    const prepared = ready(await portOf(session).prepare('viz.declare_analysis', layout({ xColumn: 'size' })));
    expect(session.gaps()).toEqual([]);
    expect(await prepared.land({ approval: { by: 'user' } })).toMatchObject({ ok: true });
    expect(session.log.records).toHaveLength(1);
    expect(session.gaps()).toMatchObject([{ target: 'size' }]);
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

it('no row is read for a walk of the network, nor for a calculation, before the person said yes', async () => {
  const session = network();
  const engines = ['nodes', 'edges'].map((table) => vi.spyOn(providerOf(session as LiveSession, table)!, 'evaluate'));
  ready(await portOf(session).prepare('viz.dispatch', { verb: 'select', viewId: 'net~edges', field: 'source', seed: 'flu', walk: { hops: 1 } }));
  ready(await portOf(session).prepare('viz.declare_analysis', { analysisId: 'mine', def: { builtin: 'formula', table: 'nodes', name: 'more', expression: 'size + 1' }, table: 'nodes' }));
  expect(engines.map((engine) => engine.mock.calls.length)).toEqual([0, 0]);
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
    const prepared = ready(await portOf(new Proxy(inner, {})).prepare('viz.dispatch', GHOST));
    expect(inner.gaps()).toEqual([]);
    expect(await prepared.land()).toMatchObject({ ok: false, gap: { code: 'needs-view' } });
  });

  it('a calculation into another table whose engine does not answer now: it may answer by the land', async () => {
    const session = network({ key: 'source' });
    const provider = providerOf(session as LiveSession, 'edges')!;
    provider.columns = () => Promise.resolve({ ok: false, engine: 'memory', operation: 'columns', reason: 'not-implemented', detail: 'the engine is starting' } as never);
    const taken = { analysisId: 'mine', def: { builtin: 'formula', table: 'edges', name: 'weight', expression: 'size + 1' }, table: 'nodes' };
    const prepared = ready(await portOf(session).prepare('viz.declare_analysis', taken));
    expect(session.gaps()).toEqual([]);
    expect(await prepared.land({ approval: { by: 'user' } })).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('the engine is starting') } });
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
