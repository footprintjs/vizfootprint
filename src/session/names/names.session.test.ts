/**
 * WHO HOLDS A NAME — judged by the session, for an agent's act, at the moment
 * it would take the name; never for an act no agent made.
 *
 * Pinned here: the README's two tables (*Who holds a name*), every row,
 * generated from the README itself, live and after a replay; an agent's
 * declaration private until its commit, judged again there; the cases a review
 * proved against the build before this one, each as a named test; what a
 * replayed log may say.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDashboard, type DashboardDef } from '../../def/index.js';
import { allCalculations, buildBuiltinAnalysis, BUILTIN_ANALYSES, type DataRow } from '../../calculations/index.js';
import { memoryProvider } from '../../data/index.js';
import type { Cause } from '../../cause/index.js';
import { vizAsTools } from '../../agent/vizAsTools.js';
import type { AnalysisAct } from '../namespaces.js';
import { fixedTableOf, type SessionName } from './rule.js';
import { UNNAMED_ACTOR } from './decide.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const asAgent: Cause = { requestedBy: 'agent', computedBy: 'agent', intent: 'a test' };
const asSystem: Cause = { requestedBy: 'system', computedBy: 'system', intent: 'a test' };

const ROWS = [
  { id: 'a', region: 'north', cases: 120 },
  { id: 'b', region: 'north', cases: 30 },
  { id: 'c', region: 'south', cases: 45 },
] as unknown as DataRow[];
const OTHER_ROWS = [
  { id: 'x', region: 'west', cases: 5 },
  { id: 'y', region: 'west', cases: 500 },
  { id: 'z', region: 'east', cases: 7 },
] as unknown as DataRow[];

const DEF: DashboardDef = {
  data: { cells: { rows: [...ROWS], key: 'id' }, other: { rows: [...OTHER_ROWS], key: 'id' } },
  actors: { grid: { actor: 'user', label: 'The grid' } },
  analyses: { hosted: { builtin: 'keyedColumn', table: 'cells', name: 'hostScore', values: [['a', 0]] } },
  defaultTable: 'cells',
};

const keyed = (name: string, value: number) => ({ builtin: 'keyedColumn', table: 'cells', name, values: [['a', value]] }) as const;
const agg = (name: string, as = 'total') => ({ builtin: 'aggregate', table: 'cells', name, ops: 1, groupBy: ['region'], measures: [{ as, expr: { op: 'sum', args: [{ col: 'cases' }] } }] }) as const;
const fill = { builtin: 'groupBy', by: 'region', measure: 'cases' } as const;
const POINTS = { from: { table: 'other', column: 'region' }, to: { table: 'cells', column: 'id' } } as const;
const WAITS = { from: { table: 'other', column: 'next' }, to: { table: 'cells', column: 'id' } } as const;
/** `cells` rolled up from `other`: how many of its rows point here. */
const rolled = (as: string) => ({ builtin: 'rollup', table: 'cells', from: 'other', measures: [{ as, expr: { op: 'count', args: [{ col: 'cases' }] } }] }) as const;
const formula = (name: string, table?: string) => ({ builtin: 'formula', expression: 'cases * 2', name, ...(table === undefined ? {} : { table }) }) as const;

type Session = ReturnType<ReturnType<typeof buildDashboard>['createSession']>;
const withAnalyses = (analyses: DashboardDef['analyses'], def: DashboardDef = DEF): DashboardDef => ({ ...def, analyses: { ...def.analyses, ...analyses } });

async function column(s: Session, name: string): Promise<unknown> {
  const rows = await s.viewQuery({ columns: ['id', name], limit: 10 });
  return rows.ok ? rows.rows.map((r) => r[name]) : 'absent';
}

/** A fresh session that replayed `s`'s log, the host's registrations made first. */
async function replayOf(s: Session, def: DashboardDef, host?: (s: Session) => void): Promise<Session> {
  const fresh = buildDashboard(def, { analyses: allCalculations }).createSession();
  host?.(fresh);
  expect(await fresh.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true });
  return fresh;
}

/** One of the README's tables, as rows of cells — the tests below are generated from them. */
function readmeTable(header: string): string[][] {
  const lines = readFileSync(new URL('../README.md', import.meta.url), 'utf8').split('\n');
  const at = lines.indexOf(header);
  expect(at).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (const line of lines.slice(at + 2)) {
    if (!line.startsWith('|')) break;
    rows.push(line.split('|').slice(1, -1).map((cell) => cell.trim()));
  }
  return rows;
}

/** The README's channels for each kind of name an act can put into the session. A new kind does not compile until it is listed. */
const CHANNELS: Record<SessionName['kind'], readonly string[]> = {
  analysis: ['analysis id'],
  column: ['column'],
  table: ['derived table', 'filled table'],
};

/** One row's world: the definition, what happened before the act, and the act. */
interface World {
  readonly def: DashboardDef;
  /** What the host registers on the session — not in the log, so registered again before a replay. */
  readonly host?: (s: Session) => void;
  readonly before?: (s: Session, taker: Cause) => Promise<unknown>;
  /** The id the act declares under. */
  readonly subject: string;
  readonly act: (s: Session, taker: Cause) => ReturnType<Session['declareAnalysis']>;
  /** The name the act would take, and the analysis (or name) that holds it now. */
  readonly name: string;
  readonly heldBy: string;
  readonly kind: 'analysis' | 'column' | 'table';
}

const declare = (id: string, def: unknown, by?: Cause) => (s: Session, taker: Cause) => s.declareAnalysis(id, { def: def as never, cause: by ?? taker });
const runAs = (id: string, by: Cause) => (s: Session) => s.declareAnalysis(id, { cause: by });

/** Each row's world, from its channel, its holder and what reserves the name. */
function worldOf(channel: string, held: string, reserved: string): World {
  const row = `${held} / ${reserved}`;
  if (channel === 'analysis id') {
    const base = { subject: 'x', act: declare('x', keyed('xs', 7)), name: 'x', heldBy: 'x', kind: 'analysis', def: DEF } as const;
    switch (held) {
      case 'nothing': return base;
      case "an analysis an agent's act declared": return { ...base, before: declare('x', keyed('xa', 1), asAgent) };
      case "an analysis an agent's act declared, the same record again": return { ...base, before: declare('x', keyed('xs', 7), asAgent) };
      case 'an analysis the definition declares': return { ...base, def: withAnalyses({ x: keyed('xd', 1) }) };
      case 'an analysis the definition declares, the same record again': return { ...base, def: withAnalyses({ x: keyed('xs', 7) }) };
      case 'an analysis the host registered': return { ...base, host: (s) => s.registerAnalysis('x', keyed('xh', 1)) };
      case "an analysis a person's act declared": return { ...base, before: declare('x', keyed('xp', 1), cause) };
      case "nothing, the id reading like the definition's": return { ...base, subject: 'Hosted', act: declare('Hosted', keyed('xs', 7)), name: 'Hosted', heldBy: 'hosted' };
    }
  }
  if (channel === 'column' || channel === 'derived table') {
    const isColumn = channel === 'column';
    const record = (name: string) => (isColumn ? keyed(name, 1) : agg(name));
    const name = isColumn ? 'score' : 'by_region';
    const alike = isColumn ? 'Score' : 'By_Region';
    const base = { subject: 'taker', act: declare('taker', isColumn ? keyed(name, 7) : agg(name)), name, heldBy: 'h', kind: isColumn ? 'column' : 'table', def: DEF } as const;
    const rolls = { ...base, def: { ...withAnalyses({ h: rolled(name) }), relations: [POINTS] } };
    switch (row) {
      case 'nothing / nothing': return base;
      case 'nothing / a rollup the definition declares': return rolls;
      case 'nothing / a rollup the definition declares, the name reading like it': return { ...rolls, act: declare('taker', keyed(alike, 7)), name: alike };
      case 'the same analysis / nothing': return { ...base, subject: 'h', before: (s, taker) => declare('h', record(name))(s, taker), act: declare('h', isColumn ? keyed(name, 7) : agg(name, 'sum')) };
      case "an analysis an agent's act declared / nothing": return { ...base, before: declare('h', record(name), asAgent) };
      // declared on no table and run over `other`: it lands there, and on `cells` it holds and reserves nothing
      case "nothing / nothing, an agent's declaration not landed there": return { ...base, before: (s) => s.declareAnalysis('h', { def: formula(name) as never, table: 'other', cause: asAgent }) };
      case "an analysis an agent's act declared, adopted by a person / that analysis":
        return { ...base, before: async (s) => (await declare('h', record(name), asAgent)(s, asAgent), declare('h', record(name), cause)(s, cause)) };
      // run by an agent, as declared: a plain run never changes who holds the name
      case 'an analysis the definition declares / that analysis': return { ...base, def: withAnalyses({ h: record(name) }), before: runAs('h', asAgent) };
      case 'nothing / an analysis the definition declares': return { ...base, def: withAnalyses({ h: record(name) }) };
      case 'an analysis the host registered / that analysis': return { ...base, host: (s) => s.registerAnalysis('h', record(name)), before: runAs('h', asAgent) };
      case "an analysis a person's act declared / that analysis": return { ...base, before: declare('h', record(name), cause) };
      case "an analysis a person's act declared, the name reading like it / —":
        return { ...base, before: declare('h', record(name), cause), act: declare('taker', isColumn ? keyed(alike, 7) : agg(alike)), name: alike };
      case 'nothing / an analysis the definition declares, the name reading like it':
        return { ...base, def: withAnalyses({ h: record(name) }), act: declare('taker', isColumn ? keyed(alike, 7) : agg(alike)), name: alike };
      case 'the table itself / —': return { ...base, name: isColumn ? 'region' : 'cells', heldBy: isColumn ? 'region' : 'cells', act: declare('taker', isColumn ? keyed('region', 7) : agg('cells')) };
      case 'the table itself, the name reading like it / —': return { ...base, name: 'Region', heldBy: 'region', act: declare('taker', keyed('Region', 7)) };
    }
  }
  if (channel === 'filled table') {
    const def: DashboardDef = { ...DEF, data: { ...DEF.data, stats: { filledBy: 'fill', columns: { region: { role: 'dimension' }, count: { role: 'measure' } } } }, analyses: { ...DEF.analyses, fill } };
    const base = { def, subject: 'fill', name: 'fill', heldBy: 'fill', kind: 'table' } as const;
    if (held === 'the definition') return { ...base, act: declare('fill', { ...fill, name: 'by_g' }) };
    if (held === 'the definition, the same record again') return { ...base, act: declare('fill', fill) };
  }
  throw new Error(`no world for the README row "${channel} | ${held} | ${reserved}" — a new row needs one here`);
}

