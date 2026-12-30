/**
 * A tool call can throw after its step was committed: the act happened, and
 * only the reads that complete it failed. An agent told only that it broke off does the
 * act again, so the answer names what landed. It names nothing else: a call
 * that landed nothing, or whose neighbour landed something, says only that it broke off.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../index.js';
import { memoryProvider } from '../../data/index.js';
import { makeDashboardDef, SAMPLE_ROWS } from '../../session/dashboard.fixture.js';
import type { InteractionSession } from '../../session/index.js';
import type { CommitRecord } from '../../log/index.js';
import { vizAgentTools } from './index.js';

const CLUSTER = { verb: 'analyze', analysisId: 'clustering' };
const PICK = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' };
const CHART = { id: 'mine', spec: { mark: 'point', encoding: { x: { field: 'price' }, y: { field: 'rating' } } }, rationale: 'price tracks rating' };

/** A data source that answers until the test says otherwise. */
function serve() {
  const provider = memoryProvider(SAMPLE_ROWS, { tableName: 'data' });
  const columns = provider.columns.bind(provider);
  let fail: (() => unknown) | undefined;
  provider.columns = async (...args) => {
    const thrown = fail?.();
    if (thrown !== undefined) throw thrown;
    return columns(...args);
  };
  const session = buildDashboard(makeDashboardDef(), { providers: { data: provider } }).createSession();
  return { session, failWith: (next: (() => unknown) | undefined) => { fail = next; } };
}

/** Calls as an assistant does, and what the app hears of a fault meanwhile. */
function agent(session: InteractionSession) {
  const faults: unknown[] = [];
  const tools = vizAgentTools(session, { onFault: (fault) => faults.push(fault) });
  const call = async (name: string, input: Record<string, unknown>) => (await tools.turn([{ name, input }]))[0]!;
  return { call, faults };
}

/** Throw once, on the first read after a commit is on the log. */
const onceLanded = (session: InteractionSession, thrown: unknown) => {
  const before = session.log.records.length;
  let armed = true;
  return () => (armed && session.log.records.length > before ? ((armed = false), thrown) : undefined);
};
const brokeAfter = (...landed: string[]) => ({
  ok: false, reason: 'BROKE_OFF', landed,
  detail: `The call broke off after ${landed.join(', ')} landed. What landed stays on the record, and calling this tool again can do it a second time: look before you repeat it.`,
});
const BROKE = { ok: false, reason: 'BROKE_OFF', detail: 'The call broke off. Look how the dashboard stands before you repeat it.' };

describe('a call that throws after its step landed', () => {
  it.each<[string, unknown]>([
    ['an Error', new Error('socket hang up')],
    ['a string', 'socket hang up'],
    ['something that has no words', Object.create(null)],
  ])('names the step, for %s thrown, and only the app hears the fault', async (_what, thrown) => {
    const { session, failWith } = serve();
    const { call, faults } = agent(session);
    failWith(onceLanded(session, thrown));
    expect(await call('viz.dispatch', CLUSTER)).toStrictEqual(brokeAfter('s1'));
    expect(faults).toStrictEqual([thrown]);
    expect(session.log.records.map((r) => r.id)).toEqual(['s1']); // the log holds exactly what the answer names
  });

  it('a chart proposal names both of its steps', async () => {
    const { session } = serve();
    const { call, faults } = agent(session);
    const landing = session as InteractionSession & { landed(record: CommitRecord): void };
    const land = landing.landed.bind(session);
    landing.landed = (record) => {
      land(record);
      if (session.log.records.length === 2) throw new Error('socket hang up');
    };
    expect(await call('viz.propose_chart', CHART)).toStrictEqual(brokeAfter('s1', 's2'));
    expect(faults).toHaveLength(1);
    expect(session.log.records).toHaveLength(2);
  });
});

