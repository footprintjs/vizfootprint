/**
 * PREPARE, THEN LAND — the laws of `VizPrepare.prepare`, each pinned here (the held copies and the oracle: `heldCall.test.ts`).
 *
 *  P1 one path: `call` is `prepare` then `land` (or the refusal). Every case of the table runs on two fresh
 *     sessions, one through `call` and one through `prepare` + `land`: the results and the sessions are equal.
 *  P2 prepare lands nothing: the log, cursor, head, bookmarks, paths and ledger are what they were, and no host
 *     reader (the acts reader, the selection history, the read-position grant) is asked. The gap ledger gains one row
 *     only for a call the session's rules refuse now: `refused`, with the gap in its answer. A malformed execution
 *     identity is `ready` with no `act`: its land files the gap.
 *  P3 land once: a second `land()` answers the first one's promise.
 *  P4 `act` is the truth: present when landing hands the session one `DispatchAction`, equal to what it receives.
 *  P5 no promise: what the session's rules refuse now is `refused`; what only the land can find out is its result.
 *
 * The approval port's `prepare` is pinned beside it, in `pointApproval/prepare.test.mjs`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools, vizToolNames } from './index.js';
import type { InteractionSession } from '../session/index.js';
import { openHistoryReader, openOrderedHistory, type ReaderState, type ReaderStore } from '../session/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { heldDashboard } from '../session/heldAct.coverage.helpers.js';
import type { VizPrepare, VizPrepared, VizToolCallContext, VizToolResult, VizToolsPort } from './index.js';
import { landPrepared } from './prepared.js';

type Call = readonly [name: string, args?: unknown, context?: VizToolCallContext];

interface Host {
  readonly session: InteractionSession;
  readonly port: VizToolsPort & VizPrepare;
  /** Host readers a prepare must not ask: each counts its asks. */
  readonly asked: () => number;
  /** The context a call of this host carries, made fresh per host (an issued delivery id, for one). */
  readonly context?: () => VizToolCallContext;
}

const fresh = () => buildDashboard(makeDashboardDef()).createSession();

function counted<T extends (...args: never[]) => unknown>(fn: T, count: { n: number }): T {
  return ((...args: never[]) => {
    count.n += 1;
    return fn(...args);
  }) as T;
}

/** Each host builds its port over a fresh session; the cases below run on it. */
const HOSTS: Record<string, () => Host> = {
  plain: () => {
    const session = fresh();
    return { session, port: vizAsTools(session, { chartKinds: true }), asked: () => 0 };
  },
  'api-safe names in a namespace': () => {
    const session = fresh();
    return { session, port: vizAsTools(session, { namespace: 'desk', names: 'api-safe' }), asked: () => 0 };
  },
  'selection history': () => {
    const session = fresh();
    const count = { n: 0 };
    const grant = Object.freeze({ session, revision: 'catalog', reader: 'agent' as const, allows: () => true });
    return { session, port: vizAsTools(session, { as: 'agent', selectionHistory: counted(() => grant, count) }), asked: () => count.n };
  },
  'budgeted overview': () => {
    const session = fresh();
    const count = { n: 0 };
    const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true } as const);
    return { session, port: vizAsTools(session, { overviewMaxBytes: 1_000_000, readPosition: counted(() => grant, count) }), asked: () => count.n };
  },
  'path-event paging': () => {
    const session = fresh();
    const count = { n: 0 };
    const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true, pathEvents: true } as const);
    return { session, port: vizAsTools(session, { overviewMaxBytes: 1_000_000, pathEventPaging: true, readPosition: counted(() => grant, count) }), asked: () => count.n };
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
    const count = { n: 0 };
    const acts = { page: counted(reader.page.bind(reader), count) };
    const port = vizAsTools(session, { acts });
    return {
      session, port, asked: () => count.n,
      context: () => {
        reader.qualify();
        return { toolCallId: 'call-1', historyDeliveryId: reader.issue()! };
      },
    };
  },
};

const pick = { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 130], intent: 'focus mid prices' };
const SPEC = { mark: 'point', encoding: { x: { field: 'price', type: 'quantitative' }, y: { field: 'rating', type: 'quantitative' } } };

