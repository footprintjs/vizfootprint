/**
 * A WALK IS ASKED AGAIN where it is carried to, and where an undo brings it back (`./walkAgain.ts`): over the ties that the
 * picks of the other views leave. Where such a pick names a column that is not here, the walk used to reach other nodes.
 */
import { describe, expect, it } from 'vitest';
import type { Cause } from '../../../cause/index.js';
import type { Row } from '../../../data/index.js';
import { buildDashboard, layerAddress, type DashboardDef } from '../../../def/index.js';
import type { InteractionSession } from '../../index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
/** p — q — r, and p — s: the tie from p to q is the light one. */
const TIES: readonly Row[] = [['p', 'q', 1], ['q', 'r', 9], ['p', 's', 9]].map(([from, to, load], at) => ({ id: `t${at}`, from, to, load }));
const NODES: readonly Row[] = ['p', 'q', 'r', 's'].map((id, at) => ({ id, size: at }));
/** The rows an app hands in: with other numbers than the table's. */
const handed = (rows: readonly Row[]): readonly Row[] => rows.map((row) => Object.fromEntries(Object.entries(row).map(([name, cell]) => [name, typeof cell === 'number' ? cell * 10 + 10 : cell])));
const layer = (viewId: string) => ({ viewId, chartKind: 'network', channels: ['x'], layers: [{ layerId: 'ties', table: 'ties', chartKind: 'line', channels: ['x'], initial: {} }] });
const DEF: DashboardDef = {
  data: { nodes: { rows: NODES, key: 'id' }, ties: { rows: TIES, key: 'id' } },
  defaultTable: 'nodes',
  relations: ['from', 'to'].map((column) => ({ from: { table: 'ties', column }, to: { table: 'nodes', column: 'id' } })),
  actors: { net: { actor: 'user' }, list: { actor: 'user' }, sheet: { actor: 'user' } },
  encodings: [layer('net'), layer('list')] as unknown as DashboardDef['encodings'],
  capabilities: [{ viewId: 'net', canProbe: true, encodings: ['interval', 'neighbourhood'] }],
};
const [NET, LIST] = [layerAddress('net', 'ties'), layerAddress('list', 'ties')];
const open = (): InteractionSession => buildDashboard(DEF).createSession();

const landed = (act: { readonly ok: boolean; readonly commit?: { readonly id: string }; readonly rejection?: { readonly detail: string } }): string => { expect([act.ok, act.rejection?.detail]).toEqual([true, undefined]); return act.commit!.id; };
const pick = async (session: InteractionSession, field: string, range: readonly [number, number] | null, viewId = LIST): Promise<string> => landed(await session.dispatch({ verb: 'filter', viewId, field, range, cause } as never));
const walk = async (session: InteractionSession, seed: string | null): Promise<string> => landed(await session.dispatch({ verb: 'select', viewId: NET, field: 'from', seed, cause } as never));
/** A column over rows that the app hands in. */
const given = async (session: InteractionSession, name: string, expression: string, table: string, rows: readonly Row[]): Promise<string> => (await session.declareAnalysis(name, { def: { builtin: 'formula', expression, name, table }, table, input: handed(rows), cause })).commit!.id;
/** …`heavy` on the ties: 40, 200 and 200. */
const heavy = (session: InteractionSession): Promise<string> => given(session, 'heavy', 'load * 2', 'ties', TIES);
const count = async (session: InteractionSession): Promise<string> => (await session.declareAnalysis('busy', { def: { builtin: 'aggregate', name: 'busy', table: 'ties', ops: 1, groupBy: ['from'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'load' }] } }] }, table: 'ties', cause })).commit!.id;
const opened = async (session: InteractionSession): Promise<InteractionSession> => {
  const again = open();
  const answer = await again.replay(JSON.stringify(session.log.records));
  expect(answer.ok && answer.notMade!.map(({ analysisId }) => analysisId)).toContain('heavy');
  return again;
};
const reached = (act: { readonly ok: boolean; readonly commit?: { readonly value: unknown } }): unknown => (act.ok ? (act.commit!.value as { readonly ids: readonly string[] }).ids : act);
const words = (missing: string): string => `view "${NET}" would walk its ties again here under the pick of view "${LIST}" on column "heavy" on table "ties", which commit ${missing} landed and which is not here: the walk would reach other nodes — clear that pick, or run analysis "heavy" here first`;

