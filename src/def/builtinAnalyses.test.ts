import { describe, expect, it } from 'vitest';
import { BuiltinAnalysisError, buildDashboard, isBuiltinRecord, validateBuiltinAnalysis, validateDashboardDef } from './index.js';
import { BUILTIN_ANALYSES } from '../calculations/index.js';
import { broughtFrom, kindOf } from './builtinAnalyses.js';
import { NOT_AN_ANALYSIS, registerAnalysisSlot } from './register.js';
import { allCalculations, buildBuiltinAnalysis, groupByAnalysis } from '../calculations/index.js';
import type { BuiltinAnalysisDecl, DashboardDef } from './index.js';
import type { BuiltinAnalysisName } from './index.js';

const problemsOf = (decl: unknown): string[] => {
  const out: string[] = [];
  validateBuiltinAnalysis(decl, 'analyses["a"]', out);
  return out;
};

/** An NNDSS-shaped table: a week's counts per disease per jurisdiction. */
/** What a dashboard hands over, on a page that brought every calculation. */
const ALL = { calculations: broughtFrom(allCalculations) };
const ROWS = Array.from({ length: 12 }, (_, i) => ({
  jurisdiction: ['Texas', 'Ohio', 'Maine'][i % 3]!,
  disease: ['Lyme', 'Zika'][i % 2]!,
  cases: 10 + i * 3,
  ytd: 100 + i * 9,
}));

