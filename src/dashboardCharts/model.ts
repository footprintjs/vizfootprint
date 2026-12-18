import { GROUP_LIMIT } from './limits.js';
import { signedComparison } from './signed.js';
import { equalWidthBins, recountBins } from '../data/bins.js';
import { matrix } from './matrix.js';
import type { RecipeGoal } from './intent/rules.js';

/** Approved data choices. A field is a column name, never an expression. */
export type ChartGoal = RecipeGoal;
export interface ChartField {
  readonly field: string;
  readonly label?: string;
  readonly unit?: string;
}
interface ChartIdentity {
  readonly id: string;
  readonly title: string;
}
interface Comparison {
  readonly goal: 'compare';
  readonly category: ChartField;
  readonly measure: ChartField;
  readonly group?: ChartField;
  /** Observed requires at most one value per category and group. */
  readonly aggregate: 'observed' | 'mean' | 'sum';
}
interface Distribution {
  readonly goal: 'distribution';
  readonly measure: ChartField;
  readonly group?: ChartField;
  readonly bins: number;
}
interface Correlation {
  readonly goal: 'correlation';
  readonly fields: readonly ChartField[];
}
export type ChartRecipe = ChartIdentity & (Comparison | Distribution | Correlation);

export interface ComparisonBar {
  readonly category: string;
  readonly cell: string | number | boolean;
  readonly group?: string;
  /** Metric height, in the measure's unit. */
  readonly count: number;
  /** Actual number of observations underlying the metric. */
  readonly rowCount: number;
}
export interface DistributionBin {
  readonly x0: number;
  readonly x1: number;
  readonly count: number;
  readonly group?: string;
}
export interface CorrelationCell {
  /** Zero-based indices into fields. */
  readonly x: number;
  readonly y: number;
  readonly r: number | null;
  readonly n: number;
  readonly omitted: number;
  readonly reason?: 'too-few-pairs' | 'constant' | 'numeric-range';
}
interface ChartReading extends ChartIdentity {
  readonly rows: number;
  /** For correlation, rows contributing to no distinct pair. Each cell reports its own omissions. */
  readonly omitted: number;
}
export type ChartData = ChartReading & (
  | (Comparison & { readonly bars: readonly ComparisonBar[]; readonly groups: readonly string[] })
  | (Distribution & { readonly buckets: readonly DistributionBin[]; readonly groups: readonly string[] })
  | (Correlation & { /** Row-major, including both triangles and the diagonal. */ readonly cells: readonly CorrelationCell[] })
);

type Row = Readonly<Record<string, unknown>>;
type Cell = ComparisonBar['cell'];

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

/** Don't evaluate application getters or find a missing column on Object.prototype. */
function read(object: object, key: string): unknown {
  const property = Object.getOwnPropertyDescriptor(object, key);
  if (property === undefined) return undefined;
  check('value' in property && property.enumerable, 'The chart needs plain data properties.');
  return property.value;
}

function record(value: unknown): asserts value is object {
  check(value !== null && typeof value === 'object' && !Array.isArray(value), 'Expected a chart data record.');
  const proto = Object.getPrototypeOf(value);
  check(proto === null || proto === Object.prototype, 'The chart needs plain records.');
}

function only(value: object, names: readonly string[]) {
  check(Reflect.ownKeys(value).every(key => typeof key === 'string' && names.includes(key)), 'Unrecognized chart option.');
}

// A label or column name is literal. Never parse it as a path, markup, formula or sorting rule.
function text(value: unknown): string {
  check(typeof value === 'string' && value.length <= 160 && value.trim() !== '' &&
    !/[\x00-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]/u.test(value),
  'Use a nonempty chart name or label of at most 160 characters without control characters.');
  return value;
}

function field(value: unknown): ChartField {
  record(value);
  only(value, ['field', 'label', 'unit']);
  const label = read(value, 'label');
  const unit = read(value, 'unit');
  return {
    field: text(read(value, 'field')),
    ...(label === undefined ? {} : { label: text(label) }),
    ...(unit === undefined ? {} : { unit: text(unit) }),
  };
}

