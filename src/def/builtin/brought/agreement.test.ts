/** A KIND THAT SAYS ONE THING AND MAKES ANOTHER IS REFUSED: when it is made, or before anything of its answer lands. */
import { describe, expect, it } from 'vitest';
import type { AnalysisModule, AnalysisOutput } from '../../../analysis/index.js';
import type { Row } from '../../../data/index.js';
import type { CalculationKind } from './index.js';
import { madeBy } from './index.js';
import { besideSum, movingMean, perGroup, type Beside, type MovingMean, type PerGroup } from './kinds.coverage.helpers.js';

const STOPS: readonly Row[] = [{ id: 'a', zone: 'n', minutes: 2 }, { id: 'b', zone: 's', minutes: 4 }, { id: 'c', zone: 's', minutes: 9 }];
const MEAN: MovingMean = { builtin: 'movingMean', column: 'minutes', name: 'calm', window: 2, table: 'stops' };
const GROUPS: PerGroup = { builtin: 'perGroup', by: 'zone', name: 'zones' };
const BESIDE: Beside = { builtin: 'besideSum', from: 'depots', name: 'room' };

type Made = AnalysisModule<any, AnalysisOutput>; // eslint-disable-line @typescript-eslint/no-explicit-any -- as `madeBy` hands it out
const problemOf = (kind: object, record: object = MEAN): string | undefined => {
  const made = madeBy(kind as CalculationKind, record as MovingMean, {});
  return 'problem' in made ? made.problem : undefined;
};
const making = (kind: object, record: object = MEAN): Made => {
  const made = madeBy(kind as CalculationKind, record as MovingMean, {});
  if ('problem' in made) throw new Error(made.problem);
  return made;
};
const over = (kind: object, record?: object, rows: readonly Row[] = STOPS) => making(kind, record).run(rows);

/** `perGroup`, saying another thing of the table that it cuts. */
const cutting = (other: object) => ({ ...perGroup, cuts: (record: PerGroup) => ({ ...perGroup.cuts!(record), ...other }) });
/** `perGroup`, with these rows for its answer. */
const answering = (rows: readonly Row[]) => ({ ...perGroup, make: (record: PerGroup) => {
  const made = perGroup.make(record, {});
  return { ...made, run: async (input: readonly Row[]) => { const run = await made.run(input); return { ...run, result: { ok: true, output: { ...(run.result as { readonly output: object }).output, rows } } }; } };
} });

describe('the calculation that a kind makes', () => {
  it('is the one it made, and answers the same', async () => {
    const [plain, made] = [movingMean.make(MEAN, {}), making(movingMean)];
    expect([made.id, made.kind, made.def.inputs, made.def.reads]).toEqual([plain.id, plain.kind, plain.def.inputs, plain.def.reads]);
    const [one, other] = await Promise.all([plain.run(STOPS), made.run(STOPS)]);
    expect([other.result, other.snapshot!.sharedState['calm']]).toEqual([one.result, [2, 3, 6.5]]);
  });

  it('is handed copies of its rows, with the columns that it says it reads and no others', async () => {
    const seen: unknown[] = [];
    const nosy = { ...movingMean, make: (record: MovingMean) => {
      const made = movingMean.make(record, {});
      return { ...made, run: (rows: readonly Row[]) => { seen.push(...rows); (rows[0] as Record<string, unknown>)['minutes'] = 100; return made.run(rows); } };
    } };
    await over(nosy);
    expect(seen).toEqual([{ minutes: 100 }, { minutes: 4 }, { minutes: 9 }]);
    expect(STOPS[0]).toEqual({ id: 'a', zone: 'n', minutes: 2 });
  });

  it('is handed the table beside its own in the same way', async () => {
    const depots = [{ id: 'x', size: 3, other: 1 }, { id: 'y', size: 4, other: 1 }];
    const { snapshot } = await making(besideSum, BESIDE).run(STOPS, { related: { depots } });
    expect(snapshot!.sharedState['room']).toEqual([7, 7, 7]);
    await expect(making(besideSum, BESIDE).run(STOPS)).rejects.toThrow('reads "depots" beside its own table, and this run was handed no rows to read there');
  });
});