describe('who holds a name — every row of the README\'s table', () => {
  const rows = readmeTable("| channel | held by | reserved by | an agent's act | a person's act |");

  it('has rows for every channel an act lands a name through, and no other', () => {
    expect([...new Set(rows.map((row) => row[0]))].sort()).toEqual(Object.values(CHANNELS).flat().sort());
  });

  for (const [channel, held, reserved, agentOutcome, personOutcome] of rows) {
    for (const [taker, outcome] of [[asAgent, agentOutcome!], [cause, personOutcome!]] as const) {
      for (const live of [true, false]) {
        it(`${channel!} held by ${held!}, reserved by ${reserved!}: ${taker === asAgent ? 'an agent' : 'a person'} — ${outcome} (${live ? 'live' : 'after a replay'})`, async () => {
          const world = worldOf(channel!, held!, reserved!);
          const made = buildDashboard(world.def, { analyses: allCalculations }).createSession();
          world.host?.(made);
          await world.before?.(made, taker);
          const s = live ? made : await replayOf(made, world.def, world.host);
          const records = s.log.records.length;
          const declarerBefore = s.analysisDeclaredBy(world.subject);
          const res = await world.act(s, taker);
          if (outcome.startsWith('refused')) {
            expect(res.commit).toBeUndefined();
            expect(s.log.records).toHaveLength(records);
            expect(res.gap?.code).toBe('guard-failed');
            expect(res.gap?.detail).toContain(`"${world.name}"`);
            expect(res.gap?.detail).toContain(`"${world.heldBy}"`);
            if (outcome === 'refused, reads alike') expect(res.gap?.detail).toContain('reads like');
            // nothing an agent's refused act brought was registered
            expect(s.analysisDeclaredBy(world.subject)).toEqual(declarerBefore);
            return;
          }
          if (outcome.startsWith('not landed')) {
            // the one thing the act would have left behind cannot land, so no step stands for it
            expect([res.result.ok, res.commit, s.log.records.length]).toEqual([false, undefined, records]);
            expect(res.gap?.detail).toMatch(outcome === 'not landed' ? /may not take a (source column|declared table)'s name/ : /reads like the source column/);
            expect(res.gap?.detail).toContain(`"${world.name}"`);
            // an agent's declaration was private to the act; a person's is in force from the moment its act begins
            expect(s.analysisDeclaredBy(world.subject)).toEqual(taker === asAgent ? undefined : { by: 'unlanded', actor: 'user', ended: true });
            return;
          }
          expect(res.commit).toBeDefined();
          const act = s.log.records.at(-1)!.value as { supersedes?: unknown; adopts?: unknown };
          expect(res.gap).toBeUndefined();
          if (world.kind === 'column') expect(res.materialized).toEqual([world.name]);
          if (world.kind === 'table') expect(s.tablesAt()).toContain(channel === 'filled table' ? 'stats' : world.name);
          const declarerAfter = s.analysisDeclaredBy(world.subject);
          if (outcome === 'takes it, as the same declaration') expect(declarerAfter).toEqual(declarerBefore);
          else if (outcome === 'takes it, adopting it') expect([declarerAfter, act.adopts]).toEqual([{ by: 'act', actor: taker.requestedBy, commitId: res.commit!.id }, true]);
          else expect(declarerAfter).toEqual({ by: 'act', actor: taker.requestedBy, commitId: res.commit!.id });
          if (outcome !== 'takes it, adopting it') expect(act.adopts).toBeUndefined();
          expect(act.supersedes).toEqual(outcome === 'takes it, superseding it' ? [{ kind: world.kind, name: world.name, table: world.kind === 'column' ? 'cells' : world.name, heldBy: world.heldBy }] : undefined);
          // and the session a replay of this log reaches is the one the live session reached
          const again = await replayOf(s, world.def, world.host);
          if (world.kind === 'column') expect(await column(again, world.name)).toEqual(await column(s, world.name));
          if (world.kind === 'table') expect(again.tablesAt()).toEqual(s.tablesAt());
          expect(again.analysisDeclaredBy(world.subject)).toEqual(s.analysisDeclaredBy(world.subject));
        });
      }
    }
  }
});

describe('the names a rollup reserves are the names it lands', () => {
  const desk = (relations: DashboardDef['relations'], declared: DashboardDef['analyses'] = { h: rolled('score') }): Session =>
    buildDashboard({ ...withAnalyses(declared), data: { cells: { rows: [...ROWS], key: 'id' }, other: { rows: OTHER_ROWS.map((row) => ({ ...row, next: 'a' })), key: 'id' } }, relations }, { analyses: allCalculations }).createSession();
  /** What an act by `by` that brings `name` on `cells` is told, or `undefined` when it lands. */
  const told = async (s: Session, name: string, by: Cause) => (await s.declareAnalysis('taker', { def: formula(name, 'cells') as never, cause: by })).gap?.detail;

  it('the measure\'s own name, in the words every other kind gets, and only on the table it lands on', async () => {
    expect(await told(desk([POINTS]), 'score', asAgent)).toBe(
      'analysis "taker" would land column "score" on table "cells", which analysis "h" is declared to write, which the dashboard\'s definition declares — an analysis an agent declared may not take it; choose another name',
    );
    expect(await told(desk([POINTS]), 'score', cause)).toBeUndefined();
    expect(await told(desk([POINTS]), 'Score', asAgent)).toContain('reads like column "score" on table "cells", which analysis "h" is declared to write');
    const elsewhere = desk([POINTS]);
    expect(await elsewhere.declareAnalysis('taker', { def: formula('score', 'other') as never, table: 'other', cause: asAgent })).toMatchObject({ materialized: ['score'] });
  });

  it('the same name whichever relations are declared', async () => {
    for (const relations of [[POINTS], [POINTS, WAITS], []]) expect(await told(desk(relations), 'score', asAgent)).toContain('which analysis "h" is declared to write');
    expect((await desk([POINTS, WAITS], { h: { ...rolled('score'), by: 'next' } }).declareAnalysis('h', { cause })).materialized).toEqual(['score']);
  });

  it('one an agent declared reserves nothing against an agent', async () => {
    const s = desk([POINTS], {});
    const before = await s.declareAnalysis('first', { def: keyed('else', 1), cause });
    expect((await s.declareAnalysis('h', { def: rolled('score') as never, cause: asAgent })).materialized).toEqual(['score']);
    // stepped back: the declaration stays in force, and nothing it landed stands here
    expect(s.seek(before.commit!.id).ok).toBe(true);
    expect(await told(s, 'score', asAgent)).toBeUndefined();
  });

  it('a person\'s column over an agent\'s rollup replays wherever the relations have changed since', async () => {
    const s = desk([POINTS], {});
    await s.declareAnalysis('g', { def: rolled('score') as never, cause: asAgent });
    await s.declareAnalysis('p', { def: keyed('score', 3), cause });
    expect(s.log.records.at(-1)!.value).toMatchObject({ supersedes: [{ kind: 'column', name: 'score', table: 'cells', heldBy: 'g' }] });
    const log = JSON.stringify(s.log.records);
    expect(await desk([POINTS, WAITS], {}).replay(log)).toMatchObject({ ok: true, reran: 2, filed: 0 });
    for (const relations of [[WAITS], []]) expect(await desk(relations, {}).replay(log)).toMatchObject({ ok: true, reran: 1, filed: 1 });
  });

  it('stays the definition\'s when the definition writes out the relation a saved session already followed', async () => {
    const saved = desk([POINTS]);
    expect((await saved.declareAnalysis('h', { cause: asAgent })).materialized).toEqual(['score']);
    const { measures, ...record } = rolled('score');
    const said = { ...record, by: 'region', measures } as const; // `by` where a person writes it, not where the library would
    for (const relations of [[POINTS, WAITS], [POINTS]]) {
      const s = desk(relations, { h: said });
      expect(await s.replay(JSON.stringify(saved.log.records))).toMatchObject({ ok: true, reran: 1, filed: 0 });
      expect(s.analysisDeclaredBy('h')).toMatchObject({ by: 'definition' });
      expect(await told(s, 'score', asAgent)).toContain('which the dashboard\'s definition declares');
    }
  });

  it('an export replays to the same answer, and the rollup that displaced an agent\'s column holds it', async () => {
    const def = { ...withAnalyses({ h: rolled('score') }), relations: [POINTS] };
    const waiting = buildDashboard(def, { analyses: allCalculations }).createSession();
    await waiting.declareAnalysis('first', { def: keyed('else', 1), cause });
    const again = await replayOf(waiting, def);
    const refusal = await told(waiting, 'score', asAgent);
    expect(refusal).toContain('which analysis "h" is declared to write');
    expect(await told(again, 'score', asAgent)).toBe(refusal);

    // an agent's column of that name, then a person's rollup over it, then a person's own column over the rollup's
    const open = { ...DEF, relations: [POINTS] };
    const s = buildDashboard(open, { analyses: allCalculations }).createSession();
    await s.declareAnalysis('g', { def: keyed('score', 1), cause: asAgent });
    await s.declareAnalysis('h', { def: rolled('score') as never, cause });
    await s.declareAnalysis('p', { def: keyed('score', 3), cause });
    expect(s.log.records.map((record) => (record.value as { supersedes?: unknown }).supersedes)).toEqual([undefined, [{ kind: 'column', name: 'score', table: 'cells', heldBy: 'g' }], undefined]);
    await replayOf(s, open);
    // the rollup is a person's, so a log that says it was taken from it as an agent's is refused. That it was still the
    // agent's is what an honest log says where the engine refused the rollup's write, and no commit tells the two apart
    const says = (heldBy: string) => {
      const edited = JSON.parse(JSON.stringify(s.log.records)) as { value: Record<string, unknown> }[];
      edited[2]!.value['supersedes'] = [{ kind: 'column', name: 'score', table: 'cells', heldBy }];
      return buildDashboard(open, { analyses: allCalculations }).createSession().replay(JSON.stringify(edited));
    };
    expect(await says('h')).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('says it displaced column "score" on table "cells" from analysis "h"') } });
    expect(await says('g')).toMatchObject({ ok: true });
  });
});

