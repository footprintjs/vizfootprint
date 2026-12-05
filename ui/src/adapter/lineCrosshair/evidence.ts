import { silenceTestOf, type Row, type TableSilence } from 'vizfootprint/data';
import { seriesIdentities } from '../../charts/lineSelection/identity.js';
import { lineBuckets } from '../../primitives/lineBuckets.js';
import { lineNumberOf } from '../../primitives/lineCell.js';
import { silenceFor } from '../frame.js';
import type { LineScaleMember } from '../lineScaleGroup.js';

export type Reading =
  | { readonly series?: string; readonly status: 'observed'; readonly value: number; readonly count: number }
  | { readonly series?: string; readonly status: 'no-observation' | 'missing-value' | 'incomplete' };

export interface LineEvidence {
  readonly positions: ReadonlySet<number>;
  at(x: number): readonly Reading[];
}

const unavailable = Symbol('unavailable cell');

function fieldReader(field: string, silence: TableSilence, projection: readonly string[]) {
  const governing = silence.silenceFor(field);
  if (!projection.includes(field) || (governing && !projection.includes(governing.state))) return null;
  if (!governing) return (row: Row) => row[field];
  const silent = silenceTestOf(governing);
  return (row: Row) => (silent(row[governing.state]) ? unavailable : row[field]);
}

/** Build once from the same authorized, complete window the scale group admitted. */
export function readEvidence(member: LineScaleMember): LineEvidence | null {
  const { table, columns, absence, encodings, window } = member;
  if (!window.ok) return null;
  if (!window.rows.length) return { positions: new Set(), at: () => [{ status: 'no-observation' }] };
  const silence = silenceFor(
    { columns: { [table]: columns }, ...(absence === undefined ? {} : { absence: { [table]: absence } }) },
    table,
  );
  const xCell = fieldReader(encodings.x!, silence, window.columns);
  const yCell = fieldReader(encodings.y ?? 'value', silence, window.columns);
  const seriesCell = encodings.color && fieldReader(encodings.color, silence, window.columns);
  if (!xCell || !yCell || seriesCell === null) return null;

  const positions = new Set<number>();
  const keys = new Set<string | undefined>();
  const points = [];
  const missing = new Map<string | undefined, Set<number>>();
  const uncertain = new Map<string | undefined, Set<number>>();
  const identities = [];
  for (const row of window.rows) {
    const position = xCell(row);
    if (position === unavailable) return null;
    const x = lineNumberOf(position);
    if (!Number.isFinite(x)) continue;
    const cell = seriesCell ? seriesCell(row) : undefined;
    if (cell === unavailable) return null;
    const series = seriesCell ? String(cell) : undefined;
    if (seriesCell) identities.push({ series, seriesValue: cell });
    keys.add(series);
    positions.add(x);
    const value = yCell(row);
    if (typeof value === 'number' && Number.isFinite(value)) {
      points.push({ series, x, value });
    } else {
      const gaps = value === null ? missing : uncertain;
      if (!gaps.has(series)) gaps.set(series, new Set());
      gaps.get(series)!.add(x);
    }
  }
  if ([...seriesIdentities(identities).values()].includes(null)) return null;
  const buckets = lineBuckets(points, (p) => p.x);
  return {
    positions,
    at(x) {
      if (!keys.size) return [{ status: 'no-observation' }];
      return [...keys].map((series) => {
        const bucket = buckets.get(series)?.get(x);
        const gap = missing.get(series)?.has(x);
        if (uncertain.get(series)?.has(x)) return { series, status: 'incomplete' };
        if (!bucket) return { series, status: gap ? 'missing-value' : 'no-observation' };
        if (gap || !Number.isFinite(bucket.sum)) return { series, status: 'incomplete' };
        return { series, status: 'observed', value: bucket.sum / bucket.n, count: bucket.n };
      });
    },
  };
}
