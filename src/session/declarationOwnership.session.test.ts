/**
 * WHO HOLDS A NAME — judged by the session, from the declarer of the analysis
 * that holds it, at the moment the act would take the name.
 *
 * Pinned here: one declaring act per id at a time, because the session does
 * not run acts one at a time (two `declareAnalysis` calls may overlap across
 * their awaits); one act per landed name at a time, for the same reason; the id
 * rule at the session's own door, whichever door an agent's act came through;
 * and the README's table (*Who holds a name*), every row of it, generated from
 * the README itself, live and after a replay.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDashboard, type DashboardDef } from '../def/index.js';
import { memoryProvider } from '../data/index.js';
import type { Cause } from '../cause/index.js';
import type { DataRow } from '../analysis/index.js';
import { vizAsTools } from '../agent/vizAsTools.js';
import { NAME_CHANNELS } from './declarationOwnership.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const asAgent: Cause = { requestedBy: 'agent', computedBy: 'agent', intent: 'a test' };

const ROWS = [
  { id: 'a', region: 'north', cases: 120 },
  { id: 'b', region: 'north', cases: 30 },
  { id: 'c', region: 'south', cases: 45 },
] as unknown as DataRow[];

const DEF: DashboardDef = {
  data: { cells: { rows: [...ROWS], key: 'id' } },
  actors: { grid: { actor: 'user', label: 'The grid' } },
  analyses: { hosted: { builtin: 'keyedColumn', table: 'cells', name: 'hostScore', values: [['a', 0]] } },
  defaultTable: 'cells',
};

const keyed = (name: string, value: number) => ({ builtin: 'keyedColumn', table: 'cells', name, values: [['a', value]] }) as const;

type Session = ReturnType<ReturnType<typeof buildDashboard>['createSession']>;

/** A session whose table answers `columns()` only once a test opens the gate it holds. */
function gatedSession(): { readonly s: Session; readonly hold: (fail?: boolean) => () => void } {
  const provider = memoryProvider([...ROWS], { tableName: 'cells' });
  const columns = provider.columns.bind(provider);
  let gate: Promise<void> | undefined;
  let failing = false;
  provider.columns = async (table) => {
    if (gate !== undefined) {
      await gate;
      if (failing) {
        failing = false;
        throw new Error('the engine went away');
      }
    }
    return columns(table);
  };
  const s = buildDashboard(DEF, { providers: { cells: provider } }).createSession();
  return {
    s,
    hold: (fail = false) => {
      failing = fail;
      let open!: () => void;
      gate = new Promise((resolve) => (open = resolve));
      return () => {
        gate = undefined;
        open();
      };
    },
  };
}

/** What a session says about one id, and the column a reader sees. */
async function stateOf(s: Session, id: string, column: string) {
  const rows = await s.viewQuery({ columns: ['id', column], limit: 10 });
  return { has: s.hasAnalysis(id), ids: s.analysisIds(), by: s.analysisDeclaredBy(id), column: rows.ok ? rows.rows.map((r) => r[column]) : 'absent' };
}

/** The same questions asked of a fresh session that replayed this one's log. */
async function replayed(s: Session, id: string, column: string) {
  const fresh = buildDashboard(DEF).createSession();
  expect(await fresh.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true });
  return stateOf(fresh, id, column);
}

