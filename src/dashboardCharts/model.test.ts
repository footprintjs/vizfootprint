import { describe, expect, it } from 'vitest';
import { buildChart, validateChartRecipe, type ChartRecipe } from './model.js';

const measure = { field: 'duration', label: 'Duration', unit: 'ms' };
const group = { field: 'team' };
const category = { field: 'day' };
const identity = { id: 'duration.by-day_1', title: 'Duration by day' };
const compare = { ...identity, goal: 'compare', category, measure, aggregate: 'observed' } as const;
const distribution = { ...identity, goal: 'distribution', measure, bins: 3 } as const;
const correlation = { ...identity, goal: 'correlation', fields: [measure, { field: 'cost' }] } as const;
const monday = { day: 'Mon', duration: 11, team: 'red' };
const tuesday = { day: 'Tue', duration: 17, team: 'blue' };

describe('admission of a host-approved chart', () => {
  it('detaches the recipe, preserves exact names and uses fixed property order', () => {
    const source = { ...correlation, fields: [{ unit: 'ms', field: 'duration', label: 'Duration' }, { field: 'cost' }] };
    const result = validateChartRecipe(source);
    expect(JSON.stringify(result)).toBe(JSON.stringify(correlation));
    source.fields[0]!.field = 'other';
    source.fields.pop();
    expect(result).toStrictEqual(correlation);
    expect(validateChartRecipe(Object.assign(Object.create(null), compare))).toStrictEqual(compare);
    expect(validateChartRecipe({ ...compare, group })).toStrictEqual({ ...compare, group });
  });

  it('requires bounded known options and never evaluates a getter, formula or HTML string', () => {
    let accessed = false;
    const getter = { get field() { accessed = true; return 'hidden'; } };
    const invalid = [
      null, 32, [], new Date(), {}, { ...compare, id: 'a.. b' }, { ...compare, id: 'x'.repeat(65) },
      { ...compare, title: ' ' }, { ...compare, title: 'a'.repeat(161) }, { ...compare, title: 'bad\u007f' },
      { ...compare, goal: 'area' }, { ...compare, aggregate: 'max' }, { ...compare, aggregate: undefined },
      { ...compare, category: getter }, { ...compare, [Symbol('extra')]: 'bad' },
      { ...compare, measure: { ...measure, unit: 2 } }, { ...compare, measure: { ...measure, expression: '1+2' } },
      { ...compare, category: measure }, { ...compare, group: category },
      { ...distribution, group: measure }, { ...distribution, source: 'http' },
      { ...correlation, fields: Object.assign([measure, category], { formula: true }) }, { ...correlation, fields: [measure] }, { ...correlation, fields: new Array(2) }, { ...correlation, fields: 'value' },
      { ...correlation, fields: new Array(9).fill(measure) }, { ...correlation, fields: [measure, measure] },
      { ...correlation, fields: [measure, { field: 'Duration' }] },
    ];
    for (const value of invalid) expect(() => validateChartRecipe(value)).toThrow();
    expect(accessed).toBe(false);
    const literal = '<em>sum(values)</em>';
    expect(buildChart({ ...compare, measure: { field: literal } }, [{ ...monday, [literal]: 7 }]))
      .toMatchObject({ bars: [{ count: 7 }] });
  });

  it('bounds input without silently truncating and reads only own data properties', () => {
    const read = (rows: unknown) => buildChart(compare, rows as []);
    for (const rows of [null, [], new Array(100_001), [null], new Array(1), [Object.create(monday)]]) {
      expect(() => read(rows)).toThrow();
    }
    const getter = { ...monday, get duration() { throw new Error('private value'); } };
    expect(() => read([getter])).toThrow('plain data properties');
    expect(() => buildChart({ ...compare, measure: { field: 'constructor' } }, [monday])).toThrow('No complete');
    const own = { ...monday, constructor: 15 };
    expect(buildChart({ ...compare, measure: { field: 'constructor' } }, [own])).toMatchObject({ bars: [{ count: 15 }] });
    expect(() => buildChart({ ...distribution, bins: NaN } as ChartRecipe, [monday])).toThrow('bins');
  });
});