/** The case table: per host, a run of calls; later calls read what earlier ones landed (`s1` is the first commit). */
const CASES: Record<string, readonly Call[]> = {
  plain: [
    ['viz.whats_here'],
    ['viz.whats_here', { of: ['views'] }],
    ['viz.whats_here', { unlisted: 1 }],
    ['viz.dispatch', pick, { toolCallId: 'call-1', runId: 'run-1' }],
    ['viz.dispatch', { verb: 'select', viewId: 'nowhere', field: 'price', value: 1 }],
    ['viz.dispatch', { verb: 'emit_pointermove' }],
    ['viz.dispatch', pick, { toolCallId: '' }],
    ['viz.dispatch', { verb: 'select', viewId: 'scatter', field: 'category', value: 'A' }, { toolCallId: 'call-2', correlationId: 'turn-1' }],
    ['viz.declare_analysis', { analysisId: 'clustering' }],
    ['viz.declare_analysis', { analysisId: 'clustering', def: 5 }],
    ['viz.declare_analysis', { analysisId: 7 }],
    ['viz.why', { target: 's1' }],
    ['viz.why', { target: 5 }],
    ['viz.fork', { fromCommitId: 's1' }, { toolCallId: 'call-3', correlationId: 'turn-2' }],
    ['viz.bookmark', { label: 'mid prices' }],
    ['viz.paths', { action: 'list' }],
    ['viz.paths', { action: 'switch' }],
    ['viz.compare', { a: 's1', b: 's2' }],
    ['viz.compare', { a: 's1', b: 5 }],
    ['viz.chart_kinds', {}],
    ['viz.propose_chart', { id: 'counts', spec: SPEC, rationale: 'price against rating' }],
    ['viz.propose_chart', { id: 'counts', spec: { mark: 'bar', encoding: { y: { aggregate: 'count' } } } }],
    ['viz.propose_chart', { id: 'counts', spec: 5 }],
    ['viz.nothing'],
  ],
  'api-safe names in a namespace': [
    [vizToolNames({ namespace: 'desk', style: 'api-safe' }).encode('desk.dispatch'), pick],
    [vizToolNames({ namespace: 'desk', style: 'api-safe' }).encode('desk.bookmark'), { label: 'b' }],
    [vizToolNames({ namespace: 'desk', style: 'api-safe' }).encode('desk.whats_here')],
  ],
  'selection history': [
    ['viz.selection_changes', { mode: 'rebaseline' }],
    ['viz.dispatch', { verb: 'select', viewId: 'scatter', field: 'category', value: 'A' }],
    ['viz.selection_changes', { mode: 'changes' }],
    ['viz.selection_changes', { mode: 'sideways' }],
  ],
  'budgeted overview': [
    ['viz.whats_here', {}],
    ['viz.whats_here', 5],
    ['viz.whats_here', {}, { toolCallId: '' }],
    ['viz.whats_here', {}, { get toolCallId(): string { throw new Error('unreadable'); } } as never],
    ['viz.dispatch', pick],
  ],
  'path-event paging': [
    ['viz.dispatch', pick],
    ['viz.paths', { action: 'events' }],
    ['viz.paths', { action: 'list' }],
    ['viz.paths', { unlisted: 1 }],
  ],
  'ordered acts': [
    ['viz.dispatch', pick],
    ['viz.whats_here', { of: ['acts'] }, 'context' as never],
    ['viz.whats_here', {}],
    ['viz.whats_here', { unlisted: 1 }],
  ],
};

/** A host's `'context'` marker stands for a context it issues itself. */
const contextOf = (host: Host, call: Call): VizToolCallContext | undefined => ((call[2] as unknown) === 'context' ? host.context!() : call[2]);

/** What a session holds that a call could change. */
const stateOf = (session: InteractionSession) => structuredClone({
  commits: session.commits('anywhere'), gaps: session.gaps(), cursor: session.cursor(), head: session.head,
  bookmarks: session.bookmarks(), paths: session.paths({ includeArchived: true }), ledger: session.ledger(),
});

/** Issued ids differ between two hosts by design; everything else must be equal. */
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const text = (value: unknown): string => String(JSON.stringify(value)).replace(UUID, '<id>');

async function viaCall(host: Host, call: Call): Promise<VizToolResult> {
  return host.port.call(call[0], call[1], contextOf(host, call));
}

async function viaPrepare(host: Host, call: Call): Promise<VizToolResult> {
  const prepared = await host.port.prepare(call[0], call[1], contextOf(host, call));
  return prepared.status === 'ready' ? prepared.land() : prepared.result;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-01-02T03:04:05Z'));
});
afterEach(() => vi.useRealTimers());

