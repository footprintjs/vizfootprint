/**
 * VALUES A HOST COMPUTED, LANDED AS A REAL COLUMN, WITH A RECEIPT — from the outside.
 *
 * A host that computed one value per row (a score, a rank, a cluster) hands
 * the values in as `(key → value)` pairs on a `keyedColumn` record. The act
 * lands through `analyze` like any column: a real column a chart can use, one
 * commit carrying the whole record (the pairs and the receipt), joined on the
 * table's declared key, with the join's counts on the answer. A replay lands
 * the same column from the log alone. And a definition or a log written before
 * any of this reads exactly as it did.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, type DashboardDef } from '../def/index.js';
import type { Cause } from '../cause/index.js';
import type { DataRow } from '../analysis/index.js';
import { vizAsTools } from '../agent/vizAsTools.js';
import { OLD_DEFINITION_TEXT, OLD_LOG_TEXT, OLD_ROWS } from './keyedColumn.oldLog.fixture.js';
import { allCalculations } from '../calculations/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };

const ROWS = [
  { id: 'a', region: 'north', cases: 120 },
  { id: 'b', region: 'north', cases: 30 },
  { id: 'c', region: 'south', cases: 45 },
  { id: 'd', region: 'south', cases: 5 },
] as unknown as DataRow[];

const RECEIPT = { formula: 'zscore', parameters: { of: 'cases', robust: false }, inputs: { cells: 'sha256:9f2c' } };

function defWith(analyses: DashboardDef['analyses'], opts: { readonly key?: string | null; readonly rows?: readonly DataRow[] } = {}): DashboardDef {
  return {
    data: { cells: { rows: [...(opts.rows ?? ROWS)], ...(opts.key === null ? {} : { key: opts.key ?? 'id' }) } },
    actors: { grid: { actor: 'user', label: 'The grid' } },
    ...(analyses !== undefined ? { analyses } : {}),
    defaultTable: 'cells',
  };
}

type Session = ReturnType<ReturnType<typeof buildDashboard>['createSession']>;

async function read(s: Session, column: string): Promise<unknown[]> {
  const res = await s.viewQuery({ columns: ['id', column], limit: 40 });
  return res.ok ? res.rows.map((r) => r[column]) : [`REFUSED: ${res.rejected}`];
}

const SCORE = { builtin: 'keyedColumn', table: 'cells', name: 'score', values: [['a', 1.5], ['c', -0.5], ['zz', 9]], receipt: RECEIPT } as const;

describe('a keyed column lands, as an act', () => {
  it('a real column, filterable, with the join counted on the answer', async () => {
    const s = buildDashboard(defWith({ score: SCORE }), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('score', { cause });
    expect(made.materialized).toEqual(['score']);
    expect(await read(s, 'score')).toEqual([1.5, null, -0.5, null]);
    expect(made.result).toMatchObject({
      ok: true,
      output: { as: 'columns', columns: { score: { type: 'float' } }, join: { key: 'id', rows: 4, matched: 2, missing: 2, values: 3, unmatched: 1, unmatchedKeys: ['zz'] } },
    });
    // it re-enters as an ordinary column: a condition on it counts rows
    const filtered = await s.dispatch({ verb: 'filter', viewId: 'grid', field: 'score', range: [0, 2], cause });
    expect(filtered.ok).toBe(true);
  });

  it('the commit carries the pairs and the receipt, and serves the receipt back unchanged', async () => {
    const s = buildDashboard(defWith({ score: SCORE }), { analyses: allCalculations }).createSession();
    await s.declareAnalysis('score', { cause });
    const value = s.log.records.at(-1)!.value as { readonly def: { readonly receipt: unknown; readonly values: unknown } };
    expect(value.def.receipt).toEqual(RECEIPT);
    expect(value.def.values).toEqual(SCORE.values);
  });

  it('a receipt keyed by names Object.prototype carries is served back as written', async () => {
    const receipt = JSON.parse('{"__proto__":{"seed":7},"constructor":"rank","toString":"x"}') as Record<string, unknown>;
    const s = buildDashboard(defWith({ score: { ...SCORE, receipt: receipt as never } }), { analyses: allCalculations }).createSession();
    await s.declareAnalysis('score', { cause });
    const served = (s.log.records.at(-1)!.value as { readonly def: { readonly receipt: Record<string, unknown> } }).def.receipt;
    expect(Object.keys(served)).toEqual(['__proto__', 'constructor', 'toString']);
    expect(Object.getOwnPropertyDescriptor(served, '__proto__')?.value).toEqual({ seed: 7 });
    expect(JSON.stringify(served)).toBe(JSON.stringify(receipt));
  });

  it('a replay into a session that declares nothing lands the same column and the same counts', async () => {
    const source = buildDashboard(defWith({ score: SCORE }), { analyses: allCalculations }).createSession();
    await source.declareAnalysis('score', { cause });
    const fresh = buildDashboard(defWith(undefined), { analyses: allCalculations }).createSession();
    expect(await fresh.replay(JSON.stringify(source.log.records))).toMatchObject({ ok: true, landed: 1, reran: 1, filed: 0 });
    expect(await read(fresh, 'score')).toEqual([1.5, null, -0.5, null]);
  });

  it('declared through dispatch, as data, with no TypeScript', async () => {
    const s = buildDashboard(defWith(undefined), { analyses: allCalculations }).createSession();
    const res = await s.dispatch({ verb: 'analyze', analysisId: 'tier', def: { builtin: 'keyedColumn', table: 'cells', name: 'tier', values: [['a', 'top'], ['b', 'low']] }, cause });
    expect(res.ok).toBe(true);
    expect(await read(s, 'tier')).toEqual(['top', 'low', null, null]);
  });

  it('a key column and a landed column named like Object.prototype members', async () => {
    const rows = [{ constructor: 'x' }, { constructor: 'y' }].map((row) => {
      const own: Record<string, unknown> = {};
      Object.defineProperty(own, 'constructor', { value: row.constructor, enumerable: true, writable: true, configurable: true });
      return own;
    }) as unknown as DataRow[];
    const s = buildDashboard(defWith({ v: { builtin: 'keyedColumn', table: 'cells', name: 'valueOf', values: [['y', 2]] } }, { key: 'constructor', rows }), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('v', { cause });
    expect(made.result).toMatchObject({ ok: true, output: { join: { matched: 1, missing: 1, unmatched: 0 } } });
    const res = await s.viewQuery({ columns: ['valueOf'], limit: 10 });
    expect(res.ok && res.rows.map((r) => Object.getOwnPropertyDescriptor(r, 'valueOf')?.value)).toEqual([null, 2]);
  });
});

describe('what it refuses, in a sentence, before anything lands', () => {
  it('a table that declares no key', async () => {
    const s = buildDashboard(defWith({ score: SCORE }, { key: null }), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('score', { cause });
    expect(made.gap).toMatchObject({ code: 'derive-invalid', detail: 'values by key are joined on the table\'s declared key, and table "cells" declares none — declare data.cells.key' });
    expect(s.log.records).toHaveLength(0);
  });

  it('a record whose pairs are not data this act can join — at the def door', () => {
    expect(() => buildDashboard(defWith({ score: { ...SCORE, values: [['a', 1], ['a', 2]] } }), { analyses: allCalculations })).toThrow('analyses["score"].values[1] repeats the key "a" — one key has one value');
  });

  it('a receipt past its bound — at the dispatch door, landing nothing', async () => {
    const s = buildDashboard(defWith(undefined), { analyses: allCalculations }).createSession();
    const res = await s.dispatch({ verb: 'analyze', analysisId: 'score', def: { ...SCORE, receipt: { blob: 'x'.repeat(5000) } }, cause });
    expect(res).toMatchObject({ ok: false, rejection: { code: 'guard-failed' } });
    expect(res.ok === false && res.rejection.detail).toContain('bytes as JSON, past the 4096 bytes a receipt may take');
    expect(s.log.records).toHaveLength(0);
  });
});

describe('the agent door — a column an agent lands carries its call identity', () => {
  it('declare_analysis takes the record as data, lands it under the call, and answers with the counts', async () => {
    const s = buildDashboard(defWith(undefined), { analyses: allCalculations }).createSession();
    const port = vizAsTools(s);
    const res = await port.call('viz.declare_analysis', { analysisId: 'score', def: SCORE, table: 'cells' }, { toolCallId: 'call-7', runId: 'run-1', correlationId: 'turn-1' });
    expect(res).toMatchObject({ ok: true, verb: 'analyze' });
    expect(JSON.stringify(res)).toContain('"unmatchedKeys":["zz"]');
    expect(s.log.records.at(-1)).toMatchObject({ agentCall: { toolCallId: 'call-7', runId: 'run-1' }, correlationId: 'turn-1' });
    expect(await read(s, 'score')).toEqual([1.5, null, -0.5, null]);
  });

  it('refuses a declaration that is not a record as data, and a table that is not a name', async () => {
    const port = vizAsTools(buildDashboard(defWith(undefined), { analyses: allCalculations }).createSession());
    expect(await port.call('viz.declare_analysis', { analysisId: 'x', def: { kind: 'transform' } })).toEqual({
      ok: false, reason: 'PAYLOAD_INVALID', detail: 'declare_analysis.def, if given, must be a builtin record { builtin, … } — a declaration as data',
    });
    expect(await port.call('viz.declare_analysis', { analysisId: 'x', def: SCORE, table: 7 })).toEqual({
      ok: false, reason: 'PAYLOAD_INVALID', detail: 'declare_analysis.table, if given, must be a non-empty table name',
    });
  });

  it('the dispatch tool\'s own analyze verb still reads only the id', async () => {
    const port = vizAsTools(buildDashboard(defWith(undefined), { analyses: allCalculations }).createSession());
    expect(await port.call('viz.dispatch', { verb: 'analyze', analysisId: 'score', def: SCORE })).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
  });
});

describe('the agent door — an agent\'s declaration takes only a name nobody else holds', () => {
  const pairs = (name: string, value: number) => ({ builtin: 'keyedColumn', table: 'cells', name, values: [['a', value]] }) as const;
  // the definition's own analysis: its id comes from the cast, and so may be any name
  const withDefinition = (id: string): DashboardDef => defWith(JSON.parse(JSON.stringify({ [id]: SCORE })) as DashboardDef['analyses']);
  const ids = [
    { label: 'plain names', definition: 'score', person: 'mine', agent: 'theirs', fresh: 'new' },
    { label: 'names Object.prototype carries', definition: '__proto__', person: 'constructor', agent: 'toString', fresh: 'valueOf' },
  ];

  /** The person's act and the agent's act, landed on one session. */
  async function declaredByBoth(s: Session, id: (typeof ids)[number]): Promise<void> {
    expect(await s.dispatch({ verb: 'analyze', analysisId: id.person, def: pairs('by_person', 1), cause }, { as: 'user' })).toMatchObject({ ok: true });
    expect(await vizAsTools(s).call('viz.declare_analysis', { analysisId: id.agent, def: pairs('by_agent', 1) })).toMatchObject({ ok: true });
  }

  /** The four rulings, asked of whatever session holds the two acts. */
  async function rulings(s: Session, id: (typeof ids)[number]): Promise<void> {
    const port = vizAsTools(s);
    const before = await s.declareAnalysis(id.definition, { cause });
    const refusedDefinition = await port.call('viz.declare_analysis', { analysisId: id.definition, def: pairs('takeover', 9) });
    expect(refusedDefinition).toMatchObject({
      ok: false, verb: 'analyze',
      gap: { code: 'guard-failed', detail: `analysis "${id.definition}" is the dashboard's own: its definition declares it, and an agent's act may not declare over it — choose another id` },
    });
    // nothing registered, nothing landed: the host's analysis answers exactly as before
    expect(s.analysisDeclaredBy(id.definition)).toEqual({ by: 'definition' });
    expect((await s.declareAnalysis(id.definition, { cause })).result).toEqual(before.result);
    expect(await read(s, 'takeover')).toEqual([expect.stringContaining('REFUSED')]);

    const personal = s.analysisDeclaredBy(id.person);
    expect(personal).toMatchObject({ by: 'act', actor: 'user' });
    const refusedPerson = await port.call('viz.declare_analysis', { analysisId: id.person, def: pairs('by_person', 9) });
    expect(refusedPerson).toMatchObject({
      ok: false, verb: 'analyze',
      gap: { code: 'guard-failed', detail: `analysis "${id.person}" was declared by a user's act (commit ${(personal as { commitId: string }).commitId}), and an agent's act may not replace it — choose another id` },
    });
    expect(s.analysisDeclaredBy(id.person)).toEqual(personal);

    const landed = await port.call('viz.declare_analysis', { analysisId: id.agent, def: pairs('by_agent', 2) }, { toolCallId: 'call-9', runId: 'run-2' });
    expect(landed).toMatchObject({ ok: true, verb: 'analyze' });
    expect(s.log.records.at(-1)).toMatchObject({ agentCall: { toolCallId: 'call-9', runId: 'run-2' } });
    expect(s.analysisDeclaredBy(id.agent)).toEqual({ by: 'act', actor: 'agent', commitId: s.log.records.at(-1)!.id });
    expect(await read(s, 'by_agent')).toEqual([2, null, null, null]);

    expect(s.analysisDeclaredBy(id.fresh)).toBeUndefined();
    expect(await port.call('viz.declare_analysis', { analysisId: id.fresh, def: pairs('by_new', 3) }, { toolCallId: 'call-10', runId: 'run-2' })).toMatchObject({ ok: true });
    expect(s.log.records.at(-1)).toMatchObject({ agentCall: { toolCallId: 'call-10', runId: 'run-2' } });
    expect(await read(s, 'by_new')).toEqual([3, null, null, null]);
  }

  for (const id of ids) {
    it(`on the session that made the acts — ${id.label}`, async () => {
      const s = buildDashboard(withDefinition(id.definition), { analyses: allCalculations }).createSession();
      await declaredByBoth(s, id);
      await rulings(s, id);
    });

    it(`after a replay from the log — ${id.label}`, async () => {
      const source = buildDashboard(withDefinition(id.definition), { analyses: allCalculations }).createSession();
      await declaredByBoth(source, id);
      const fresh = buildDashboard(withDefinition(id.definition), { analyses: allCalculations }).createSession();
      expect(await fresh.replay(JSON.stringify(source.log.records))).toMatchObject({ ok: true });
      await rulings(fresh, id);
    });
  }

  it('on another branch the declaration in force keeps its maker', async () => {
    const id = ids[0]!;
    const s = buildDashboard(withDefinition(id.definition), { analyses: allCalculations }).createSession();
    await declaredByBoth(s, id);
    // back to before either act: the analyses are still declared on this session, and still theirs
    expect(s.seek(s.log.records[0]!.parent ?? s.log.records[0]!.id)).toMatchObject({ ok: true });
    expect(s.analysisDeclaredBy(id.person)).toMatchObject({ by: 'act', actor: 'user' });
    await rulings(s, id);
    expect(s.branches().length).toBeGreaterThan(1);
  });

  it('a name the host registered on the session is the host\'s', async () => {
    const s = buildDashboard(defWith(undefined), { analyses: allCalculations }).createSession();
    s.registerAnalysis('hosted', pairs('by_host', 1));
    expect(s.analysisDeclaredBy('hosted')).toEqual({ by: 'host' });
    expect(await vizAsTools(s).call('viz.declare_analysis', { analysisId: 'hosted', def: pairs('by_host', 9) })).toMatchObject({
      ok: false, verb: 'analyze',
      gap: { code: 'guard-failed', detail: 'analysis "hosted" is the host\'s own: the host registered it on this session, and an agent\'s act may not declare over it — choose another id' },
    });
    expect(s.log.records).toHaveLength(0);
  });

  it('a call without a def runs the declared analysis as it always did', async () => {
    const a = buildDashboard(defWith({ score: SCORE }), { analyses: allCalculations }).createSession();
    const b = buildDashboard(defWith({ score: SCORE }), { analyses: allCalculations }).createSession();
    const viaPort = await vizAsTools(a).call('viz.declare_analysis', { analysisId: 'score' });
    const viaDispatch = await vizAsTools(b).call('viz.dispatch', { verb: 'analyze', analysisId: 'score' });
    expect(viaPort).toMatchObject({ ok: true, verb: 'analyze' });
    expect(JSON.stringify(viaPort).replaceAll(/"(id|commitId|ts)":"?[^",}]*"?/g, '')).toBe(JSON.stringify(viaDispatch).replaceAll(/"(id|commitId|ts)":"?[^",}]*"?/g, ''));
  });
});