describe('one declaring act per id at a time — the session does not serialise acts', () => {
  it('a second declaration of an id in flight is refused at once and registers nothing; the first commits', async () => {
    const { s, hold } = gatedSession();
    const open = hold();
    const first = s.declareAnalysis('mine', { def: keyed('first', 1), cause });
    const second = await s.declareAnalysis('mine', { def: keyed('second', 2), cause });
    expect(second).toMatchObject({ gap: { code: 'guard-failed', detail: 'analysis "mine": another declaration of that name is still being judged — nothing was done; try again once it settles' } });
    expect(second.commit).toBeUndefined();
    expect(s.hasAnalysis('mine')).toBe(false);
    open();
    const landed = await first;
    expect(landed.commit).toBeDefined();
    const after = await stateOf(s, 'mine', 'first');
    expect(after).toEqual({ has: true, ids: ['hosted', 'mine'], by: { by: 'act', actor: 'user', commitId: landed.commit!.id }, column: [1, null, null] });
    expect(await replayed(s, 'mine', 'first')).toEqual(after);
    expect(await stateOf(s, 'mine', 'second')).toMatchObject({ column: 'absent' });
  });

  it('when the first is refused, the second\'s refusal left nothing behind either', async () => {
    const { s, hold } = gatedSession();
    const before = await stateOf(s, 'mine', 'first');
    // the first act's source throws once the gate opens: it never commits
    const open = hold(true);
    const first = s.declareAnalysis('mine', { def: keyed('first', 1), cause });
    const second = await s.declareAnalysis('mine', { def: keyed('second', 2), cause });
    expect(second.gap?.detail).toContain('still being judged');
    open();
    const settled = await first.then((res) => res, (error: unknown) => error);
    expect(settled instanceof Error ? settled.message : (settled as { gap?: { detail: string } }).gap?.detail).toContain('the engine went away');
    expect(await stateOf(s, 'mine', 'first')).toEqual(before);
    expect(await replayed(s, 'mine', 'first')).toEqual(before);
    // and the id is free again: a valid call lands as if neither had happened
    expect((await s.declareAnalysis('mine', { def: keyed('third', 3), cause })).commit).toBeDefined();
  });

  it('a plain run of the id while a declaration of it is in flight is refused: its commit would carry a superseded declaration', async () => {
    const { s, hold } = gatedSession();
    await s.declareAnalysis('mine', { def: keyed('first', 1), cause });
    const open = hold();
    const redeclaring = s.declareAnalysis('mine', { def: keyed('second', 2), cause });
    const plain = await s.declareAnalysis('mine', { cause });
    expect(plain.gap?.detail).toContain('still being judged');
    expect(plain.commit).toBeUndefined();
    open();
    const re = await redeclaring;
    expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'act', actor: 'user', commitId: re.commit!.id });
    expect(await replayed(s, 'mine', 'second')).toEqual(await stateOf(s, 'mine', 'second'));
  });

  it('the reverse: a declaration while a plain run of the id is in flight is refused, and the run lands what was in force', async () => {
    const { s, hold } = gatedSession();
    const first = await s.declareAnalysis('mine', { def: keyed('first', 1), cause });
    const open = hold();
    const plain = s.declareAnalysis('mine', { cause });
    const redeclared = await s.declareAnalysis('mine', { def: keyed('second', 2), cause });
    expect(redeclared.gap?.detail).toContain('still being judged');
    open();
    expect((await plain).result).toMatchObject({ ok: true, output: { columns: { first: { type: 'float' } } } });
    // a plain run carries the declaration in force, and never changes who declared it
    const after = await stateOf(s, 'mine', 'first');
    expect(after.by).toEqual({ by: 'act', actor: 'user', commitId: first.commit!.id });
    expect(await replayed(s, 'mine', 'first')).toEqual(after);
  });

  it('a module written in code carries no declaration, so its runs are not held', async () => {
    const s = buildDashboard(DEF).createSession();
    const [a, b] = await Promise.all([s.declareAnalysis('hosted', { cause }), s.declareAnalysis('hosted', { cause })]);
    // the definition's builtin record IS a declaration, so the second is refused; the definition still declares it
    expect([a.commit === undefined, b.commit === undefined].sort()).toEqual([false, true]);
    expect(s.analysisDeclaredBy('hosted')).toEqual({ by: 'definition' });
    expect(await replayed(s, 'hosted', 'hostScore')).toEqual(await stateOf(s, 'hosted', 'hostScore'));
  });

  it('the host cannot register an id an act holds; it may once the act settles', async () => {
    const { s, hold } = gatedSession();
    const open = hold();
    const act = s.declareAnalysis('mine', { def: keyed('first', 1), cause });
    expect(() => s.registerAnalysis('mine', keyed('host', 9))).toThrow('another declaration of that name is still being judged');
    open();
    await act;
    s.registerAnalysis('mine', keyed('host', 9));
    expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'host' });
  });
});

