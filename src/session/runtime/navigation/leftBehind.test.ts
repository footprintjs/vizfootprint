/**
 * A PATH IS ADOPTED WITHOUT THE STEPS WHOSE ANSWER WOULD BE ANOTHER ONE HERE (`./leftBehind.ts`).
 *
 * No log has the rows that an app handed in, so a step over them stays behind. The steps after it that read its answer
 * used to come over all the same, and computed on nothing, or on a column that this path happens to have under that name.
 * So did a count whose rows a pick on that column had chosen: without the pick, over other rows.
 */
import { flowChart } from 'footprintjs';
import { describe, expect, it } from 'vitest';
import { defineAnalysis, type ColumnsOutput } from '../../../analysis/index.js';
import type { Cause } from '../../../cause/index.js';
import { memoryProvider, type DataProvider, type Row } from '../../../data/index.js';
import { buildDashboard, layerAddress, type BuiltinAnalysisDecl, type DashboardDef } from '../../../def/index.js';
import { openOrderedHistory, type DeclareAnalysisOptions, type InteractionSession } from '../../index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const STOPS: readonly Row[] = [['a', 'n', 2], ['b', 's', 4], ['c', 's', 6]].map(([id, zone, minutes]) => ({ id, zone, minutes }));
/** The rows an app hands in: with other numbers than the table's. */
const HANDED: readonly Row[] = STOPS.map((row) => ({ ...row, minutes: Number(row['minutes']) * 10 }));

/** Code that lands one column on the stops, or on another table, and says that it reads nothing. */
const code = (name: string, value: (row: Row) => unknown, table = 'stops') => defineAnalysis<readonly Row[], ColumnsOutput>({
  id: name,
  kind: 'transform',
  produces: 'columns',
  inputs: [],
  build: () => flowChart<Record<string, unknown>>('look', (scope) => scope.$setValue(name, scope.$getArgs<{ values: unknown }>().values), 'look').build(),
  toRunInput: (rows) => ({ values: rows.map(value) }),
  readOutput: () => ({ ok: true, output: { as: 'columns', table, columns: { [name]: { type: 'float' } } } }),
});
const GRADE = code('grade', (row) => (Number(row['risk']) > 50 ? 1 : 0));
/** The zones have a column `risk` of their own, and none that is called `minutes`. */
const ZONES: readonly Row[] = [{ id: 'n', size: 10, risk: 60 }, { id: 's', size: 20, risk: 5 }];
const defOf = (analyses: DashboardDef['analyses'] = { grade: GRADE }): DashboardDef => ({
  data: { stops: { rows: STOPS.map((row) => ({ ...row })), key: 'id' }, zones: { rows: ZONES.map((row) => ({ ...row })), key: 'id' } },
  defaultTable: 'stops',
  actors: { sheet: { actor: 'user' }, map: { actor: 'user' } },
  capabilities: [{ viewId: 'map', canProbe: true, encodings: ['interval', 'cell'] }],
  analyses,
});
const open = (def = defOf()): InteractionSession => buildDashboard(def).createSession();

type Step = (session: InteractionSession) => Promise<string>;
const run = (id: string, options: Omit<DeclareAnalysisOptions, 'cause'> = {}): Step => async (session) => {
  const act = await session.declareAnalysis(id, { ...options, cause });
  expect([act.gap?.detail, act.commit?.id], id).toEqual([undefined, expect.any(String)]);
  return act.commit!.id;
};
const land = (def: BuiltinAnalysisDecl & { readonly name: string; readonly table: string }, input?: readonly Row[]): Step => run(def.name, { def, table: def.table, ...(input === undefined ? {} : { input }) });
const formula = (name: string, expression: string, table = 'stops') => ({ builtin: 'formula', expression, name, table }) as const;
const cut = (name: string, col: string, table = 'stops', by = 'zone') => ({ builtin: 'aggregate', name, table, ops: 1, groupBy: [by], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col }] } }] }) as const;
const landed = (act: { readonly ok: boolean; readonly commit?: { readonly id: string } }): string => { expect(act.ok).toBe(true); return act.commit!.id; };
const pick = (field: string, range: readonly [number, number] | null, viewId = 'sheet'): Step => async (session) => landed(await session.dispatch({ verb: 'filter', viewId, field, range, cause } as never));
const note: Step = async (session) => landed(await session.dispatch({ verb: 'annotate', target: '', note: 'here', cause }));