// HTML collapses spaces in visible labels. Keep the original cell for data
// identity and compare labels as a reader sees them.
function shown(value: Cell): string {
  return String(value).trim().replace(/\s+/gu, ' ');
}

function distinct(fields: readonly ChartField[]) {
  check(new Set(fields.map(f => f.field)).size === fields.length &&
    new Set(fields.map(f => shown(f.label ?? f.field))).size === fields.length,
  'Use distinct fields with distinct labels.');
}

/** Validate an approved recipe at the boundary and return a detached copy in canonical key order. */
export function validateChartRecipe(value: unknown): ChartRecipe {
  record(value);
  const id = read(value, 'id');
  check(typeof id === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(id), 'Use a chart id of 1–64 letters, digits, underscores, dots or dashes.');
  const identity = { id, title: text(read(value, 'title')) };
  const goal = read(value, 'goal');
  const base = ['id', 'title', 'goal'];
  if (goal === 'correlation') {
    only(value, [...base, 'fields']);
    const list = read(value, 'fields');
    check(Array.isArray(list) && list.length >= 2 && list.length <= 8, 'Choose two to eight numeric fields.');
    const indices = Array.from({ length: list.length }, (_, i) => String(i));
    only(list, ['length', ...indices]);
    const fields = indices.map(index => field(read(list, index)));
    distinct(fields);
    return { ...identity, goal, fields };
  }
  check(goal === 'compare' || goal === 'distribution', 'Unknown chart goal.');
  const split = read(value, 'group');
  const group = split === undefined ? undefined : field(split);
  const measure = field(read(value, 'measure'));
  const bindings = { measure, ...(group === undefined ? {} : { group }) };
  const fields = group === undefined ? [measure] : [measure, group];
  const keys = [...base, 'measure', 'group'];
  if (goal === 'compare') {
    only(value, [...keys, 'category', 'aggregate']);
    const aggregate = read(value, 'aggregate');
    check(aggregate === 'observed' || aggregate === 'mean' || aggregate === 'sum', 'Choose observed, mean or sum explicitly.');
    const category = field(read(value, 'category'));
    distinct([category, ...fields]);
    return { ...identity, goal, category, ...bindings, aggregate };
  }
  only(value, [...keys, 'bins']);
  const bins = read(value, 'bins');
  check(typeof bins === 'number' && Number.isInteger(bins) && bins >= 1 && bins <= 32, 'Choose 1–32 whole bins.');
  distinct(fields);
  return { ...identity, goal, ...bindings, bins };
}

function category(value: unknown): Cell | undefined {
  if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return value;
  return typeof value === 'string' && value.trim() ? text(value) : undefined;
}

function remember(map: Map<string, Cell>, cell: Cell, cap: number) {
  const name = shown(cell);
  check(!map.has(name) || map.get(name) === cell, 'Distinct category or group values would have the same label.');
  map.set(name, cell);
  check(map.size <= cap, 'Choose at most 24 categories and eight groups.');
}

/** One bucket of observations. Host-specified arithmetic stays separate from a count of rows. */
function metric(values: readonly number[], aggregate: Comparison['aggregate']) {
  if (aggregate === 'observed') {
    check(values.length === 1, 'Multiple measurements share a bar. Choose a grouping, mean or sum.');
    return values[0]!;
  }
  // Scale a mean before summing when even a representable mean might
  // overflow its sum. Compensate rounding in long runs of small values.
  const peak = values.reduce((high, value) => Math.max(high, value), 0);
  const scale = aggregate === 'mean' && peak > Number.MAX_VALUE / values.length ? peak : 1;
  let sum = 0;
  let correction = 0;
  for (const value of values) {
    const next = value / scale - correction;
    const total = sum + next;
    correction = (total - sum) - next;
    sum = total;
  }
  const result = aggregate === 'mean' ? (sum / values.length) * scale : sum;
  check(Number.isFinite(result) && (sum === 0 || result !== 0), 'The aggregate is outside the supported numeric range.');
  if (aggregate === 'sum' && values.every(Number.isInteger)) {
    check(Number.isSafeInteger(result), 'The total exceeds the safe integer range.');
  }
  return result;
}

