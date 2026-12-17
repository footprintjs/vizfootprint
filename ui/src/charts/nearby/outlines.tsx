import type { SearchBox } from 'vizfootprint/interaction';
import { pickInside } from './selection.js';
import type { NearbyMark } from './types.js';

/** Use only verified row IDs. Read-only views have no picker or keyboard controls. */
export function RowOutlines({ ids, read, plot }: {
  ids: readonly string[];
  read: () => readonly NearbyMark[];
  plot?: SearchBox;
}) {
  const keys = new Set(ids);
  const rings = [];
  for (const mark of read()) {
    if (!pickInside(mark, plot) || !mark.rowIds?.some(id => id !== undefined && keys.has(id))) continue;
    rings.push(<circle key={rings.length} cx={mark.x} cy={mark.y} r={6} />);
    if (rings.length === 256) break;
  }
  return (
    <g aria-hidden="true" pointerEvents="none" stroke="var(--vzf-brand, currentColor)" fill="none" strokeWidth={2}>
      {rings}
    </g>
  );
}