describe('the builtin analysis record — what it refuses', () => {
  it('refuses a slot that is not an object at all', () => {
    expect(problemsOf(null)).toEqual(['analyses["a"] must be an object { builtin, … }']);
    expect(problemsOf([{ builtin: 'groupBy' }])).toEqual(['analyses["a"] must be an object { builtin, … }']);
    expect(problemsOf(42)).toEqual(['analyses["a"] must be an object { builtin, … }']);
  });

  it('refuses a record whose `builtin` is not a name', () => {
    expect(problemsOf({ builtin: 7 })).toEqual([
      'analyses["a"].builtin must name a builtin analysis — one of groupBy | correlation | regression | clustering | formula | layout | bringOver | derive | aggregate | rank | keyedColumn | rollup',
    ]);
  });

  it('refuses an unknown builtin name, and says which names there are', () => {
    expect(problemsOf({ builtin: 'kmeans', column: 'cases' })).toEqual([
      'analyses["a"].builtin "kmeans" is not a builtin analysis — one of groupBy | correlation | regression | clustering | formula | layout | bringOver | derive | aggregate | rank | keyedColumn | rollup',
    ]);
  });

  it('refuses the name of something that every object has, in the same words', () => {
    for (const builtin of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(problemsOf({ builtin })).toEqual([
        `analyses["a"].builtin "${builtin}" is not a builtin analysis — one of ${BUILTIN_ANALYSES.join(' | ')}`,
      ]);
    }
  });

  it('refuses an option the analysis does not take, and lists the ones it does', () => {
    expect(problemsOf({ builtin: 'correlation', x: 'cases', y: 'ytd', pValue: 'my-judge' })).toEqual([
      'analyses["a"].pValue is not an option of the "correlation" analysis — it takes x, y, and optionally id, branchId',
    ]);
  });

  it('says of each what it needs and what it can take, and the words of an option that takes only those', () => {
    expect(problemsOf({ builtin: 'formula', expression: 'cases / ytd', name: 'share', column: 'x' })).toEqual([
      'analyses["a"].column is not an option of the "formula" analysis — it takes expression, name, and optionally table, type ("int" | "float"), id',
    ]);
    for (const builtin of BUILTIN_ANALYSES) {
      const told = problemsOf({ builtin, nobodyTakesThis: 1 }).find((problem) => problem.includes('nobodyTakesThis'));
      const { required, optional } = kindOf({ builtin }).takes;
      expect(told, builtin).toMatch(/ — it takes \w.*, and optionally \w/);
      const [needs, can] = told!.split(' — it takes ')[1]!.split(', and optionally ');
      expect(Object.keys(required).every((name) => needs!.includes(name)), builtin).toBe(true);
      expect(Object.keys(optional).every((name) => can!.includes(name)), builtin).toBe(true);
    }
  });

  it('refuses one whose name every object has', () => {
    const names = ['toString', 'constructor', '__proto__'];
    const record = JSON.parse(`{"builtin":"correlation","x":"cases","y":"ytd",${names.map((name) => `"${name}":1`).join()}}`) as unknown;
    expect(problemsOf(record)).toEqual(names.map((name) => `analyses["a"].${name} is not an option of the "correlation" analysis — it takes x, y, and optionally id, branchId`));
  });

  it('refuses a missing required option, naming the analysis that needs it', () => {
    expect(problemsOf({ builtin: 'groupBy' })).toEqual([
      'analyses["a"].by must be a non-empty string (the "groupBy" analysis needs it)',
      'analyses["a"].measure must be a non-empty string (the "groupBy" analysis needs it)',
    ]);
    expect(problemsOf({ builtin: 'groupBy', by: '', measure: 'cases' })).toEqual([
      'analyses["a"].by must be a non-empty string (the "groupBy" analysis needs it)',
    ]);
  });

  it('refuses a required option of the wrong type — k is a whole number of at least 1', () => {
    expect(problemsOf({ builtin: 'clustering', column: 'cases', k: 'four' })).toEqual([
      'analyses["a"].k must be a whole number of at least 1 (the "clustering" analysis needs it)',
    ]);
    expect(problemsOf({ builtin: 'clustering', column: 'cases', k: 2.5 })).toHaveLength(1);
    // 0 bins is what `quantileBins` throws on — refused at declaration instead
    expect(problemsOf({ builtin: 'clustering', column: 'cases', k: 0 })).toHaveLength(1);
  });

  it('refuses an optional option of the wrong type, and accepts a well-typed one', () => {
    expect(problemsOf({ builtin: 'regression', x: 'cases', y: 'ytd', minPoints: -1 })).toEqual([
      'analyses["a"].minPoints, if present, must be a non-negative finite number',
    ]);
    expect(problemsOf({ builtin: 'regression', x: 'cases', y: 'ytd', minPoints: Number.NaN })).toHaveLength(1);
    expect(problemsOf({ builtin: 'regression', x: 'cases', y: 'ytd', minPoints: '10' })).toHaveLength(1);
    expect(problemsOf({ builtin: 'regression', x: 'cases', y: 'ytd', layer: 4 })).toEqual([
      'analyses["a"].layer, if present, must be a non-empty string',
    ]);
    expect(problemsOf({ builtin: 'regression', x: 'cases', y: 'ytd', minPoints: 4, layer: 'fit', id: 'r' })).toEqual([]);
  });

  it('accepts every builtin at its plainest', () => {
    expect(BUILTIN_ANALYSES).toEqual(['groupBy', 'correlation', 'regression', 'clustering', 'formula', 'layout', 'bringOver', 'derive', 'aggregate', 'rank', 'keyedColumn', 'rollup']);
    expect(problemsOf({ builtin: 'groupBy', by: 'disease', measure: 'cases' })).toEqual([]);
    expect(problemsOf({ builtin: 'correlation', x: 'cases', y: 'ytd' })).toEqual([]);
    expect(problemsOf({ builtin: 'regression', x: 'cases', y: 'ytd' })).toEqual([]);
    expect(problemsOf({ builtin: 'clustering', column: 'cases', k: 4 })).toEqual([]);
    expect(problemsOf({ builtin: 'formula', expression: 'cases / 1000', name: 'rate' })).toEqual([]);
    expect(problemsOf({ builtin: 'layout', algo: 'stress' })).toEqual([]);
    expect(problemsOf({ builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['x', 'y'] })).toEqual([]);
    expect(problemsOf({ builtin: 'derive', name: 'rate', column: { ops: 1, kind: 'row', expr: { col: 'cases' } } })).toEqual([]);
    expect(problemsOf({ builtin: 'aggregate', name: 'by_disease', ops: 1, groupBy: ['disease'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } }] })).toEqual([]);
    expect(problemsOf({ builtin: 'rollup', table: 'nodes', from: 'edges', measures: [{ as: 'edges', expr: { op: 'count', args: [{ col: 'source' }] } }] })).toEqual([]);
  });

  it('refuses a derived column that is not a declaration — the tree is judged against the table later, its SHAPE here', () => {
    // the whole record, not a tree
    expect(problemsOf({ builtin: 'derive', name: 'rate' })).toEqual(['analyses["a"].column must be a derived-column declaration — { ops, kind, expr } (the "derive" analysis needs it)']);
    // an expression STRING is exactly what this grammar exists not to be
    expect(problemsOf({ builtin: 'derive', name: 'rate', column: 'cases / population' })).toEqual([
      'analyses["a"].column must be a derived-column declaration — { ops, kind, expr } (the "derive" analysis needs it)',
    ]);
    // …and the pieces, one at a time
    expect(problemsOf({ builtin: 'derive', name: 'rate', column: { kind: 'row', expr: { col: 'cases' } } })).toHaveLength(1);
    expect(problemsOf({ builtin: 'derive', name: 'rate', column: { ops: 1, expr: { col: 'cases' } } })).toHaveLength(1);
    expect(problemsOf({ builtin: 'derive', name: 'rate', column: { ops: 1, kind: 'row' } })).toHaveLength(1);
    // and the name it writes is required, like every other builtin's
    expect(problemsOf({ builtin: 'derive', column: { ops: 1, kind: 'row', expr: { col: 'cases' } } })).toEqual([
      'analyses["a"].name must be a non-empty string (the "derive" analysis needs it)',
    ]);
  });

  it('refuses a layout there is none of, and names the ones there are', () => {
    expect(problemsOf({ builtin: 'layout', algo: 'spring' })).toEqual([
      'analyses["a"].algo must name a layout algorithm — "stress" | "layered" | "grid" (the "layout" analysis needs it)',
    ]);
    // the algorithm is REQUIRED: an act must say what it did
    expect(problemsOf({ builtin: 'layout' })).toEqual([
      'analyses["a"].algo must name a layout algorithm — "stress" | "layered" | "grid" (the "layout" analysis needs it)',
    ]);
    // every other option is optional, and each is judged by its own kind
    expect(problemsOf({ builtin: 'layout', algo: 'stress', iterations: 2.5 })).toEqual([
      'analyses["a"].iterations, if present, must be a whole number of at least 1',
    ]);
    expect(problemsOf({ builtin: 'layout', algo: 'stress', seed: -1 })).toEqual([
      'analyses["a"].seed, if present, must be a non-negative finite number',
    ]);
    expect(problemsOf({ builtin: 'layout', algo: 'stress', nodes: 'net' })).toEqual([
      'analyses["a"].nodes is not an option of the "layout" analysis — it takes algo ("stress" | "layered" | "grid"), and optionally table, edges, key, from, to, seed, iterations, width, height, row, column, xColumn, yColumn, id',
    ]);
    expect(
      problemsOf({ builtin: 'layout', algo: 'stress', table: 'nodes', edges: 'edges', key: 'id', from: 'source', to: 'target', seed: 7, iterations: 4, xColumn: 'px', yColumn: 'py', id: 'map' }),
    ).toEqual([]);
  });

  it('takes the options of each layout, and refuses one that belongs to another', () => {
    expect(problemsOf({ builtin: 'layout', algo: 'layered', width: 120, height: 40.5 })).toEqual([]);
    expect(problemsOf({ builtin: 'layout', algo: 'grid', width: 120, height: 40, row: 'shelf', column: 'place' })).toEqual([]);
    expect(problemsOf({ builtin: 'layout', algo: 'layered', width: 0 })).toEqual(['analyses["a"].width, if present, must be a number above 0']);
    expect(problemsOf({ builtin: 'layout', algo: 'layered', seed: 3 })).toEqual([
      'analyses["a"].seed is an option of the layout "stress", and the layout "layered" takes width, height',
    ]);
    expect(problemsOf({ builtin: 'layout', algo: 'stress', width: 3 })).toEqual([
      'analyses["a"].width is an option of the layout "layered" and "grid", and the layout "stress" takes seed, iterations',
    ]);
    expect(problemsOf({ builtin: 'layout', algo: 'grid', row: 'shelf' })).toHaveLength(1);
  });

  it('refuses a formula the grammar has no rule for, in the grammar\'s own sentence', () => {
    expect(problemsOf({ builtin: 'formula', expression: 'cases % 2', name: 'rate' })).toEqual([
      'analyses["a"].expression is not a formula: the formula has no rule for "%" at position 7',
    ]);
    // a MISSING expression is one sentence, not two: the grammar is not asked about a field that is not there
    expect(problemsOf({ builtin: 'formula', name: 'rate' })).toEqual([
      'analyses["a"].expression must be a non-empty string (the "formula" analysis needs it)',
    ]);
    expect(problemsOf({ builtin: 'formula', expression: 'cases', name: '' })).toEqual([
      'analyses["a"].name must be a non-empty string (the "formula" analysis needs it)',
    ]);
    expect(problemsOf({ builtin: 'formula', expression: 'cases', name: 'rate', type: 'number' })).toEqual([
      'analyses["a"].type, if present, must be "int" or "float"',
    ]);
    expect(problemsOf({ builtin: 'formula', expression: 'cases', name: 'rate', type: 'int', table: 'other', id: 'f' })).toEqual([]);
  });
});

