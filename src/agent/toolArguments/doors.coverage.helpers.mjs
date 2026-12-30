/**
 * Every door a model's arguments can come through, opened on a real session,
 * for the tests in this folder. One entry per door and option set:
 *
 *   { door, tools, call(name, args), state(), calls }
 *
 * `tools` is the menu that door serves. `call` sends one call the way that
 * door's caller sends it. `state` reads everything a refused call must leave
 * as it was. `calls` is one call per tool that the door serves when it carries
 * listed arguments only (`ownWords: true` where that tool already refused an
 * unlisted argument in its own fixed words before this folder existed).
 *
 * A NEW TOOL on the agent port needs no entry here: `menu.test.mjs` reads the
 * menu. A new tool on a door that refuses in its own words needs one call in
 * `calls`, and the test says so by name.
 */
import { MessageChannel, receiveMessageOnPort } from 'node:worker_threads';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildDashboard, openPointApproval, openRecentActs, openWalkSelectionReader, vizAgentTools, vizAsTools } from 'vizfootprint/agent';
import { registerVizFrontendTools } from 'vizfootprint/browser';
import { mcpServer } from 'foottrailjs/mcp';
import { openHistoryReader, openOrderedHistory } from 'vizfootprint/session';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import { definition as pointDefinition } from '../../../test/column-history.consumer.mjs';
import { edges, selectWalk, walkSession } from '../walkSelection/fixture.coverage.helpers.js';

const userCause = { requestedBy: 'user', computedBy: 'user' };
const identity = { stream: 'tool-arguments', generation: 'one', dataRevision: 'one' };

/** Everything the tools of the agent port can change, read straight off the session. */
export async function sessionState(session) {
  const overview = await session.overview();
  return JSON.stringify({
    commits: session.log.records,
    head: session.head,
    cursor: session.cursor(),
    paths: session.paths({ includeArchived: true }),
    pathEvents: overview.paths.events,
    bookmarks: session.bookmarks(),
    saved: session.saved(),
    charts: session.charts(),
    ledger: session.ledger(),
    gaps: session.gaps(),
    analyses: session.analysisIds(),
  });
}

/** A dresses session holding one human selection (`s1`), so `fork` and `compare` have something to name. */
async function select(session, value) {
  const landed = await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value, cause: userCause }, { as: 'user' });
  if (!landed.ok) throw new Error('fixture selection did not land');
}

async function dresses(beforeFirstAct = () => undefined) {
  const session = buildDashboard(makeDashboardDef()).createSession();
  const opened = await beforeFirstAct(session);
  await select(session, 'Casual');
  return { session, opened };
}

/** The tool a served name is: what follows the namespace, in either naming style (no tool name holds `.` or `-`). */
export const toolOf = (name) => name.slice(Math.max(name.lastIndexOf('.'), name.lastIndexOf('-')) + 1);

/** One call per base tool that the agent port serves, keyed by the tool's name without its namespace. */
const BASE_CALLS = [
  { tool: 'whats_here', args: {} },
  { tool: 'whats_here', args: { of: ['views', 'paths'] } },
  { tool: 'dispatch', args: { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', intent: 'look at formal' } },
  { tool: 'dispatch', args: { verb: 'annotate', target: 'bar', note: 'a note' } },
  { tool: 'declare_analysis', args: { analysisId: 'correlation' } },
  { tool: 'why', args: { target: { kind: 'selection', viewId: 'bar' } } },
  { tool: 'fork', args: { fromCommitId: 's1' } },
  { tool: 'bookmark', args: { label: 'here' } },
  { tool: 'paths', args: { action: 'list' } },
  { tool: 'compare', args: { a: 's1', b: 's1' } },
  { tool: 'propose_chart', args: { id: 'chart-one', spec: { mark: 'point', encoding: { x: { field: 'price' }, y: { field: 'rating' } } } } },
];

function historyStore() {
  let state;
  return { transaction: (_key, change) => change({
    read: () => state, write: (next) => { state = next; },
    accepted: () => undefined, rememberAcceptance: () => {},
  }) };
}

/** The agent port under one option set. `options` runs on the fresh session, before its first act. */
async function agentDoor(door, options = () => ({}), extraCalls = () => []) {
  const { session, opened: made } = await dresses(options);
  for (let more = 0; more < (made.moreSelections ?? 0); more++) await select(session, more % 2 ? 'Casual' : 'Party');
  const port = vizAsTools(session, made.options ?? made);
  const tools = port.tools();
  const served = (tool) => tools.find((entry) => toolOf(entry.name) === tool).name;
  const calls = [...BASE_CALLS.filter((call) => !made.skip?.includes(call.tool)), ...(await extraCalls({ session, port, served, made }))]
    .map((call) => ({ ...call, name: served(call.tool) }));
  return { door, session, port, tools, calls, call: (name, args, context) => port.call(name, args, context), state: () => sessionState(session) };
}

const overviewGrant = (session, extra = {}) => Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true, ...extra });