describe('comparison bars represent actual observations', () => {
  it('preserves zero and typed category cells and reports omissions once per row', () => {
    expect(buildChart(compare, [
      monday, { day: false, duration: 0 }, { day: 4, duration: 1 }, { day: 'Sun', duration: null },
      { day: 'Sun', duration: '9' }, { day: 'Sun', duration: NaN }, { day: 'Sun', duration: Infinity },
      { day: {}, duration: 32 }, { day: '  ', duration: 0 }, { day: null, duration: 8 }, {},
    ])).toStrictEqual({ ...compare, rows: 11, omitted: 8, groups: [], bars: [
      { category: 'Mon', cell: 'Mon', count: 11, rowCount: 1 },
      { category: 'false', cell: false, count: 0, rowCount: 1 },
      { category: '4', cell: 4, count: 1, rowCount: 1 },
    ] });
  });

  it('omits absent group/category combinations and rejects multiple observed values for one bar', () => {
    const a = { ...compare, group };
    const blue = { ...monday, team: 'blue', duration: 17 };
    expect(buildChart(a, [monday, blue, tuesday, { ...monday, team: null }])).toMatchObject({
      rows: 4, omitted: 1, groups: ['red', 'blue'], bars: [
        { category: 'Mon', group: 'red', count: 11 }, { category: 'Mon', group: 'blue', count: 17 },
        { category: 'Tue', group: 'blue', count: 17 },
      ],
    });
    expect(buildChart(a, [monday, tuesday, blue, { ...tuesday, team: 'red' }])).toMatchObject({
      bars: [
        { category: 'Mon', group: 'red' }, { category: 'Mon', group: 'blue' },
        { category: 'Tue', group: 'red' }, { category: 'Tue', group: 'blue' },
      ],
    });
    expect(() => buildChart(a, [monday, monday])).toThrow('Multiple measurements');
    expect(() => buildChart(compare, [monday, blue])).toThrow('Multiple measurements');
    expect(() => buildChart(compare, [{ ...monday, duration: -1 }])).toThrow('nonnegative');
  });

  it('computes the chosen aggregate for each side and keeps a separate sample count', () => {
    const rows = [monday, { ...monday, duration: 12 }, { ...monday, duration: null }, tuesday];
    for (const aggregate of ['sum', 'mean'] as const) {
      expect(buildChart({ ...compare, aggregate, group }, rows)).toMatchObject({
        rows: 4, omitted: 1, bars: [
          { count: aggregate === 'sum' ? 23 : 11.5, rowCount: 2 },
          { count: 17, rowCount: 1 },
        ],
      });
    }
    const total = (values: number[]) => values.map(duration => ({ ...monday, duration }));
    expect(buildChart({ ...compare, aggregate: 'mean' }, total([0, 0]))).toMatchObject({ bars: [{ count: 0 }] });
    expect(buildChart({ ...compare, aggregate: 'mean' }, total([1e308, 1e308]))).toMatchObject({ bars: [{ count: 1e308 }] });
    expect(buildChart({ ...compare, aggregate: 'sum' }, total([1.5, 0.25]))).toMatchObject({ bars: [{ count: 1.75 }] });
    expect(() => buildChart({ ...compare, aggregate: 'sum' }, total([Number.MAX_SAFE_INTEGER, 2]))).toThrow('integer range');
    expect(() => buildChart({ ...compare, aggregate: 'sum' }, total([1e308, 1e308]))).toThrow('numeric range');
    expect(() => buildChart({ ...compare, aggregate: 'mean' }, total([Number.MIN_VALUE, 0, 0]))).toThrow('numeric range');
  });

  it('refuses ambiguous or excessive categories and groups instead of merging or truncating', () => {
    expect(() => buildChart(compare, [monday, { ...monday, day: ' Mon ' }])).toThrow('same label');
    expect(() => buildChart(compare, [{ ...monday, day: 4 }, { ...monday, day: '4' }])).toThrow('same label');
    expect(() => buildChart({ ...distribution, group }, [{ ...monday, team: 'true' }, { ...tuesday, team: true }])).toThrow('same label');
    const categories = Array.from({ length: 25 }, (_, day) => ({ ...monday, day, team: day }));
    expect(() => buildChart(compare, categories)).toThrow('24 categories');
    expect(() => buildChart({ ...compare, group }, categories.slice(0, 9))).toThrow('eight groups');
    expect(buildChart(compare, categories.slice(0, 24))).toMatchObject({ rows: 24 });
    expect(buildChart({ ...compare, group }, categories.slice(0, 8))).toMatchObject({ rows: 8 });
  });
});

