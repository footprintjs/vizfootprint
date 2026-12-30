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
