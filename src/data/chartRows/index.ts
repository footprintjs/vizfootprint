import { RunningSum } from '../compensatedSum.js';
import { holdsValue } from '../describeTable.js';
import { cellReader } from '../rowRecord.js';
import { rowIdText } from '../rowId.js';
import { cellLabels, oneObjectPerDate } from './labels.js';

export { cellLabels } from './labels.js';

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

/** What a chart of source rows leaves out, by reason. Each row is counted under one reason. */
export interface LeftOutRows {
  /** Rows whose position or measurement is missing. */
  readonly noValue: number;
  /** Rows whose measurement is there but is not a finite number, such as text. */
  readonly notANumber: number;
  /** Rows under a label that stands for more than one value, such as 1 beside "1", or two lists that print alike. */
  readonly ambiguous: number;
  /** SUMS, not rows: how many are too large for a number. */
  readonly overflow: number;
}

/** Read a row without coercing missing measurements into zero. `leftOut` says why a row draws nothing. */
export function observationReader({ x, y, idField = 'id', aggregate = y === undefined ? 'count' : 'mean' }: ObservationFields) {
  if (!x || (aggregate !== 'count' && (!y || (aggregate !== 'sum' && aggregate !== 'mean')))) {
    throw new TypeError('Expected x and numeric y for sum or mean.');
  }
  const position = cellReader(x);
  const measure = y === undefined ? undefined : cellReader(y);
  const id = cellReader(idField);
  function read(record: object) {
    const row = record as Readonly<Record<string, unknown>>;
    const cell = position(row);
    const reading = measure ? measure(row) : 1;
    const value = typeof reading === 'number' ? reading : NaN;
    const leftOut = missingPosition(cell) || missingPosition(reading) ? 'noValue' as const
      : Number.isFinite(value) ? undefined : 'notANumber' as const;
    return { cell, id: rowIdText(id(row)), value, leftOut };
  }
  return { read, aggregate };
}

/**
 * Bars group by category in input order. A display label must identify one typed value.
 * Dates are one category when they name one moment, whichever objects hold them. Any other object is its own.
 * `omitted` counts every row behind no bar. `leftOut` says why.
 */
export function aggregateChartRows(rows: readonly object[], fields: ObservationFields) {
  const { read, aggregate } = observationReader(fields);
  const valueOf = oneObjectPerDate();
  const groups = new Map<unknown, { cell: unknown; ids: (string | undefined)[]; sum: RunningSum }>();
  const counts = { noValue: 0, notANumber: 0, ambiguous: 0, overflow: 0 };
  for (const row of rows) {
    const { cell, value, id, leftOut } = read(row);
    if (leftOut) {
      counts[leftOut]++;
      continue;
    }
    const key = valueOf(cell);
    let group = groups.get(key);
    if (!group) groups.set(key, group = { cell, ids: [], sum: new RunningSum() });
    group.ids.push(id);
    group.sum.add(value);
  }
  const labelOf = cellLabels(Array.from(groups.values(), group => group.cell));
  const data = [];
  let omitted = rows.length;
  for (const { cell, ids, sum } of groups.values()) {
    const category = labelOf(cell);
    const count = aggregate === 'count' ? ids.length : aggregate === 'sum' ? sum.total() : sum.mean(ids.length);
    if (category === undefined) counts.ambiguous += ids.length;
    else if (!Number.isFinite(count)) counts.overflow++;
    else {
      omitted -= ids.length;
      data.push({ category, cell, rowIds: ids, rowCount: ids.length, count });
    }
  }
  return { data, aggregate, omitted, leftOut: counts as LeftOutRows };
}
