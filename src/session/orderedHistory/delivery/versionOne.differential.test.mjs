/**
 * A VERSION-1 RECEIVER IS HANDED WHAT VERSION 1 HANDED IT — BYTE FOR BYTE.
 *
 * For each receiver format (native-match, native-undo, native-link,
 * value-omission), generated histories are written twice — once by this build,
 * once by the previous release — and drained by a receiver of that format at
 * version 1. Every page (ready or refused) must be the same bytes, the delivery
 * ID and the random ids of side rows aside (mapped to ordinals, in order of
 * first use). The histories hold what this release's ordinary reader carries
 * and version 1 does not: a cell, a walk, an analysis, a too-large value, a
 * page too large alone, a match, commits with a `correlationId`, commits
 * landed with an approval, and moves that name their caller.
 *
 * Run it against the real previous release by supplying its public entries, as
 * `../nativeMatchUpgrade.test.mjs` does:
 *
 *   VIZ_PREVIOUS_SESSION_ENTRY=…/dist/session/index.js VIZ_PREVIOUS_DEF_ENTRY=…/dist/def/index.js
 *
 * Without them both sides are this build, and the second check carries the
 * weight: no version-1 page ever holds `omitted`, `fields`, `correlationId`,
 * a cell or a walk (an independent reading of the page, not the source's).
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import * as current from 'vizfootprint/session';
import { groupByAnalysis } from 'vizfootprint/calculations';
import { makeNetworkDef, NETWORK_RELATIONS } from '../../../def/network.fixture.js';

const previousSession = process.env.VIZ_PREVIOUS_SESSION_ENTRY;
const legacy = previousSession ? await import(/* @vite-ignore */ previousSession) : current;
const legacyBuild = process.env.VIZ_PREVIOUS_DEF_ENTRY
  ? (await import(/* @vite-ignore */ process.env.VIZ_PREVIOUS_DEF_ENTRY)).buildDashboard : buildDashboard;
const legacyGroupBy = previousSession
  ? (await import(/* @vite-ignore */ previousSession.replace(/session\/index\.js$/, 'analysis/index.js'))).groupByAnalysis : groupByAnalysis;

const identity = { stream: 'version-one', generation: 'one', dataRevision: 'rows' };
const CATEGORIES = ['Casual', 'Formal', 'Party', 'Work'];
const ROWS = Array.from({ length: 12 }, (_, i) => ({ id: `d${i}`, category: CATEGORIES[i % 4], price: 50 + 5 * i, rating: 1 + i / 4 }));

/** One dashboard with every value kind but a walk: a bar, a scatter, a heatmap of cells, an analysis. */
const dresses = (groupBy) => ({
  data: { data: { rows: ROWS } },
  actors: { scatter: { actor: 'user' }, bar: { actor: 'user' }, heatmap: { actor: 'user' } },
  analyses: { groupby: groupBy({ by: 'category', measure: 'price' }) },
  capabilities: [{ viewId: 'heatmap', canProbe: true, encodings: ['cell'] }],
  encodings: [
    { viewId: 'scatter', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'price', y: 'rating' } },
    { viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } },
  ],
  defaultTable: 'data',
});
/** A node-link that can be walked. */
const network = () => makeNetworkDef(undefined, { relations: NETWORK_RELATIONS,
  capabilities: [{ viewId: 'net', canProbe: true, encodings: ['point', 'interval', 'match', 'neighbourhood'] }] });

/** mulberry32: a small seeded generator, so a failing history can be replayed by its seed. */
function random(seed) {
  let t = seed;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const user = { requestedBy: 'user', computedBy: 'user' };
const agent = { requestedBy: 'agent', computedBy: 'agent' };
/** The acts a generated history is made of, each a step that both builds take the same way. */
const DRESSES_STEPS = [
  ['scalar', () => ({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: user })],
  ['labelled', () => ({ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause: agent, correlationId: 'turn-1' })],
  ['range', () => ({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90], cause: user, correlationId: 'turn-1' })],
  ['clear', () => ({ verb: 'select', viewId: 'bar', field: 'category', value: null, cause: user })],
  ['match', () => ({ verb: 'select', viewId: 'bar', field: 'category', values: ['Casual', 'Party'], exclude: true, cause: agent })],
  ['cell', () => ({ verb: 'select', viewId: 'heatmap', fields: ['price', 'category'], values: [[55, 80], 'Formal'], cause: user })],
  ['analysis', () => ({ verb: 'analyze', analysisId: 'groupby', cause: agent })],
  ['too large', () => ({ verb: 'select', viewId: 'bar', field: 'category', value: 'x'.repeat(9000), cause: user })],
  ['too large alone', () => ({ verb: 'select', viewId: 'bar', field: 'category', value: 'y'.repeat(8150), cause: user })],
  ['link', () => ({ verb: 'link', source: 'bar', kind: 'point', target: 'scatter', response: 'highlight', cause: agent })],
  ['seek', 'seek'],
];
const NETWORK_STEPS = [
  ['walk', () => ({ verb: 'select', viewId: 'net~edges', field: 'source', seed: 'cold', cause: user, correlationId: 'turn-2' })],
  ['scalar', () => ({ verb: 'select', viewId: 'net~nodes', field: 'group', value: 'viral', cause: user })],
  ['seek', 'seek'],
];

