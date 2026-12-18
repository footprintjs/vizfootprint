import { dateTextOf } from '../../contract/marks/walk.js';
import { useMemo } from 'react';
import { observationReader, cellReader, type ObservationFields } from 'vizfootprint/data';
import type { LinePoint, VizLineProps } from '../VizLine/types.js';
import { axisTitleOf } from '../axisTitle.js';
import { missingPosition } from '../positions/missing.js';

export type RawLineProps = Omit<VizLineProps, 'data' | 'dateField' | 'valueField' | 'undrawn' | 'measurement'>
  & ObservationFields & { readonly data: readonly object[] };

export function useLineRows(input: RawLineProps | VizLineProps) {
  const raw = 'x' in input && input.x !== undefined ? input : undefined;
  const x = raw && (raw.encoding?.x ?? raw.x);
  const y = raw && (raw.encoding?.y ?? raw.y);
  const color = input.encoding?.color ?? input.seriesField;
  const projection = useMemo(() => {
    if (x === undefined) return;
    const { read, aggregate } = observationReader({ x, y, idField: raw?.idField, aggregate: raw?.aggregate });
    const series = color === undefined ? undefined : cellReader(color);
    const data: LinePoint[] = [];
    for (const record of input.data) {
      const name = series?.(record as Record<string, unknown>);
      // Missing y breaks the run of its own series. A missing series has
      // no run and must not introduce a position or a legend entry.
      if (series && missingPosition(name)) continue;
      const { cell, value, id } = read(record);
      data.push({
        ...(typeof cell !== 'number' ? { date: dateTextOf(cell) ?? '', cell }
          : Number.isFinite(cell) ? { at: cell } : { date: '', cell: null }),
        ...(series && { series: String(name), seriesValue: name }),
        value, rowIds: [id],
      });
    }
    return { data, aggregate };
  }, [input.data, x, y, color, raw?.idField, raw?.aggregate]);
  if (!projection) return { props: input as VizLineProps, missingSeries: 0 };
  const { data, aggregate } = projection;
  const encoding = color === undefined ? input.encoding : { ...input.encoding, color };
  const yLabel = input.yLabel ?? (y === undefined ? 'Count' : aggregate + ' ' +
    (aggregate === 'count' ? y : axisTitleOf(y, input.columns, undefined, input.fieldLabels).text));
  const readingLabel = input.yLabel === undefined ? yLabel : aggregate + ' ' + input.yLabel;
  return { props: { ...input, data, encoding, dateField: x, valueField: y ?? 'count', yLabel } as VizLineProps,
    aggregate, readingLabel, missingSeries: input.data.length - data.length };
}
