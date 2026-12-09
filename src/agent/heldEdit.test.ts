/**
 * AN EDIT AFTER PREPARE CHANGES NOTHING, ON EVERY ROUTE — the grant-first reads and the page checks included.
 *
 * | route                                      | the edit after prepare                         | what lands                          |
 * |--------------------------------------------|------------------------------------------------|-------------------------------------|
 * | `viz.paths` on a path-event paging port     | `list` becomes `rename main → trunk`           | the list; no path changes           |
 * | `viz.selection_changes`                     | `changes` becomes `rebaseline`                 | the changes; the marker stays       |
 * | the budgeted `viz.whats_here`               | `of: ['views']` becomes `of: ['asOf']`         | the views part                      |
 * | an acts page (`of: ['acts']`)               | the arguments and the context are replaced     | the page asked for                  |
 * | every tool of every port (generated)        | every field replaced by another valid call     | what landing the call untouched lands (twin session) |
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools } from './index.js';
import type { VizPrepare, VizToolCallContext, VizToolsPort } from './index.js';
import { openHistoryReader, openOrderedHistory, type InteractionSession, type ReaderState, type ReaderStore } from '../session/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';

type Port = VizToolsPort & VizPrepare;
type Args = Record<string, unknown>;

const fresh = (): InteractionSession => buildDashboard(makeDashboardDef()).createSession();
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const text = (value: unknown): string => String(JSON.stringify(value)).replace(UUID, '<id>');
const stateOf = (session: InteractionSession): string => text({
  commits: session.commits('anywhere'), gaps: session.gaps(), cursor: session.cursor(), head: session.head,
  bookmarks: session.bookmarks(), paths: session.paths({ includeArchived: true }), ledger: session.ledger(),
});

/** Replace every field of the caller's object with another call's, editing its nested arrays first. */
function overwrite(sent: Args, other: Args): void {
  for (const value of Object.values(sent)) if (Array.isArray(value)) value.splice(0, value.length, 'edited');
  for (const key of Object.keys(sent)) delete sent[key];
  Object.assign(sent, structuredClone(other));
}

interface Host {
  readonly session: InteractionSession;
  readonly port: Port;
  /** The context a call of this host carries (an issued delivery id on an acts port). */
  readonly context: () => VizToolCallContext | undefined;
}

const SPEC = { mark: 'point', encoding: { x: { field: 'price', type: 'quantitative' }, y: { field: 'rating', type: 'quantitative' } } };

const HOSTS: Record<string, () => Host> = {
  plain: () => {
    const session = fresh();
    return { session, port: vizAsTools(session, { chartKinds: true }), context: () => undefined };
  },
  'selection history': () => {
    const session = fresh();
    const grant = Object.freeze({ session, revision: 'catalog', reader: 'agent' as const, allows: () => true });
    return { session, port: vizAsTools(session, { as: 'agent', selectionHistory: () => grant }), context: () => undefined };
  },
  'budgeted overview': () => {
    const session = fresh();
    const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true } as const);
    return { session, port: vizAsTools(session, { overviewMaxBytes: 1_000_000, readPosition: () => grant }), context: () => undefined };
  },
  'path-event paging': () => {
    const session = fresh();
    const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true, pathEvents: true } as const);
    return { session, port: vizAsTools(session, { overviewMaxBytes: 1_000_000, pathEventPaging: true, readPosition: () => grant }), context: () => undefined };
  },
  'ordered acts': () => {
    const session = fresh();
    const history = openOrderedHistory(session, { stream: 'demo', generation: 'one', dataRevision: '1' });
    const grant = { session, reader: 'local-agent', revision: '1', allows: () => true };
    let state: ReaderState | undefined;
    const store: ReaderStore = { transaction: (_key, apply) => apply({
      read: () => state, write: (next) => { state = next; }, accepted: () => undefined, rememberAcceptance: () => {},
    }) };
    const reader = openHistoryReader(history, store, () => grant);
    return {
      session, port: vizAsTools(session, { acts: { page: reader.page.bind(reader) } }),
      context: () => {
        reader.qualify();
        return { toolCallId: 'call-1', historyDeliveryId: reader.issue()! };
      },
    };
  },
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-01-02T03:04:05Z'));
});
afterEach(() => vi.useRealTimers());

/** Land `sent` on one host after `edit`, and the untouched call on a twin: the answers and the sessions agree. */
async function editedAgainstTwin(host: string, name: string, sent: Args, edit: (sent: Args, context: Args | undefined) => void, before?: (port: Port) => Promise<unknown>) {
  const [one, twin] = [HOSTS[host]!(), HOSTS[host]!()];
  if (before) {
    await before(one.port);
    await before(twin.port);
  }
  const untouched = structuredClone(sent);
  const context = one.context() as Args | undefined;
  const prepared = await one.port.prepare(name, sent, context as VizToolCallContext | undefined);
  edit(sent, context);
  const landed = prepared.status === 'ready' ? await prepared.land() : prepared.result;
  const expected = await twin.port.call(name, untouched, twin.context());
  expect(text(landed)).toBe(text(expected));
  expect(stateOf(one.session)).toBe(stateOf(twin.session));
  return landed;
}