describe('grouped distributions share one numeric domain and one bin inclusion rule', () => {
  it('draws count zero for known empty bins, keeps the maximum and places interior edges to the right', () => {
    const data = [
      { duration: -10, team: 'A' }, { duration: 0, team: 'A' },
      { duration: 10, team: 'B' }, { duration: 20, team: 'B' },
      { duration: null, team: 'B' }, { duration: '4', team: 'A' }, { duration: -100 },
    ];
    expect(buildChart({ ...distribution, group }, data)).toStrictEqual({
      ...distribution, group, rows: 7, omitted: 3, groups: ['A', 'B'],
      buckets: [
        { group: 'A', x0: -10, x1: 0, count: 1 }, { group: 'A', x0: 0, x1: 10, count: 1 }, { group: 'A', x0: 10, x1: 20, count: 0 },
        { group: 'B', x0: -10, x1: 0, count: 0 }, { group: 'B', x0: 0, x1: 10, count: 0 }, { group: 'B', x0: 10, x1: 20, count: 2 },
      ],
    });
    expect(buildChart({ ...distribution, bins: 1 }, data)).toMatchObject({
      rows: 7, omitted: 2, groups: [], buckets: [{ x0: -100, x1: 20, count: 5 }],
    });
  });

  it('refuses unusable bin counts, flat or unrepresentable widths, missing observations', () => {
    for (const bins of [-1, 0, 1.3, Infinity, '2', 33]) {
      expect(() => validateChartRecipe({ ...distribution, bins })).toThrow('bins');
    }
    expect(buildChart({ ...distribution, bins: 32 }, [monday, tuesday])).toMatchObject({ bins: 32 });
    expect(() => buildChart(distribution, [monday])).toThrow('edges');
    expect(() => buildChart(distribution, [{ duration: 1 }, { duration: 1 + Number.EPSILON }])).toThrow('edges');
    expect(() => buildChart(distribution, [{ duration: '5' }, {}])).toThrow('No complete');
  });
});

describe('descriptive, signed pairwise Pearson correlations', () => {
  it('uses the intersection of each pair, counts omissions, and never fills absent cells with zero', () => {
    const fields = ['a', 'b', 'c'].map(field => ({ field }));
    const result = buildChart({ ...correlation, fields }, [
      { a: 1, b: 3, c: 4 }, { a: 2, b: 2, c: 1 }, { a: 3, b: 1, c: 4 },
      { a: '6', b: 0, c: 7 }, { a: null, b: false }, { a: 8, b: Infinity },
    ]);
    if (result.goal !== 'correlation') throw new Error('unexpected chart');
    expect(result.omitted).toBe(2);
    expect(result.cells).toHaveLength(9);
    for (const cell of result.cells) {
      expect(result.cells[cell.y * 3 + cell.x]).toBe(cell);
      const other = result.cells[cell.x * 3 + cell.y]!;
      expect([other.n, other.r]).toStrictEqual([cell.n, cell.r]);
      if (cell.x === cell.y) expect(cell).toMatchObject({ n: 4, omitted: 2, r: 1 });
    }
    expect(result.cells[1]).toMatchObject({ n: 3, omitted: 3, r: -1 });
    expect(result.cells[2]).toMatchObject({ n: 3, omitted: 3, r: 0 });
    expect(result.cells[5]?.n).toBe(4);
    expect(result.cells[5]?.r).toBeCloseTo(-0.632455532, 8);
  });

  it('shows unavailable for one or two pairs, constant fields, and a nonrepresentable span', () => {
    const cells = (data: (number | null)[][]) => {
      const result = buildChart(correlation, data.map(([duration, cost]) => ({ duration, cost })));
      if (result.goal !== 'correlation') throw new Error('unexpected chart');
      return result.cells;
    };
    expect(cells([[5, null], [4, 2], [2, 9]])[1]).toMatchObject({ n: 2, omitted: 1, r: null, reason: 'too-few-pairs' });
    const constant = cells([[1, 2], [2, 2], [3, 2]]);
    expect(constant[1]).toMatchObject({ n: 3, r: null, reason: 'constant' });
    expect(constant[3]).toMatchObject({ n: 3, r: null, reason: 'constant' });
    expect(cells([[1, 1e308], [2, 0], [3, -1e308]])[2]).toMatchObject({ n: 3, r: null, reason: 'numeric-range' });
    expect(cells([[1, 1e200], [2, 2e200], [3, 3e200]])[1]?.r).toBeCloseTo(1, 12);
    expect(cells([[1, 1e-200], [2, 2e-200], [3, 3e-200]])[1]?.r).toBeCloseTo(1, 12);
    expect(cells([[1, 1e12], [2, 1e12 + 1], [3, 1e12 + 2]])[1]?.r).toBeCloseTo(1, 12);
  });
});