describe('the three forms are told apart by SHAPE', () => {
  it('a `run` function is a module, a `build` function is a def, a `builtin` name is a record', () => {
    expect(isBuiltinRecord({ builtin: 'groupBy', by: 'disease', measure: 'cases' })).toBe(true);
    // a def wins over a stray `builtin` key: `build` is the def's tell
    expect(isBuiltinRecord({ builtin: 'groupBy', build: () => ({}) })).toBe(false);
    expect(isBuiltinRecord({ run: () => ({}) })).toBe(false);
    expect(isBuiltinRecord(null)).toBe(false);
    expect(isBuiltinRecord([])).toBe(false);
  });
});

describe('a builtin record resolves to its factory', () => {
  it('builds each of them, with the factory defaults the record left unsaid', () => {
    const g = buildBuiltinAnalysis({ builtin: 'groupBy', by: 'disease', measure: 'cases' });
    expect([g.id, g.kind, g.def.produces]).toEqual(['groupby:disease:cases', 'transform', 'table']);
    const c = buildBuiltinAnalysis({ builtin: 'correlation', x: 'cases', y: 'ytd', branchId: 'b1' });
    expect([c.id, c.kind, c.def.produces]).toEqual(['corr:cases:ytd', 'test', 'scalar']);
    expect(c.def.test?.statistic).toBe('pearson-r');
    const r = buildBuiltinAnalysis({ builtin: 'regression', x: 'cases', y: 'ytd', minPoints: 4 });
    expect([r.id, r.kind, r.def.produces]).toEqual(['reg:cases:ytd', 'transform', 'geometry']);
    expect(r.def.honesty?.minPoints).toBe(4);
    const k = buildBuiltinAnalysis({ builtin: 'clustering', column: 'cases', k: 4, id: 'bins' });
    expect([k.id, k.kind, k.def.produces]).toEqual(['bins', 'transform', 'columns']);
    const l = buildBuiltinAnalysis({ builtin: 'layout', algo: 'stress' });
    expect([l.id, l.kind, l.def.produces]).toEqual(['layout:stress:nodes', 'transform', 'columns']);
    // the ONE builtin that reads a second table — and it says so on the def
    expect(l.def.reads).toEqual(['edges']);
    const b = buildBuiltinAnalysis({ builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['x', 'y'] });
    expect([b.id, b.kind, b.def.produces]).toEqual(['bring:edges:nodes', 'transform', 'columns']);
    expect(b.def.reads).toEqual(['nodes']);
  });

  it('a bringOver record reads its JOINS off the def’s relations, never off itself', () => {
    const record = { builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['x'] } as const;
    const relations = [
      { from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' }, kind: 'many-to-one' as const },
      { from: { table: 'edges', column: 'target' }, to: { table: 'nodes', column: 'id' }, kind: 'many-to-one' as const },
      // pointing the other way, and at another table: neither is a join for this act
      { from: { table: 'nodes', column: 'group' }, to: { table: 'groups', column: 'id' }, kind: 'many-to-one' as const },
    ];
    const joined = buildBuiltinAnalysis(record, { relations });
    expect(joined.def.inputs).toEqual([
      { column: 'source', role: 'identifier' },
      { column: 'target', role: 'identifier' },
    ]);
    // with no relations declared it builds, and refuses the moment it is judged against a table
    const alone = buildBuiltinAnalysis(record);
    expect(alone.def.inputs).toEqual([]);
    expect(alone.def.judgeTable!('edges', [{ name: 'source', type: 'string' }])).toEqual([
      'analysis "bring:edges:nodes" brings x over from "nodes", but no declared relation points from "edges" at "nodes" — declare the relation first',
    ]);
  });

  it('a derive record reads its ABSENCE vocabulary off the def, never off itself', async () => {
    const rows = [
      { id: 'a', state: 'present', cases: 10, people: 5 },
      { id: 'b', state: 'unavailable', cases: 0, people: 5 },
    ];
    const record = {
      builtin: 'derive',
      name: 'rate',
      column: { ops: 1 as const, kind: 'row' as const, expr: { op: 'div' as const, args: [{ col: 'cases' }, { col: 'people' }] } },
    } as const;
    const absence = { data: { field: 'state', states: ['present', 'unavailable', 'unknown'] } };

    // the table is the record's default (`data`), and the vocabulary for THAT table is what it takes
    const knowing = buildBuiltinAnalysis(record, { absence });
    expect((await knowing.run(rows)).snapshot?.sharedState['rate']).toEqual([2, null]);

    // with no context at all it still builds — and the reported zero becomes a number
    const alone = buildBuiltinAnalysis(record);
    expect((await alone.run(rows)).snapshot?.sharedState['rate']).toEqual([2, 0]);

    // …as it does when the def declares a vocabulary for some OTHER table
    const elsewhere = buildBuiltinAnalysis(record, { absence: { cells: absence.data } });
    expect((await elsewhere.run(rows)).snapshot?.sharedState['rate']).toEqual([2, 0]);
  });

  it('refuses a bringOver record whose columns are not a list of distinct names', () => {
    expect(problemsOf({ builtin: 'bringOver', table: 'edges', from: 'nodes', columns: 'x' })).toEqual([
      'analyses["a"].columns must be a non-empty array of distinct, non-empty column names (the "bringOver" analysis needs it)',
    ]);
    expect(problemsOf({ builtin: 'bringOver', table: 'edges', from: 'nodes', columns: [] })).toHaveLength(1);
    expect(problemsOf({ builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['x', ''] })).toHaveLength(1);
    expect(problemsOf({ builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['x', 'x'] })).toHaveLength(1);
    expect(problemsOf({ builtin: 'bringOver', table: 'edges', from: 'nodes', columns: [1, 2] })).toHaveLength(1);
    // both tables are required, and a join may never be typed in
    expect(problemsOf({ builtin: 'bringOver', columns: ['x'] })).toEqual([
      'analyses["a"].table must be a non-empty string (the "bringOver" analysis needs it)',
      'analyses["a"].from must be a non-empty string (the "bringOver" analysis needs it)',
    ]);
    expect(problemsOf({ builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['x'], joins: [] })).toEqual([
      'analyses["a"].joins is not an option of the "bringOver" analysis — it takes table, from, columns, and optionally id',
    ]);
  });

  it('throws with every problem when the record is malformed', () => {
    const bad = { builtin: 'groupBy' } as unknown as BuiltinAnalysisDecl;
    expect(() => buildBuiltinAnalysis(bad)).toThrow(BuiltinAnalysisError);
    try {
      buildBuiltinAnalysis(bad);
      expect.unreachable('a malformed record must not build');
    } catch (e) {
      expect((e as BuiltinAnalysisError).problems).toEqual([
        'builtin analysis.by must be a non-empty string (the "groupBy" analysis needs it)',
        'builtin analysis.measure must be a non-empty string (the "groupBy" analysis needs it)',
      ]);
    }
  });

  it('registers and RUNS like any other analysis', async () => {
    const registered = registerAnalysisSlot('byDisease', { builtin: 'groupBy', by: 'disease', measure: 'cases' }, ALL);
    expect([registered.id, registered.kind]).toEqual(['byDisease', 'transform']);
    const out = await registered.run(ROWS);
    expect(out.result.ok).toBe(true);
    expect(out.result.ok && out.result.output.as).toBe('table');
  });

  it('takes the KEY it was declared under as its id — the name a person will look for', async () => {
    const named = registerAnalysisSlot('byDisease', { builtin: 'groupBy', by: 'disease', measure: 'cases' }, ALL);
    expect([named.id, named.def.id]).toEqual(['byDisease', 'byDisease']);
    // an explicit id on the record still wins
    const explicit = registerAnalysisSlot('slot', { builtin: 'groupBy', by: 'disease', measure: 'cases', id: 'chosen' }, ALL);
    expect([explicit.id, explicit.def.id]).toEqual(['slot', 'chosen']);
    // a hand-written module keeps its own identity, exactly as before — a developer wrote it
    const mod = registerAnalysisSlot('slot', groupByAnalysis({ by: 'disease', measure: 'cases' }));
    expect([mod.id, mod.def.id]).toEqual(['slot', 'groupby:disease:cases']);
    // and the factory default is still what the record resolves to on its own
    expect(buildBuiltinAnalysis({ builtin: 'groupBy', by: 'disease', measure: 'cases' }).id).toBe('groupby:disease:cases');
  });

  it('so the hypothesis a declared test emits wears the declared name', async () => {
    const corr = registerAnalysisSlot('casesVsYtd', { builtin: 'correlation', x: 'cases', y: 'ytd' }, ALL);
    const out = await corr.run(ROWS);
    expect(out.hypothesis?.hypothesisId).toBe('casesVsYtd');
  });
});

describe('the def door', () => {
  const defWith = (analyses: DashboardDef['analyses']): unknown => ({
    data: { cases: { rows: ROWS } },
    actors: { bars: { actor: 'user' } },
    analyses,
  });

  it('accepts a def whose analyses are all records — and it is all JSON', () => {
    const def = defWith({
      byDisease: { builtin: 'groupBy', by: 'disease', measure: 'cases' },
      casesVsYtd: { builtin: 'correlation', x: 'cases', y: 'ytd' },
      trend: { builtin: 'regression', x: 'cases', y: 'ytd', minPoints: 4 },
      bins: { builtin: 'clustering', column: 'cases', k: 4 },
    }) as DashboardDef;
    expect(validateDashboardDef(def)).toEqual([]);
    const roundTripped = JSON.parse(JSON.stringify(def)) as DashboardDef;
    expect(roundTripped).toEqual(def);
    expect(validateDashboardDef(roundTripped)).toEqual([]);
  });

  it('refuses a bad record with the analysis id in the sentence', () => {
    expect(validateDashboardDef(defWith({ bins: { builtin: 'clustering', column: 'cases' } } as never))).toEqual([
      'analyses["bins"].k must be a whole number of at least 1 (the "clustering" analysis needs it)',
    ]);
  });

  it('refuses an empty analysis id — one sentence, whichever form the slot is', () => {
    // the key is judged BEFORE the slot, so both forms and one that is neither get the same sentence
    const record = { builtin: 'groupBy', by: 'disease', measure: 'cases' };
    const rawDef = { id: 'x', kind: 'transform', produces: 'table', inputs: [], build: () => ({}), toRunInput: () => ({}), readOutput: () => ({}) };
    const module_ = groupByAnalysis({ by: 'disease', measure: 'cases' });
    for (const slot of [record, rawDef, module_]) {
      expect(validateDashboardDef(defWith({ '': slot } as never))).toEqual(['analyses[""]: an analysis id must be a non-empty string']);
    }
    // and the def door refuses it, so the registry's key-as-id injection never sees it
    expect(() => buildDashboard(defWith({ '': record } as never) as DashboardDef, { analyses: allCalculations })).toThrow('an analysis id must be a non-empty string');
  });

  it('refuses what is neither a record nor a module, a definition that nobody made into a module among them', () => {
    const broken = { id: 'x', kind: 'test', produces: 'scalar', inputs: [], build: () => ({}), toRunInput: () => ({}), readOutput: () => ({}) };
    for (const slot of [broken, 7, null]) {
      expect(validateDashboardDef(defWith({ broken: slot } as never))).toEqual([`analyses["broken"] ${NOT_AN_ANALYSIS}`]);
      expect(() => registerAnalysisSlot('broken', slot as never)).toThrow(`analysis "broken" ${NOT_AN_ANALYSIS}`);
    }
  });

  it('builds a dashboard whose analyses were named, not written', async () => {
    const def = defWith({ byDisease: { builtin: 'groupBy', by: 'disease', measure: 'cases' } }) as DashboardDef;
    const dash = buildDashboard(def, { analyses: allCalculations });
    const session = dash.createSession();
    expect(session.analysisIds()).toContain('byDisease');
    const commit = await session.declareAnalysis('byDisease');
    expect(commit.result.ok).toBe(true);
  });
});

describe('the aggregate record — a derived table, named as data', () => {
  const SUM = { as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } };
  const plain = { builtin: 'aggregate', name: 'by_disease', ops: 1, groupBy: ['disease'], measures: [SUM] };

  it('takes its options and nothing else, and says which it takes', () => {
    expect(problemsOf({ ...plain, table: 'cells', where: { op: 'eq', args: [{ col: 'kind' }, { lit: 'state' }] }, id: 'agg' })).toEqual([]);
    expect(problemsOf({ ...plain, absence: { field: 'state' } })).toEqual(['analyses["a"].absence is not an option of the "aggregate" analysis — it takes name, ops, groupBy, measures, and optionally table, where, id']);
  });

  it('refuses a record missing what an aggregate needs, in one sentence each', () => {
    expect(problemsOf({ builtin: 'aggregate' })).toEqual([
      'analyses["a"].name must be a non-empty string (the "aggregate" analysis needs it)',
      'analyses["a"].ops must be a whole number of at least 1 (the "aggregate" analysis needs it)',
      'analyses["a"].groupBy must be an array of distinct, non-empty column names — [] means the whole table (the "aggregate" analysis needs it)',
      'analyses["a"].measures must be a non-empty array of measures — { as, expr }, each under its own name (the "aggregate" analysis needs it)',
    ]);
  });

  it('accepts an EMPTY groupBy — the whole table as one row, said out loud — and refuses a repeated or empty group name', () => {
    expect(problemsOf({ ...plain, groupBy: [] })).toEqual([]);
    expect(problemsOf({ ...plain, groupBy: ['disease', 'disease'] })).toHaveLength(1);
    expect(problemsOf({ ...plain, groupBy: ['disease', ''] })).toHaveLength(1);
    expect(problemsOf({ ...plain, groupBy: 'disease' })).toHaveLength(1);
  });

  it('refuses measures that are not a non-empty list of { as, expr } under distinct names — the trees themselves are judged at the session’s door', () => {
    expect(problemsOf({ ...plain, measures: [] })).toHaveLength(1);
    expect(problemsOf({ ...plain, measures: [SUM, SUM] })).toHaveLength(1);
    expect(problemsOf({ ...plain, measures: [{ as: '', expr: { col: 'cases' } }] })).toHaveLength(1);
    expect(problemsOf({ ...plain, measures: [{ as: 'total' }] })).toHaveLength(1);
    expect(problemsOf({ ...plain, measures: ['sum(cases)'] })).toHaveLength(1);
    // a tree the grammar will refuse still has the SHAPE of a measure here
    expect(problemsOf({ ...plain, measures: [{ as: 'total', expr: { op: 'sqrt', args: [] } }] })).toEqual([]);
  });

  it('refuses a filter that is not a node', () => {
    expect(problemsOf({ ...plain, where: 'kind = state' })).toEqual(['analyses["a"].where, if present, must be a tree — a { col }, { lit } or { op, args } node']);
  });

  it('builds the aggregate act, table-scoped, reading its ABSENCE vocabulary off the def', async () => {
    const rows = [
      { id: 'a', disease: 'Lyme', state: 'present', cases: 10 },
      { id: 'b', disease: 'Lyme', state: 'unavailable', cases: 0 },
      { id: 'c', disease: 'Zika', state: 'present', cases: 4 },
    ];
    const record = { ...plain, measures: [{ as: 'n', expr: { op: 'count', args: [{ col: 'id' }] } }] } as unknown as BuiltinAnalysisDecl;
    const absence = { data: { field: 'state', states: ['present', 'unavailable', 'unknown'] } };

    const knowing = buildBuiltinAnalysis(record, { absence });
    expect(knowing.id).toBe('aggregate:data:by_disease');
    expect(knowing.def.produces).toBe('table');
    const landed = await knowing.run(rows);
    expect(landed.result.ok && landed.result.output.as === 'table' ? landed.result.output.rows : undefined).toEqual([
      { disease: 'Lyme', n: 1 },
      { disease: 'Zika', n: 1 },
    ]);

    // with no vocabulary the unavailable row is a row like any other
    const alone = await buildBuiltinAnalysis(record).run(rows);
    expect(alone.result.ok && alone.result.output.as === 'table' ? alone.result.output.rows : undefined).toEqual([
      { disease: 'Lyme', n: 2 },
      { disease: 'Zika', n: 1 },
    ]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────

/**
 * THE CHANNEL OF A KIND, PINNED AGAINST THE FACTORIES (`./builtin/kind.ts` · `lands`).
 *
 * The def door has to know which channel a builtin lands BEFORE anything is
 * built — a table declared with no carrier may only be filled by a
 * table-channel act (`./actFilled.ts`), and that judgement runs no factory and
 * executes none of the def's functions. So the channel is written down twice:
 * on the kind, and by the factory itself (`produces:` in
 * `../analysis/*.ts`). Two places is two places that can drift, and this is the
 * test that makes drift impossible: every builtin name is BUILT and its
 * module's own `produces` is compared with the column. A `Record` over the
 * closed name set, so the compiler refuses a name nobody added a record for.
 */
const schema = { source: { id: 'seed:nodes', version: 'basis1' }, table: 'data', grain: 'one row', columns: [
  { name: 'disease', type: 'string' as const, role: 'identifier' as const, meaning: 'the disease' },
  { name: 'cases', type: 'number' as const, role: 'measure' as const, meaning: 'the count' },
] };
const VALID: Record<BuiltinAnalysisName, BuiltinAnalysisDecl> = {
  groupBy: { builtin: 'groupBy', by: 'disease', measure: 'cases' },
  correlation: { builtin: 'correlation', x: 'cases', y: 'ytd' },
  regression: { builtin: 'regression', x: 'cases', y: 'ytd' },
  clustering: { builtin: 'clustering', column: 'cases', k: 2 },
  formula: { builtin: 'formula', expression: 'cases / 1000', name: 'rate' },
  layout: { builtin: 'layout', algo: 'stress' },
  bringOver: { builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['x', 'y'] },
  derive: { builtin: 'derive', name: 'rate', column: { ops: 1, kind: 'row', expr: { col: 'cases' } } },
  aggregate: { builtin: 'aggregate', name: 'by_disease', ops: 1, groupBy: ['disease'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } }] },
  rank: { builtin: 'rank', schema, plan: { kind: 'rank', version: 1, ops: 1, source: schema.source, selectionRef: 'selection:current', keys: ['disease'], metric: 'cases', direction: 'desc', limit: 2, missing: 'exclude', ties: 'keys-ascending' }, operationId: 'op:rank', resultRef: 'result:rank' },
  keyedColumn: { builtin: 'keyedColumn', table: 'cases', name: 'score', values: [['measles', 0.5]] },
  rollup: { builtin: 'rollup', table: 'nodes', from: 'edges', measures: [{ as: 'edges', expr: { op: 'count', args: [{ col: 'source' }] } }] },
};

describe('which channel each builtin lands — its kind and the factory, pinned to each other', () => {
  for (const name of BUILTIN_ANALYSES) {
    it(`${name}: the column and the factory's own \`produces\` agree`, () => {
      expect(kindOf({ builtin: name }).lands).toBe(buildBuiltinAnalysis(VALID[name]).def.produces);
    });
  }

  it('exactly three of the twelve land a TABLE — groupBy, aggregate and rank', () => {
    expect(BUILTIN_ANALYSES.filter((builtin) => kindOf({ builtin }).lands === 'table')).toEqual(['groupBy', 'aggregate', 'rank']);
  });
});

describe('keysByTable — each table key, by a table of any name', () => {
  it('reads tables named like Object.prototype members as tables, and a keyed column finds its key there', async () => {
    const { keysByTable: keysOf } = await import('./builtinAnalyses.js');
    const { cellOf } = await import('../data/rowRecord.js');
    const data = JSON.parse('{"constructor":{"key":"id"},"__proto__":{"key":"k"},"toString":{},"valueOf":{"key":"v"}}') as Record<string, { key?: string }>;
    const keys = keysOf(data);
    expect([cellOf(keys, 'constructor'), cellOf(keys, '__proto__'), cellOf(keys, 'toString'), cellOf(keys, 'valueOf')]).toEqual(['id', 'k', undefined, 'v']);
    const judge = (table: string) => buildBuiltinAnalysis({ builtin: 'keyedColumn', table, name: 'score', values: [['a', 1]] }, { keys }).def.judgeTable!(table, [{ name: 'id', type: 'string' }]);
    expect(judge('constructor')).toEqual([]);
    expect(judge('toString')).toEqual(['values by key are joined on the table\'s declared key, and table "toString" declares none — declare data.toString.key']);
  });
});

describe('a record is detached where it is admitted', () => {
  it('a record that cannot be copied as data — a Proxy where the record holds its pairs — is refused in words', () => {
    const values = new Proxy([['a', 1]], {});
    expect(() => registerAnalysisSlot('k', { builtin: 'keyedColumn', table: 'cells', name: 'k', values } as never)).toThrow('builtin analysis cannot be copied as data');
  });
});