const RISK = formula('risk', 'minutes * 2');
const given = land(RISK, HANDED);

/** A session on the path `here`, with the path `side` beside it: these steps, after what both have. */
async function beside(side: readonly Step[], { here = [], both = [note], session = open() }: { readonly here?: readonly Step[]; readonly both?: readonly Step[]; readonly session?: InteractionSession } = {}): Promise<{ session: InteractionSession; steps: string[] }> {
  let fork = '';
  for (const step of both) fork = await step(session);
  const steps: string[] = [];
  for (const step of side) steps.push(await step(session));
  session.newPathAt(session.log.records.at(-1)!.id, 'side');
  session.newPathAt(fork, 'here');
  for (const step of here) await step(session);
  return { session, steps };
}
/** The words of a step that read what stays behind: what they come to, and what they end in. */
const WORDS: readonly (readonly [RegExp, (name: string, view?: string) => string, string])[] = [
  [/ over (?:column|table) "(?<name>\w+)".*, which commit (?<from>s\d+) landed and which is not here: this step/, (name) => `reads ${name}`, 'and then bring this step over'],
  [/ over table "\w+", where commit (?<from>s\d+) had landed column "(?<name>\w+)", which is not here: its answer may depend on it, so this step/, (name) => `had ${name}`, 'and then bring this step over'],
  [/ under a pick on column "(?<name>\w+)".*, which commit (?<from>s\d+) landed and which is not here: this step/, (name) => `picked by ${name}`, 'and then bring this step over'],
  [/ where view "(?<view>\w+)" picked other rows than here, because column "(?<name>\w+)" on table "\w+", which commit (?<from>s\d+) landed, is not here: this step/, (name, view) => `${view} picks otherwise without ${name}`, 'then bring over what that view picked, and then this step'],
];
/** What became of each step: carried, or why not, with the step that it hangs on by its place among them. */
async function adopted(session: InteractionSession, steps: readonly string[]): Promise<string[]> {
  const report = await session.adoptPath('side', { as: 'user' });
  if (!report.ok) throw new Error(report.gap.detail);
  expect(report.steps.map(({ commitId }) => commitId)).toEqual(steps);
  const said: string[] = [];
  for (const { applied, skippedReason: why = '' } of report.steps) {
    const found = WORDS.map(([words, short, end]) => ({ groups: words.exec(why)?.groups, short, end })).find(({ groups }) => groups !== undefined);
    if (applied) said.push('carried');
    else if (why.includes('over rows that the app handed in')) said.push('handed in');
    else if (why.includes('does not say what it ran')) said.push('unknown code');
    else if (found === undefined) said.push(why);
    else {
      const { name, from, view } = found.groups!;
      const at = steps.indexOf(from!);
      said.push(`${found.short(name!, view)} of ${at}`);
      // what nobody can bring over is run here, and anything else is brought over
      const first = ['handed in', 'unknown code'].includes(said[at]!) ? 'run analysis "\\w+" here first' : `bring commit ${from} over first`;
      expect(why).toMatch(new RegExp(` is not carried — ${first}, ${found.end}$`));
    }
  }
  return said;
}
const column = async (session: InteractionSession, name: string, table = 'stops'): Promise<unknown> => {
  const read = await session.viewQuery({ table, columns: [name] });
  return read.ok ? read.rows.map((row) => row[name]) : 'not here';
};