describe('who chose the rows — every row of the README\'s table of runs', () => {
  const rows = readmeTable('| the run | the analysis was declared by | an agent | a person | the system |');
  const DBL = formula('dbl', 'cells');
  const HANDED = [{ id: 'a', region: 'north', cases: 9999 }, { id: 'b', region: 'north', cases: 9999 }, { id: 'c', region: 'south', cases: 9999 }] as unknown as DataRow[];
  const worldFor = (declaredBy: string): { def: DashboardDef; host?: (s: Session) => void; before?: (s: Session) => Promise<unknown> } => {
    switch (declaredBy) {
      case 'the definition': return { def: withAnalyses({ dbl: DBL }) };
      case 'the host': return { def: DEF, host: (s) => s.registerAnalysis('dbl', DBL) };
      case "a person's act": return { def: DEF, before: (s) => s.declareAnalysis('dbl', { def: DBL, cause }) };
      case "an agent's act": return { def: DEF, before: (s) => s.declareAnalysis('dbl', { def: DBL, cause: asAgent }) };
    }
    throw new Error(`no world for the README row "${declaredBy}"`);
  };
  const optionsFor = (run: string) => {
    switch (run) {
      case 'as declared': return {};
      case 'on the default table, named': return { table: 'cells' };
      case 'on another table': return { table: 'other' };
      case 'with rows the act hands it': return { input: HANDED };
    }
    throw new Error(`no options for the README row "${run}"`);
  };

  for (const [run, declaredBy, ...outcomes] of rows) {
    for (const [taker, outcome] of [[asAgent, outcomes[0]], [cause, outcomes[1]], [asSystem, outcomes[2]]] as const) {
      for (const live of [true, false]) {
        it(`${run!}, declared by ${declaredBy!}: ${taker.requestedBy} — ${outcome!} (${live ? 'live' : 'after a replay'})`, async () => {
          const world = worldFor(declaredBy!);
          const made = buildDashboard(world.def, { analyses: allCalculations }).createSession();
          world.host?.(made);
          await world.before?.(made);
          const s = live ? made : await replayOf(made, world.def, world.host);
          const records = s.log.records.length;
          const declarer = s.analysisDeclaredBy('dbl');
          const res = await s.declareAnalysis('dbl', { cause: taker, ...optionsFor(run!) });
          // a run never changes who declared what it ran
          expect(s.analysisDeclaredBy('dbl')).toEqual(declarer);
          if (outcome === 'refused') {
            expect(res.commit).toBeUndefined();
            expect(s.log.records).toHaveLength(records);
            expect(res.gap?.code).toBe('guard-failed');
            expect(res.gap?.detail).toContain('an agent runs that analysis as declared, or not at all');
            return;
          }
          expect(res.commit).toBeDefined();
          expect(res.gap).toBeUndefined();
          expect(res.materialized).toEqual(['dbl']);
        });
      }
    }
  }
});

