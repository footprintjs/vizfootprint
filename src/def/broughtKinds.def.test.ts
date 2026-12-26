/**
 * A KIND OF CALCULATION THAT A PAGE BRINGS, at every door that reads a definition (`./builtin/brought/README.md`). What it is asked
 * and how it is held to its word is tested beside it; its acts in a session in `../session/broughtKinds.session.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { BROUGHT, movingMean, perGroup } from './builtin/brought/kinds.coverage.helpers.js';
import { analysisRecord, BuiltinAnalysisError, buildDashboard, buildDashboardAsync, DashboardDefError, defFeatures, openSession, parseDashboardDef, validateDashboardDef, type AnalysisSlot, type CalculationKind, type DashboardDef } from './index.js';
import { BUILTIN_ANALYSES, mintedTables, validateBuiltinAnalysis, type BuiltinAnalysisContext } from './builtinAnalyses.js';

const analyses = BROUGHT;
const MEAN = { builtin: 'movingMean', column: 'minutes', name: 'calm', window: 2 };
const CUT = { builtin: 'perGroup', by: 'line', name: 'lines' };

const STOPS = (records: Record<string, unknown> = { MEAN, CUT }, data: DashboardDef['data'] = {}): DashboardDef => ({
  data: { data: { rows: [{ id: 'a', line: 'red', minutes: 2 }, { id: 'b', line: 'red', minutes: 6 }, { id: 'c', line: 'blue', minutes: 5 }], key: 'id' }, ...data },
  actors: { bars: { actor: 'user', label: 'Bars' } },
  encodings: [{ viewId: 'bars', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'id', y: 'calm' } }],
  analyses: records as Record<string, AnalysisSlot>,
});
const NOT_ONE = `analyses["MEAN"].builtin "movingMean" is not a builtin analysis — one of ${BUILTIN_ANALYSES.join(' | ')}`;
const problemsOf = (run: () => unknown): readonly string[] => {
  try {
    run();
  } catch (error) {
    if (error instanceof DashboardDefError) return error.problems;
    throw error;
  }
  return [];
};

describe('a definition with a record of a kind that the page brings', () => {
  it('is taken at every door that is handed the kind', async () => {
    const def = STOPS();
    expect(validateDashboardDef(def, { analyses })).toEqual([]);
    expect(parseDashboardDef(def, { analyses })).toMatchObject({ ok: true });
    for (const given of [def, JSON.stringify(def)]) expect(openSession(given, { build: { analyses } })).toMatchObject({ ok: true });
    for (const dashboard of [buildDashboard(def, { analyses }), await buildDashboardAsync(def, { analyses })]) expect(dashboard.createSession().analysisIds()).toEqual(['MEAN', 'CUT']);
  });

  it('is refused at every door that is not, with the names that there are', async () => {
    const def = STOPS({ MEAN });
    expect(validateDashboardDef(def)).toEqual([NOT_ONE]);
    expect(parseDashboardDef(def)).toMatchObject({ ok: false, problems: [NOT_ONE] });
    expect(openSession(JSON.stringify(def))).toMatchObject({ ok: false, refusals: [NOT_ONE] });
    expect(problemsOf(() => buildDashboard(def))).toEqual([NOT_ONE]);
    await expect(buildDashboardAsync(def)).rejects.toMatchObject({ problems: [NOT_ONE] });
    expect(validateDashboardDef(def, { analyses: [perGroup] })).toEqual([`${NOT_ONE} | perGroup`]);
  });

  it('is judged by the options that the kind takes', () => {
    expect(validateDashboardDef(STOPS({ MEAN: { ...MEAN, window: 0, colum: 'minutes' } }), { analyses })).toEqual([
      'analyses["MEAN"].colum is not an option of the "movingMean" analysis — it takes column, name, window, table, id',
      'analyses["MEAN"].window must be a whole number of at least 1 (the "movingMean" analysis needs it)',
    ]);
    const problems: string[] = [];
    validateBuiltinAnalysis({ ...MEAN, name: '' }, 'def', problems, { analyses });
    validateBuiltinAnalysis(MEAN, 'def', problems);
    expect(problems).toHaveLength(2);
  });

  it('cuts a table that charts and filled tables have to know of', () => {
    const chart = { viewId: 'lines', chartKind: 'bar', channels: ['x'], table: 'lines', initial: { x: 'line' } } as const;
    const charted: DashboardDef = { ...STOPS(), actors: { bars: { actor: 'user', label: 'Bars' }, lines: { actor: 'user', label: 'Lines' } }, encodings: [...STOPS().encodings!, chart] };
    expect(validateDashboardDef(charted, { analyses })).toEqual([]);
    expect([...mintedTables(charted, { analyses }).keys()]).toEqual(['lines']);
    expect([...mintedTables(charted).keys()]).toEqual([]);

    expect(validateDashboardDef(STOPS({ CUT }, { filled: { filledBy: 'CUT', key: 'id' } }), { analyses })).toContain(
      'data["filled"].filledBy "CUT" is a perGroup — a perGroup mints the table it lands, with its own key and its own relation to its parent, so it never fills a declared one',
    );
    expect(validateDashboardDef(STOPS({ CUT, sums: { builtin: 'groupBy', by: 'line', measure: 'minutes' } }, { lines: { filledBy: 'sums', key: 'line', columns: { line: { role: 'identifier' } } } }), { analyses })).toEqual([
      'data["lines"] is filled by the act "sums", and the perGroup "CUT" mints a table of the same name — one name, one owner',
    ]);
  });

  it('says under a word of its own that the page brought the kind', () => {
    const dashboard = buildDashboard(STOPS({ MEAN, sum: { builtin: 'formula', name: 'twice', expression: 'minutes * 2' } }), { analyses });
    expect(defFeatures(dashboard).analyses).toEqual([
      { id: 'MEAN', kind: 'transform', brought: 'movingMean' },
      { id: 'sum', kind: 'transform', builtin: 'formula' },
    ]);
  });
});

describe('a kind that goes by the row key of its table', () => {
  const ROWS = { data: { rows: [{ id: 'a', minutes: 2 }], key: 'id', absence: { field: 'state', states: ['present', 'unknown'] } } } as DashboardDef['data'];
  const known: unknown[] = [];
  const keyed = { ...movingMean, make: (record: typeof MEAN, context: BuiltinAnalysisContext) => {
    known.push(context);
    if (context.keys?.['data'] === undefined) throw new Error('this table has no row key');
    return movingMean.make(record, context);
  } } as unknown as CalculationKind;

  it('is told of it whenever its calculation is made, so what builds has its features too', () => {
    const def: DashboardDef = { data: ROWS, actors: {}, analyses: { MEAN: MEAN as unknown as AnalysisSlot } };
    expect(defFeatures(buildDashboard(def, { analyses: [keyed] })).analyses).toEqual([{ id: 'MEAN', kind: 'transform', brought: 'movingMean' }]);
    expect(known).toHaveLength(2);
    expect(known[1]).toEqual(known[0]);
  });
});

describe('a kind that has the name of one of the library', () => {
  const own = { ...movingMean, builtin: 'formula' } as CalculationKind;
  const def = STOPS({ calm: { ...MEAN, builtin: 'formula' } });

  it('takes its place, with its own options and its own answer', async () => {
    expect(validateDashboardDef(def)).not.toEqual([]);
    const session = buildDashboard(def, { analyses: [own] }).createSession();
    expect(await session.declareAnalysis('calm')).toMatchObject({ materialized: ['calm'] });
    expect(await session.viewQuery({ columns: ['id', 'calm'] })).toMatchObject({ rows: [{ calm: 2 }, { calm: 4 }, { calm: 5.5 }] });
    expect(validateDashboardDef(STOPS({ calm: { builtin: 'formula', name: 'twice', expression: 'minutes * 2' } }), { analyses: [own] })[0]).toBe(
      'analyses["calm"].expression is not an option of the "formula" analysis — it takes column, name, window, table, id',
    );
  });
});

describe('a kind that does not agree with what it makes', () => {
  it('is refused at the build', () => {
    const says = 'invalid builtin analysis: the kind "movingMean" and the calculation it made do not agree: it says that it reads "line", and the calculation declares "minutes"';
    const turned = [{ ...movingMean, reads: () => ({ own: ['line'] }) } as CalculationKind];
    const build = () => buildDashboard(STOPS({ MEAN }), { analyses: turned });
    expect(build).toThrow(BuiltinAnalysisError);
    expect(build).toThrow(says);
  });
});

describe('a list of kinds that no door can take', () => {
  const analyses = [movingMean, movingMean];
  const TWICE = 'options.analyses[1].builtin "movingMean" is there twice: one name has one kind';

  it('is said before anything of the definition is', async () => {
    expect(validateDashboardDef(STOPS({}), { analyses })).toContain(TWICE);
    expect(parseDashboardDef(STOPS({}), { analyses })).toMatchObject({ ok: false, problems: [TWICE] });
    expect(openSession(STOPS({}), { build: { analyses } })).toMatchObject({ ok: false, refusals: [TWICE] });
    expect(problemsOf(() => buildDashboard(STOPS({}), { analyses }))).toEqual([TWICE]);
    await expect(buildDashboardAsync(STOPS({}), { analyses })).rejects.toMatchObject({ problems: [TWICE] });
  });
});

describe('a record as TypeScript sees it', () => {
  it('is the same data as one that is written out, with the options of its kind', () => {
    expect(analysisRecord(movingMean, { column: 'minutes', name: 'calm', window: 2 })).toEqual(MEAN);
    // @ts-expect-error -- the kind needs a window
    analysisRecord(movingMean, { column: 'minutes', name: 'calm' });
    // @ts-expect-error -- and has no such option
    analysisRecord(movingMean, { column: 'minutes', name: 'calm', window: 2, k: 3 });
  });
});
