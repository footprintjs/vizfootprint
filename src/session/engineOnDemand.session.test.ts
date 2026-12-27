/**
 * AN ACT WAITS FOR THE CALCULATION ENGINE, ONCE (`../calculations/engine/README.md`).
 *
 * The first calculation of a page may take as long as a download. What a session promises has to hold across that
 * wait: the rows are as fresh as ever, a step taken meanwhile is not overrun, and an engine that does not arrive
 * costs that act and nothing else.
 */
import { flowChart } from 'footprintjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnalysisModule, ColumnsOutput } from '../analysis/index.js';
import type { Cause } from '../cause/index.js';
import type { Row } from '../data/index.js';
import type { Dashboard, DashboardDef } from '../def/index.js';
import type { SourceAdapter } from '../source/index.js';
import type { RunSlice } from '../why/index.js';
import type { InteractionSession } from './index.js';

const ENGINE = '../calculations/engine/index.js';
const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const twice = { builtin: 'formula', expression: 'n * 2', name: 'twice', table: 'legs' } as const;
const thrice = { builtin: 'formula', expression: 'twice + n', name: 'thrice', table: 'legs' } as const;

afterEach(() => void vi.doUnmock(ENGINE));

/** A new page. Nothing is loaded, and `arrival` is how the engine gets here: when it settles, or not at all when it rejects. */
async function newPage(arrival: () => Promise<void>) {
  vi.resetModules();
  const real = await vi.importActual<typeof import('../calculations/engine/index.js')>(ENGINE);
  const loadEngine = vi.fn(async () => { await arrival(); return real.loadEngine(); });
  // A bundler leaves the file out that hands the engine over at the start (`../calculations/making/readyMade.ts`). Here it loads, and hands it to nobody.
  vi.doMock(ENGINE, () => ({ ...real, loadEngine, provideEngine: () => {} }));
  const { buildDashboardAsync } = await import('../def/index.js');
  const { allCalculations, defineAnalysis } = await import('../calculations/index.js');

  let rows: readonly Row[] = [{ id: 'a', n: 1 }, { id: 'b', n: 2 }];
  let version = 1;
  const carrier: SourceAdapter = {
    via: 'http',
    open: async () => ({ capabilities: { live: false, pushdown: false }, snapshot: async () => ({ rows: rows.map((row) => ({ ...row })), version: `v${version}`, retrievedAt: 'now' }), close: async () => {} }),
  };
  const def = {
    data: { legs: { source: { format: 'rows', via: 'http', at: 'https://example.test/legs' }, key: 'id' } },
    defaultTable: 'legs', actors: { sheet: { actor: 'user' } },
  } as unknown as DashboardDef;
  const dashboard: Dashboard = await buildDashboardAsync(def, { sources: [carrier], analyses: allCalculations });
  return {
    dashboard, defineAnalysis, loadEngine, session: dashboard.createSession(),
    /** The table gets other rows, as a poll or a button would give it. */
    refresh: (next: readonly Row[]) => { rows = next; version += 1; return dashboard.refresh(['legs']); },
  };
}

/** A promise the test settles. */
function held() {
  let open!: () => void;
  const until = new Promise<void>((resolve) => { open = resolve; });
  return { until: () => until, open };
}

async function column(session: InteractionSession, name: string): Promise<unknown> {
  const read = await session.viewQuery({ table: 'legs', columns: [name] });
  return read.ok ? read.rows.map((row) => row[name]) : read.rejected;
}

/** An analysis that runs itself, without a flowchart, and says itself which of its steps led to its column. */
function ownRunner(): AnalysisModule<never, ColumnsOutput> {
  const result = { ok: true, output: { as: 'columns', table: 'legs', columns: { own: { type: 'int' } } } } as const;
  return {
    id: 'O', kind: 'transform',
    def: { id: 'O', produces: 'columns', inputs: [] },
    run: async () => ({ result, trace: { runId: null, state: { own: [4, 8] }, leadTo: (key) => (key === 'own' ? OWN_STEPS : undefined) } }),
  };
}
const OWN_STEPS: RunSlice = {
  writerId: 'double#1', commitIds: ['double#1', 'read#0'], stageIds: ['double', 'read'],
  limits: { truncated: null, readsKind: 'own', readsCoverage: null, untracked: [], preRun: [], uncertainEdges: 0, notes: [] },
};
const OWN_RECORD = { ok: true, kernel: OWN_STEPS };