describe('an agent\'s run of every kind of analysis — every row of the README\'s table of kinds', () => {
  const rows = readmeTable('| the analysis | the table its record fixes | on that table | on a third table | with rows the act hands it | on the default table, named | its own, on a third table |');
  const NODES = [{ id: 'n1' }, { id: 'n2' }, { id: 'n3' }];
  const EDGES = [{ id: 'e1', source: 'n1', target: 'n2' }, { id: 'e2', source: 'n2', target: 'n3' }];
  const schema = { source: { id: 'seed:cells', version: 'basis1' }, table: 'cells', grain: 'one row', columns: [
    { name: 'id', type: 'string', role: 'identifier', meaning: 'the cell' },
    { name: 'cases', type: 'number', role: 'measure', meaning: 'the count' },
  ] };
  /** One record per builtin kind, as the definition declares it. */
  const RECORDS: Record<(typeof BUILTIN_ANALYSES)[number], Record<string, unknown>> = {
    groupBy: { builtin: 'groupBy', by: 'region', measure: 'cases' },
    correlation: { builtin: 'correlation', x: 'cases', y: 'population' },
    regression: { builtin: 'regression', x: 'cases', y: 'population' },
    clustering: { builtin: 'clustering', column: 'cases', k: 2, table: 'other' },
    formula: { builtin: 'formula', expression: 'cases * 2', name: 'dbl', table: 'other' },
    layout: { builtin: 'layout', algo: 'stress', table: 'nodes', edges: 'edges' },
    bringOver: { builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['id'] },
    derive: { builtin: 'derive', table: 'other', name: 'rate', column: { ops: 1, kind: 'row', expr: { op: 'div', args: [{ col: 'cases' }, { col: 'population' }] } } },
    aggregate: { builtin: 'aggregate', name: 'by_region', ops: 1, groupBy: ['region'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } }] },
    rank: { builtin: 'rank', schema, plan: { kind: 'rank', version: 1, ops: 1, source: schema.source, selectionRef: 'selection:current', keys: ['id'], metric: 'cases', direction: 'desc', limit: 2, missing: 'exclude', ties: 'keys-ascending' }, operationId: 'op:rank', resultRef: 'result:rank' },
    keyedColumn: { builtin: 'keyedColumn', table: 'other', name: 'kv', values: [['x', 1]] },
    rollup: { builtin: 'rollup', table: 'nodes', from: 'edges', measures: [{ as: 'edges', expr: { op: 'count', args: [{ col: 'id' }] } }] },
  };
  const CELL_ROWS = [
    { id: 'a', region: 'north', cases: 120, population: 1000 },
    { id: 'b', region: 'north', cases: 30, population: 600 },
    { id: 'c', region: 'south', cases: 45, population: 900 },
  ];
  const HANDED = CELL_ROWS.map((r) => ({ ...r, cases: r.cases + 1 })) as unknown as DataRow[];
  /** The rows of `other` and of `third`: every column a record here reads. */
  const OTHER_FULL = (OTHER_ROWS as unknown as Record<string, unknown>[]).map((r, i): Record<string, unknown> => ({ ...r, population: 100 * (i + 1) }));
  const THIRD_ROWS = OTHER_FULL.map((r) => ({ ...r, id: `t${String(r['id'])}` }));

  /** The world for one row: the analysis under id `k`, every provider counting its calls. */
  function worldOf(kind: string) {
    const calls: string[] = [];
    const counted = (table: string, rows: readonly Record<string, unknown>[]) => {
      const provider = memoryProvider(rows.map((r) => ({ ...r })), { tableName: table });
      return new Proxy(provider, {
        get(target, key) {
          const value = Reflect.get(target, key, target) as unknown;
          if (typeof value !== 'function') return value;
          return (...args: unknown[]) => {
            calls.push(`${table}.${String(key)}`);
            return (value as (...a: unknown[]) => unknown).apply(target, args);
          };
        },
      });
    };
    const isFill = kind === "a filled table's analysis";
    const record = kind in RECORDS ? RECORDS[kind as keyof typeof RECORDS] : { builtin: 'groupBy', by: 'region', measure: 'cases' };
    const def = {
      data: {
        cells: { rows: CELL_ROWS.map((r) => ({ ...r })), key: 'id' },
        other: { rows: OTHER_FULL.map((r) => ({ ...r })), key: 'id' },
        third: { rows: THIRD_ROWS.map((r) => ({ ...r })), key: 'id' },
        nodes: { rows: NODES.map((r) => ({ ...r })), key: 'id' },
        edges: { rows: EDGES.map((r) => ({ ...r })), key: 'id' },
        ...(isFill ? { stats: { filledBy: 'k', columns: { region: { role: 'dimension' }, count: { role: 'measure' } } } } : {}),
      },
      actors: {},
      analyses: kind === 'a module' ? {} : { k: record },
      relations: [{ from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' } }],
      defaultTable: 'cells',
    } as unknown as DashboardDef;
    const providers = { cells: counted('cells', CELL_ROWS), other: counted('other', OTHER_FULL), third: counted('third', THIRD_ROWS), nodes: counted('nodes', NODES), edges: counted('edges', EDGES) };
    const session = (): Session => {
      const s = buildDashboard(def, { analyses: allCalculations, providers }).createSession();
      if (kind === 'a module') s.registerAnalysis('k', buildBuiltinAnalysis(RECORDS.formula as never));
      return s;
    };
    return { calls, session, record };
  }
  /** An answer as bytes, without what differs between two acts of one build: ids and clocks. */
  const bytes = (res: unknown) => JSON.stringify(res, (key, value: unknown) => (key === 'ts' || key === 'timestamp' || key === 'elapsedMs' ? undefined : value));
  /** The same, without the actor too, and without what the commit says of whose analysis it ran. */
  const actorless = (res: unknown) => JSON.stringify(res, (key, value: unknown) => (['ts', 'timestamp', 'elapsedMs', 'cause', 'actorMeta', 'declaredBy'].includes(key) ? undefined : value));

  it('has a row for every builtin kind, a module and a filled table', () => {
    expect(rows.map((row) => row[0])).toEqual([...BUILTIN_ANALYSES, 'a module', "a filled table's analysis"]);
  });

  for (const [kind, fixes, onFixed, third, handed, named, own] of rows) {
    it(`${kind!}: its record fixes ${fixes!}, as fixedTableOf says`, () => {
      const record = worldOf(kind!).record;
      expect(kind === 'a module' ? undefined : fixedTableOf(record as never)).toBe(fixes === 'none' ? undefined : fixes);
    });

    if (onFixed !== '—') {
      it(`${kind!}: on the table its record fixes — ${onFixed!}`, async () => {
        expect(onFixed).toBe("as a person's");
        const agentRun = await worldOf(kind!).session().declareAnalysis('k', { cause: asAgent, table: fixes! });
        const personRun = await worldOf(kind!).session().declareAnalysis('k', { cause, table: fixes! });
        expect(agentRun.gap?.detail ?? '').not.toContain('as declared, or not at all');
        expect(agentRun.commit?.cause.requestedBy).toBe('agent');
        expect(actorless(agentRun)).toBe(actorless(personRun));
        expect([agentRun, personRun].map((run) => (run.commit!.value as AnalysisAct).declaredBy)).toEqual([kind === 'a module' ? 'host' : 'definition', undefined]);
      });
    }

    it(`${kind!}: a third table — ${third!}; rows handed in — ${handed!}`, async () => {
      for (const [opts, outcome] of [[{ table: 'third' }, third], [{ input: HANDED }, handed], [{ input: HANDED, table: fixes === 'none' ? 'cells' : fixes }, handed]] as const) {
        expect(outcome).toBe('refused, no row read');
        const world = worldOf(kind!);
        const s = world.session();
        world.calls.length = 0;
        const res = await s.declareAnalysis('k', { cause: asAgent, ...opts });
        expect(world.calls).toEqual([]);
        expect(res.commit).toBeUndefined();
        expect(res.gap?.detail).toContain('an agent runs that analysis as declared, or not at all');
        // the actor was stated: no clause on how to state it
        expect(res.gap?.detail).not.toContain(UNNAMED_ACTOR);
        expect(s.log.records).toHaveLength(0);
      }
    });

    it(`${kind!}: the default table named — ${named!}`, async () => {
      expect(named).toBe('as with no table');
      const plain = await worldOf(kind!).session().declareAnalysis('k', { cause: asAgent });
      const s = worldOf(kind!).session();
      const namedRun = await s.declareAnalysis('k', { cause: asAgent, table: 'cells' });
      expect(namedRun.gap?.detail ?? '').not.toContain('as declared, or not at all');
      expect(bytes(namedRun)).toBe(bytes(plain));
    });

    if (own === '—') continue;
    it(`${kind!}: an agent\'s own declaration on a third table — ${own!}`, async () => {
      expect(own).toBe('not refused');
      const world = worldOf(kind!);
      const s = world.session();
      const res = await s.declareAnalysis('mine', { def: world.record as never, cause: asAgent, table: 'third' });
      expect(res.gap?.detail ?? '').not.toContain('as declared, or not at all');
      // and a person over a third table is never refused for its rows
      const person = await world.session().declareAnalysis('k', { cause, table: 'third' });
      expect(person.gap?.detail ?? '').not.toContain('as declared, or not at all');
    });
  }
});