describe('a walk that is asked again', () => {
  it('is refused where a pick on its ties names a column that is not here, by who carries it and by an undo', async () => {
    const live = open();
    const missing = await heavy(live);
    await pick(live, 'heavy', [100, 1000]);
    const [first, second] = [await walk(live, 'p'), await walk(live, 'q')];
    const again = await opened(live);
    // the light tie is not among the picked ones, so p does not reach q
    expect(reached(await live.undo(second))).toEqual(['p', 's']);
    expect(reached(await live.bringOver(first, { as: 'user' }))).toEqual(['p', 's']);

    const commits = again.log.records.length;
    for (const [op, act] of [['undo', () => again.undo(second)], ['bringOver', () => again.bringOver(first, { as: 'user' })]] as const) {
      expect(await act()).toMatchObject({ ok: false, gap: { code: 'needs-column', op, target: NET, detail: words(missing) } });
    }
    expect(again.log.records).toHaveLength(commits);
    // …until that pick is cleared, or the app has run the missing one again here
    await pick(again, 'heavy', null);
    expect(reached(await again.bringOver(first, { as: 'user' }))).toEqual(['p', 'q', 's']);
    again.newPathAt(second, 'anew');
    await heavy(again);
    expect(reached(await again.bringOver(first, { as: 'user' }))).toEqual(['p', 's']);
  });

  it.each<[string, (session: InteractionSession) => Promise<unknown>, readonly string[]]>([
    ['no pick is in force', async () => undefined, ['p', 'q', 's']],
    ['the pick names a column that is here', (session) => pick(session, 'load', [5, 10]), ['p', 's']],
    ['the pick on what is missing is its own view\'s, by which it is not filtered', (session) => pick(session, 'heavy', [100, 1000], NET), ['p', 'q', 's']],
    ['the pick on what is missing never chose among the ties, which have no such column', async (session) => { await given(session, 'bulk', 'size * 2', 'nodes', NODES); await pick(session, 'bulk', [50, 1000], 'sheet'); }, ['p', 'q', 's']],
  ])('is asked like in the live session where %s', async (_, choose, ids) => {
    const live = open();
    await heavy(live);
    await choose(live);
    const at = await walk(live, 'p');
    await walk(live, null);
    await choose(live); // in force where it was made, and where it is asked again
    for (const session of [live, await opened(live)]) expect(reached(await session.bringOver(at, { as: 'user' }))).toEqual(ids);
  });

  it('lands its clear like any other: a clear reads no ties', async () => {
    const live = open();
    await heavy(live);
    await pick(live, 'heavy', [100, 1000]);
    await walk(live, 'p');
    const cleared = await walk(live, null);
    expect(await (await opened(live)).bringOver(cleared, { as: 'user' })).toMatchObject({ ok: true, commit: { value: null } });
  });

  it('stays behind when a path is adopted in an opened session that lacks the column of a pick on its ties, and so does what was counted under it', async () => {
    const live = open();
    const missing = await heavy(live);
    const fork = await pick(live, 'heavy', [100, 1000]);
    const steps = [await walk(live, 'p'), await pick(live, 'heavy', null), await count(live), await walk(live, null), await count(live)];
    const again = await opened(live);
    again.newPathAt(steps.at(-1)!, 'side');
    again.newPathAt(fork, 'here');
    const report = await again.adoptPath('side', { as: 'user' });
    expect(report.ok && report.steps.map(({ applied, skippedReason }) => applied || skippedReason)).toEqual([
      words(missing),
      true,
      expect.stringContaining(`where view "${NET}" picked other rows than here, because column "heavy" on table "ties", which commit ${missing} landed, is not here`),
      true,
      true,
    ]);
  });

  it('stays behind where the pick that chose its ties comes over, and chooses others by a column of that name that this path has', async () => {
    const live = open();
    const fork = landed(await live.dispatch({ verb: 'annotate', target: '', note: 'here', cause }));
    const steps = [await heavy(live), await pick(live, 'heavy', [100, 1000]), await walk(live, 'p')];
    live.newPathAt(steps.at(-1)!, 'side');
    live.newPathAt(fork, 'here');
    await live.declareAnalysis('heavy', { def: { builtin: 'formula', expression: 'load * 100', name: 'heavy', table: 'ties' }, table: 'ties', cause });
    const report = await live.adoptPath('side', { as: 'user' });
    expect(report.ok && report.steps.map(({ applied, skippedReason }) => applied || skippedReason)).toEqual([
      expect.stringContaining('over rows that the app handed in'),
      true,
      `view "${NET}" walked its ties under a pick on column "heavy" on table "ties", which commit ${steps[0]!} landed and which is not here: asked again here, the walk would reach other nodes — run analysis "heavy" here first`,
    ]);
  });

  it('has its clear carried with a path, under a pick on what is missing too', async () => {
    const live = open();
    await heavy(live);
    await pick(live, 'heavy', [100, 1000]);
    const fork = await walk(live, 'p');
    const steps = [await walk(live, null)];
    for (const session of [live, await opened(live)]) {
      session.newPathAt(steps.at(-1)!, 'side');
      session.newPathAt(fork, 'here');
      expect(await session.adoptPath('side', { as: 'user' })).toMatchObject({ ok: true, applied: 1, skipped: 0 });
      expect((await session.overview()).activeSelections.map(({ viewId }) => viewId)).toEqual([LIST]);
    }
  });

  it('stays behind when a path is adopted without the pick that chose its ties, and so does what was counted under it', async () => {
    const live = open();
    const fork = landed(await live.dispatch({ verb: 'annotate', target: '', note: 'here', cause }));
    const steps = [await heavy(live), await pick(live, 'heavy', [100, 1000]), await walk(live, 'p'), await pick(live, 'heavy', null), await count(live)];
    live.newPathAt(steps.at(-1)!, 'side');
    live.newPathAt(fork, 'here');
    const report = await live.adoptPath('side', { as: 'user' });
    const why = (view: string): string => `where view "${view}" picked other rows than here, because column "heavy" on table "ties", which commit ${steps[0]!} landed, is not here: `;
    expect(report.ok && report.steps.map(({ skippedReason }) => skippedReason)).toEqual([
      expect.stringContaining('over rows that the app handed in'),
      'no column "heavy" in table "ties"',
      `view "${NET}" walked its ties ${why(LIST)}asked again here, the walk would reach other nodes — run analysis "heavy" here first, then bring over what that view picked, and then this step`,
      'no column "heavy" in table "ties"',
      `commit ${steps[4]!} ran analysis "busy" ${why(NET)}this step is not carried — run analysis "heavy" here first, then bring over what that view picked, and then this step`,
    ]);
    expect(live.gaps().filter(({ op }) => op === 'adoptPath').map(({ code, target }) => [code, target])).toEqual([['guard-failed', 'heavy'], ['needs-column', NET], ['needs-column', 'busy']]);
    expect([live.tablesAt(), live.gaps().length]).toEqual([['nodes', 'ties'], 5]);
  });
});