describe('`viz.open` lands two steps, each an act of its own', () => {
  const OPEN = { viewId: 'bar' };

  /** An assistant that may open a view, over a session whose step number `at` breaks, before it lands or after. */
  function opening(at: number, when: 'before' | 'after', thrown: unknown = new Error('socket hang up')) {
    const { session } = serve();
    const door = session as InteractionSession & { landed(record: CommitRecord): void };
    const name = when === 'before' ? 'stampData' : 'landed';
    const owner = (when === 'before' ? session.log : door) as unknown as Record<string, (...args: unknown[]) => unknown>;
    const real = owner[name]!.bind(owner);
    let times = 0;
    owner[name] = (...args) => {
      const breaks = ++times === at;
      if (breaks && when === 'before') throw thrown;
      const result = real(...args);
      if (breaks) throw thrown;
      return result;
    };
    const faults: unknown[] = [];
    const tools = vizAgentTools(session, { gestures: ['open'], onFault: (fault) => faults.push(fault) });
    return { session, faults, open: async () => (await tools.turn([{ name: 'viz.open', input: OPEN }]))[0] };
  }

  it.each<[string, number, 'before' | 'after', string[]]>([
    ['the first broke before it landed', 1, 'before', []],
    ['the first broke after it landed', 1, 'after', ['s1']],
    ['the second broke before it landed', 2, 'before', ['s1']],
    ['the second broke after it landed', 2, 'after', ['s1', 's2']],
  ])('%s: the answer names just what is on the log', async (_what, at, when, landed) => {
    const { session, open } = opening(at, when);
    expect(await open()).toStrictEqual(landed.length === 0 ? BROKE : brokeAfter(...landed));
    expect(session.log.records.map(({ id }) => id)).toEqual(landed);
  });

  it.each(['before', 'after'] as const)('what broke the second %s it landed is what the app hears, also when it has no words', async (when) => {
    const wordless: unknown = Object.create(null);
    const { faults, open } = opening(2, when, wordless);
    expect(await open()).toStrictEqual(brokeAfter(...(when === 'before' ? ['s1'] : ['s1', 's2'])));
    expect(faults).toHaveLength(1);
    expect(faults[0]).toBe(wordless);
  });

  it('the first fault is handed on also when the session cannot take the note of it', async () => {
    const { session, faults, open } = opening(2, 'before');
    session.gapLedger.file = () => { throw new Error('its own trouble'); };
    expect(await open()).toStrictEqual(BROKE);
    expect(faults).toStrictEqual([new Error('socket hang up')]);
  });

  it('the session files that the first stands and the rest does not', async () => {
    const { session, open } = opening(2, 'before');
    await open();
    expect(session.gaps()).toMatchObject([{ code: 'effect-failed', op: 'navigate', target: 's1', detail: 'commit s1 landed, but the rest of the opening threw: socket hang up' }]);
  });
});

describe('a call that landed nothing never claims that something did', () => {
  it('it threw before any commit', async () => {
    const { session, failWith } = serve();
    const { call, faults } = agent(session);
    failWith(() => new Error('socket hang up'));
    expect(await call('viz.dispatch', PICK)).toStrictEqual(BROKE);
    expect(faults).toHaveLength(1);
    expect(session.log.records).toHaveLength(0);
  });

  it('it threw the very error an earlier call threw after landing', async () => {
    const { session, failWith } = serve();
    const { call, faults } = agent(session);
    const reused = new Error('socket hang up');
    failWith(onceLanded(session, reused));
    expect(await call('viz.dispatch', CLUSTER)).toStrictEqual(brokeAfter('s1'));
    failWith(() => reused);
    expect(await call('viz.dispatch', PICK)).toStrictEqual(BROKE);
    expect(faults).toStrictEqual([reused, reused]);
    expect(session.log.records).toHaveLength(1);
  });

  it('a call beside it landed a step and threw meanwhile', async () => {
    const { session } = serve();
    const { call, faults } = agent(session);
    let lose!: (error: Error) => void;
    session.compare = () => new Promise((_resolve, reject) => { lose = reject; });
    const reading = call('viz.compare', { a: 'main', b: 'main' });
    const landing = session as InteractionSession & { landed(record: CommitRecord): void };
    const land = landing.landed.bind(session);
    landing.landed = (record) => { land(record); throw new Error('its own trouble'); };
    expect(await call('viz.dispatch', PICK)).toStrictEqual(brokeAfter('s1'));
    lose(new Error('socket hang up'));
    expect(await reading).toStrictEqual(BROKE);
    expect(faults.map(String)).toStrictEqual(['Error: its own trouble', 'Error: socket hang up']);
  });
});