describe('an act that names no actor counts as an agent\'s, and its refusal says how to name one', () => {
  const open = { def: withAnalyses({ g: fill }) };
  const cases: readonly [string, (made: ReturnType<typeof buildDashboard>) => Session, Parameters<Session['declareAnalysis']>[1], boolean][] = [
    ['no actor anywhere', (d) => d.createSession(), {}, false],
    ['`as: agent` on the call', (d) => d.createSession(), { as: 'agent' }, true],
    ['an agent\'s cause on the call', (d) => d.createSession(), { cause: asAgent }, true],
    ['`as: agent` when the session was opened', (d) => d.createSession({ as: 'agent' }), {}, true],
  ];
  for (const [label, sessionOf, opts, stated] of cases) {
    it(`${label}: the clause ${stated ? 'is absent' : 'ends the refusal'} — rows, id and bound alike`, async () => {
      const made = buildDashboard(open.def, { analyses: allCalculations });
      const rowsRefused = await sessionOf(made).declareAnalysis('g', { ...opts, table: 'other' });
      const idRefused = await sessionOf(made).declareAnalysis('hosted', { ...opts, def: keyed('mine', 1) as never });
      const tooLarge = await sessionOf(made).declareAnalysis('big', { ...opts, def: { builtin: 'formula', expression: `cases${' + 0'.repeat(20_000)}`, name: 'big', table: 'cells' } as never });
      for (const res of [rowsRefused, idRefused, tooLarge]) {
        expect(res.commit).toBeUndefined();
        expect(res.gap?.code).toBe('guard-failed');
        expect(res.gap!.detail.endsWith(` — ${UNNAMED_ACTOR}`)).toBe(!stated);
      }
    });
  }
  it('a person or the host that says so runs it: `as` on the call, or `as` when the session was opened', async () => {
    const made = buildDashboard(open.def, { analyses: allCalculations });
    expect((await made.createSession().declareAnalysis('g', { as: 'system', table: 'other' })).commit).toBeDefined();
    expect((await made.createSession({ as: 'system' }).declareAnalysis('g', { table: 'other' })).commit).toBeDefined();
  });
});

describe('the five names a review brought against the definition\'s `hostScore`, through an agent\'s act', () => {
  it.each([
    ['hostScore ', 'refused: it ends with a space', 'begins or ends with a space'],
    ['host Score', 'refused: it reads like hostScore', 'which reads like column "hostScore"'],
    ['hostScore\u2800', 'refused: the blank braille pattern draws as nothing', 'holds the character U+2800'],
    ['h\u043estScore', 'lands: a Cyrillic о is not caught (a known limit)', undefined],
    ['hostScore\u0301', 'lands: an accent is part of the spelling', undefined],
  ])('%j — %s', async (name, _why, refusal) => {
    const s = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    const res = await s.declareAnalysis('mine', { def: keyed(name, 1) as never, cause: asAgent });
    if (refusal === undefined) {
      expect(res.commit).toBeDefined();
      expect(res.materialized).toEqual([name]);
    } else {
      expect(res.commit).toBeUndefined();
      expect(res.gap?.detail).toContain(refusal);
    }
  });
});

describe('a declaration whose act did not land is named for that act, not for the host', () => {
  const missing = { builtin: 'formula', expression: 'nothing_here * 2', name: 'bad', table: 'cells' } as const;
  it('a person\'s refused declaration stays in force, as it always did, and is answered as that person\'s act whose commit did not land', async () => {
    const s = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    const res = await s.declareAnalysis('bad', { def: missing as never, cause });
    expect(res.commit).toBeUndefined();
    expect(s.hasAnalysis('bad')).toBe(true);
    expect(s.analysisDeclaredBy('bad')).toEqual({ by: 'unlanded', actor: 'user', ended: true });
    const agent = await s.declareAnalysis('bad', { def: keyed('mine', 1) as never, cause: asAgent });
    expect(agent.gap?.detail).toBe(`analysis "bad" was brought by a user's act whose commit did not land, and an agent's act may not replace it — choose another id`);
    // the host registering it again makes it the host's
    s.registerAnalysis('bad', keyed('hostOwn', 1));
    expect(s.analysisDeclaredBy('bad')).toEqual({ by: 'host' });
  });
  it('while the act runs it is that act\'s, not landed yet; once it lands it is its commit\'s', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const provider = memoryProvider(ROWS.map((r) => ({ ...r })), { tableName: 'cells' });
    const slow = new Proxy(provider, {
      get(target, key) {
        const value = Reflect.get(target, key, target) as unknown;
        if (typeof value !== 'function') return value;
        return async (...args: unknown[]) => (await gate, (value as (...a: unknown[]) => unknown).apply(target, args));
      },
    });
    const s = buildDashboard(DEF, { analyses: allCalculations, providers: { cells: slow } }).createSession();
    const running = s.declareAnalysis('p', { def: keyed('pScore', 1) as never, cause: asSystem });
    await new Promise((resolve) => setImmediate(resolve));
    expect(s.analysisDeclaredBy('p')).toEqual({ by: 'unlanded', actor: 'system', ended: false });
    release();
    const landed = await running;
    expect(s.analysisDeclaredBy('p')).toEqual({ by: 'act', actor: 'system', commitId: landed.commit!.id });
  });
});

describe('an agent\'s record carries only the id it is declared under', () => {
  const foreign = { ...keyed('mine', 1), id: 'hosted' };
  it('is refused in words, live, and leaves nothing in the log; a person\'s act is not asked', async () => {
    const s = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    const res = await s.declareAnalysis('mine', { def: foreign as never, cause: asAgent });
    expect(res.commit).toBeUndefined();
    expect(res.gap?.detail).toBe('analysis "mine": its record says it is analysis "hosted" — an agent\'s record may carry only the id it is declared under');
    expect(s.hasAnalysis('mine')).toBe(false);
    expect(s.log.records).toEqual([]);
    // the same record brought by the tool is refused the same way
    const tool = await vizAsTools(s).call('viz.declare_analysis', { analysisId: 'mine', def: foreign });
    expect(tool).toMatchObject({ ok: false });
    expect(s.log.records).toEqual([]);
    const person = await buildDashboard(DEF, { analyses: allCalculations }).createSession().declareAnalysis('mine', { def: foreign as never, cause });
    expect(person.commit).toBeDefined();
  });
  it('is refused after a replay of the log the refused act never wrote', async () => {
    const made = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    await made.declareAnalysis('own', { def: keyed('own', 1) as never, cause: asAgent });
    expect((await made.declareAnalysis('mine', { def: foreign as never, cause: asAgent })).commit).toBeUndefined();
    const s = await replayOf(made, DEF);
    expect(s.log.records).toHaveLength(1);
    const again = await s.declareAnalysis('mine', { def: foreign as never, cause: asAgent });
    expect(again.gap?.detail).toContain('its record says it is analysis "hosted"');
    expect(s.analysisDeclaredBy('hosted')).toEqual({ by: 'definition' });
  });
});