describe('P1 — `call` is `prepare` then `land`: one path, the same results and the same session', () => {
  for (const [name, calls] of Object.entries(CASES)) {
    it(`${name}: every call answers alike both ways, and leaves the sessions alike`, async () => {
      const one = HOSTS[name]!();
      const other = HOSTS[name]!();
      for (const call of calls) {
        expect(text(await viaPrepare(other, call)), `${call[0]} ${text(call[1])}`).toBe(text(await viaCall(one, call)));
        expect(text(stateOf(other.session))).toBe(text(stateOf(one.session)));
      }
    });
  }
});

/** The gaps in the answers of calls the session refused at `prepare`: each is the ledger's own row. */
const gapsOf = (prepared: readonly VizPrepared[]) => prepared.flatMap((one) => (one.status === 'refused' && one.result['gap'] !== undefined ? [one.result['gap']] : []));

describe('P2 — `prepare` lands nothing', () => {
  for (const [name, calls] of Object.entries(CASES)) {
    it(`${name}: after each prepare the session is what it was, and no host reader was asked`, async () => {
      const host = HOSTS[name]!();
      for (const call of calls) {
        const before = stateOf(host.session);
        const asked = host.asked();
        const prepared = await host.port.prepare(call[0], call[1], contextOf(host, call));
        const after = stateOf(host.session);
        expect(host.asked()).toBe(asked);
        expect(after).toEqual({ ...before, gaps: [...before.gaps, ...gapsOf([prepared])] });
        await landPrepared(prepared);
      }
    });
  }

  it('a malformed identity is `ready` with no act: its land files the gap `call` files, once, and answers the refusal', async () => {
    const session = fresh();
    const prepared = await vizAsTools(session).prepare('viz.dispatch', pick, { toolCallId: '' });
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    expect(prepared.tool).toBe('dispatch');
    expect('act' in prepared).toBe(false);
    expect(session.gaps()).toHaveLength(0);
    const result = await prepared.land();
    expect(result).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'agentCall must carry a non-empty toolCallId', gap: session.gaps()[0] });
    await prepared.land();
    expect(session.gaps()).toHaveLength(1);
    const other = fresh();
    expect(text(await vizAsTools(other).call('viz.dispatch', pick, { toolCallId: '' }))).toBe(text(result));
  });

  it('a malformed identity on a name the port does not serve: `ready`, its `tool` the name sent; its land files the gap `call` files', async () => {
    const session = fresh();
    const prepared = await vizAsTools(session).prepare('other.tool', {}, { toolCallId: '' });
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    expect(prepared.tool).toBe('other.tool');
    expect(session.gaps()).toHaveLength(0);
    const result = await prepared.land();
    expect(text(result)).toBe(text(await vizAsTools(fresh()).call('other.tool', {}, { toolCallId: '' })));
    expect(session.gaps()).toHaveLength(1);
  });

  it('a prepared call that never lands changes nothing, however long it is held', async () => {
    const session = fresh();
    const port = vizAsTools(session);
    const before = stateOf(session);
    const prepared: VizPrepared[] = [];
    for (const call of CASES['plain']!) prepared.push(await port.prepare(call[0], call[1], call[2]));
    expect(stateOf(session)).toEqual({ ...before, gaps: gapsOf(prepared) });
    expect(gapsOf(prepared).map((gap) => (gap as { code: string }).code)).toEqual(['needs-view', 'chart-transforms-not-owned']);
  });
});

describe('P3 — a prepared call lands once', () => {
  it('a second `land()` answers the first one\'s promise; the act lands one commit', async () => {
    const session = fresh();
    const prepared = await vizAsTools(session).prepare('viz.dispatch', pick);
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    const first = prepared.land();
    expect(prepared.land()).toBe(first);
    const detached = prepared.land;
    expect(detached()).toBe(first);
    expect(await first).toMatchObject({ ok: true, commit: { id: 's1' } });
    expect(session.commits('anywhere')).toHaveLength(1);
  });

  it('a read lands once too: its answer is kept', async () => {
    const prepared = await vizAsTools(fresh()).prepare('viz.whats_here');
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    expect(prepared.land()).toBe(prepared.land());
  });

  it('a land that throws rejects, and a second land answers the same rejection', async () => {
    const session = fresh();
    const prepared = await vizAsTools(session).prepare('viz.dispatch', pick);
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    vi.spyOn(session, 'dispatch').mockImplementation(() => { throw new Error('session down'); });
    const first = prepared.land();
    await expect(first).rejects.toThrow('session down');
    expect(prepared.land()).toBe(first);
    expect(session.dispatch).toHaveBeenCalledTimes(1);
  });
});