async function mcpDoor() {
  const { session } = await dresses();
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await mcpServer(vizAgentTools(session), { name: 'a-dashboard', version: '1.0.0' }).connect(serverSide);
  const client = new Client({ name: 'tool-arguments-test', version: '0.0.0' });
  await client.connect(clientSide);
  const { tools } = await client.listTools();
  return {
    door: 'MCP server', session, tools,
    calls: BASE_CALLS.map((call) => ({ ...call, name: 'viz.' + call.tool })),
    call: async (name, args) => JSON.parse((await client.callTool({ name, arguments: args })).content[0].text),
    state: () => sessionState(session),
    wire: true,
  };
}

async function browserDoor() {
  const { session } = await dresses();
  const tools = [];
  const grant = Object.freeze({});
  registerVizFrontendTools(vizAsTools(session), { currentGrant: () => grant, register: (tool) => { tools.push(tool); } });
  return {
    door: 'browser tools', session, tools,
    calls: [{ name: 'whats_here', args: {}, ownWords: true }, { name: 'paths', args: { action: 'list' }, ownWords: true }],
    call: (name, args) => tools.find((tool) => tool.name === name).execute(args),
    state: () => sessionState(session),
  };
}

async function pointApprovalDoor() {
  const owner = openPointApproval(pointDefinition(), identity);
  const { session, agentPort } = owner;
  const landed = await session.dispatch({ verb: 'select', viewId: 'incidents', field: 'category', value: 'A', cause: userCause });
  if (!landed.ok) throw new Error('fixture selection did not land');
  owner.setWriteGrant({ human: 'approver', expiresAt: Date.now() + 60_000 });
  const context = { runId: 'tool-arguments', toolCallId: 'point' };
  const { asOf } = await agentPort.call('viz.whats_here');
  return {
    door: 'point approval port', session, tools: agentPort.tools(),
    calls: [
      { name: 'viz.whats_here', args: {} },
      { name: 'viz.why', args: { target: { kind: 'selection', viewId: 'incidents' } } },
      { name: 'viz.compare', args: { a: 's1', b: 's1' } },
      // served last: it opens an ask, and a second ask is refused while the first is live
      { name: 'viz.dispatch', args: { verb: 'select', viewId: 'incidents', field: 'category', value: 'B', asOf }, ownWords: true },
    ],
    call: (name, args) => agentPort.call(name, args, context),
    state: () => sessionState(session),
  };
}

async function walkDoor() {
  const session = walkSession();
  const commit = await selectWalk(session);
  const grant = Object.freeze({ session, reader: 'reader', allows: () => true });
  const reader = openWalkSelectionReader(session, { currentGrant: () => grant, overviewMaxBytes: 16_000 });
  return {
    door: 'walk selection reader', session, tools: reader.tools(), json: true,
    calls: [
      { name: 'viz.whats_here', args: { of: ['activeSelections'], viewId: edges }, ownWords: true },
      { name: 'viz.selection_value', args: { viewId: edges, commitId: commit.id }, ownWords: true },
    ],
    call: (name, args) => reader.call(name, args),
    state: () => sessionState(session),
  };
}

async function recentActsDoor() {
  const { session, opened: history } = await dresses((fresh) => openOrderedHistory(fresh, identity));
  const host = openRecentActs(history);
  const channel = new MessageChannel();
  const route = host.connect('reader', channel.port1);
  const through = history.length;
  const authorized = host.authorize(route, {
    from: 0, through, fromWitness: history.witness(0), throughWitness: history.witness(through), count: true,
    rows: Array.from({ length: through }, (_, index) => ({
      witness: history.witness(index + 1), row: true, metadata: true, value: true, nullState: true, omission: true,
    })),
  });
  if (!authorized) throw new Error('fixture cut was not authorized');
  const descriptor = host.descriptor();
  return {
    door: 'recent acts', session, tools: [descriptor], json: true,
    calls: [{ name: descriptor.name, args: { limit: 1 }, ownWords: true }],
    async call(_name, args) {
      const ticket = host.prepare(route, args);
      if (!ticket || !host.send(ticket)) throw new Error('recent acts did not answer');
      return JSON.parse(receiveMessageOnPort(channel.port2).message);
    },
    state: () => sessionState(session),
    close: () => { channel.port1.close(); channel.port2.close(); },
  };
}