describe('a declaration takes force only when its act commits', () => {
  const PLAIN = { rows: [{ n: 1 }] };
  const twoTables = (): DashboardDef => ({ ...defWith(undefined), data: { cells: { rows: [...ROWS], key: 'id' }, plain: PLAIN } as DashboardDef['data'] });
  const keyed = (name: string, value: number, table = 'cells') => ({ builtin: 'keyedColumn', table, name, values: [['a', value]] }) as const;

  /** Everything a refused act must leave as it found it. */
  function stateOf(s: Session, id: string) {
    return { has: s.hasAnalysis(id), ids: s.analysisIds(), by: s.analysisDeclaredBy(id), records: s.log.records.length };
  }

  /** Each way an agent's act can end without landing, with the refusal it answers. */
  const REFUSED: readonly { readonly label: string; readonly args: (id: string) => Record<string, unknown>; readonly code: string }[] = [
    { label: 'a table the session has no provider for', args: (id) => ({ analysisId: id, def: keyed('late', 7), table: 'nope' }), code: 'derive-source-refused' },
    { label: 'an act that reads another table than the record names', args: (id) => ({ analysisId: id, def: keyed('late', 7, 'plain') }), code: 'derive-invalid' },
    { label: 'a table that declares no key', args: (id) => ({ analysisId: id, def: keyed('late', 7, 'plain'), table: 'plain' }), code: 'derive-invalid' },
    { label: 'a record the validator refuses', args: (id) => ({ analysisId: id, def: { builtin: 'keyedColumn', table: 'cells', name: 'late', values: [['a', 1], ['a', 2]] } }), code: 'guard-failed' },
  ];

  for (const already of [false, true]) {
    for (const refusal of REFUSED) {
      it(`${refusal.label} leaves ${already ? 'an id the agent declared' : 'a new id'} exactly as it was, and a valid call after it acts as if it never happened`, async () => {
        const s = buildDashboard(twoTables(), { analyses: allCalculations }).createSession();
        const port = vizAsTools(s);
        if (already) expect(await port.call('viz.declare_analysis', { analysisId: 'mine', def: keyed('first', 1) })).toMatchObject({ ok: true });
        const before = stateOf(s, 'mine');
        const refused = await port.call('viz.declare_analysis', refusal.args('mine'));
        expect(refused).toMatchObject({ ok: false, gap: { code: refusal.code } });
        expect(stateOf(s, 'mine')).toEqual(before);
        expect(await read(s, 'late')).toEqual([expect.stringContaining('REFUSED')]);
        if (already) {
          // the analysis under that id still answers what it answered: its own value, not the refused one
          const again = await s.declareAnalysis('mine', { cause });
          expect(again.result).toMatchObject({ ok: true, output: { columns: { first: { type: 'float' } } } });
          expect(s.analysisDeclaredBy('mine')).toMatchObject({ by: 'act', actor: 'agent', commitId: before.by!.by === 'act' ? before.by!.commitId : '' });
        } else {
          await expect(s.declareAnalysis('mine', { cause })).rejects.toThrow('unknown analysis "mine"');
        }
        // the valid call under the same id: what a session that never saw the refusal does
        const valid = await port.call('viz.declare_analysis', { analysisId: 'mine', def: keyed('second', 5) });
        expect(valid).toMatchObject({ ok: true, analysis: { result: { ok: true, output: { join: { matched: 1 } } } } });
        expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'act', actor: 'agent', commitId: s.log.records.at(-1)!.id });
        expect(await read(s, 'second')).toEqual([5, null, null, null]);
      });
    }

    it(`an agent's act that throws leaves ${already ? 'an id already declared' : 'a new id'} exactly as it was`, async () => {
      const s = buildDashboard(twoTables(), { analyses: allCalculations }).createSession();
      if (already) await s.declareAnalysis('mine', { def: keyed('first', 1), cause });
      const before = stateOf(s, 'mine');
      // an agent's cause the session cannot read throws before anything is done
      await expect(s.declareAnalysis('mine', { def: keyed('late', 7), cause: { requestedBy: 'agent', computedBy: 'nobody' } as unknown as Cause })).rejects.toThrow('invalid Cause');
      expect(stateOf(s, 'mine')).toEqual(before);
      const valid = await s.declareAnalysis('mine', { def: keyed('second', 5), cause });
      expect(valid.commit).toBeDefined();
      expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'act', actor: 'user', commitId: valid.commit!.id });
    });

    it(`an act no agent made that throws leaves ${already ? 'an id already declared' : 'a new id'} as the build before the name rule did: its declaration registered`, async () => {
      const s = buildDashboard(twoTables(), { analyses: allCalculations }).createSession();
      if (already) await s.declareAnalysis('mine', { def: keyed('first', 1), cause });
      // a cause the session cannot read throws inside the act, after the declaration was registered
      await expect(s.declareAnalysis('mine', { def: keyed('late', 7), cause: { requestedBy: 'nobody' } as unknown as Cause })).rejects.toThrow('invalid Cause');
      expect(s.hasAnalysis('mine')).toBe(true);
      // no act's commit stands behind it
      expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'host' });
      expect((await s.declareAnalysis('mine', { cause })).result).toMatchObject({ ok: true, output: { columns: { late: { type: 'float' } } } });
    });
  }

  it('a declaration that came through an act is the act\'s actor\'s, never the host\'s — through the session\'s own door too', async () => {
    const s = buildDashboard(twoTables(), { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('typed', { def: keyed('typed', 1), cause, as: 'user' });
    expect(s.analysisDeclaredBy('typed')).toEqual({ by: 'act', actor: 'user', commitId: made.commit!.id });
    const fresh = buildDashboard(twoTables(), { analyses: allCalculations }).createSession();
    expect(await fresh.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true });
    expect(fresh.analysisDeclaredBy('typed')).toEqual({ by: 'act', actor: 'user', commitId: made.commit!.id });
  });
});