describe('the grant-first reads and the page checks read what prepare held', () => {
  it('the reviewer\'s probe: with path-event paging, `list` edited into `rename main → trunk` lists, and no path changes', async () => {
    const landed = await editedAgainstTwin('path-event paging', 'viz.paths', { action: 'list' }, (sent) => {
      Object.assign(sent, { action: 'rename', name: 'main', newName: 'trunk' });
    });
    expect(landed).not.toMatchObject({ name: 'trunk' });
  });

  it('`selection_changes`: `changes` edited into `rebaseline` reads the changes, and the marker does not move', async () => {
    const landed = await editedAgainstTwin('selection history', 'viz.selection_changes', { mode: 'changes' }, (sent) => {
      sent['mode'] = 'rebaseline';
    }, (port) => port.call('viz.selection_changes', { mode: 'rebaseline' }));
    expect(landed).not.toMatchObject({ status: 'rebaselined' });
  });

  it('the budgeted `whats_here`: `of: [\'views\']` edited into `of: [\'asOf\']` reads the views part', async () => {
    const landed = await editedAgainstTwin('budgeted overview', 'viz.whats_here', { of: ['views'] }, (sent) => {
      (sent['of'] as string[])[0] = 'asOf';
    });
    expect(landed).toMatchObject({ ok: true });
  });

  it('an acts page: the arguments and the context replaced after prepare read the page asked for', async () => {
    await editedAgainstTwin('ordered acts', 'viz.whats_here', { of: ['acts'] }, (sent, context) => {
      (sent['of'] as string[])[0] = 'views';
      if (context) context['historyDeliveryId'] = 'not-issued';
    }, (port) => port.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 130] }));
  });
});

/** Valid calls per tool: the generated test lands one and overwrites the caller's object with another. */
const POOLS: Record<string, Record<string, readonly Args[]>> = {
  plain: {
    'viz.whats_here': [{}, { of: ['views'] }, { of: ['asOf'] }],
    'viz.dispatch': [
      { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 130] },
      { verb: 'select', viewId: 'scatter', field: 'category', values: ['Casual', 'Work'] },
      { verb: 'annotate', target: 'scatter', note: 'a note' },
    ],
    'viz.declare_analysis': [{ analysisId: 'clustering' }, { analysisId: 'regression' }],
    'viz.why': [{ target: 's1' }, { target: 's2' }],
    'viz.fork': [{ fromCommitId: 's1' }, { fromCommitId: 's2' }],
    'viz.bookmark': [{ label: 'one' }, { label: 'two' }],
    'viz.paths': [{ action: 'list' }, { action: 'rename', name: 'main', newName: 'trunk' }],
    'viz.compare': [{ a: 's1', b: 's1' }, { a: 's1', b: 's2' }],
    'viz.chart_kinds': [{}, { kind: 'point' }],
    'viz.propose_chart': [{ id: 'counts', spec: SPEC }, { id: 'other', spec: { ...SPEC, mark: 'circle' } }],
  },
  'selection history': {
    'viz.selection_changes': [{ mode: 'changes' }, { mode: 'rebaseline' }],
    'viz.dispatch': [{ verb: 'select', viewId: 'scatter', field: 'category', value: 'Casual' }, { verb: 'select', viewId: 'scatter', field: 'category', value: 'Work' }],
  },
  'budgeted overview': {
    'viz.whats_here': [{}, { of: ['views'] }, { of: ['asOf'] }],
    'viz.dispatch': [{ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 130] }, { verb: 'annotate', target: 'scatter', note: 'n' }],
  },
  'path-event paging': {
    'viz.paths': [{ action: 'list' }, { action: 'rename', name: 'main', newName: 'trunk' }, { action: 'events' }],
    'viz.whats_here': [{}, { of: ['views'] }],
    'viz.dispatch': [{ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 130] }, { verb: 'annotate', target: 'scatter', note: 'n' }],
  },
  'ordered acts': {
    'viz.whats_here': [{ of: ['acts'] }, { of: ['views'] }],
    'viz.dispatch': [{ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 130] }, { verb: 'annotate', target: 'scatter', note: 'n' }],
  },
};

/** A small seeded generator (mulberry32), so a generated case that fails is the same case next run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('generated: every tool, every field overwritten after prepare, against a twin session', () => {
  for (const [host, pools] of Object.entries(POOLS)) {
    it(`${host}: 40 calls land as if untouched`, async () => {
      const random = seeded(host.length * 7919);
      const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
      const [one, twin] = [HOSTS[host]!(), HOSTS[host]!()];
      const first = { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 130] };
      await one.port.call('viz.dispatch', first);
      await twin.port.call('viz.dispatch', first);
      const tools = Object.keys(pools);
      for (let n = 0; n < 40; n += 1) {
        const name = tools[n % tools.length]!;
        const pool = pools[name]!;
        const sent = structuredClone(pick(pool));
        const others = Object.values(pools).flat().filter((other) => text(other) !== text(sent));
        const untouched = structuredClone(sent);
        const context = one.context() as Args | undefined;
        const prepared = await one.port.prepare(name, sent, context as VizToolCallContext | undefined);
        overwrite(sent, pick(others));
        if (context) for (const key of Object.keys(context)) context[key] = 'edited';
        const landed = prepared.status === 'ready' ? await prepared.land() : prepared.result;
        const expected = await twin.port.call(name, untouched, twin.context());
        const where = `call ${n}: ${name} ${text(untouched)}`;
        expect(text(landed), where).toBe(text(expected));
        expect(stateOf(one.session), where).toBe(stateOf(twin.session));
      }
    });
  }
});
