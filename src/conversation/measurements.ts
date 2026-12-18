import { equalWidthBins } from '../data/bins.js';
import { momentOf } from '../data/rangeEnd/comparison.js';
import type { FitColumn } from '../encoding/whatFits.js';
import { check, fieldName, read, record, text } from './input.js';
import type { ConversationIntent } from './types.js';

const axes = {
  compare: ['category', 'measure'],
  matrix: ['category', 'category', 'measure'],
  trend: ['time', 'measure'],
  relationship: ['measure', 'measure'],
  distribution: ['measure'],
} as const;

export function goal(value: unknown): ConversationIntent {
  check(typeof value === 'string' && Object.hasOwn(axes, value), 'Choose a supported conversation chart goal.');
  return value as ConversationIntent;
}

function shown(value: unknown) {
  return String(value).replace(/[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu, '')
    .normalize('NFC').trim().replace(/\s+/gu, ' ');
}

function category(value: unknown, labels: Map<string, unknown>) {
  check(typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value),
    'Each category needs a label, a finite number or a boolean.');
  if (typeof value === 'string') text(value);
  const key = shown(value);
  check(!labels.has(key) || labels.get(key) === value, 'Different category values would display the same label.');
  labels.set(key, value);
  check(labels.size <= 24, 'Choose at most 24 categories on each axis.');
}

/** Typed selections must survive refresh. For a mixed axis the same set of
 * types can swap labels, so bind the type of each displayed label too. */
function categoryShape(axis: Map<string, unknown>) {
  const types = new Set(Array.from(axis.values(), value => typeof value));
  if (types.size === 1) return [...types][0]!;
  return [...axis.keys()].sort().map(label => [label, typeof axis.get(label)]);
}

function timeKey(value: unknown): number {
  if (typeof value === 'number') {
    check(Number.isSafeInteger(value) && momentOf(new Date(value)) !== null,
      'Epoch times must be whole milliseconds in years 0001 through 9999.');
    return value;
  }
  const ms = typeof value === 'string' ? momentOf(value) : null;
  check(ms !== null, 'Use an ISO date or an epoch time in milliseconds.');
  return ms;
}

function checkBins(data: readonly number[]) {
  const { bins } = equalWidthBins(data);
  check(bins.every(bin => bin.x0 < bin.x1 && Number.isFinite(Number(bin.x1) - Number(bin.x0))),
    'The histogram needs distinct, representable bin edges.');
  return bins;
}

/**
 * Project just the requested columns. An incomplete record cannot be made
 * whole with a value from another row. All grouping and alignment is upstream.
 */
export function measurements(intent: ConversationIntent, names: unknown, input: unknown) {
  const roles = axes[intent];
  check(Array.isArray(names) && names.length === roles.length, 'Supply the exact fields for this chart in axis order.');
  const fields = roles.map((_, i) => fieldName(read(names, i)));
  check(new Set(fields.map(shown)).size === fields.length, 'Choose fields with distinct names.');
  check(Array.isArray(input) && input.length > 0 && input.length <= 100_000,
    'Supply a complete slice of 1 to 100,000 rows.');
  const labels = fields.map(() => new Map<string, unknown>());
  const instants = new Set<number>();
  const categories = new Set<string>();
  const rows: Record<string, unknown>[] = [];
  let timeType: string | undefined;
  for (let i = 0; i < input.length; i++) {
    const source = read(input, i);
    record(source);
    const cells = fields.map((name, index) => {
      const value = read(source, name);
      const role = roles[index];
      if (role === 'category') category(value, labels[index]!);
      if (role === 'time') {
        const at = timeKey(value);
        timeType ??= typeof value;
        check(timeType === typeof value, 'Use one time representation throughout a trend.');
        check(!instants.has(at), 'Supply one observation per distinct millisecond.');
        instants.add(at);
      }
      if (role === 'measure') check(Number.isFinite(value), 'Each row must contain all requested finite measurements.');
      return value === 0 ? 0 : value;
    });
    if (intent === 'compare' || intent === 'matrix') {
      const key = JSON.stringify(cells.slice(0, -1));
      check(!categories.has(key), 'Supply one measured value per category or category pair.');
      categories.add(key);
    }
    rows.push(Object.fromEntries(fields.map((name, index) => [name, cells[index]])));
  }
  const bins = intent === 'distribution' ? checkBins(rows.map(row => row[fields[0]!] as number)) : undefined;
  const columns: FitColumn[] = fields.map((name, index) => {
    const meta = { name, rows: rows.length, nonMissing: rows.length };
    const role = roles[index];
    if (role === 'category') {
      // The encoding uses display labels. Each mark keeps its original typed cell.
      return { ...meta, type: 'string', role: 'dimension', cardinality: labels[index]!.size };
    }
    if (role === 'time') return { ...meta, type: 'date', cardinality: instants.size };
    return { ...meta, type: 'number', role: 'measure' };
  });
  const categoryTypes = labels.filter(axis => axis.size > 0).map(categoryShape);
  return { fields, rows, columns, timeType, categoryTypes, bins };
}
