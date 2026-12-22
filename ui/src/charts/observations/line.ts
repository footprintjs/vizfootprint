import { dateTextOf } from '../../contract/marks/walk.js';
import { useMemo } from 'react';
import { observationReader, cellLabels, cellReader, type ChartAggregate, type LeftOutRows, type ObservationFields } from 'vizfootprint/data';
import type { LinePoint, VizLineProps } from '../VizLine/types.js';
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
  /** Rows whose x is there but is not a date, on a date axis. */
  readonly undated: number;
  /** Rows that made no point at all. */
  readonly withoutPoint: number;
}

/** The points of a line of source rows, and why the other rows draw nothing. */
function linePoints(rows: readonly object[], fields: ObservationFields, color: string | undefined) {
  const { read, aggregate } = observationReader(fields);
  const seriesOf = color === undefined ? undefined : cellReader(color);
  const readings = rows.map(row => {
    const name = seriesOf?.(row as Record<string, unknown>);
    return { ...read(row), name, noSeries: !!seriesOf && missingPosition(name) };
  });
  // one number puts the whole axis on numbers (`xKindOf`), where a date or a text has no place
  const numeric = readings.some(({ cell, noSeries }) => !noSeries && Number.isFinite(cell));
  const placed = readings.map(({ cell, value, id, name, noSeries, leftOut }) => {
    const at = numeric ? (Number.isFinite(cell) ? cell as number : null) : dateTextOf(cell);
    const why = noSeries ? 'noSeries' as const
      : at === null && !missingPosition(cell) ? (numeric ? 'notANumber' as const : 'undated' as const) : leftOut;
    return { cell, value, id, name, at, why };
  });
  const labelsWhere = (kept: (row: typeof placed[number]) => boolean) => cellLabels(placed.filter(kept).map(row => row.name));
  const drawn = labelsWhere(row => !row.why);
  // a series none of whose rows draws is still named, unless another value has its label
  const every = labelsWhere(row => row.why !== 'noSeries');
  const counts = { noValue: 0, notANumber: 0, ambiguous: 0, overflow: 0, noSeries: 0, undated: 0 };
  const data: LinePoint[] = [];
  for (const { cell, value, id, name, at, why } of placed) {
    const series = seriesOf && (drawn(name) ?? (why && every(name)));
    // a row whose label is not its own must not join, or break, the run of the value that has it
    const nameless = seriesOf !== undefined && series === undefined;
    if (why) counts[why]++;
    else if (nameless) counts.ambiguous++;
    if (nameless) continue;
    data.push({
      ...(typeof at === 'number' ? { at } : { date: at ?? '', cell: typeof cell === 'number' ? null : cell }),
      ...(series !== undefined && { series, seriesValue: name }),
      // a missing y breaks the run of its own series
      value, rowIds: [id],
    });
  }
  const { undated, noSeries, ...leftOut } = counts;
  return { data, raw: { aggregate, leftOut, noSeries, undated, withoutPoint: rows.length - data.length } satisfies RawLine };
}

export function useLineRows(input: RawLineProps | VizLineProps): { props: VizLineProps; raw?: RawLine } {
  const given = 'x' in input && input.x !== undefined ? input : undefined;
  const x = given && (given.encoding?.x ?? given.x);
  const y = given && (given.encoding?.y ?? given.y);
  const color = input.encoding?.color ?? input.seriesField;
  const projection = useMemo(() => x === undefined ? undefined
    : linePoints(input.data, { x, y, idField: given?.idField, aggregate: given?.aggregate }, color),
    [input.data, x, y, color, given?.idField, given?.aggregate]);
  if (!projection) return { props: input as VizLineProps };
  const { data, raw } = projection;
  const encoding = color === undefined ? input.encoding : { ...input.encoding, color };
  const yLabel = measureWords(raw.aggregate, y, input.yLabel, input);
  return { props: { ...input, data, encoding, dateField: x, valueField: y, yLabel } as VizLineProps, raw };
}