describe('an agent\'s declaration is private until its commit, and judged again there', () => {
  /** A session whose table answers `columns()` only once a test opens the gate it holds. */
  function gatedColumns() {
    const provider = memoryProvider([...ROWS], { tableName: 'cells' });
    const columns = provider.columns.bind(provider);
    let gate: Promise<void> | undefined;
    provider.columns = async (table) => {
      if (gate !== undefined) await gate;
      return columns(table);
    };
    const s = buildDashboard(DEF, { analyses: allCalculations, providers: { cells: provider } }).createSession();
    return {
      s,
      hold: () => {
        let open!: () => void;
        gate = new Promise((resolve) => (open = resolve));
        return () => {
          gate = undefined;
          open();
        };
      },
    };
  }

  it('nothing is registered while it runs; a person who takes the id meanwhile wins, and the agent is refused in words', async () => {
    const { s, hold } = gatedColumns();
    const open = hold();
    const agent = s.declareAnalysis('mine', { def: keyed('agentsays', 1), cause: asAgent });
    expect(s.hasAnalysis('mine')).toBe(false);
    // the person's act is not held up and not refused: its declaration is registered at once
    const person = s.declareAnalysis('mine', { def: keyed('personsays', 2), cause });
    expect(s.hasAnalysis('mine')).toBe(true);
    open();
    const [a, p] = await Promise.all([agent, person]);
    expect(p.commit).toBeDefined();
    expect(a.commit).toBeUndefined();
    expect(a.gap?.detail).toBe(`analysis "mine" is being declared by a user's act whose commit has not landed yet, and an agent's act may not replace it — choose another id`);
    expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'act', actor: 'user', commitId: p.commit!.id });
    expect(await column(s, 'personsays')).toEqual([2, null, null]);
    expect(await column(s, 'agentsays')).toBe('absent');
  });

  it('the host registers an id while an agent\'s act declares it: no throw, and the agent is refused at its commit', async () => {
    const { s, hold } = gatedColumns();
    const open = hold();
    const agent = s.declareAnalysis('mine', { def: keyed('agentsays', 1), cause: asAgent });
    expect(() => s.registerAnalysis('mine', keyed('hostsays', 9))).not.toThrow();
    open();
    expect((await agent).gap?.detail).toContain('is the host\'s own');
    expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'host' });
  });

  it('agent against agent: no name refusal, and the later commit stands', async () => {
    const { s } = gatedColumns();
    const a = await s.declareAnalysis('mine', { def: keyed('first', 1), cause: asAgent });
    const b = await s.declareAnalysis('mine', { def: keyed('second', 2), cause: asAgent });
    expect([a.commit, b.commit].every((c) => c !== undefined)).toBe(true);
    expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'act', actor: 'agent', commitId: b.commit!.id });
    expect((await replayOf(s, DEF)).analysisDeclaredBy('mine')).toEqual(s.analysisDeclaredBy('mine'));
  });

  it('agent against agent at one position: the first to commit stands, the other is refused as moved', async () => {
    const { s, hold } = gatedColumns();
    const open = hold();
    const first = s.declareAnalysis('mine', { def: keyed('first', 1), cause: asAgent });
    const second = s.declareAnalysis('mine', { def: keyed('second', 2), cause: asAgent });
    open();
    const answers = await Promise.all([first, second]);
    const landed = answers.filter((r) => r.commit !== undefined);
    expect(landed).toHaveLength(1);
    expect(answers.find((r) => r.commit === undefined)?.gap).toMatchObject({ code: 'stale-offer', op: 'declareAnalysis' });
    expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'act', actor: 'agent', commitId: landed[0]!.commit!.id });
    expect((await replayOf(s, DEF)).analysisDeclaredBy('mine')).toEqual(s.analysisDeclaredBy('mine'));
  });

  it('two agents bringing the very same record one after the other: the first declares it, the second lands as that declaration run again', async () => {
    const { s } = gatedColumns();
    const a = await s.declareAnalysis('mine', { def: keyed('same', 1), cause: asAgent });
    const b = await s.declareAnalysis('mine', { def: keyed('same', 1), cause: asAgent });
    const [earlier, later] = [a.commit!, b.commit!];
    expect(later).toBeDefined();
    expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'act', actor: 'agent', commitId: earlier!.id });
    expect((await replayOf(s, DEF)).analysisDeclaredBy('mine')).toEqual(s.analysisDeclaredBy('mine'));
  });

  it('a person brings the very record an agent\'s act brings, while it runs: the agent\'s commit lands and says that it is the person\'s, live as on replay, and the person\'s own, read at the same position, is refused as moved', async () => {
    const { s, hold } = gatedColumns();
    const open = hold();
    const agent = s.declareAnalysis('mine', { def: keyed('same', 1), cause: asAgent });
    const person = s.declareAnalysis('mine', { def: keyed('same', 1), cause });
    open();
    const [a, p] = await Promise.all([agent, person]);
    expect(a.commit).toBeDefined();
    expect(p.commit).toBeUndefined();
    expect(p.gap).toMatchObject({ code: 'stale-offer', op: 'declareAnalysis' });
    // the agent's commit is the first that carries the record, and by then a person had brought it: it stays that person's
    expect(a.commit!.value).toMatchObject({ declaredBy: 'user' });
    expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'act', actor: 'user', commitId: a.commit!.id });
    const replayed = await replayOf(s, DEF);
    expect(replayed.analysisDeclaredBy('mine')).toEqual(s.analysisDeclaredBy('mine'));
    expect(replayed.log.records.map((r) => [r.id, r.value])).toEqual(s.log.records.map((r) => [r.id, r.value]));
  });

  /** A person's declaration of "mine" refused as moved: its registration stays, unlanded; the session stands at s1. */
  async function personsDeclarationMovedUnder(): Promise<ReturnType<typeof gatedColumns>> {
    const world = gatedColumns();
    const { s, hold } = world;
    const s1 = (await s.declareAnalysis('a', { def: keyed('first', 1), cause })).commit!.id;
    await s.declareAnalysis('b', { def: keyed('second', 2), cause });
    const open = hold();
    const person = s.declareAnalysis('mine', { def: keyed('same', 1), cause });
    s.seek(s1);
    open();
    expect((await person).gap).toMatchObject({ code: 'stale-offer', op: 'declareAnalysis' });
    expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'unlanded', actor: 'user', ended: true });
    return world;
  }

  it.each([['an agent', asAgent], ['the person', cause]] as const)('a person\'s declaration refused as moved stays registered; a plain run of it by %s then lands, and it is that person\'s still, live as on replay', async (_who, by) => {
    const { s } = await personsDeclarationMovedUnder();
    const run = await s.declareAnalysis('mine', { cause: by });
    expect(run.commit).toBeDefined();
    expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'act', actor: 'user', commitId: run.commit!.id });
    const replayed = await replayOf(s, DEF);
    expect(replayed.analysisDeclaredBy('mine')).toEqual(s.analysisDeclaredBy('mine'));
  });

  it('a refused def stays registered (its run refused it); a plain run of it that lands is who declared it, live as on replay', async () => {
    const s = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    const flat = Array.from({ length: 8 }, (_, i) => ({ id: `f${i}`, region: 'flat', cases: i * 3, population: 100 })) as unknown as DataRow[];
    const refused = await s.declareAnalysis('pair', { def: { builtin: 'correlation', x: 'cases', y: 'population' } as never, input: flat, cause });
    expect(refused.commit).toBeUndefined();
    expect(s.analysisDeclaredBy('pair')).toEqual({ by: 'unlanded', actor: 'user', ended: true });
    const varied = flat.map((row, i) => ({ ...row, population: 10 + ((i * 7) % 5) * 13 + i })) as unknown as DataRow[];
    const run = await s.declareAnalysis('pair', { input: varied, cause });
    expect(run.commit).toBeDefined();
    expect(s.analysisDeclaredBy('pair')).toEqual({ by: 'act', actor: 'user', commitId: run.commit!.id });
    const replayed = await replayOf(s, DEF);
    expect(replayed.analysisDeclaredBy('pair')).toEqual(s.analysisDeclaredBy('pair'));
  });

  it('a plain run that ran another record than the one an unlanded act brought meanwhile is not its declarer', async () => {
    const { s, hold } = gatedColumns();
    await s.declareAnalysis('mine', { def: keyed('first', 1), cause });
    const open = hold();
    const run = s.declareAnalysis('mine', { cause }); // runs "first"
    const other = s.declareAnalysis('mine', { def: keyed('second', 2), cause: asSystem }); // registered at once, read at the same position
    open();
    const [r, o] = await Promise.all([run, other]);
    expect(r.commit).toBeDefined();
    expect(o.gap).toMatchObject({ code: 'stale-offer' });
    // the record in force is the unlanded act's; the run's commit carries "first", so it does not declare "second"
    expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'unlanded', actor: 'system', ended: true });
  });

  it('an agent\'s run of a declaration that was declared again while it ran is refused: its commit would carry a record no longer in force', async () => {
    const { s, hold } = gatedColumns();
    await s.declareAnalysis('mine', { def: keyed('first', 1), cause });
    const open = hold();
    const run = s.declareAnalysis('mine', { cause: asAgent });
    const again = s.declareAnalysis('mine', { def: keyed('second', 2), cause });
    open();
    const [r, d] = await Promise.all([run, again]);
    expect(d.commit).toBeDefined();
    expect(r.commit).toBeUndefined();
    expect(r.gap?.detail).toBe('analysis "mine" was declared again while this act ran — nothing landed; run it again to run the declaration now in force');
  });

  it('a name is held from the commit that lands it: a person\'s column still being written refuses an agent\'s act', async () => {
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
    const s = buildDashboard(DEF, { analyses: allCalculations, providers: { cells: provider } }).createSession();
    const person = s.declareAnalysis('p', { def: keyed('score', 1), cause });
    await arrived;
    const agent = await s.declareAnalysis('g', { def: keyed('score', 2), cause: asAgent });
    expect(agent.commit).toBeUndefined();
    expect(agent.gap?.detail).toContain('which analysis "p" holds, which a user\'s act declared');
    open();
    expect((await person).materialized).toEqual(['score']);
    expect(s.hasAnalysis('g')).toBe(false);
  });

  it('an agent\'s act after the commit of the same analysis, while that commit\'s column is still being written over the one it landed before: the name is held once, by that analysis', async () => {
    const provider = memoryProvider([...ROWS], { tableName: 'cells' });
    const write = provider.materializeColumn.bind(provider);
    let reached!: () => void;
    const arrived = new Promise<void>((resolve) => (reached = resolve));
    let open!: () => void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    let calls = 0;
    provider.materializeColumn = async (...args) => {
      calls += 1;
      if (calls === 2) {
        reached();
        await gate;
      }
      return write(...args);
    };
    const s = buildDashboard(DEF, { analyses: allCalculations, providers: { cells: provider } }).createSession();
    expect((await s.declareAnalysis('mine', { def: keyed('score', 1), cause: asAgent })).materialized).toEqual(['score']);
    const earlier = s.declareAnalysis('mine', { cause: asAgent });
    await arrived;
    // the earlier act's commit has landed and its column is still being written: the same analysis runs again
    const later = await s.declareAnalysis('mine', { cause: asAgent });
    open();
    expect((await earlier).materialized).toEqual(['score']);
    expect(later.commit).toBeDefined();
    expect(later.commit!.parent).toBe((await earlier).commit!.id);
  });

  it.each([['the agent’s, which came first', 1], ['the person’s, which came next', 2]])('a name that a person took over under one id is that person\'s while either column is still being written: %s', async (_whose, held) => {
    const provider = memoryProvider([...ROWS], { tableName: 'cells' });
    const write = provider.materializeColumn.bind(provider);
    let open!: () => void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    let calls = 0;
    const reached = [0, 1].map(() => { let now!: () => void; return { at: new Promise<void>((resolve) => (now = resolve)), now: () => now() }; });
    provider.materializeColumn = async (...args) => {
      calls += 1;
      const call = calls;
      reached[call - 1]?.now();
      if (call === held) await gate;
      return write(...args);
    };
    const s = buildDashboard(DEF, { analyses: allCalculations, providers: { cells: provider } }).createSession();
    const agents = s.declareAnalysis('mine', { def: keyed('score', 1), cause: asAgent });
    await reached[0]!.at;
    const persons = s.declareAnalysis('mine', { def: keyed('score', 2), cause });
    await reached[1]!.at;
    expect((await s.declareAnalysis('other', { def: keyed('score', 3), cause: asAgent })).gap?.detail).toContain('which analysis "mine" holds, which a user\'s act declared');
    open();
    expect((await Promise.all([agents, persons])).map(({ materialized }) => materialized)).toEqual([['score'], ['score']]);
  });
});