/** Numeric inputs only. Neither null nor a string such as "0" becomes a measurement. */
function numberOf(row: Row, column: ChartField): number | undefined {
  const value = read(row, column.field);
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/**
 * A complete, authorized slice supplied by the host. The limits bound the work,
 * never truncate the data. Missing rows are disclosed before any grouping.
 */
export function buildChart(recipe: ChartRecipe, rows: readonly Row[]): ChartData {
  const plan = validateChartRecipe(recipe);
  check(Array.isArray(rows) && rows.length > 0 && rows.length <= 100_000, 'Use a complete slice of 1–100,000 rows.');
  const input: Row[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = read(rows, String(i));
    record(row);
    input.push(row as Row);
  }
  if (plan.goal === 'correlation') {
    const data = input.map(row => plan.fields.map(f => numberOf(row, f)));
    return { ...plan, rows: rows.length, ...matrix(data, plan.fields.length) };
  }
  const categories = new Map<string, Cell>();
  const groups = new Map<string, Cell>();
  const series = new Map<string, number[]>();
  const bars = new Map<string, { cell: Cell; values: number[]; group?: string }>();
  let omitted = 0;
  for (const row of input) {
    const value = numberOf(row, plan.measure);
    const group = plan.group && category(read(row, plan.group.field));
    const cell = plan.goal === 'compare' ? category(read(row, plan.category.field)) : undefined;
    if (value === undefined || (plan.group && group === undefined) || (plan.goal === 'compare' && cell === undefined)) {
      omitted++;
      continue;
    }
    if (group !== undefined) remember(groups, group, GROUP_LIMIT);
    const label = group === undefined ? '' : shown(group);
    if (cell !== undefined) {
      if (value < 0) throw signedComparison;
      remember(categories, cell, 24);
      // NUL is forbidden in text labels.
      const key = shown(cell) + '\u0000' + label;
      if (!bars.has(key)) bars.set(key, { cell, values: [], ...(label ? { group: label } : {}) });
      bars.get(key)!.values.push(value);
    } else {
      if (!series.has(label)) series.set(label, []);
      series.get(label)!.push(value);
    }
  }
  check(omitted < rows.length, 'No complete observations are available for this chart.');
  const counts = { rows: rows.length, omitted, groups: [...groups.keys()] };
  if (plan.goal === 'compare') {
    const marks = Array.from(bars.values(), ({ cell, group, values }) => ({
      category: shown(cell), cell, count: metric(values, plan.aggregate), rowCount: values.length,
      ...(group === undefined ? {} : { group }),
    }));
    // A row stream may interleave categories. Keep all bars of a category
    // together in first-seen order with the same group order throughout.
    const order = [...categories.keys()];
    const groupOrder: readonly (string | undefined)[] = counts.groups;
    marks.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category)
      || groupOrder.indexOf(a.group) - groupOrder.indexOf(b.group));
    return { ...plan, ...counts, bars: marks };
  }
  const edges = equalWidthBins([...series.values()].flat(), { buckets: plan.bins });
  // The exact same edges apply to all groups. Missing observations never
  // become zero values. An observed group with no entries in a bin counts zero.
  const buckets = Array.from(series, ([group, values]) =>
    recountBins(edges, values).bins.map(bin => {
      const x0 = bin.x0 as number;
      const x1 = bin.x1 as number;
      check(x0 < x1 && Number.isFinite(x1 - x0), 'Histogram needs distinct, representable numeric edges.');
      return { x0, x1, count: bin.count, ...(group ? { group } : {}) };
    })).flat();
  return { ...plan, ...counts, buckets };
}
