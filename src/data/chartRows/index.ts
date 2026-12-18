import { RunningSum } from '../compensatedSum.js';
import { cellReader } from '../rowRecord.js';
import { rowIdText } from '../rowId.js';

/** A blank cell has no position. Zero, false and the literal category "null" are values. */
export function missingPosition(value: unknown): boolean {
  return value == null || Number.isNaN(value) || (typeof value === 'string' && value.trim() === '');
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

/** Bars group by category in input order. A display label must identify one typed value. */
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
    const label = String(cell);
    let group = groups.get(label);
    if (!group) {
      group = { cell, ids: [], sum: new RunningSum() };
      groups.set(label, group);
    } else if (group.cell !== cell) {
      throw new TypeError('Ambiguous category');
    }
    group.ids.push(id);
    group.sum.add(value);
  }
  const data = Array.from(groups, ([category, { cell, ids, sum }]) => {
    const count = aggregate === 'count' ? ids.length : aggregate === 'sum' ? sum.total() : sum.mean(ids.length);
    if (!Number.isFinite(count)) throw new RangeError('Chart aggregate overflow');
    return { category, cell, rowIds: ids, rowCount: ids.length, count };
  });
  return { data, aggregate, omitted };
}