describe('P4 — `act` is what the session receives; `tool` is the bare name', () => {
  const ACTS: readonly (readonly [string, Record<string, unknown>, VizToolCallContext?])[] = [
    ['dispatch', pick],
    ['dispatch', { verb: 'select', viewId: 'scatter', field: 'category', value: 'A', asOf: 'o-s2' }, { toolCallId: 'c', correlationId: 'turn' }],
    ['dispatch', { verb: 'annotate', target: 'scatter', note: 'a note' }],
    ['declare_analysis', { analysisId: 'clustering' }],
    ['fork', { fromCommitId: 's1' }, { toolCallId: 'c', correlationId: 'turn' }],
    ['bookmark', { label: 'mid prices' }],
  ];

  for (const [namespace, style] of [['viz', 'dotted'], ['desk', 'api-safe']] as const) {
    it(`each act-making tool hands the session exactly its \`act\` (${namespace}, ${style} names)`, async () => {
      const session = fresh();
      const port = vizAsTools(session, { namespace, names: style });
      const names = vizToolNames({ namespace, style });
      await port.call(names.encode(`${namespace}.dispatch`), pick);
      const seen = vi.spyOn(session, 'dispatch');
      for (const [tool, args, context] of ACTS) {
        const prepared = await port.prepare(names.encode(`${namespace}.${tool}`), args, context);
        if (prepared.status !== 'ready') throw new Error(`expected ${tool} to be ready`);
        expect(prepared.tool).toBe(tool);
        expect(prepared.act).toBeDefined();
        await prepared.land();
        expect(seen.mock.lastCall?.[0]).toEqual(prepared.act);
      }
      expect(seen).toHaveBeenCalledTimes(ACTS.length);
    });
  }

  it('the `act` handed out is a deeply frozen copy: it cannot be edited, and the prepared call cannot either', async () => {
    const session = fresh();
    const prepared = await vizAsTools(session).prepare('viz.dispatch', pick);
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    expect(Object.isFrozen(prepared)).toBe(true);
    expect(Object.isFrozen(prepared.act)).toBe(true);
    expect(Object.isFrozen((prepared.act as { value: unknown }).value)).toBe(true);
    expect(() => { (prepared.act as { value: unknown }).value = [0, 1]; }).toThrow(TypeError);
    expect(() => { ((prepared.act as { value: number[] }).value).push(1); }).toThrow(TypeError);
    await prepared.land();
    expect(session.commits('anywhere')[0]).toMatchObject({ value: [60, 130] });
  });

  it('a read, a path change and a proposal hand no `act`; their land performs them', async () => {
    const session = fresh();
    const port = vizAsTools(session, { chartKinds: true });
    const READS: readonly (readonly [string, unknown])[] = [
      ['whats_here', {}], ['why', { target: 's1' }], ['paths', { action: 'list' }], ['compare', { a: 's1', b: 's1' }],
      ['chart_kinds', {}], ['propose_chart', { id: 'counts', spec: SPEC }],
    ];
    for (const [tool, args] of READS) {
      const prepared = await port.prepare(`viz.${tool}`, args);
      expect(prepared).toMatchObject({ status: 'ready', tool });
      expect('act' in prepared).toBe(false);
    }
  });
});

describe('P5 — what the session\'s rules refuse now is `refused`; `ready` is still not its yes', () => {
  const NOWHERE = { verb: 'select', viewId: 'nowhere', field: 'price', value: 1 };

  it('an act the port could read and the session refuses is refused at `prepare`, with the answer and the gap of `call`', async () => {
    const [session, called] = [fresh(), fresh()];
    const prepared = await vizAsTools(session).prepare('viz.dispatch', NOWHERE);
    expect(prepared).toMatchObject({ status: 'refused', result: { ok: false, gap: { code: 'needs-view', detail: 'no declared view "nowhere"' } } });
    expect(text((prepared as { result: unknown }).result)).toBe(text(await vizAsTools(called).call('viz.dispatch', NOWHERE)));
    expect(session.gaps()).toEqual(called.gaps());
  });

  it('an act that would land when it was prepared, and no longer does, comes back as the session\'s refusal at the land', async () => {
    const { s, down } = heldDashboard();
    const prepared = await vizAsTools(s).prepare('viz.dispatch', pick);
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    down();
    expect(await prepared.land()).toMatchObject({ ok: false, gap: { code: 'needs-backend-data' } });
    expect(s.gaps()).toHaveLength(1);
  });
});