/** Write one generated history with one build. The same seed takes the same steps on either build. */
async function write(side, seed, nativeUndo) {
  const next = random(seed);
  const onNetwork = next() < 0.3;
  const def = onNetwork ? network() : dresses(side === 'legacy' ? legacyGroupBy : groupByAnalysis);
  const lib = side === 'legacy' ? legacy : current;
  const build = side === 'legacy' ? legacyBuild : buildDashboard;
  const history = lib.openOrderedHistory(build(def).createSession(), identity, nativeUndo ? { nativeUndo: true } : undefined);
  const steps = onNetwork ? NETWORK_STEPS : DRESSES_STEPS;
  const taken = [];
  const landed = [];
  for (let i = 4 + Math.floor(next() * 8); i > 0; i--) {
    const [name, make] = steps[Math.floor(next() * steps.length)];
    taken.push(name);
    if (make === 'seek') {
      const ids = history.session.log.records.map((r) => r.id);
      if (ids.length && history.session.seek(ids[Math.floor(next() * ids.length)], 'agent', { agentCall: { toolCallId: `call-${i}` } }).ok) landed.push(name);
      continue;
    }
    const action = make();
    // every third act is landed with an approval: a release that predates the option ignores it, and a version-1 page never says it
    const approved = i % 3 === 0 ? { approval: { by: 'user', approver: 'reviewer' } } : {};
    if ((await history.session.dispatch(action, { as: action.cause.requestedBy, ...approved })).ok) landed.push(name);
  }
  return { history, taken, landed };
}

/** A receiver of `format` at version 1 over `history`, with an inbox it applies each page to. */
function receiver(lib, history, format) {
  const rows = new Map();
  const store = { transaction(key, run) {
    const row = rows.get(key) ?? { state: undefined, receipts: {} };
    return run({ read: () => row.state, write: (state) => { row.state = state; rows.set(key, row); },
      accepted: (id) => row.receipts[id], rememberAcceptance: (id, receipt) => { row.receipts[id] = receipt; } });
  } };
  const inbox = new Map();
  const endpoint = {};
  const consumer = { format, version: 1, receiver: endpoint, currentReceiver: () => endpoint,
    hasApplied: (id, body) => inbox.get(id) === body, openPartition: (oldKey, key) => oldKey !== key,
    ...(format === 'value-omission' && { inboxId: 'inbox' }) };
  const grant = { session: history.session, reader: 'reader', revision: 'policy', proofIdentity: 'proof',
    allows: () => true, discloseNativeUndo: true,
    decide: () => ({ act: true, value: true, marker: true, reason: true, size: true }) };
  const reader = format === 'value-omission'
    ? lib.openValueOmissionReader(history, store, () => grant, consumer)
    : lib.openHistoryReader(history, store, () => grant, undefined, consumer);
  return { reader, apply: (id, body) => inbox.set(id, body) };
}

/** Every page the receiver is served, from the first act until the history is read or a page is refused. */
function drain(lib, history, format) {
  const { reader, apply } = receiver(lib, history, format);
  const pages = [];
  for (let round = 0; round <= history.length; round++) {
    let state;
    do state = reader.qualify(); while (state === 'pending');
    if (state !== 'ready') { pages.push(`qualify: ${state}`); break; }
    const id = reader.issue();
    if (id === undefined) { pages.push('issue: none'); break; }
    const body = reader.page(id);
    pages.push(body.split(id).join('DELIVERY'));
    const page = JSON.parse(body);
    if (page.status !== 'ready') break;
    apply(id, body);
    expect(reader.accept(id)).toBe('accepted');
    if (page.boundary === 'done') break;
  }
  // a side row's id and witness are random on either build: compared by order of first use
  const ordinals = new Map();
  return pages.map((page) => page.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, (uuid) => {
    if (!ordinals.has(uuid)) ordinals.set(uuid, `uuid-${ordinals.size + 1}`);
    return ordinals.get(uuid);
  }));
}