describe('a path adopted without a step over rows that the app handed in', () => {
  it('leaves behind whatever read its answer, and whatever read that, and brings the rest', async () => {
    const side = [given, run('grade'), land(formula('more', 'risk + 1')), land(cut('by_zone', 'more')), land(formula('half', 'total / 2', 'by_zone')), land(formula('thrice', 'minutes * 3')), note];
    const { session, steps } = await beside(side);
    const before = session.gaps().length;
    expect(await adopted(session, steps)).toEqual(['handed in', 'had risk of 0', 'reads risk of 0', 'reads more of 2', 'reads by_zone of 3', 'carried', 'carried']);
    for (const name of ['risk', 'grade', 'more']) expect(await column(session, name), name).toBe('not here');
    expect(session.tablesAt()).toEqual(['stops', 'zones']);
    expect(await column(session, 'thrice')).toEqual([6, 12, 18]);
    // each says why, and code says no more than that it may have read the column
    expect(session.gaps().slice(before).map(({ code: kind, op, target }) => [kind, op, target])).toEqual([
      ['guard-failed', 'adoptPath', 'risk'], ['needs-column', 'adoptPath', 'grade'], ['needs-column', 'adoptPath', 'more'], ['needs-column', 'adoptPath', 'by_zone'], ['needs-backend-data', 'adoptPath', 'half'],
    ]);
    expect(session.gaps().slice(before + 1).map(({ detail }) => detail)).toEqual([
      `commit ${steps[1]!} ran analysis "grade" over table "stops", where commit ${steps[0]!} had landed column "risk", which is not here: its answer may depend on it, so this step is not carried — run analysis "risk" here first, and then bring this step over`,
      `commit ${steps[2]!} ran analysis "more" over column "risk" on table "stops", which commit ${steps[0]!} landed and which is not here: this step is not carried — run analysis "risk" here first, and then bring this step over`,
      expect.stringContaining('over column "more" on table "stops"'),
      expect.stringContaining('over table "by_zone"'),
    ]);
  });

  it.each<['user' | undefined, string]>([['user', 'user'], [undefined, 'agent']])('says so on the trail of a history, step by step, for who adopts it: as %s', async (as, by) => {
    const history = openOrderedHistory(open(), { stream: 'steps', generation: 'one', dataRevision: 'rows' });
    const { session } = await beside([given, land(formula('more', 'risk + 1'))], { session: history.session });
    const from = history.length;
    expect(await session.adoptPath('side', { as })).toMatchObject({ ok: true, applied: 0, skipped: 2 });
    expect([history.at(from), history.at(from + 1), history.length]).toMatchObject([
      { kind: 'refused', op: 'adoptPath', code: 'guard-failed', target: 'risk', by },
      { kind: 'refused', op: 'adoptPath', code: 'needs-column', target: 'more', by },
      from + 2,
    ]);
  });

  it('puts no column of this path in its place, though it has that name', async () => {
    const { session, steps } = await beside([given, run('grade'), land(formula('more', 'risk + 1'))], { here: [land(formula('risk', 'minutes * 100'))] });
    expect(await adopted(session, steps)).toEqual(['handed in', 'had risk of 0', 'reads risk of 0']);
    expect([await column(session, 'risk'), await column(session, 'more')]).toEqual([[200, 400, 600], 'not here']);
    // one step brought over by itself is another matter: it runs over what this path has
    expect(await session.bringOver(steps[2]!, { as: 'user' })).toMatchObject({ ok: true });
    expect(await column(session, 'more')).toEqual([201, 401, 601]);
  });

  it('goes on where a step of that path lands the name anew: what comes after it read that one', async () => {
    const { session, steps } = await beside([
      given, land(formula('risk', 'minutes * 5')), run('grade'),
      land(cut('by_zone', 'minutes'), HANDED), land(formula('half', 'total / 2', 'by_zone')), land(cut('by_zone', 'minutes')), land(formula('share', 'total / 4', 'by_zone')),
    ]);
    expect(await adopted(session, steps)).toEqual(['handed in', 'carried', 'carried', 'handed in', 'reads by_zone of 3', 'carried', 'carried']);
    expect([await column(session, 'risk'), await column(session, 'grade')]).toEqual([[10, 20, 30], [0, 0, 0]]);
    expect([await column(session, 'share', 'by_zone'), await column(session, 'half', 'by_zone')]).toEqual([[0.5, 2.5], 'not here']);
  });

  it('goes on where a step of that path cuts the table anew: the new one never had what stood on the old one', async () => {
    const tall = run('tall', { table: 'by_zone' });
    const { session, steps } = await beside([
      land(cut('by_zone', 'minutes')), land(formula('share', 'total / 4', 'by_zone'), [{ zone: 'n', total: 8 }, { zone: 's', total: 80 }]), tall, land(cut('by_zone', 'minutes')), tall,
    ], { session: open(defOf({ tall: code('tall', (row) => (Number(row['share'] ?? row['total']) > 5 ? 1 : 0), 'by_zone') })) });
    expect(await column(session, 'tall', 'by_zone')).toBe('not here');
    expect(await adopted(session, steps)).toEqual(['carried', 'handed in', 'had share of 1', 'carried', 'carried']);
    expect(await column(session, 'tall', 'by_zone')).toEqual([0, 1]);
  });

  it('leaves behind what was read under a pick on a table that stays behind, also once a step of that path has cut it anew', async () => {
    const def = {
      ...defOf({ by_zone: cut('by_zone', 'minutes') }),
      actors: { zones: { actor: 'user' } },
      encodings: [{ viewId: 'zones', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'cut', table: 'by_zone', chartKind: 'bar', channels: ['x'], initial: {} }] }],
    } as unknown as DashboardDef;
    const sums = land(cut('sums', 'total', 'by_zone'));
    const { session, steps } = await beside([land(cut('by_zone', 'minutes'), HANDED), pick('total', [5, 1000], layerAddress('zones', 'cut')), land(cut('by_zone', 'minutes')), sums], { session: open(def) });
    session.seek(steps.at(-1)!);
    expect(await column(session, 'total', 'sums')).toEqual([10]); // of the two zones, the pick chose the one
    expect(session.switchPath('here')).toMatchObject({ ok: true });
    expect(await adopted(session, steps)).toEqual([
      'handed in',
      'view "zones~cut" draws "by_zone", which the act "by_zone" mints — it has not landed on this path',
      'carried',
      `commit ${steps[3]!} ran analysis "sums" where view "zones~cut" picked other rows than here, because table "by_zone", which commit ${steps[0]!} landed, is not here: this step is not carried — run analysis "by_zone" here first, then bring over what that view picked, and then this step`,
    ]);
  });

  it('keeps apart two names of one table that stay behind', async () => {
    const { session, steps } = await beside([given, land(formula('wait', 'minutes * 7'), HANDED), land(formula('risk', 'minutes * 5')), land(formula('more', 'risk + 1')), land(formula('late', 'wait + 1'))]);
    expect(await adopted(session, steps)).toEqual(['handed in', 'handed in', 'carried', 'carried', 'reads wait of 1']);
  });

  describe('and a pick on the column that stays behind', () => {
    const NONE = 'no column "risk" in table "stops"';
    const cell: Step = async (session) => landed(await session.dispatch({ verb: 'select', viewId: 'map', fields: ['minutes', 'risk'], values: [[0, 50], [0, 100]], cause } as never));

    const count = land(cut('by_zone', 'minutes'));
    const OTHERWISE = 'sheet picks otherwise without risk of 0';

    it.each<[string, Step, string]>([['of its own', pick('risk', [50, 100]), 'sheet'], ['with the column beside it, as a cell of the two', cell, 'map']])('has nothing to choose by here, and what was counted under it does not come either: %s', async (_, choose, view) => {
      const { session, steps } = await beside([given, choose, count, land(formula('half', 'total / 2', 'by_zone')), land(formula('thrice', 'minutes * 3'))]);
      expect(await adopted(session, steps)).toEqual(['handed in', NONE, `${view} picks otherwise without risk of 0`, 'reads by_zone of 2', 'carried']);
      expect([session.tablesAt(), await column(session, 'thrice')]).toEqual([['stops', 'zones'], [6, 12, 18]]);
    });

    it('chooses by the column of that name that this path has, and what was counted under it does not come', async () => {
      const { session, steps } = await beside([given, pick('risk', [50, 100]), count], { here: [land(formula('risk', 'minutes * 1'))] });
      expect(await adopted(session, steps)).toEqual(['handed in', 'carried', 'picked by risk of 0']);
    });

    it('is asked for where the step was made, and not where it is to land', async () => {
      // cleared there before the count, and in force here
      const { session, steps } = await beside([given, pick('risk', [50, 100]), pick('risk', null), count], { here: [land(formula('risk', 'minutes * 1')), pick('minutes', [3, 9])] });
      expect((await adopted(session, steps)).at(-1)).toBe('carried');
    });

    // the pick there chose rows of the zones as well, as they have a column of that name
    it.each<[string, ReturnType<typeof land>, string, string, unknown]>([
      ['does not come: over a table that has that column itself', land(cut('sizes', 'size', 'zones', 'id')), OTHERWISE, 'sizes', undefined],
      ['comes: over a table that has no column of the pick', land(cut('sizes', 'size', 'plain', 'id')), 'carried', 'sizes', [10, 20]],
      ['comes: a columns act, which reads its table whole', land(formula('thrice', 'minutes * 3')), 'carried', 'thrice', [6, 12, 18]],
    ])('and a step after it %s', async (_, step, verdict, name, values) => {
      const def = defOf();
      const session = open({ ...def, data: { ...def.data, plain: { rows: ZONES.map(({ id, size }) => ({ id, size })), key: 'id' } } });
      // an older pick of that view stands here, and chooses nothing on either
      const { steps } = await beside([given, pick('risk', [50, 100]), step], { both: [pick('minutes', [0, 1000])], session });
      expect(await adopted(session, steps)).toEqual(['handed in', NONE, verdict]);
      if (values !== undefined) expect(await column(session, name === 'sizes' ? 'total' : name, name === 'sizes' ? name : 'stops')).toEqual(values);
    });

    it('cannot be taken back here either: an older pick of that view would still choose the rows', async () => {
      const side = [given, pick('risk', [50, 100]), pick('risk', null), count];
      const { session, steps } = await beside(side, { both: [pick('minutes', [3, 9])] });
      expect(await adopted(session, steps)).toEqual(['handed in', NONE, NONE, OTHERWISE]);
      // with none here, both paths have no pick, and the count is the same
      const { session: other, steps: same } = await beside(side);
      expect(await adopted(other, same)).toEqual(['handed in', NONE, NONE, 'carried']);
      expect(await column(other, 'total', 'by_zone')).toEqual([2, 10]);
    });

    it.each<[string, readonly Step[], readonly string[], unknown]>([
      ['a later pick of the same view', [pick('minutes', [3, 9])], ['carried'], [10]],
      ['the clear of a later one', [pick('minutes', [3, 9]), pick('minutes', null)], ['carried', 'carried'], [2, 10]],
      ['a clear of every pick', [pick('minutes', [3, 9], 'map'), async (session) => landed(await session.dispatch({ verb: 'select', viewId: 'selections:clear', clear: 'all', cause } as never))], ['carried', 'carried'], [2, 10]],
    ])('is made good by %s: what is counted after that comes over', async (_, after, verdicts, totals) => {
      const { session, steps } = await beside([given, pick('risk', [50, 100]), ...after, count], { both: [pick('minutes', [0, 5])] });
      expect(await adopted(session, steps)).toEqual(['handed in', NONE, ...verdicts, 'carried']);
      expect(await column(session, 'total', 'by_zone')).toEqual(totals);
    });
  });
});

