/**
 * THE PICK IN FORCE CAN BE TAKEN BACK (`./takeBack.ts`), also where its column or its whole table is not here.
 *
 * A session opened from a log lacks what was made of rows that an app handed in. A pick on such a column is in force
 * there all the same, so its clear, an undo of it and a picture that needs its room must get rid of it.
 */
import { describe, expect, it } from 'vitest';
import type { Cause } from '../../../cause/index.js';
import { memoryProvider, reject, type DataProvider, type Row } from '../../../data/index.js';
import { buildDashboard, layerAddress, type DashboardDef } from '../../../def/index.js';
import type { DispatchAction, InteractionSession } from '../../index.js';
import { allCalculations } from '../../../calculations/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const STOPS: readonly Row[] = [['a', 'n', 2], ['b', 's', 4], ['c', 's', 6]].map(([id, zone, minutes]) => ({ id, zone, minutes }));
/** The rows an app hands in: with other numbers than the table's. */
const HANDED: readonly Row[] = STOPS.map((row) => ({ ...row, minutes: Number(row['minutes']) * 10 }));
const BY_ZONE = { builtin: 'aggregate', name: 'by_zone', table: 'stops', ops: 1, groupBy: ['zone'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'minutes' }] } }] } as const;
const DEF: DashboardDef = {
  data: { stops: { rows: STOPS, key: 'id' } },
  defaultTable: 'stops',
  actors: { sheet: { actor: 'user' }, map: { actor: 'user' }, zones: { actor: 'user' } },
  encodings: [{ viewId: 'zones', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'cut', table: 'by_zone', chartKind: 'bar', channels: ['x'], initial: {} }] }] as unknown as DashboardDef['encodings'],
  capabilities: [{ viewId: 'map', canProbe: true, encodings: ['interval', 'cell'] }],
  analyses: { by_zone: BY_ZONE },
};
const ZONES = layerAddress('zones', 'cut');
const open = (def: DashboardDef = DEF): InteractionSession => buildDashboard(def, { analyses: allCalculations }).createSession();

type Act = Omit<DispatchAction, 'cause'>;
const act = (session: InteractionSession, action: object) => session.dispatch({ ...action, cause } as unknown as DispatchAction);
const range = (field: string, ends: readonly [number, number] | null, viewId = 'sheet') => ({ verb: 'filter', viewId, field, range: ends }) as unknown as Act;
const landed = (answer: Awaited<ReturnType<typeof act>>): string => {
  if (!answer.ok) throw new Error(answer.rejection.detail);
  return answer.commit!.id;
};
const inForce = async (session: InteractionSession) => (await session.overview()).activeSelections.map(({ viewId }) => viewId);

/** A session with `risk` on the stops and the table of the zones, both made of rows that the app handed in, and then these acts. */
async function made(acts: readonly object[]): Promise<{ readonly live: InteractionSession; readonly steps: readonly string[] }> {
  const live = open();
  for (const name of ['risk', 'gone']) await live.declareAnalysis(name, { def: { builtin: 'formula', expression: 'minutes * 2', name, table: 'stops' }, table: 'stops', input: HANDED, cause });
  await live.declareAnalysis('by_zone', { input: HANDED, cause });
  const steps: string[] = [];
  for (const action of acts) steps.push(landed(await act(live, action)));
  return { live, steps };
}
/** The same log in a session of its own, which has none of the three. */
async function opened(live: InteractionSession): Promise<InteractionSession> {
  const again = open();
  const answer = await again.replay(JSON.stringify(live.log.records));
  expect(answer.ok && answer.notMade!.map(({ analysisId }) => analysisId)).toEqual(['risk', 'gone', 'by_zone']);
  return again;
}

const RISKY = range('risk', [50, 1000]);
const CELL = { verb: 'select', viewId: 'map', fields: ['minutes', 'risk'], values: [[0, 100], [50, 1000]] };
const PICKS: readonly (readonly [string, object, object])[] = [
  ['a range', RISKY, range('risk', null)],
  ['a value', { verb: 'select', viewId: 'sheet', field: 'risk', value: 80 }, { verb: 'select', viewId: 'sheet', field: 'risk', value: null }],
  ['a list of values', { verb: 'select', viewId: 'sheet', field: 'risk', values: [80, 120] }, { verb: 'select', viewId: 'sheet', field: 'risk', values: null }],
  ['a range, by the clear of another kind', RISKY, { verb: 'select', viewId: 'sheet', field: 'risk', value: null }],
  ['a cell', CELL, { ...CELL, values: null }],
  ['a cell, by one of its columns', CELL, range('risk', null, 'map')],
  ['a range on a table that is not here', range('total', [50, 1000], ZONES), range('total', null, ZONES)],
];

