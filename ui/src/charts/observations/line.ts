import { dateTextOf } from '../../contract/marks/walk.js';
import { useMemo } from 'react';
import { observationReader, cellLabels, cellReader, type ChartAggregate, type LeftOutRows, type ObservationFields } from 'vizfootprint/data';
import type { LinePoint, VizLineProps } from '../VizLine/types.js';
import { bandOf } from '../line/geometry.js';
import { missingPosition } from '../positions/missing.js';
import { measureWords } from './measureWords.js';

export type RawLineProps = Omit<VizLineProps, 'data' | 'dateField' | 'valueField' | 'undrawn' | 'measurement'>
  & ObservationFields & { readonly data: readonly object[] };

/** What only a line of source rows has. */
export interface RawLine {
  readonly aggregate: ChartAggregate;
  /** Why rows draw nothing. The chart adds the sums too large to draw, which it takes itself. */
  readonly leftOut: LeftOutRows;
  /** Rows that name no series. */
  readonly noSeries: number;
  /** Rows whose x is there but is not a date, on an axis of dates. */
  readonly undated: number;
  /** Rows that made no point at all. */
  readonly withoutPoint: number;
}

type Why = Exclude<keyof LeftOutRows, 'overflow'> | 'noSeries' | 'undated';

/** One row as the line reads it. */
interface Reading {
  readonly cell: unknown;
  readonly name: unknown;
  readonly value: number;
  readonly id: string | undefined;
  /** The one reason the row draws nothing. */
  why?: Why;
  series?: string;
  /** The row's own place on a band of categories. */
  slot?: string;
}

/** The distinct values some of the rows hold. */
function valuesOf(rows: readonly Reading[], valueOf: (row: Reading) => unknown, kept: (row: Reading) => boolean): readonly unknown[] {
  const values = new Set<unknown>();
  for (const row of rows) if (kept(row)) values.add(valueOf(row));
  return [...values];
}

const isDrawn = (row: Reading): boolean => !row.why;
const isNumber = ({ cell }: Reading): boolean => Number.isFinite(cell);

/**
 * Name every value the rows hold, and mark a row to draw whose label stands for another value too.
 * A value no drawn row holds is named unless a drawn one has its label: its row must not join, or break, that run.
 */
function nameValues(rows: readonly Reading[], as: 'series' | 'slot', valueOf: (row: Reading) => unknown): void {
  const drawn = valuesOf(rows, valueOf, isDrawn);
  const labelOf = cellLabels(drawn);
  const taken = new Set(drawn.map(labelOf));
  const restLabelOf = cellLabels(valuesOf(rows, valueOf, () => true));
  for (const row of rows) {
    const value = valueOf(row);
    let label = labelOf(value);
    if (label === undefined) {
      const rest = restLabelOf(value);
      if (!taken.has(rest)) label = rest;
    }
    if (label === undefined) row.why ??= 'ambiguous';
    else row[as] = label;
  }
}

/**
 * One number puts the whole axis on numbers (`xKindOf`), where a date or a text has no place. So the rows that would
 * be drawn choose it, and the others only where none would be.
 */
function onNumbers(named: readonly Reading[]): boolean {
  const labelOf = cellLabels(valuesOf(named, row => row.name, isDrawn));
  for (const chooses of [(row: Reading) => isDrawn(row) && labelOf(row.name) !== undefined, isDrawn, () => true]) {
    if (named.some(row => chooses(row) && isNumber(row))) return true;
    if (named.some(row => chooses(row) && dateTextOf(row.cell) !== null)) return false;
  }
  return false;
}

/** The points of a line of source rows, and why the other rows draw nothing. On a band (`banded`) every x is a category, so nothing there is a number or a date. */
function linePoints(rows: readonly object[], fields: ObservationFields, color: string | undefined, banded: boolean) {
  const { read, aggregate } = observationReader(fields);
  const seriesOf = color === undefined ? undefined : cellReader(color);
  const readings = rows.map((row): Reading => {
    const { cell, value, id, leftOut } = read(row);
    const name = seriesOf?.(row as Record<string, unknown>);
    return { cell, value, id, name, why: seriesOf && missingPosition(name) ? 'noSeries' : leftOut };
  });
  const named = readings.filter(row => row.why !== 'noSeries');
  const places: (string | number | null)[] = [];
  if (!banded) {
    const numeric = onNumbers(named);
    for (const row of readings) {
      const at = numeric ? (isNumber(row) ? row.cell as number : null) : dateTextOf(row.cell);
      places.push(at);
      if (at === null && row.why !== 'noSeries' && !missingPosition(row.cell)) row.why = numeric ? 'notANumber' : 'undated';
    }
  }
  if (seriesOf) nameValues(named, 'series', row => row.name);
  // (a date is the text of its moment there, as it is on an axis of dates)
  if (banded) nameValues(named.filter(row => !missingPosition(row.cell)), 'slot', ({ cell }) => cell instanceof Date ? new Date(cell.getTime()).toISOString() : cell);
  const counts = { noValue: 0, notANumber: 0, ambiguous: 0, overflow: 0, noSeries: 0, undated: 0 };
  const data: LinePoint[] = [];
  readings.forEach(({ cell, value, id, name, why, series, slot }, i) => {
    if (why) counts[why]++;
    const missing = missingPosition(cell);
    if ((seriesOf && series === undefined) || (banded && !missing && slot === undefined)) return;
    const at = places[i];
    data.push({
      ...(banded ? { category: slot ?? '', cell }
        : typeof at === 'number' ? { at }
        // a number that is not finite is a gap, as a missing position is
        : { date: at ?? '', cell: typeof cell === 'number' && !Number.isFinite(cell) ? null : cell }),
      ...(series !== undefined && { series, seriesValue: name }),
      // a missing y breaks the run of its own series
      value, rowIds: [id],
    });
  });
  const { undated, noSeries, ...leftOut } = counts;
  return { data, raw: { aggregate, leftOut, noSeries, undated, withoutPoint: rows.length - data.length } satisfies RawLine };
}

export function useLineRows(input: RawLineProps | VizLineProps): { props: VizLineProps; raw?: RawLine } {
  const given = 'x' in input && input.x !== undefined ? input : undefined;
  const x = given && (given.encoding?.x ?? given.x);
  const y = given && (given.encoding?.y ?? given.y);
  const color = input.encoding?.color ?? input.seriesField;
  const banded = bandOf(input.domain?.categories, []) !== undefined;
  const projection = useMemo(() => x === undefined ? undefined
    : linePoints(input.data, { x, y, idField: given?.idField, aggregate: given?.aggregate }, color, banded),
    [input.data, x, y, color, banded, given?.idField, given?.aggregate]);
  if (!projection) return { props: input as VizLineProps };
  const { data, raw } = projection;
  const encoding = color === undefined ? input.encoding : { ...input.encoding, color };
  const yLabel = measureWords(raw.aggregate, y, { label: input.yLabel }, input);
  return { props: { ...input, data, encoding, dateField: x, valueField: y, yLabel } as VizLineProps, raw };
}