describe('old definitions and old logs read exactly as before', () => {
  it('a definition and a log written by the build before keyed columns build, replay and read back the same', async () => {
    const def = JSON.parse(OLD_DEFINITION_TEXT) as DashboardDef;
    // the definition as it was builds and its derive lands the same values
    const live = buildDashboard(def, { analyses: allCalculations }).createSession();
    await live.declareAnalysis('rate', { cause });
    expect((await live.viewQuery({ columns: ['id', 'rate'], limit: 10 }))).toMatchObject({ ok: true, rows: OLD_ROWS });
    // the log as it was replays, with nothing declared, to the same rows
    const fresh = buildDashboard({ ...def, analyses: {} }, { analyses: allCalculations }).createSession();
    expect(await fresh.replay(OLD_LOG_TEXT)).toMatchObject({ ok: true, landed: 1, reran: 1, filed: 0 });
    expect(await fresh.viewQuery({ columns: ['id', 'rate'], limit: 10 })).toMatchObject({ ok: true, rows: OLD_ROWS });
    // and the same record, written today, is the record the old log holds
    expect(JSON.stringify(live.log.records.map(({ value }) => value))).toBe(JSON.stringify((JSON.parse(OLD_LOG_TEXT) as { value: unknown }[]).map(({ value }) => value)));
    // …and the log as it was is, after the replay, the replaying session's log byte for byte — but for
    // the mark every replay has always put on a replayed act's cause
    const unmarked = fresh.log.records.map((record) => {
      const { replayed, ...cause } = record.cause;
      expect(replayed).toBe(true);
      return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, key === 'cause' ? cause : value]));
    });
    expect(JSON.stringify(unmarked)).toBe(JSON.stringify(JSON.parse(OLD_LOG_TEXT)));
  });
});