/** Open every door. Call `close()` on the ones that have it when the test ends. */
export async function openDoors() {
  return Promise.all([
    agentDoor('agent port'),
    agentDoor('agent port, names: api-safe', () => ({ names: 'api-safe' })),
    agentDoor('agent port, namespace "lab one"', () => ({ namespace: 'lab one' })),
    agentDoor('agent port, namespace "lab one", names: api-safe', () => ({ namespace: 'lab one', names: 'api-safe' })),
    agentDoor('agent port, as agent, selectionActors, compact analysis results',
      () => ({ as: 'agent', selectionActors: true, analysisResults: { mode: 'compact' } })),
    agentDoor('agent port, notes', () => ({ notes: { model: 'model-7' } }),
      () => [{ tool: 'note', args: { text: 'Prices fell.' } }]),
    agentDoor('agent port, selectionHistory', (session) => {
      const grant = { session, revision: 'v1', reader: 'agent', allows: () => true };
      return { as: 'agent', selectionHistory: () => grant };
    }, () => [{ tool: 'selection_changes', args: {}, ownWords: true }, { tool: 'selection_changes', args: { mode: 'rebaseline' }, ownWords: true }]),
    agentDoor('agent port, acts', (session) => {
      const grant = { session, reader: 'acts', revision: '1', allows: () => true };
      const reader = openHistoryReader(openOrderedHistory(session, identity), historyStore(), () => grant);
      return { options: { acts: reader }, reader };
    }, ({ made }) => {
      if (made.reader.qualify() !== 'ready') throw new Error('fixture acts reader is not ready');
      return [{ tool: 'whats_here', args: { of: ['acts'] }, context: { toolCallId: 'acts', historyDeliveryId: made.reader.issue() }, ownWords: true }];
    }),
    agentDoor('agent port, overviewMaxBytes', (session) => {
      const grant = overviewGrant(session);
      return { options: { overviewMaxBytes: 16_000, readPosition: () => grant }, skip: ['whats_here'] };
    }, () => [{ tool: 'whats_here', args: {}, ownWords: true }, { tool: 'whats_here', args: { of: ['views'] }, ownWords: true }]),
    agentDoor('agent port, overviewMaxBytes, pathEventPaging', (session) => {
      openOrderedHistory(session, identity);
      const grant = overviewGrant(session, { revision: '1', pathEvents: true });
      // more path events than one overview carries inline, so the cut has a page to ask for
      return { options: { overviewMaxBytes: 16_000, pathEventPaging: true, readPosition: () => grant }, skip: ['whats_here'], moreSelections: 24 };
    }, async ({ port, served }) => {
      const opened = await port.call(served('whats_here'), { of: ['paths'] });
      const after = opened.pathEventsPage?.after;
      if (typeof after !== 'string') throw new Error('fixture path-event cut has no continuation');
      return [
        { tool: 'whats_here', args: { of: ['paths'] }, ownWords: true },
        { tool: 'paths', args: { action: 'events', after, max: 5 }, ownWords: true },
      ];
    }),
    mcpDoor(),
    browserDoor(),
    pointApprovalDoor(),
    walkDoor(),
    recentActsDoor(),
  ]);
}

/** The names a tool's served schema lists. */
export const listed = (tool) => Object.keys(tool.inputSchema.properties ?? {});

/** A value of the kind a listed property asks for. Admission reads names only, so any value would do. */
export function sample(schema) {
  if (schema.const !== undefined) return schema.const;
  if (schema.enum) return schema.enum[0];
  const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;
  return { string: 'x', integer: 1, number: 1, boolean: true, array: [], object: {} }[type] ?? 'x';
}

/** What a refusal looks like at any of the doors. */
export const refused = (result) => result?.ok === false || result?.status === 'unavailable';

/** The agent port's own refusal of an unlisted argument, recognised by its sentence. */
export const UNLISTED = /^(\S+) does not take the arguments? (.+?)\. (It|\S+) takes (no arguments|only: (.*))\. The call was refused and nothing was changed\.$/s;