describe('the first calculation of a page', () => {
  it('reads its rows once the engine is here, so a table refreshed during the wait is calculated as it is now', async () => {
    const gate = held();
    const { session, refresh } = await newPage(gate.until);
    const act = session.declareAnalysis('T', { def: twice, cause });
    await refresh([{ id: 'a', n: 10 }, { id: 'b', n: 20 }]);
    gate.open();
    expect((await act).materialized).toEqual(['twice']);
    expect(await column(session, 'twice')).toEqual([20, 40]);
  });

  // Nothing may be asked of the table before the wait: a column that was there then need not be there when the rows are read.
  it.each([
    ['formula', twice],
    ['derived column', { builtin: 'derive', name: 'same', table: 'legs', column: { ops: 1, kind: 'row', expr: { col: 'n' } } }],
    ['summary', { builtin: 'aggregate', name: 'sums', table: 'legs', ops: 1, groupBy: ['id'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'n' }] } }] }],
  ] as const)('refuses a %s over a column that a refresh took away during the wait, in the words it has when the refresh comes first', async (_kind, def) => {
    const gate = held();
    const { session, refresh } = await newPage(gate.until);
    const during = session.declareAnalysis('T', { def, cause });
    await refresh([{ id: 'a' }, { id: 'b' }]);
    gate.open();
    const refused = (await during).gap;
    expect(refused).toMatchObject({ detail: expect.stringContaining('"n"') });
    expect((await session.declareAnalysis('T', { def, cause })).gap).toMatchObject({ code: refused!.code, detail: refused!.detail });
    expect(session.log.records).toEqual([]);
  });

  it('does not land over a step taken during the wait, and works when it is asked again', async () => {
    const gate = held();
    const { session } = await newPage(gate.until);
    const act = session.declareAnalysis('T', { def: twice, cause });
    expect((await session.dispatch({ verb: 'filter', viewId: 'sheet', field: 'n', range: [0, 1], cause })).ok).toBe(true);
    gate.open();
    expect((await act).gap).toMatchObject({ code: 'stale-offer', detail: expect.stringContaining('the history moved while this act ran') });
    expect(session.log.records).toHaveLength(1);
    expect((await session.declareAnalysis('T', { def: twice, cause })).materialized).toEqual(['twice']);
  });

  it('goes by what its call said, however the app uses its own objects during the wait', async () => {
    const gate = held();
    const { session } = await newPage(gate.until);
    const call = { def: twice, table: 'legs', input: [{ id: 'a', n: 3 }, { id: 'b', n: 4 }], cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'first' } as Cause, correlationId: 'one' };
    const act = session.declareAnalysis('T', call);
    // The app makes its next call from the same objects.
    call.input[0]!.n = 50;
    call.input.pop();
    Object.assign(call.cause, { requestedBy: 'user', intent: 'second' });
    Object.assign(call, { table: 'elsewhere', correlationId: 'two', def: undefined });
    gate.open();
    expect((await act).commit).toMatchObject({ value: { table: 'legs' }, cause: { requestedBy: 'agent', intent: 'first' }, correlationId: 'one' });
    expect(await column(session, 'twice')).toEqual([6, 8]);
  });

  it('hands an analysis written in code the very rows of its call: it may know them as objects', async () => {
    const gate = held();
    const { session, defineAnalysis } = await newPage(gate.until);
    const rows = [{ id: 'x', n: 3 }, { id: 'y', n: 4 }, { id: 'z', n: 5 }];
    const picked = new Set<unknown>([rows[0], rows[2]]);
    const act = session.declareAnalysis('P', {
      def: defineAnalysis({
        id: 'P', kind: 'transform', produces: 'scalar', inputs: [{ column: 'n' }],
        build: () => flowChart('look', () => {}, 'look').build(), toRunInput: () => ({}),
        readOutput: ({ input }) => ({ ok: true, output: { as: 'scalar', name: 'n', value: (input as typeof rows).filter((row) => picked.has(row)).reduce((sum, row) => sum + row.n, 0) } }),
      }),
      input: rows, cause,
    });
    gate.open();
    expect((await act).result).toMatchObject({ ok: true, output: { value: 8 } });
  });

  it('reads no more of the rows than the calculation needs', async () => {
    const { session } = await newPage(async () => {});
    const input = [{ id: 'a', n: 3 }, { id: 'b', n: 4 }].map((row) => Object.defineProperty(row, 'extra', { enumerable: true, get: () => { throw new Error('not loaded'); } }));
    expect((await session.declareAnalysis('T', { def: twice, input, cause })).materialized).toEqual(['twice']);
  });

  it('is the only one that waits', async () => {
    const { session, loadEngine } = await newPage(async () => {});
    await session.declareAnalysis('T', { def: twice, cause });
    expect(loadEngine).toHaveBeenCalledTimes(1);
    await session.declareAnalysis('U', { def: thrice, cause });
    expect(await column(session, 'thrice')).toEqual([3, 6]);
    expect(loadEngine).toHaveBeenCalledTimes(1);
  });

  it('is not asked of an analysis with a runner of its own: `why` reads what that one says of its run', async () => {
    const { session, loadEngine } = await newPage(async () => {});
    expect((await session.declareAnalysis('O', { def: ownRunner(), cause })).materialized).toEqual(['own']);
    expect(session.why({ kind: 'column', column: 'own' })).toMatchObject(OWN_RECORD);
    expect(loadEngine).not.toHaveBeenCalled();
  });
});