describe('a kind that does not agree with what it makes', () => {
  it.each([
    ['nothing', { ...movingMean, make: () => undefined }],
    ['no calculation', { ...movingMean, make: () => ({ run: 'later' }) }],
    ['a run without a declaration', { ...movingMean, make: () => ({ run: () => undefined }) }],
  ])('makes %s', (_, kind) => {
    expect(problemOf(kind)).toBe('the kind "movingMean" made no calculation: `make` must hand out what `defineAnalysis` returns');
  });

  it.each([
    ['another channel', { ...movingMean, make: () => perGroup.make(GROUPS, {}) }, MEAN, 'it says that it lands columns, and the calculation produces table'],
    ['other columns to read', { ...movingMean, reads: () => ({ own: [] }) }, MEAN, 'it says that it reads nothing, and the calculation declares "minutes"'],
    ['more columns to read', { ...perGroup, reads: () => ({ own: ['zone', 'id', 'minutes'] }) }, GROUPS, 'it says that it reads "zone", "id", "minutes", and the calculation declares "zone", "id"'],
    ['another table beside its own', { ...besideSum, reads: () => ({ own: [] }) }, BESIDE, 'it says that it reads beside its own table nothing, and the calculation reads "depots"'],
    ['a name held for its record that never lands', { ...movingMean, names: () => ({ columns: ['mean'], all: false }), columns: () => ['calm'] }, MEAN, 'it says that a record names "mean", and that it lands "calm"'],
    ['all of its names, and one more that lands', { ...movingMean, columns: () => ['calm', 'calm_low'] }, MEAN, 'it says that a record names all of its columns, "calm", and that it lands "calm", "calm_low"'],
  ])('is refused when it is made: %s', (_, kind, record, says) => {
    expect(problemOf(kind, record)).toBe(`the kind "${kind.builtin}" and the calculation it made do not agree: ${says}`);
  });

  it.each([
    ['another name', { ...movingMean, names: () => ({ columns: ['mean'], all: true }) }, MEAN, 'the calculation "calm" and its kind do not agree: it says that it lands "mean", and the answer has "calm"'],
    ['a name that only its defaults would add', { ...movingMean, names: () => ({ columns: ['calm'], all: false }), columns: () => ['calm', 'calmer'] }, MEAN, 'the calculation "calm" and its kind do not agree: it says that it lands "calm", "calmer", and the answer has "calm"'],
    ['columns for another table', { ...movingMean, ownTable: 'cells' }, { ...MEAN, table: undefined }, 'the calculation "calm" and its kind do not agree: it says that it lands columns on "cells", and the answer has them for "data"'],
    ['a table of another name', { ...perGroup, cuts: () => ({ name: 'groups', groupBy: ['zone'], measures: [] }) }, GROUPS, 'the calculation "zones" and its kind do not agree: it says that it cuts the table "groups", and the answer has "zones"'],
    ['a table with another measure', cutting({ measures: [{ as: 'count', expr: { col: 'id' } }] }), GROUPS, 'the calculation "zones" and its kind do not agree: it says that it cuts a table of "zone", "count", and the answer has "zone", "how_many"'],
    ['a table grouped by something else', cutting({ groupBy: ['line'] }), GROUPS, 'the calculation "zones" and its kind do not agree: it says that it cuts a table of "line", "how_many", and the answer has "zone", "how_many"'],
    ['a row without one of its columns', answering([{ zone: 'n', how_many: 1 }, { zone: 's' }]), GROUPS, 'the calculation "zones" and its kind do not agree: it says that it cuts a table of "zone", "how_many", and the answer has "zone"'],
    ['a row with one column more', answering([{ zone: 'n', how_many: 1, seen: 1 }]), GROUPS, 'the calculation "zones" and its kind do not agree: it says that it cuts a table of "zone", "how_many", and the answer has "zone", "how_many", "seen"'],
    ['a table without rows, by its schema', { ...cutting({ groupBy: ['line'] }), make: answering([]).make }, GROUPS, 'the calculation "zones" and its kind do not agree: it says that it cuts a table of "line", "how_many", and the answer has "zone", "how_many"'],
  ])('lands nothing: %s', async (_, kind, record, says) => {
    await expect(over(kind, record)).rejects.toThrow(`vizfootprint: ${says}. Nothing landed`);
  });

  it('lands nothing where the answer is on another channel than the one it declared', async () => {
    const turned = { ...movingMean, make: (record: MovingMean) => ({ ...movingMean.make(record, {}), run: () => Promise.resolve({ result: { ok: true, output: { as: 'scalar', name: 'calm', value: 1 } } }) }) };
    await expect(over(turned)).rejects.toThrow('it says that it lands columns, and the answer is scalar. Nothing landed');
  });

  it('has nothing to compare where there is no answer, in a table without rows, and where the table is in its own answer only', async () => {
    const empty = { ...movingMean, make: (record: MovingMean) => { const made = movingMean.make(record, {}); return { ...made, run: () => Promise.resolve({ result: { ok: false, reason: 'too-few-rows', detail: 'no rows' } }) }; } };
    expect((await over(empty)).result).toEqual({ ok: false, reason: 'too-few-rows', detail: 'no rows' });
    expect((await over(answering([]), GROUPS)).result).toMatchObject({ ok: true, output: { name: 'zones', rows: [] } });
    const { cuts: _, ...loose } = perGroup;
    expect((await over(loose, GROUPS)).result).toMatchObject({ ok: true, output: { name: 'zones' } });
  });
});