describe('the id rule at the session\'s own door', () => {
  it('an agent\'s act over the definition\'s id is refused through declareAnalysis, dispatch and the agent tool alike', async () => {
    const s = buildDashboard(DEF).createSession();
    const words = 'analysis "hosted" is the dashboard\'s own: its definition declares it, and an agent\'s act may not declare over it — choose another id';
    expect((await s.declareAnalysis('hosted', { def: keyed('x', 1), cause: asAgent })).gap?.detail).toBe(words);
    expect(await s.dispatch({ verb: 'analyze', analysisId: 'hosted', def: keyed('x', 1), cause }, { as: 'agent' })).toMatchObject({ ok: false, rejection: { code: 'guard-failed', detail: words } });
    expect(await vizAsTools(s).call('viz.declare_analysis', { analysisId: 'hosted', def: keyed('x', 1) })).toMatchObject({ ok: false, gap: { detail: words } });
    expect(s.log.records).toHaveLength(0);
    expect(s.analysisDeclaredBy('hosted')).toEqual({ by: 'definition' });
  });

  it('a person\'s and the host\'s own declarations stay allowed', async () => {
    const s = buildDashboard(DEF).createSession();
    expect((await s.declareAnalysis('hosted', { def: keyed('x', 1), cause })).commit).toBeDefined();
    expect(s.analysisDeclaredBy('hosted')).toMatchObject({ by: 'act', actor: 'user' });
  });
});

/** One of the README's tables, as rows of cells — the tests below are generated from them. */
function readmeTable(header: string): string[][] {
  const lines = readFileSync(new URL('./README.md', import.meta.url), 'utf8').split('\n');
  const at = lines.indexOf(header);
  expect(at).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (const line of lines.slice(at + 2)) {
    if (!line.startsWith('|')) break;
    rows.push(line.split('|').slice(1, -1).map((cell) => cell.trim()));
  }
  return rows;
}

function readmeRows(): { channel: string; holder: string; agent: string; other: string }[] {
  return readmeTable("| channel | the name is held by | an agent's declaration | any other declaration |").map(([channel, holder, agent, other]) => ({ channel: channel!, holder: holder!, agent: agent!, other: other! }));
}

const asSystem: Cause = { requestedBy: 'system', computedBy: 'system', intent: 'a test' };

const agg = (name: string) => ({ builtin: 'aggregate', table: 'cells', name, ops: 1, groupBy: ['region'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } }] }) as const;
const fill = { builtin: 'groupBy', by: 'region', measure: 'cases' } as const;
const formula = (name: string) => ({ builtin: 'formula', expression: 'cases + 1', name }) as const;

/** One row's world: the definition, what happened before the act, and the act. */
interface World {
  readonly def: DashboardDef;
  /** What the host registers on the session — not in the log, so registered again before a replay. */
  readonly host?: (s: Session) => void;
  readonly before?: (s: Session, as: Cause) => Promise<unknown>;
  readonly act: (s: Session, as: Cause) => ReturnType<Session['declareAnalysis']>;
  /** The name the act would take, and the analysis that holds it now. */
  readonly name: string;
  readonly heldBy?: string;
  readonly kind: 'analysis' | 'column' | 'table';
}

const withAnalyses = (analyses: DashboardDef['analyses']): DashboardDef => ({ ...DEF, analyses: { ...DEF.analyses, ...analyses } });
const OTHER: DashboardDef = {
  ...DEF,
  data: { ...DEF.data, other: { rows: [{ id: 'x', region: 'west', cases: 5 }, { id: 'y', region: 'west', cases: 500 }, { id: 'z', region: 'east', cases: 7 }], key: 'id' } },
};

