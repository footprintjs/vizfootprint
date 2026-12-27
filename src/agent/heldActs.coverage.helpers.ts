/**
 * EVERY KIND OF ACT AN AGENT CAN SEND, HELD FOR A PERSON'S YES. The rows `heldActKinds.test.ts` runs against the
 * port, shared with a host that asks a person on screen before an act lands (`ui/src/pointer/onScreen.acts.test.ts`),
 * so both read one list. `heldMenu.coverage.helpers.ts` holds one row per TOOL; this holds one row per FORM of the
 * act `viz.dispatch` sends. A test helper: no package door hands it out.
 *
 * | act               | forms                                                                     |
 * |-------------------|---------------------------------------------------------------------------|
 * | `select`          | a point, a match, a match that excludes, a cell, a walk, and the clear of each |
 * | `filter`          | a closed range, an open-ended range, a clear                              |
 * | `reencode`        | one channel, several channels in one act                                  |
 * | `describe`        | set, propose, back to the def's words (a proposal is accepted or declined by a person, never by the agent's tool) |
 * | `navigate`        | a window, a window reset, a layout note                                   |
 * | `analyze`         | a declared analysis                                                       |
 * | `annotate`, `link`| a note; an edge declared, and one un-declared                             |
 */
import type { Cause } from '../cause/index.js';
import { buildDashboard, layerAddress, type DashboardDef } from '../def/index.js';
import { NETWORK_RELATIONS, makeNetworkDef } from '../def/network.fixture.js';
import { openOrderedHistory, type DispatchAction, type InteractionSession, type OrderedHistory } from '../session/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { allCalculations } from '../calculations/index.js';

const user: Cause = { requestedBy: 'user', computedBy: 'user' };
/** A person's own act, sent straight to the session: what a person does before the agent's call, or while it is held. */
const byPerson = (s: InteractionSession, act: Record<string, unknown>) => s.dispatch({ ...act, cause: user } as unknown as DispatchAction, { as: 'user' });

/** The dresses dashboard, with a heatmap that declares the cell emission. */
const dresses = (): InteractionSession => {
  const base = makeDashboardDef();
  const def: DashboardDef = {
    ...base,
    actors: { ...base.actors, heatmap: { actor: 'user', label: 'Price × category heatmap' } },
    capabilities: [...(base.capabilities ?? []), { viewId: 'heatmap', canProbe: true, encodings: ['cell'] }],
  };
  return buildDashboard(def, { analyses: allCalculations }).createSession();
};
/** A node-link whose edges can be walked from. */
const network = (): InteractionSession =>
  buildDashboard(makeNetworkDef(undefined, { relations: NETWORK_RELATIONS, capabilities: [{ viewId: 'net', canProbe: true, encodings: ['point', 'neighbourhood'] }] }), { analyses: allCalculations }).createSession();

/** The words an agent states as a record: a statistic, with the basis it was written against. */
const WORDS = { text: 'Higher prices rate higher.', author: { kind: 'agent', model: 'm' }, levels: ['statistic'], basis: { encodings: { x: 'price', y: 'rating' }, filters: {}, columns: ['price', 'rating'] } };
const EDGES = layerAddress('net', 'edges');
const POINT = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' };
const MATCH = { verb: 'select', viewId: 'bar', field: 'category', values: ['Formal', 'Party'] };
const CELL = { verb: 'select', viewId: 'heatmap', fields: ['price', 'category'], values: [[100, 150], 'Formal'] };
const WALK = { verb: 'select', viewId: EDGES, field: 'source', seed: 'cold' };
const RANGE = { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 100] };
const LINK = { verb: 'link', source: 'bar', kind: 'point', target: 'scatter', response: 'highlight' };
const WINDOW = { verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] } };
const PROPOSE = { verb: 'describe', viewId: 'scatter', slot: 'caption', record: { ...WORDS, levels: ['trend'] }, proposal: true };

export interface ActCase {
  readonly what: string;
  readonly session: () => InteractionSession;
  /** What the person did before the agent's call. */
  readonly setup?: (s: InteractionSession) => Promise<unknown>;
  /** The call's arguments. */
  readonly args: Record<string, unknown>;
  /** What a decline of it is filed under: the act's own verb, and what it names. */
  readonly op: string;
  readonly target: string;
}

