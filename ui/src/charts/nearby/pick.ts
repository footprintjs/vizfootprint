import type { Point, SearchBox } from 'vizfootprint/interaction';
import { distinctIds } from '../hover/index.js';
import { rectHolds } from '../locate/index.js';
import type { NearbyMark, NearbyOptions } from './types.js';

function inside(point: Point, box?: SearchBox): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y) && (!box || rectHolds(box, point));
}

function verified(mark: NearbyMark): boolean {
  if (!mark.rowIds?.length) return false;
  for (const id of mark.rowIds) if (typeof id !== 'string') return false;
  return true;
}

/** Build only on the first request for this picture. Give the spatial index coordinates alone. */
function snapshot(read: () => readonly NearbyMark[], box: SearchBox | undefined, { createIndex, strategy }: Pick<NearbyOptions, 'createIndex' | 'strategy'>) {
  const marks = read().filter(point => inside(point, box));
  const ids = new Map<string, NearbyMark | undefined>();
  for (const mark of marks) ids.set(mark.id, ids.has(mark.id) ? undefined : mark);
  const index = createIndex(marks.map(({ x, y }) => ({ x, y })), { strategy });
  return { marks, ids, index };
}

/** An exact ID always anchors on that dot. A stale, ambiguous or invisible ID can never snap to a neighbor. */
export function picker(read: () => readonly NearbyMark[], box: SearchBox | undefined, { createIndex, strategy }: NearbyOptions) {
  let picture: ReturnType<typeof snapshot> | undefined;
  return (target: Point | string, { k = 1, maxDistance = 12, onPick }: NearbyOptions): boolean => {
    const { marks, ids, index } = picture ??= snapshot(read, box, { createIndex, strategy });
    const center = typeof target === 'string' ? ids.get(target) : target;
    if (!center || !inside(center, box)) return false;
    const hits = index.nearest({ x: center.x, y: center.y }, { k, maxDistance });
    if (!hits.length) return false;
    const picked = hits.map(i => marks[i]!);
    const complete = picked.every(verified);
    onPick({
      markIds: picked.map(p => p.id),
      rowIds: complete ? distinctIds(picked.flatMap(p => p.rowIds!)) : undefined,
    });
    return true;
  };
}