describe('the cases a review proved, each by name', () => {
  const DBL_DEF = withAnalyses({ dbl: formula('dbl', 'cells') });

  it('R1 — the agent tool\'s `table` may not run the definition\'s formula over another table\'s rows', async () => {
    const s = buildDashboard(DBL_DEF, { analyses: allCalculations }).createSession();
    await s.declareAnalysis('dbl', { cause });
    expect(await column(s, 'dbl')).toEqual([240, 60, 90]);
    const res = await vizAsTools(s).call('viz.declare_analysis', { analysisId: 'dbl', table: 'other' });
    expect(res).toMatchObject({ ok: false, gap: { code: 'guard-failed' } });
    expect(JSON.stringify(res)).toContain('an agent runs that analysis as declared, or not at all');
    expect(await column(s, 'dbl')).toEqual([240, 60, 90]);
    expect(s.analysisDeclaredBy('dbl')).toEqual({ by: 'definition' });
    // as declared, the agent tool runs it
    expect(await vizAsTools(s).call('viz.declare_analysis', { analysisId: 'dbl' })).toMatchObject({ ok: true });
  });

  it('R2 — an agent\'s act at the session door may not hand the definition\'s formula its own rows, with or without another holder', async () => {
    const s = buildDashboard(DBL_DEF, { analyses: allCalculations }).createSession();
    await s.declareAnalysis('dbl', { cause });
    const fake = ROWS.map((r) => ({ ...r, cases: 9999 }));
    const res = await s.declareAnalysis('dbl', { cause: asAgent, input: fake });
    expect(res.commit).toBeUndefined();
    expect(res.gap?.detail).toContain('it handed the run its own rows');
    expect(await column(s, 'dbl')).toEqual([240, 60, 90]);
    // through dispatch, the same
    expect(await s.dispatch({ verb: 'analyze', analysisId: 'dbl', input: fake, cause }, { as: 'agent' })).toMatchObject({ ok: false });
    // a person may, as the build before the rule allowed
    expect((await s.declareAnalysis('dbl', { cause, input: fake })).materialized).toEqual(['dbl']);
  });

  it('R3, R4 — a log is trusted input: a replay lands what it says, and the live session refuses the same act', async () => {
    const made = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    await made.declareAnalysis('hosted', { def: keyed('hostScore', 77) as never, cause });
    const forged = JSON.parse(JSON.stringify(made.log.records)) as { cause: { requestedBy: string } }[];
    forged[0]!.cause.requestedBy = 'agent';
    const fresh = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    expect(await fresh.replay(JSON.stringify(forged))).toMatchObject({ ok: true });
    expect(await column(fresh, 'hostScore')).toEqual([77, null, null]);
    // no agent could have declared over the definition's own, so nobody can tell whose that record is, and no agent gets it
    expect([fresh.hasAnalysis('hosted'), fresh.analysisDeclaredBy('hosted')]).toEqual([true, undefined]);
    expect((await fresh.declareAnalysis('hosted', { def: keyed('hostScore', 78) as never, cause: asAgent })).gap?.detail).toContain('this session does not know by whom');
    expect((await fresh.declareAnalysis('mine', { def: keyed('hostScore', 78) as never, cause: asAgent })).gap?.detail).toContain('which analysis "hosted" holds, whose declarer this session does not know');
    const live = await buildDashboard(DEF, { analyses: allCalculations }).createSession().declareAnalysis('hosted', { def: keyed('hostScore', 77) as never, cause: asAgent });
    expect(live.gap?.detail).toContain("is the dashboard's own");
  });

  it('R3 — a forged `adopts` or `supersedes` the log itself contradicts refuses the replay, in words, and nothing lands', async () => {
    const made = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    await made.declareAnalysis('g', { def: keyed('score', 1), cause: asAgent });
    await made.declareAnalysis('p', { def: keyed('other', 1), cause });
    const adopts = JSON.parse(JSON.stringify(made.log.records)) as { value: Record<string, unknown> }[];
    adopts[0]!.value['adopts'] = true;
    const a = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    expect(await a.replay(JSON.stringify(adopts))).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('says it adopts analysis "g", but an act adopts only') } });
    expect(a.log.records).toHaveLength(0);
    const supersedes = JSON.parse(JSON.stringify(made.log.records)) as { value: Record<string, unknown> }[];
    supersedes[1]!.value['supersedes'] = [{ kind: 'column', name: 'other', table: 'cells', heldBy: 'g' }];
    const b = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    expect(await b.replay(JSON.stringify(supersedes))).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('says it displaced column "other" on table "cells" from analysis "g"') } });
    // the log as it was replays
    expect(await buildDashboard(DEF, { analyses: allCalculations }).createSession().replay(JSON.stringify(made.log.records))).toMatchObject({ ok: true });
  });

  it('R7 — names that read alike: an id by case, an id and a column with a zero-width space', async () => {
    const s = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    expect((await s.declareAnalysis('Hosted', { def: keyed('hostscore2', 5), cause: asAgent })).gap?.detail).toContain('reads like analysis "hosted"');
    expect((await s.declareAnalysis('hosted​', { def: keyed('x', 5), cause: asAgent })).gap?.detail).toContain('the analysis id "hosted\\u200b" holds the character U+200B');
    expect((await s.declareAnalysis('fresh', { def: keyed('hostScore​', 5), cause: asAgent })).gap?.detail).toContain('the column name "hostScore\\u200b" holds the character U+200B');
    expect((await s.declareAnalysis('fresh', { def: keyed('HostScore', 5), cause: asAgent })).gap?.detail).toContain('reads like column "hostScore" on table "cells", which analysis "hosted" is declared to write');
    expect(s.analysisIds()).toEqual(['hosted']);
    // a person is not newly refused
    expect((await s.declareAnalysis('Hosted', { def: keyed('HostScore', 5), cause })).commit).toBeDefined();
  });

  it('R9 — a person\'s re-run records no supersession that did not happen', async () => {
    const s = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    await s.declareAnalysis('p', { def: formula('c', 'cells'), cause });
    // the agent's formula names no table: it lands on the one its act reads, so on `cells` it displaced nothing
    const x = await s.declareAnalysis('x', { def: formula('c'), table: 'other', cause: asAgent });
    expect(x.commit).toBeDefined();
    expect(x.materialized).toEqual(['c']);
    await s.declareAnalysis('p', { cause });
    expect((s.log.records.at(-1)!.value as { supersedes?: unknown }).supersedes).toBeUndefined();
    expect(await column(s, 'c')).toEqual([240, 60, 90]);
  });

  it('R9 — a supersession is recorded once, on the commit that displaced the name, never again', async () => {
    const s = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    await s.declareAnalysis('g', { def: keyed('score', 1), cause: asAgent });
    await s.declareAnalysis('p', { def: keyed('score', 2), cause });
    await s.declareAnalysis('p', { cause });
    expect(s.log.records.map((r) => (r.value as { supersedes?: unknown }).supersedes)).toEqual([undefined, [{ kind: 'column', name: 'score', table: 'cells', heldBy: 'g' }], undefined]);
  });

  for (const what of ['values', 'receipt'] as const) {
    it(`R10, R12 — a declaration is copied where it is admitted: changing its ${what} afterwards changes no commit and no declarer, live and after a replay`, async () => {
      const s = buildDashboard(DEF, { analyses: allCalculations }).createSession();
      const values: [string, number][] = [['a', 1]];
      const receipt = { formula: 'z', parameters: { w: 1 } };
      const first = await s.declareAnalysis('k', { def: { builtin: 'keyedColumn', table: 'cells', name: 'kv', values, receipt } as never, cause });
      const declared = JSON.parse(JSON.stringify(first.commit!.value)) as object;
      if (what === 'values') values[0]![1] = 555;
      else receipt.parameters.w = 999;
      const run = await s.declareAnalysis('k', { cause: asAgent });
      expect(run.commit!.value).toStrictEqual({ ...declared, declaredBy: 'user' });
      expect(await column(s, 'kv')).toEqual([1, null, null]);
      expect(s.analysisDeclaredBy('k')).toEqual({ by: 'act', actor: 'user', commitId: first.commit!.id });
      const fresh = await replayOf(s, DEF);
      expect(fresh.analysisDeclaredBy('k')).toEqual({ by: 'act', actor: 'user', commitId: first.commit!.id });
      expect(await column(fresh, 'kv')).toEqual([1, null, null]);
      // the live session and the replay agree: an agent may not declare over it
      for (const session of [s, fresh]) expect((await session.declareAnalysis('k', { def: keyed('kv', 9), cause: asAgent })).gap?.detail).toContain("was declared by a user's act");
    });
  }

  it('R11 — an agent\'s declaration past the bound is refused before any work, through the agent tool', async () => {
    const s = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    const values = Array.from({ length: 300_000 }, (_, i) => [`k${String(i)}`, i]);
    const res = await vizAsTools(s).call('viz.declare_analysis', { analysisId: 'big', def: { builtin: 'keyedColumn', table: 'cells', name: 'big', values } });
    expect(res).toMatchObject({ ok: false });
    expect(JSON.stringify(res)).toMatch(/an agent's declaration is at most 65536 bytes as JSON, and this one is \d+/);
    expect(s.log.records).toHaveLength(0);
    expect(s.hasAnalysis('big')).toBe(false);
  });

  it('a keyed column an agent brings has at most one pair per row of its table; a person\'s is not newly bounded', async () => {
    const s = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    const four = { builtin: 'keyedColumn', table: 'cells', name: 'many', values: [['a', 1], ['b', 2], ['c', 3], ['d', 4]] } as const;
    const res = await s.declareAnalysis('many', { def: four, cause: asAgent });
    expect(res.commit).toBeUndefined();
    expect(res.gap?.detail).toBe('analysis "many": a keyed column has at most one value per row, and table "cells" has 3 rows — this one brings 4 pairs');
    expect(s.hasAnalysis('many')).toBe(false);
    const person = await s.declareAnalysis('many', { def: four, cause });
    expect(person.gap?.detail ?? '').not.toContain('at most one value per row');
  });
});

