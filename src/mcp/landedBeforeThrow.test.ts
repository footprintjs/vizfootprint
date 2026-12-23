/**
 * A tool call can throw after its step was committed: the act happened, and
 * only the reads that complete it failed. An agent told just "failed" does the
 * act again, so the answer names what landed. It names nothing else: a call
 * that landed nothing, or whose neighbour landed something, says "failed".
 */
import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildDashboard } from '../agent/index.js';
import { memoryProvider } from '../data/index.js';
import { makeDashboardDef, SAMPLE_ROWS } from '../session/dashboard.fixture.js';
import type { InteractionSession } from '../session/index.js';
import type { CommitRecord } from '../log/index.js';
import { mcpServer } from './index.js';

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

async function agent(session: InteractionSession) {
  const [there, here] = InMemoryTransport.createLinkedPair();
  await mcpServer(session).connect(here);
  const client = new Client({ name: 'test-host', version: '0.0.0' });
  await client.connect(there);
  return async (name: string, args: Record<string, unknown>) => {
    const answer = await client.callTool({ name, arguments: args });
    return { isError: answer.isError === true, text: (answer.content as { text: string }[])[0]!.text };
  };
}

/** Throw once, on the first read after a commit is on the log. */
const onceLanded = (session: InteractionSession, thrown: unknown) => {
  const before = session.log.records.length;
  let armed = true;
  return () => (armed && session.log.records.length > before ? ((armed = false), thrown) : undefined);
};
const landedWords = (tool: string, ids: string, error: string) =>
  `vizfootprint: tool '${tool}' failed after ${ids} landed: ${error}. What landed stays on the record, and calling this tool again can do it a second time: look before you repeat it.`;

describe('a call that throws after its step landed', () => {
  it.each<[string, unknown, string]>([
    ['an Error', new Error('socket hang up'), 'Error: socket hang up'],
    ['a string', 'socket hang up', 'socket hang up'],
  ])('names the step, for %s thrown', async (_what, thrown, said) => {
    const { session, failWith } = serve();
    const call = await agent(session);
    failWith(onceLanded(session, thrown));
    expect(await call('viz.dispatch', CLUSTER)).toEqual({ isError: true, text: landedWords('viz.dispatch', 's1', said) });
    expect(session.log.records.map((r) => r.id)).toEqual(['s1']); // the log holds exactly what the answer names
  });

  it('a chart proposal names both of its steps', async () => {
    const { session } = serve();
    const call = await agent(session);
    const landing = session as InteractionSession & { landed(record: CommitRecord): void };
    const land = landing.landed.bind(session);
    landing.landed = (record) => {
      land(record);
      if (session.log.records.length === 2) throw new Error('socket hang up');
    };
    expect(await call('viz.propose_chart', CHART)).toEqual({ isError: true, text: landedWords('viz.propose_chart', 's1, s2', 'Error: socket hang up') });
    expect(session.log.records).toHaveLength(2);
  });
});

describe('a call that landed nothing never claims that something did', () => {
  it('it threw before any commit', async () => {
    const { session, failWith } = serve();
    const call = await agent(session);
    failWith(() => new Error('socket hang up'));
    expect(await call('viz.dispatch', PICK)).toEqual({ isError: true, text: "vizfootprint: tool 'viz.dispatch' failed: Error: socket hang up" });
    expect(session.log.records).toHaveLength(0);
  });

  it('it threw the very error an earlier call threw after landing', async () => {
    const { session, failWith } = serve();
    const call = await agent(session);
    const reused = new Error('socket hang up');
    failWith(onceLanded(session, reused));
    expect((await call('viz.dispatch', CLUSTER)).text).toContain('after s1 landed');
    failWith(() => reused);
    expect((await call('viz.dispatch', PICK)).text).toBe("vizfootprint: tool 'viz.dispatch' failed: Error: socket hang up");
    expect(session.log.records).toHaveLength(1);
  });

  it('a call beside it landed a step and threw meanwhile', async () => {
    const { session } = serve();
    const call = await agent(session);
    let lose!: (error: Error) => void;
    session.compare = () => new Promise((_resolve, reject) => { lose = reject; });
    const reading = call('viz.compare', { a: 'main', b: 'main' });
    const landing = session as InteractionSession & { landed(record: CommitRecord): void };
    const land = landing.landed.bind(session);
    landing.landed = (record) => { land(record); throw new Error('its own trouble'); };
    expect((await call('viz.dispatch', PICK)).text).toBe(landedWords('viz.dispatch', 's1', 'Error: its own trouble'));
    lose(new Error('socket hang up'));
    expect((await reading).text).toBe("vizfootprint: tool 'viz.compare' failed: Error: socket hang up");
  });
});