describe('opening a saved session', () => {
  it('waits for the engine before it reads the rows of a step, and `why` finds the record of each', async () => {
    const saved = (await newPage(async () => {})).session;
    await saved.declareAnalysis('T', { def: twice, cause });
    await saved.declareAnalysis('O', { def: ownRunner(), cause });
    const log = JSON.stringify(saved.log.records);

    const gate = held();
    const { session, refresh } = await newPage(gate.until);
    session.registerAnalysis('O', ownRunner());
    const opening = session.replay(log);
    await refresh([{ id: 'a', n: 10 }, { id: 'b', n: 20 }]);
    gate.open();
    expect(await opening).toMatchObject({ ok: true, reran: 2, filed: 0 });
    expect(await column(session, 'twice')).toEqual([20, 40]);
    expect(session.why({ kind: 'column', column: 'own' })).toMatchObject(OWN_RECORD);
  });

  it('stands at the last step of the log while it waits', async () => {
    const saved = (await newPage(async () => {})).session;
    await saved.declareAnalysis('T', { def: twice, cause });
    await saved.dispatch({ verb: 'filter', viewId: 'sheet', field: 'n', range: [0, 1], cause });
    const gate = held();
    const { session, loadEngine } = await newPage(gate.until);
    const opening = session.replay(JSON.stringify(saved.log.records));
    await vi.waitFor(() => expect(loadEngine).toHaveBeenCalled());
    expect(session.cursor()).toBe(saved.cursor());
    gate.open();
    await opening;
    expect(session.cursor()).toBe(saved.cursor());
  });

  it('opens a saved history under the identity its call named, however the app uses that object during the wait', async () => {
    const identity = () => ({ stream: 'legs', generation: 'one', dataRevision: 'v1' });
    const saved = (await newPage(async () => {})).session;
    const kept = (await import('./index.js')).openOrderedHistory(saved, identity());
    await saved.declareAnalysis('T', { def: twice, cause });
    const { body, sha256 } = await kept.checkpoint();

    const gate = held();
    const { dashboard, loadEngine } = await newPage(gate.until);
    const own = identity();
    const opening = (await import('./index.js')).restoreOrderedHistory(() => dashboard.createSession(), own, body, sha256);
    await vi.waitFor(() => expect(loadEngine).toHaveBeenCalled());
    own.generation = 'two';
    gate.open();
    expect((await opening).identity).toEqual(identity());
  });

  it('needs no engine where nothing was calculated', async () => {
    const saved = (await newPage(async () => {})).session;
    await saved.dispatch({ verb: 'filter', viewId: 'sheet', field: 'n', range: [0, 1], cause });
    const { session, loadEngine } = await newPage(async () => {});
    expect(await session.replay(JSON.stringify(saved.log.records))).toMatchObject({ ok: true, landed: 1, filed: 0 });
    expect(loadEngine).not.toHaveBeenCalled();
  });
});