describe('a path of an opened session', () => {
  const opened = async (session: InteractionSession, steps: readonly string[], def?: DashboardDef): Promise<InteractionSession> => {
    const again = open(def);
    expect(await again.replay(JSON.stringify(session.log.records))).toMatchObject({ ok: true });
    again.newPathAt(steps.at(-1)!, 'side');
    return again;
  };

  it('is adopted like in the live one: what was not made again here, and what read it, stays behind', async () => {
    const { session, steps } = await beside([given, run('grade'), land(formula('thrice', 'minutes * 3'))], { here: [note] });
    const again = await opened(session, steps);
    again.newPathAt(session.log.records.at(-1)!.id, 'here');
    for (const one of [session, again]) expect(await adopted(one, steps)).toEqual(['handed in', 'had risk of 0', 'carried']);
  });

  it('is adopted without what read a column from before the two paths part, as that one is not here either', async () => {
    const { session, steps } = await beside([run('grade'), land(formula('thrice', 'minutes * 3')), land(formula('more', 'grade + 1'))], { both: [given], here: [note] });
    const again = await opened(session, steps);
    again.newPathAt(session.log.records.at(-1)!.id, 'here');
    // live, the column is on both paths
    expect(await adopted(session, steps)).toEqual(['carried', 'carried', 'carried']);
    expect(await column(session, 'more')).toEqual([1, 2, 2]);
    const report = await again.adoptPath('side', { as: 'user' });
    expect(report.ok && report.steps.map(({ applied, skippedReason }) => (applied ? 'carried' : skippedReason))).toEqual([
      expect.stringContaining(`over table "stops", where commit ${session.log.records[0]!.id} had landed column "risk"`),
      'carried',
      expect.stringContaining(`over column "grade" on table "stops", which commit ${steps[0]!} landed`),
    ]);
    expect([await column(again, 'grade'), await column(again, 'more')]).toEqual(['not here', 'not here']);
  });

  it('is adopted without a step whose code nobody here knows, and without what read its answer', async () => {
    const K = code('risk', (row) => Number(row['minutes']) * 2);
    const { session, steps } = await beside([run('K', { def: K }), land(formula('more', 'risk + 1')), land(formula('thrice', 'minutes * 3'))], { here: [land(formula('risk', 'minutes * 100'))] });
    const again = await opened(session, steps);
    again.newPathAt(session.log.records.at(-1)!.id, 'here');
    expect(await adopted(again, steps)).toEqual(['unknown code', 'reads risk of 0', 'carried']);
    expect(await column(again, 'more')).toBe('not here');
    // where 11.7.0 recorded that step, its commit does not name the column, and the later ones read what this path has, as ever
    const older = open();
    expect(await older.replay(JSON.stringify(session.log.records).replace('"lands":["risk"]', '"seed":1'))).toMatchObject({ ok: true });
    older.newPathAt(steps.at(-1)!, 'side');
    older.newPathAt(session.log.records.at(-1)!.id, 'here');
    expect(await adopted(older, steps)).toEqual(['unknown code', 'carried', 'carried']);
    expect(await column(older, 'more')).toEqual([201, 401, 601]);
  });

  it('refuses a pick for a reason of its own, and then the later steps read what this path has, as ever', async () => {
    // …also where a pick of that view on a column that is not here came before it, and was taken back
    for (const before of [[], [pick('risk', [50, 100]), pick('risk', null)]]) {
      const { session, steps } = await beside([...before, pick('minutes', [3, 9]), land(cut('by_zone', 'minutes'))], { both: [given], here: [note] });
      // this dashboard has come to say that nobody picks there
      const again = await opened(session, steps, { ...defOf(), capabilities: [{ viewId: 'sheet', canProbe: false }] });
      again.newPathAt(session.log.records.at(-1)!.id, 'here');
      expect(await adopted(again, steps)).toEqual([...before.map(() => expect.stringContaining('sheet')), expect.stringContaining('sheet'), 'carried']);
      expect(await column(again, 'total', 'by_zone')).toEqual([2, 10]);
    }
  });

  it('is adopted up to its end where the engine throws when it is asked what a step read', async () => {
    const { session, steps } = await beside([land(cut('by_zone', 'minutes')), note], { both: [given, pick('risk', [50, 100])], here: [note] });
    const memory = memoryProvider({ stops: STOPS });
    let closed = false;
    const engine: DataProvider = { ...memory, columns: async (table) => { if (closed) throw new Error('the source is closed'); return memory.columns(table); } };
    const again = buildDashboard(defOf(), { providers: { stops: engine } }).createSession();
    expect(await again.replay(JSON.stringify(session.log.records))).toMatchObject({ ok: true });
    again.newPathAt(steps.at(-1)!, 'side');
    again.newPathAt(session.log.records.at(-1)!.id, 'here');
    closed = true;
    expect(await again.adoptPath('side', { as: 'user' })).toMatchObject({ ok: true, applied: 1, steps: [{ applied: false, skippedReason: 'replaying this step threw: the source is closed' }, { applied: true }] });
    expect(again.gaps().at(-1)).toMatchObject({ code: 'guard-failed', op: 'adoptPath', target: steps[0] });
  });

  it('is adopted without what was counted under a pick on a column from before the two paths part', async () => {
    const { session, steps } = await beside([pick('risk', [50, 100]), land(cut('by_zone', 'minutes'))], { both: [given], here: [note] });
    const again = await opened(session, steps);
    again.newPathAt(session.log.records.at(-1)!.id, 'here');
    expect(await adopted(session, steps)).toEqual(['carried', 'carried']);
    expect(await column(session, 'total', 'by_zone')).toEqual([4]);
    const report = await again.adoptPath('side', { as: 'user' });
    expect(report.ok && report.steps.map(({ skippedReason }) => skippedReason)).toEqual(['no column "risk" in table "stops"', expect.stringContaining('where view "sheet" picked other rows than here')]);
    expect(await column(again, 'total', 'by_zone')).toBe('not here');
  });
});