/** An independent reading of one version-1 page: nothing in it that version 1 could not give. */
function versionOneOnly(body, format) {
  const page = JSON.parse(body);
  if (page.status !== 'ready') return expect(Object.keys(page).every((k) => k === 'status' || k === 'reason')).toBe(true);
  for (const act of page.acts) {
    for (const key of ['omitted', 'fields', 'correlationId', 'gesture', 'agentCall', 'approval', 'approvedBy', 'declinedBy']) expect(act).not.toHaveProperty(key);
    const value = act.value;
    if (format === 'native-link' && act.kind === 'link') continue;
    if (Array.isArray(value)) expect(value.every((item) => item === null || typeof item !== 'object')).toBe(true);
    else if (value !== null && typeof value === 'object') {
      // only a match body, only on a select, only to a match receiver (value omission has carried one since version 1)
      expect(['native-match', 'value-omission']).toContain(format);
      expect(act.kind).toBe('select');
      expect(Object.keys(value).every((k) => k === 'values' || k === 'exclude')).toBe(true);
    }
  }
}

const SEEDS = Array.from({ length: 40 }, (_, i) => 1000 + i * 7919);

describe.each(['native-match', 'native-undo', 'native-link', 'value-omission'])('a %s receiver at version 1', (format) => {
  it('is served the previous release\'s pages, byte for byte, over generated histories', async () => {
    const seen = new Set();
    for (const seed of SEEDS) {
      const undo = format === 'native-undo';
      const now = await write('current', seed, undo);
      const then = await write('legacy', seed, undo);
      expect(now.landed).toEqual(then.landed);
      for (const name of now.landed) seen.add(name);
      const pages = drain(current, now.history, format);
      expect({ seed, pages }).toEqual({ seed, pages: drain(legacy, then.history, format) });
      for (const page of pages) if (page.startsWith('{')) versionOneOnly(page, format);
    }
    // the generated histories landed every shape this release's ordinary reader carries and version 1 does not
    expect([...seen].sort()).toEqual(['analysis', 'cell', 'clear', 'labelled', 'link', 'match', 'range', 'scalar', 'seek', 'too large', 'too large alone', 'walk']);
  });
});

/**
 * A RANGE WITH AN END THAT LEAVES ITS VALUE OUT has no version-1 shape. A native receiver is refused it
 * (`unsupported-value`) and keeps its place — asked again, it is refused the same act again, never handed the range
 * with the marker stripped or closed; value omission names it omitted as `unsupported`.
 */
describe.each(['native-match', 'native-undo', 'native-link', 'value-omission'])('a %s receiver at version 1, handed a range that leaves an end out', (format) => {
  it('is refused it, or told it is omitted, and never handed the range closed', async () => {
    const history = current.openOrderedHistory(buildDashboard(dresses(groupByAnalysis)).createSession(), identity, format === 'native-undo' ? { nativeUndo: true } : undefined);
    expect((await history.session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: user })).ok).toBe(true);
    expect((await history.session.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, { exclusive: 90 }], cause: user })).ok).toBe(true);
    const { reader, apply } = receiver(current, history, format);
    const ready = () => { let state; do state = reader.qualify(); while (state === 'pending'); return state; };
    expect(ready()).toBe('ready');
    const first = reader.issue();
    const page = JSON.parse(reader.page(first));
    expect(page.acts[0]).toMatchObject({ id: 's1', value: 'Formal' });
    if (format === 'value-omission') {
      expect(page.acts[1]).toEqual({ id: 's2', kind: 'filter', valueOmitted: true, valueOmissionReason: 'unsupported' });
      return;
    }
    expect(page.acts).toHaveLength(1);
    apply(first, reader.page(first));
    expect(reader.accept(first)).toBe('accepted');
    for (let ask = 0; ask < 2; ask++) {
      expect(ready()).toBe('ready');
      const id = reader.issue();
      expect(JSON.parse(reader.page(id))).toEqual({ status: 'unavailable', reason: 'unsupported-value' });
    }
  });
});