/** Each channel's act, and the world each holder of the README makes for it. */
function worldOf(channel: string, holder: string): World {
  const declare = (id: string, def: unknown) => (s: Session, as: Cause) => s.declareAnalysis(id, { def: def as never, cause: as });
  const run = (id: string) => (s: Session) => s.declareAnalysis(id, { cause: asAgent });
  if (channel === 'analysis id') {
    const act = declare('x', keyed('xs', 7));
    const base = { act, name: 'x', heldBy: 'x', kind: 'analysis' } as const;
    switch (holder) {
      case 'nothing': return { ...base, def: DEF };
      case "an analysis an agent's act declared": return { ...base, def: DEF, before: (s) => declare('x', keyed('xa', 1))(s, asAgent) };
      case 'an analysis the definition declares': return { ...base, def: withAnalyses({ x: keyed('xd', 1) }) };
      case 'an analysis the host registered': return { ...base, def: DEF, host: (s) => s.registerAnalysis('x', keyed('xh', 1)) };
      case "an analysis a person's act declared": return { ...base, def: DEF, before: (s) => declare('x', keyed('xp', 1))(s, cause) };
      // the very record in force, brought again
      case "an analysis an agent's act declared, the same record again": return { ...base, def: DEF, before: (s) => declare('x', keyed('xs', 7))(s, asAgent) };
      case 'an analysis the definition declares, the same record again': return { ...base, def: withAnalyses({ x: keyed('xs', 7) }) };
      case 'an analysis the host registered, the same record again': return { ...base, def: DEF, host: (s) => s.registerAnalysis('x', keyed('xs', 7)) };
      case "an analysis a person's act declared, the same record again": return { ...base, def: DEF, before: (s) => declare('x', keyed('xs', 7))(s, cause) };
    }
  }
  if (channel === 'column' || channel === 'derived table') {
    const column = channel === 'column';
    const record = (name: string) => (column ? keyed(name, 1) : agg(name));
    const name = column ? 'score' : 'by_region';
    const base = { act: declare('taker', column ? keyed(name, 7) : agg(name)), name, heldBy: 'h', kind: column ? 'column' : 'table' } as const;
    switch (holder) {
      case 'nothing': return { ...base, def: DEF };
      case 'the same analysis': return { ...base, def: DEF, heldBy: 'h', before: (s, as) => declare('h', record(name))(s, as), act: declare('h', column ? keyed(name, 7) : agg(name)) };
      case "an analysis an agent's act declared": return { ...base, def: DEF, before: (s) => declare('h', record(name))(s, asAgent) };
      // declared on no table, run over another one: on this table it is declared and has not run
      case "an analysis an agent's act declared, not yet run": return { ...base, def: OTHER, before: (s) => s.declareAnalysis('h', { def: formula(name), table: 'other', cause: asAgent }) };
      // run by an agent: a plain run never changes who holds the name
      case 'an analysis the definition declares': return { ...base, def: withAnalyses({ h: record(name) }), before: run('h') };
      case 'an analysis the definition declares, not yet run': return { ...base, def: withAnalyses({ h: record(name) }) };
      case 'an analysis the host registered': return { ...base, def: DEF, host: (s) => s.registerAnalysis('h', record(name)), before: run('h') };
      case "an analysis a person's act declared": return { ...base, def: DEF, before: (s) => declare('h', record(name))(s, cause) };
      // the person declared the agent's very record again, and so adopted it
      case "an analysis an agent's act declared, adopted by a person":
        return { ...base, def: DEF, before: async (s) => (await declare('h', record(name))(s, asAgent), declare('h', record(name))(s, cause)) };
      case 'the table itself': return { ...base, def: DEF, name: column ? 'region' : 'cells', heldBy: column ? 'region' : 'cells', act: declare('taker', column ? keyed('region', 7) : agg('cells')) };
    }
  }
  if (channel === 'filled table') {
    const def: DashboardDef = { ...DEF, data: { ...DEF.data, stats: { filledBy: 'fill', columns: { region: { role: 'dimension' }, count: { role: 'measure' } } } }, analyses: { ...DEF.analyses, fill } };
    // another record under the filler's id, or the very one the definition declares
    if (holder === 'the definition') return { def, act: declare('fill', { ...fill, name: 'by_g' }), name: 'fill', heldBy: 'fill', kind: 'table' };
    if (holder === 'the definition, the same record again') return { def, act: declare('fill', fill), name: 'fill', heldBy: 'fill', kind: 'table' };
  }
  throw new Error(`no world for the README row "${channel} | ${holder}" — a new row needs one here`);
}