const landed = async (s: InteractionSession, act: Record<string, unknown>): Promise<void> => {
  const answer = await byPerson(s, act);
  if (!answer.ok) throw new Error(`the person's act did not land: ${JSON.stringify(answer)}`);
};
const first = (act: Record<string, unknown>) => (s: InteractionSession) => landed(s, act);

export const ACTS: readonly ActCase[] = [
  { what: 'a point select', session: dresses, args: POINT, op: 'select', target: 'bar' },
  { what: 'the clear of a point', session: dresses, setup: first(POINT), args: { ...POINT, value: null }, op: 'select', target: 'bar' },
  { what: 'a match select', session: dresses, args: MATCH, op: 'select', target: 'bar' },
  { what: 'a match that excludes', session: dresses, args: { ...MATCH, exclude: true }, op: 'select', target: 'bar' },
  { what: 'the clear of a match', session: dresses, setup: first(MATCH), args: { ...MATCH, values: null }, op: 'select', target: 'bar' },
  { what: 'a cell select', session: dresses, args: CELL, op: 'select', target: 'heatmap' },
  { what: 'the clear of a cell', session: dresses, setup: first(CELL), args: { ...CELL, values: null }, op: 'select', target: 'heatmap' },
  { what: 'a walk select', session: network, args: WALK, op: 'select', target: EDGES },
  { what: 'the clear of a walk', session: network, setup: first(WALK), args: { ...WALK, seed: null }, op: 'select', target: EDGES },
  { what: 'a filter', session: dresses, args: RANGE, op: 'filter', target: 'scatter' },
  { what: 'an open-ended filter', session: dresses, args: { ...RANGE, range: [{ exclusive: 150 }, null] }, op: 'filter', target: 'scatter' },
  { what: 'the clear of a filter', session: dresses, setup: first(RANGE), args: { ...RANGE, range: null }, op: 'filter', target: 'scatter' },
  { what: 'a reencode of one channel', session: dresses, args: { verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category' }, op: 'reencode', target: 'scatter' },
  { what: 'a reencode of several channels', session: dresses, args: { verb: 'reencode', viewId: 'scatter', bindings: { x: 'rating', y: 'price' } }, op: 'reencode', target: 'scatter' },
  { what: 'a describe that sets words', session: dresses, args: { verb: 'describe', viewId: 'scatter', slot: 'caption', record: WORDS }, op: 'describe', target: 'scatter' },
  { what: 'a describe that proposes words', session: dresses, args: PROPOSE, op: 'describe', target: 'scatter' },
  {
    what: 'a describe back to the def\'s words',
    session: dresses,
    setup: first({ verb: 'describe', viewId: 'scatter', slot: 'caption', record: WORDS }),
    args: { verb: 'describe', viewId: 'scatter', slot: 'caption', record: null },
    op: 'describe',
    target: 'scatter',
  },
  { what: 'a navigate with a window', session: dresses, args: WINDOW, op: 'navigate', target: 'scatter' },
  { what: 'a navigate that resets a window', session: dresses, setup: first(WINDOW), args: { ...WINDOW, window: { x: null } }, op: 'navigate', target: 'scatter' },
  { what: 'a layout note', session: dresses, args: { verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'grid' }, op: 'navigate', target: 'layout:dashboard' },
  { what: 'an analysis', session: dresses, args: { verb: 'analyze', analysisId: 'correlation' }, op: 'analyze', target: 'correlation' },
  { what: 'an annotation', session: dresses, args: { verb: 'annotate', target: 'bar', note: 'look here' }, op: 'annotate', target: 'bar' },
  { what: 'a link', session: dresses, args: LINK, op: 'link', target: 'bar' },
  { what: 'a link un-declared', session: dresses, setup: first(LINK), args: { ...LINK, response: null }, op: 'link', target: 'bar' },
];

/** A person's act while the call is held: a note, which every dashboard takes and which moves the session. */
export const personMoves = (s: InteractionSession): Promise<void> => landed(s, { verb: 'annotate', target: 'elsewhere', note: 'a person was here' });

/** The row's session, made ready with an ordered history open on it: the person's acts before the call are done. */
export async function madeAct(row: ActCase): Promise<OrderedHistory> {
  const history = openOrderedHistory(row.session(), { stream: 'held-acts', generation: 'one', dataRevision: 'rows' });
  await row.setup?.(history.session);
  return history;
}
