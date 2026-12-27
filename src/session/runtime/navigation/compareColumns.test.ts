/**
 * viz.compare reads two recorded tips after the log is replayed onto a table.
 * Case                                            | Before       | After
 * Range field absent, independent region present  | unknown      | region count
 * One field of a cell absent                      | unknown      | region count
 * All fields present, including a true zero       | actual count | actual count
 * Computed field, cursor before its analysis      | unknown      | filtered count
 * The changed selection in the comparison          | recorded     | recorded
 */
import { describe, expect, it } from 'vitest';
import { vizAsTools } from '../../../agent/index.js';
import { buildDashboard, type DashboardDef } from '../../../def/index.js';
import type { DispatchAction } from '../../types.js';
import { allCalculations } from '../../../calculations/index.js';

const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const rows = [
  { region: 'west', amount: 5 },
  { region: 'west', amount: 25 },
  { region: 'east', amount: 25 },
];

function dashboard(withAmount: boolean, declared: boolean, analyses?: DashboardDef['analyses']) {
  const def: DashboardDef = {
    meta: { title: 'Regional orders' },
    data: { data: {
      rows: withAmount ? rows : rows.map(({ region }) => ({ region })),
      ...(declared ? { columns: {
        region: { role: 'dimension' }, ...(withAmount ? { amount: { role: 'measure' } } as const : {}),
      } } : {}),
    } },
    actors: { regionView: { actor: 'user', label: 'Region' }, detail: { actor: 'user', label: 'Detail' } },
    capabilities: [{ viewId: 'detail', canProbe: true, encodings: ['interval', 'cell'] }],
    ...(analyses && { analyses }),
    defaultTable: 'data',
  };
  return buildDashboard(def, { analyses: allCalculations }).createSession();
}

const cases: { name: string; action: DispatchAction; kept: number }[] = [
  { name: 'in-range', action: { verb: 'filter', viewId: 'detail', field: 'amount', range: [20, 30], cause }, kept: 1 },
  { name: 'no matching rows', action: { verb: 'filter', viewId: 'detail', field: 'amount', range: [80, 90], cause }, kept: 0 },
  { name: 'two-column cell', action: { verb: 'select', viewId: 'detail', fields: ['region', 'amount'], values: ['east', [20, 30]], cause }, kept: 0 },
];

describe.each([true, false])('compare over a replayed log (declared columns: %s)', (declared) => {
  it.each(cases)('reads both tips with the $name predicate', async ({ action, kept }) => {
    const source = dashboard(true, declared);
    const region = await source.dispatch({ verb: 'select', viewId: 'regionView', field: 'region', value: 'west', cause });
    const detail = await source.dispatch(action);
    if (!region.ok || !region.commit || !detail.ok || !detail.commit) throw new Error('Both selections must land');
    const refs = { a: region.commit.id, b: detail.commit.id };
    const recording = JSON.stringify(source.log.records);
    const complete = await vizAsTools(source).call('viz.compare', refs);
    expect(complete).toMatchObject({ ok: true, a: { rows: 2 }, b: { rows: kept } });

    const target = dashboard(false, declared);
    expect(await target.replay(recording)).toMatchObject({ ok: true, landed: 2 });
    const cursor = target.cursor();
    const answer = await vizAsTools(target).call('viz.compare', refs);
    expect(answer).toEqual({ ...complete, b: { ref: refs.b, tip: refs.b, rows: 2 } });
    expect(target.cursor()).toBe(cursor);
    expect(target.log.records).toHaveLength(2);
  });
});

it('counts a computed column at its recorded tip while the cursor is before the computation', async () => {
  const s = dashboard(true, false, { double: { builtin: 'formula', expression: 'amount * 2', name: 'twice' } });
  const region = await s.dispatch({ verb: 'select', viewId: 'regionView', field: 'region', value: 'west', cause });
  const made = await s.declareAnalysis('double', { cause });
  const pick = await s.dispatch({ verb: 'filter', viewId: 'detail', field: 'twice', range: [40, 60], cause });
  expect(made.gap).toBeUndefined();
  expect(pick).toMatchObject({ ok: true });
  if (!region.ok || !region.commit || !made.commit || !pick.ok || !pick.commit) throw new Error('All three acts must land');
  const refs = { a: region.commit.id, b: pick.commit.id };
  const tool = vizAsTools(s);
  const expected = await tool.call('viz.compare', refs);
  expect(expected).toMatchObject({ ok: true, a: { rows: 2 }, b: { rows: 1 } });
  s.seek(refs.a);
  expect(await tool.call('viz.compare', refs)).toEqual(expected);
  expect(s.cursor()).toBe(refs.a);
});