describe('who holds a name — every row of the README\'s table', () => {
  const rows = readmeRows();

  it('has rows for every channel an act lands a name through, and no other', () => {
    expect([...new Set(rows.map((row) => row.channel))].sort()).toEqual([...NAME_CHANNELS].sort());
  });

  for (const row of rows) {
    for (const [taker, outcome] of [[asAgent, row.agent], [cause, row.other]] as const) {
      for (const live of [true, false]) {
        it(`${row.channel} held by ${row.holder}: ${taker === asAgent ? 'an agent' : 'a person'} — ${outcome} (${live ? 'live' : 'after a replay'})`, async () => {
          const world = worldOf(row.channel, row.holder);
          const made = buildDashboard(world.def).createSession();
          world.host?.(made);
          await world.before?.(made, taker);
          const s = live ? made : buildDashboard(world.def).createSession();
          if (!live) {
            world.host?.(s);
            expect(await s.replay(JSON.stringify(made.log.records))).toMatchObject({ ok: true });
          }
          const records = s.log.records.length;
          const declarerBefore = s.analysisDeclaredBy(world.kind === 'analysis' ? 'x' : 'fill');
          const res = await world.act(s, taker);
          if (outcome === 'refused') {
            expect(res.commit).toBeUndefined();
            expect(s.log.records).toHaveLength(records);
            expect(res.gap?.code).toBe('guard-failed');
            expect(res.gap?.detail).toContain(`"${world.name}"`);
            expect(res.gap?.detail).toContain(`"${world.heldBy}"`);
            return;
          }
          expect(res.commit).toBeDefined();
          const act = s.log.records.at(-1)!.value as { supersedes?: unknown };
          if (outcome === 'not landed') {
            expect(res.gap?.detail).toMatch(/may not take a (source column|declared table)'s name/);
            expect(res.gap?.detail).toContain(`"${world.name}"`);
            return;
          }
          expect(res.gap).toBeUndefined();
          if (world.kind === 'column') expect(res.materialized).toEqual([world.name]);
          if (world.kind === 'table') expect(s.tablesAt()).toContain(row.channel === 'filled table' ? 'stats' : world.name);
          const declarerAfter = s.analysisDeclaredBy(world.kind === 'analysis' ? 'x' : 'fill');
          if (outcome === 'takes it, as the same declaration') expect(declarerAfter).toEqual(declarerBefore);
          else if (outcome === 'takes it, adopting it') expect([declarerAfter, (act as { adopts?: unknown }).adopts]).toEqual([{ by: 'act', actor: taker.requestedBy, commitId: res.commit!.id }, true]);
          else if (world.kind === 'analysis') expect(declarerAfter).toEqual({ by: 'act', actor: taker.requestedBy, commitId: res.commit!.id });
          if (outcome !== 'takes it, adopting it') expect((act as { adopts?: unknown }).adopts).toBeUndefined();
          expect(act.supersedes).toEqual(outcome === 'takes it, superseding it' ? [{ kind: world.kind, name: world.name, table: world.kind === 'column' ? 'cells' : world.name, heldBy: world.heldBy }] : undefined);
          // and the act a replay of this log reaches is the one the live session reached
          const again = buildDashboard(world.def).createSession();
          world.host?.(again);
          expect(await again.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true });
          if (world.kind === 'column') expect(await again.viewQuery({ columns: [world.name], limit: 1 })).toEqual(await s.viewQuery({ columns: [world.name], limit: 1 }));
          if (world.kind === 'table') expect(again.tablesAt()).toEqual(s.tablesAt());
          if (world.kind !== 'column') expect(again.analysisDeclaredBy(world.kind === 'analysis' ? 'x' : 'fill')).toEqual(s.analysisDeclaredBy(world.kind === 'analysis' ? 'x' : 'fill'));
        });
      }
    }
  }
});