describe('the pick in force', () => {
  it.each(PICKS)('%s is taken back where its column is not here: by its clear, by the clear of every pick, and by an undo', async (_, pick, clear) => {
    const { live, steps } = await made([pick]);
    const [viewId] = await inForce(live);
    for (const takeBack of [
      (session: InteractionSession) => act(session, clear),
      (session: InteractionSession) => act(session, { verb: 'select', viewId: 'selections:clear', clear: 'all' }),
      (session: InteractionSession) => session.undo(steps[0]!),
    ]) {
      const again = await opened(live);
      expect(await inForce(again)).toEqual([viewId]);
      // only the way back is open: the same pick is still refused
      expect(await act(again, pick)).toMatchObject({ ok: false, rejection: { code: viewId === ZONES ? 'needs-act' : 'needs-column' } });
      expect(await inForce(again)).toEqual([viewId]);

      expect(await takeBack(again)).toMatchObject({ ok: true, commit: { viewId, value: null } });
      expect(await inForce(again)).toEqual([]);
      const later = await opened(again);
      expect(await inForce(later)).toEqual([]);
    }
  });

  it('is what a clear takes back: one that names another column that is not here is refused, and so is one where nothing is picked', async () => {
    const { live } = await made([RISKY]);
    const again = await opened(live);
    for (const [clear, code, words] of [
      [range('gone', null), 'needs-column', 'no column "gone" in table "stops"'],
      [range('risk', null, 'map'), 'needs-column', 'no column "risk" in table "stops"'],
      [range('total', null, ZONES), 'needs-act', `view "${ZONES}" draws "by_zone", which the act "by_zone" mints — it has not landed on this path`],
      [{ ...CELL, viewId: 'map', values: null }, 'needs-column', 'no column "risk" in table "stops"'],
    ] as const) {
      expect(await act(again, clear)).toMatchObject({ ok: false, rejection: { code, detail: words } });
    }
    expect(await inForce(again)).toEqual(['sheet']);
    // by a column that is here it is taken back as ever: a clear releases its view, whatever it was picked on
    landed(await act(again, range('minutes', null)));
    expect(await inForce(again)).toEqual([]);
    // the clear of a cell names two columns, and it is that pick's own only with both of them
    const cells = await opened((await made([CELL])).live);
    expect(await act(cells, { ...CELL, fields: ['risk', 'gone'], values: null })).toMatchObject({ ok: false, rejection: { code: 'needs-column', detail: expect.stringMatching(/no column "(risk|gone)" in table "stops"/) as unknown as string } });
    expect(await inForce(cells)).toEqual(['map']);
  });

  it('is back after a step back, and not by an undo of its clear: that would pick anew on a column that is not here', async () => {
    const again = await opened((await made([RISKY])).live);
    const before = again.cursor()!;
    const clear = landed(await act(again, range('risk', null)));
    expect(await again.undo(clear)).toMatchObject({ ok: false, gap: { code: 'needs-column', detail: 'no column "risk" in table "stops"' } });
    expect(await inForce(again)).toEqual([]);
    again.seek(before);
    expect(await inForce(again)).toEqual(['sheet']);
  });

  it('makes room for a saved picture', async () => {
    const again = await opened((await made([RISKY])).live);
    expect(again.saveSelection('quick', { conditions: [{ viewId: 'map', kind: 'interval', field: 'minutes', value: [0, 3] }] }).ok).toBe(true);
    expect(await again.applySaved('quick', cause)).toMatchObject({ ok: true, cleared: [{ viewId: 'sheet', value: null }], refused: [] });
    expect(await inForce(again)).toEqual(['map']);
  });

  it('comes over as taken back when a path is adopted, and the count after it with it', async () => {
    const { live, steps } = await made([RISKY]);
    landed(await act(live, range('risk', null)));
    const count = await live.declareAnalysis('sums', { def: { ...BY_ZONE, name: 'sums' }, table: 'stops', cause });
    for (const session of [live, await opened(live)]) {
      session.newPathAt(count.commit!.id, 'side');
      session.newPathAt(steps[0]!, 'here');
      expect(await inForce(session)).toEqual(['sheet']);
      const report = await session.adoptPath('side', { as: 'user' });
      expect(report.ok && report.steps.map(({ applied }) => applied)).toEqual([true, true]);
      expect(await inForce(session)).toEqual([]);
      const sums = await session.viewQuery({ table: 'sums', columns: ['zone', 'total'] });
      expect(sums.ok && sums.rows.map((row) => [row['zone'], row['total']])).toEqual([['n', 2], ['s', 10]]);
    }
  });

  it('is taken back while the engine cannot say which columns there are: a range, a cell and a walk alike', async () => {
    let away = false;
    const rows = { stops: STOPS, ties: [['a', 'b'], ['b', 'c']].map(([from, to]) => ({ id: `${from}${to}`, from, to })) };
    const providers = Object.fromEntries(Object.entries(rows).map(([table, held]) => {
      const memory = memoryProvider({ [table]: held });
      const engine: DataProvider = { ...memory, columns: async (name) => (away ? reject('memory', 'columns', 'no-backend-connection', 'the engine is away') : memory.columns(name)) };
      return [table, engine] as const;
    }));
    const session = buildDashboard({
      ...DEF,
      data: { stops: { rows: rows.stops, key: 'id' }, ties: { rows: rows.ties, key: 'id' } },
      relations: ['from', 'to'].map((column) => ({ from: { table: 'ties', column }, to: { table: 'stops', column: 'id' } })),
      actors: { ...DEF.actors, net: { actor: 'user' } },
      encodings: [...DEF.encodings!, { viewId: 'net', chartKind: 'network', channels: ['x'], layers: [{ layerId: 'ties', table: 'ties', chartKind: 'line', channels: ['x'], initial: {} }] }] as unknown as DashboardDef['encodings'],
      capabilities: [...DEF.capabilities!, { viewId: 'net', canProbe: true, encodings: ['neighbourhood'] }],
    }, { analyses: allCalculations, providers }).createSession();
    const walk = (seed: string | null) => ({ verb: 'select', viewId: layerAddress('net', 'ties'), field: 'from', seed });
    const cell = (values: unknown) => ({ verb: 'select', viewId: 'map', fields: ['minutes', 'zone'], values });
    const picks = [[range('minutes', [0, 3]), range('minutes', null)], [cell([[0, 3], 'n']), cell(null)], [walk('a'), walk(null)]] as const;
    for (const [pick] of picks) landed(await act(session, pick));
    away = true;
    for (const [pick, clear] of picks) {
      expect(await act(session, pick)).toMatchObject({ ok: false, rejection: { code: 'needs-backend-data', detail: 'the engine is away' } });
      landed(await act(session, clear));
    }
    away = false;
    expect(await inForce(session)).toEqual([]);
  });
});