describe('the id rule at the session\'s own door, whichever door an agent\'s act came through', () => {
  it('an agent\'s act over the definition\'s id is refused through declareAnalysis, dispatch and the agent tool alike', async () => {
    const s = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    const words = 'analysis "hosted" is the dashboard\'s own: its definition declares it, and an agent\'s act may not declare over it — choose another id';
    expect((await s.declareAnalysis('hosted', { def: keyed('x', 1), cause: asAgent })).gap?.detail).toBe(words);
    expect(await s.dispatch({ verb: 'analyze', analysisId: 'hosted', def: keyed('x', 1), cause }, { as: 'agent' })).toMatchObject({ ok: false, rejection: { code: 'guard-failed', detail: words } });
    expect(await vizAsTools(s).call('viz.declare_analysis', { analysisId: 'hosted', def: keyed('x', 1) })).toMatchObject({ ok: false, gap: { detail: words } });
    expect(s.log.records).toHaveLength(0);
    expect(s.analysisDeclaredBy('hosted')).toEqual({ by: 'definition' });
  });

  it('the same refusal after a seek onto another branch, where the definition still declares it', async () => {
    const s = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    const first = await s.declareAnalysis('mine', { def: keyed('m', 1), cause });
    await s.declareAnalysis('mine2', { def: keyed('m2', 1), cause });
    await s.seek(first.commit!.id);
    expect((await s.declareAnalysis('hosted', { def: keyed('x', 1), cause: asAgent })).gap?.detail).toContain("is the dashboard's own");
  });

  it('an agent\'s act that throws registers nothing and leaves the id free', async () => {
    const provider = memoryProvider([...ROWS], { tableName: 'cells' });
    const columns = provider.columns.bind(provider);
    let fail = true;
    provider.columns = async (table) => {
      if (fail) throw new Error('the engine went away');
      return columns(table);
    };
    const s = buildDashboard(DEF, { analyses: allCalculations, providers: { cells: provider } }).createSession();
    const settled = await s.declareAnalysis('mine', { def: keyed('m', 1), cause: asAgent }).then((res) => res, (error: unknown) => error);
    expect(settled instanceof Error ? settled.message : JSON.stringify(settled)).toContain('the engine went away');
    expect(s.hasAnalysis('mine')).toBe(false);
    expect(s.analysisIds()).toEqual(['hosted']);
    fail = false;
    expect((await s.declareAnalysis('mine', { def: keyed('m', 1), cause: asAgent })).commit).toBeDefined();
    expect(s.analysisDeclaredBy('mine')).toMatchObject({ by: 'act', actor: 'agent' });
  });
});

describe('the table itself and the state-name law refuse every actor', () => {
  it('a column named constructor is refused for every actor by the state-name law, before the name rule is asked', async () => {
    for (const actor of [cause, asAgent]) {
      const s = buildDashboard(DEF, { analyses: allCalculations }).createSession();
      const res = await s.declareAnalysis('ctor', { def: keyed('constructor', 7), cause: actor });
      expect([res.result.ok, res.commit]).toEqual([false, undefined]);
      expect(res.gap?.detail).toContain('"constructor"');
      expect(s.log.records).toHaveLength(0);
    }
  });

  it('a column a table already carries is refused for every actor, and no step stands for an act that brings no other', async () => {
    for (const actor of [cause, asAgent]) {
      const s = buildDashboard(DEF, { analyses: allCalculations }).createSession();
      const res = await s.declareAnalysis('over', { def: keyed('region', 7), cause: actor });
      expect([res.result.ok, res.commit]).toEqual([false, undefined]);
      expect(s.log.records).toHaveLength(0);
      expect(res.gap?.detail).toBe('analysis "over" would write column "region" over the declared source column "region" of table "cells" — a computed column may not take a source column\'s name');
      expect(await column(s, 'region')).toEqual(['north', 'north', 'south']);
    }
  });
});