describe('who chose a name — every row of the README\'s table of runs', () => {
  const rows = readmeTable('| the run | the name is held by | an agent | a person | the host |');
  /** The definition's clustering lands `cluster_id` on `cells` — a default name, so another analysis can hold it first. */
  const CLUSTER = { builtin: 'clustering', column: 'cases', k: 2, table: 'cells' } as const;
  const def = { ...OTHER, analyses: { ...OTHER.analyses, c: CLUSTER } } as DashboardDef;
  const holderBefore = (holder: string): { host?: (s: Session) => void; before?: (s: Session) => Promise<unknown>; heldBy?: string } => {
    switch (holder) {
      case 'nothing': return {};
      case 'the same analysis': return { before: (s) => s.declareAnalysis('c', { cause }), heldBy: 'c' };
      case "an analysis an agent's act declared": return { before: (s) => s.declareAnalysis('h', { def: keyed('cluster_id', 1), cause: asAgent }), heldBy: 'h' };
      case "an analysis a person's act declared": return { before: (s) => s.declareAnalysis('h', { def: keyed('cluster_id', 1), cause }), heldBy: 'h' };
      case 'an analysis the host registered': return { host: (s) => s.registerAnalysis('h', keyed('cluster_id', 1)), before: (s) => s.declareAnalysis('h', { cause }), heldBy: 'h' };
    }
    throw new Error(`no world for the README row "${holder}"`);
  };

  for (const [run, holder, ...outcomes] of rows) {
    for (const [taker, outcome] of [[asAgent, outcomes[0]], [cause, outcomes[1]], [asSystem, outcomes[2]]] as const) {
      for (const live of [true, false]) {
        it(`${run!}, the name held by ${holder!}: ${taker.requestedBy} — ${outcome!} (${live ? 'live' : 'after a replay'})`, async () => {
          const world = holderBefore(holder!);
          const made = buildDashboard(def).createSession();
          world.host?.(made);
          await world.before?.(made);
          const s = live ? made : buildDashboard(def).createSession();
          if (!live) {
            world.host?.(s);
            expect(await s.replay(JSON.stringify(made.log.records))).toMatchObject({ ok: true });
          }
          const records = s.log.records.length;
          const res = await s.declareAnalysis('c', { cause: taker, ...(run === 'on a table the run chose' ? { table: 'other' } : {}) });
          if (outcome === 'refused') {
            expect(res.commit).toBeUndefined();
            expect(s.log.records).toHaveLength(records);
            expect(res.gap?.detail).toBe(
              `analysis "c" would land column "cluster_id" on table "cells", which analysis "${world.heldBy!}" holds, ${holder === 'an analysis the host registered' ? 'which the host registered' : `which a user's act declared (commit ${(s.analysisDeclaredBy(world.heldBy!) as { commitId: string }).commitId})`} — an agent's act chose where it lands, and may not take it; choose another name`,
            );
            return;
          }
          expect(res.gap).toBeUndefined();
          expect(res.materialized).toEqual(['cluster_id']);
          expect((s.log.records.at(-1)!.value as { supersedes?: unknown }).supersedes).toEqual(
            outcome === 'takes it, superseding it' ? [{ kind: 'column', name: 'cluster_id', table: 'cells', heldBy: world.heldBy }] : undefined,
          );
          // a run never changes who declared what it ran
          expect(s.analysisDeclaredBy('c')).toEqual({ by: 'definition' });
        });
      }
    }
  }

  it('rows a run hands the act are the act\'s choice too', async () => {
    const s = buildDashboard(withAnalyses({ d: keyed('score', 1) })).createSession();
    await s.declareAnalysis('p', { def: keyed('score', 2), cause });
    // as declared, the definition's keyed column is the definition's to land, whoever runs it
    expect((await s.declareAnalysis('d', { cause: asAgent })).materialized).toEqual(['score']);
    const handed = await s.declareAnalysis('d', { cause: asAgent, input: [...ROWS] as never });
    expect(handed.commit).toBeUndefined();
    expect(handed.gap?.detail).toContain('an agent\'s act chose where it lands');
  });
});

describe('a person who declares an agent\'s very record again adopts it — live and after a replay', () => {
  for (const live of [true, false]) {
    it(live ? 'live' : 'after a replay', async () => {
      const made = buildDashboard(DEF).createSession();
      const first = await made.declareAnalysis('g', { def: keyed('score', 1), cause: asAgent });
      const adopted = await made.declareAnalysis('g', { def: keyed('score', 1), cause });
      expect(made.analysisDeclaredBy('g')).toEqual({ by: 'act', actor: 'user', commitId: adopted.commit!.id });
      expect(made.log.records.map((r) => (r.value as { adopts?: unknown }).adopts)).toEqual([undefined, true]);
      expect(first.commit!.id).not.toBe(adopted.commit!.id);
      const s = live ? made : buildDashboard(DEF).createSession();
      if (!live) expect(await s.replay(JSON.stringify(made.log.records))).toMatchObject({ ok: true });
      expect(s.analysisDeclaredBy('g')).toEqual({ by: 'act', actor: 'user', commitId: adopted.commit!.id });
      // it is the person's now: another agent's analysis may not take its column, nor an agent re-declare it
      expect((await s.declareAnalysis('g2', { def: keyed('score', 7), cause: asAgent })).gap?.detail).toContain('which a user\'s act declared');
      expect((await s.declareAnalysis('g', { def: keyed('score', 9), cause: asAgent })).gap?.detail).toContain('was declared by a user\'s act');
      // …and the very record again, from an agent, is the person's declaration run once more
      const same = await s.declareAnalysis('g', { def: keyed('score', 1), cause: asAgent });
      expect(same.commit).toBeDefined();
      expect(s.analysisDeclaredBy('g')).toEqual({ by: 'act', actor: 'user', commitId: adopted.commit!.id });
    });
  }
});

describe('the cases a name rule read from who RAN an analysis missed', () => {
  it("an agent runs the definition's analysis, and a second agent declaration may not take its column", async () => {
    const s = buildDashboard(withAnalyses({ d: keyed('score', 1) })).createSession();
    expect((await s.declareAnalysis('d', { cause: asAgent })).materialized).toEqual(['score']);
    const res = await s.declareAnalysis('g', { def: keyed('score', 7), cause: asAgent });
    expect(res.commit).toBeUndefined();
    expect(res.gap?.detail).toBe(
      'analysis "g" would land column "score" on table "cells", which analysis "d" holds, which the dashboard\'s definition declares — an analysis an agent declared may not take it; choose another name',
    );
  });

  it("an agent's aggregate may not mint a derived table name the definition's analysis minted", async () => {
    const s = buildDashboard(withAnalyses({ d: agg('by_region') })).createSession();
    expect((await s.declareAnalysis('d', { cause: asAgent })).gap).toBeUndefined();
    expect(s.tablesAt()).toContain('by_region');
    const res = await s.declareAnalysis('g', { def: agg('by_region'), cause: asAgent });
    expect(res.commit).toBeUndefined();
    expect(res.gap?.detail).toBe(
      'analysis "g" would land table "by_region", which analysis "d" holds, which the dashboard\'s definition declares — an analysis an agent declared may not take it; choose another name',
    );
  });
});

describe('one act per landed name at a time — the judgement and the landing are one step', () => {
  /** A session whose provider holds every column write until the test opens the gate, and says when one arrived. */
  function gatedWrites() {
    const provider = memoryProvider([...ROWS], { tableName: 'cells' });
    const write = provider.materializeColumn.bind(provider);
    let reached!: () => void;
    const arrived = new Promise<void>((resolve) => (reached = resolve));
    let open!: () => void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    provider.materializeColumn = async (...args) => {
      reached();
      await gate;
      return write(...args);
    };
    return { s: buildDashboard(DEF, { providers: { cells: provider } }).createSession(), arrived, open };
  }

  it('two acts that would land one column on one table: exactly one lands, the other is refused naming the column and who holds it', async () => {
    const { s, arrived, open } = gatedWrites();
    const first = s.declareAnalysis('a', { def: keyed('score', 1), cause });
    await arrived;
    const second = await s.declareAnalysis('b', { def: keyed('score', 2), cause });
    expect(second.commit).toBeUndefined();
    expect(second.gap?.detail).toBe('analysis "b" would land column "score" on table "cells", which analysis "a" is landing in an act still running — nothing was done; try again once it settles');
    open();
    expect((await first).materialized).toEqual(['score']);
    expect(s.hasAnalysis('b')).toBe(false);
    const live = await stateOf(s, 'a', 'score');
    expect(live.column).toEqual([1, null, null]);
    expect(await replayed(s, 'a', 'score')).toEqual(live);
    // settled, the name is free to the rule again
    expect((await s.declareAnalysis('b', { def: keyed('score', 2), cause })).materialized).toEqual(['score']);
  });
});

describe('the table itself and the state-name law refuse every actor', () => {
  it('a column named constructor is refused for every actor by the state-name law, before the ownership rule is asked', async () => {
    for (const actor of [cause, asAgent]) {
      const s = buildDashboard(DEF).createSession();
      const res = await s.declareAnalysis('ctor', { def: keyed('constructor', 7), cause: actor });
      expect(res.materialized).toEqual([]);
      expect(res.gap?.detail).toContain('"constructor"');
    }
  });

  it('a column a table already carries is refused for every actor: the act commits and the column does not land', async () => {
    for (const actor of [cause, asAgent]) {
      const s = buildDashboard(DEF).createSession();
      const res = await s.declareAnalysis('over', { def: keyed('region', 7), cause: actor });
      expect(res.materialized).toEqual([]);
      expect(res.gap?.detail).toBe('analysis "over" would write column "region" over the declared source column "region" of table "cells" — a computed column may not take a source column\'s name');
      const rows = await s.viewQuery({ columns: ['region'], limit: 3 });
      expect(rows.ok && rows.rows.map((r) => r['region'])).toEqual(['north', 'north', 'south']);
    }
  });
});