describe('an engine that cannot be loaded', () => {
  it('costs the act: it throws, nothing lands and no name is held, and the next one asks again', async () => {
    let offline = true;
    const { session } = await newPage(async () => { if (offline) throw new Error('the engine is not reachable'); });
    await expect(session.declareAnalysis('T', { def: twice, cause })).rejects.toThrow('the engine is not reachable');
    expect(session.log.records).toEqual([]);
    offline = false;
    expect((await session.declareAnalysis('T', { def: twice, cause })).materialized).toEqual(['twice']);
  });

  it('still opens a saved session: every step is back, and a gap says of each column why it is not', async () => {
    const saved = (await newPage(async () => {})).session;
    await saved.declareAnalysis('T', { def: twice, cause });
    await saved.dispatch({ verb: 'filter', viewId: 'sheet', field: 'n', range: [0, 2], cause });
    await saved.declareAnalysis('U', { def: thrice, cause });
    const log = JSON.stringify(saved.log.records);

    let offline = true;
    const { dashboard } = await newPage(async () => { if (offline) throw new Error('the engine is not reachable'); });
    const without = dashboard.createSession();
    expect(await without.replay(log)).toMatchObject({ ok: true, landed: 3, reran: 0, filed: 2 });
    expect(without.gaps().map(({ code, op, detail }) => ({ code, op, detail }))).toEqual(['T', 'U'].map((id, i) => ({
      code: 'effect-failed', op: 'replay',
      detail: `commit ${saved.log.records[i * 2]!.id} ran analysis "${id}", but re-running it threw: the engine is not reachable`,
    })));
    expect(await column(without, 'twice')).toBe('table "legs" has no column "twice" to return');

    offline = false;
    const again = dashboard.createSession();
    expect(await again.replay(log)).toMatchObject({ ok: true, landed: 3, reran: 2, filed: 0 });
    expect(await column(again, 'thrice')).toEqual([3, 6]);
  });

  it('opens a saved history whole or not at all: `restoreOrderedHistory` throws and says why, and opens it once the engine is here', async () => {
    const identity = { stream: 's', generation: 'g', dataRevision: 'd' };
    const { dashboard: before } = await newPage(async () => {});
    const saved = (await import('./index.js')).openOrderedHistory(before.createSession(), identity);
    await saved.session.declareAnalysis('T', { def: twice, cause });
    const { body, sha256 } = await saved.checkpoint();

    let offline = true;
    const { dashboard } = await newPage(async () => { if (offline) throw new Error('the engine is not reachable'); });
    const { restoreOrderedHistory } = await import('./index.js');
    const restored = () => restoreOrderedHistory(() => dashboard.createSession(), identity, body, sha256);
    await expect(restored()).rejects.toThrow('native replay could not restore this checkpoint: commit s1 ran analysis "T", but re-running it threw: the engine is not reachable');

    offline = false;
    expect(await column((await restored()).session, 'twice')).toEqual([2, 4]);
  });
});
