import { RunningSum } from '../compensatedSum.js';
import { cellString } from '../cellText.js';
import { holdsValue } from '../describeTable.js';
import { cellReader } from '../rowRecord.js';
import { rowIdText } from '../rowId.js';
import { cellKey } from '../tableNotes/column.js';

/** A blank cell or an invalid date has no position. Zero, false and the literal category "null" are values. */
export function missingPosition(value: unknown): boolean {
  return !holdsValue(value) || (typeof value === 'string' && value.trim() === '');
}

export type ChartAggregate = 'sum' | 'mean' | 'count';

export interface ObservationFields {
  /** Column holding the category, number or ISO date. */
  readonly x: string;
  /** Numeric column. Omit it to count rows. */
  readonly y?: string;
  /** Count rows without y. With y, default to the arithmetic mean of finite readings. */
  readonly aggregate?: ChartAggregate;
  /** Stable source key for hover and evidence lookup. Defaults to id. */
  readonly idField?: string;
}

/** Read a row without coercing missing measurements into zero. */
export function observationReader({ x, y, idField = 'id', aggregate = y === undefined ? 'count' : 'mean' }: ObservationFields) {
  if (!x || (aggregate !== 'count' && (!y || (aggregate !== 'sum' && aggregate !== 'mean')))) {
    throw new TypeError('Expected x and numeric y for sum or mean.');
  }
  const position = cellReader(x);
  const measure = y === undefined ? undefined : cellReader(y);
  const id = cellReader(idField);
  function read(record: object) {
    const row = record as Readonly<Record<string, unknown>>;
    const value = measure ? measure(row) : 1;
    return { cell: position(row), id: rowIdText(id(row)), value: typeof value === 'number' ? value : NaN };
  }
  return { read, aggregate };
}

/** Each category's label. String(date) stops at the second, so dates that would share it are written in full. */
function categoryLabels(cells: readonly unknown[]): string[] {
  const labels = cells.map(String);
  if (new Set(labels).size === cells.length) return labels;
  const full = cells.map((cell, i) => cell instanceof Date ? cellString(cell) : labels[i]!);
  if (new Set(full).size !== cells.length) throw new TypeError('Ambiguous category');
  return full;
}

/**
 * Bars group by category in input order. A display label must identify one typed value.
 * Dates are one category when they name one moment, whichever objects hold them.
 */
export function aggregateChartRows(rows: readonly object[], fields: ObservationFields) {
  const { read, aggregate } = observationReader(fields);
  const groups = new Map<string, { cell: unknown; ids: (string | undefined)[]; sum: RunningSum }>();
  let omitted = 0;
  for (const row of rows) {
    const { cell, value, id } = read(row);
    if (missingPosition(cell) || !Number.isFinite(value)) {
      omitted++;
      continue;
    }
    const isDate = cell instanceof Date;
    const key = isDate ? cellKey(cell) : ':' + String(cell);
    let group = groups.get(key);
    if (!group) {
      group = { cell, ids: [], sum: new RunningSum() };
      groups.set(key, group);
    } else if (!isDate && group.cell !== cell) {
      throw new TypeError('Ambiguous category');
    }
    group.ids.push(id);
    group.sum.add(value);
  }
  const labels = categoryLabels(Array.from(groups.values(), group => group.cell));
  const data = Array.from(groups.values(), ({ cell, ids, sum }, i) => {
    const count = aggregate === 'count' ? ids.length : aggregate === 'sum' ? sum.total() : sum.mean(ids.length);
    if (!Number.isFinite(count)) throw new RangeError('Chart aggregate overflow');
    return { category: labels[i]!, cell, rowIds: ids, rowCount: ids.length, count };
  });
  return { data, aggregate, omitted };
}
