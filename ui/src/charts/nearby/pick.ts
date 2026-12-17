import type { Point, SearchBox } from 'vizfootprint/interaction';
import { distinctIds } from '../hover/index.js';
import { rectHolds } from '../locate/index.js';
import type { NearbyMark, NearbyOptions, PickRegion } from './types.js';

function inside(point: Point, box?: SearchBox): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y) && (!box || rectHolds(box, point));
}

function verified(mark: NearbyMark): boolean {
  if (!mark.rowIds?.length) return false;
  for (const id of mark.rowIds) if (typeof id !== 'string') return false;
  return true;
}

/** Build only on the first request for this picture. Give the spatial index coordinates alone. */
function snapshot(
  read: () => readonly NearbyMark[],
  box: SearchBox | undefined,
  { createIndex, strategy }: Pick<NearbyOptions, 'createIndex' | 'strategy'>,
) {
  const marks = read().filter((point) => inside(point, box));
  const ids = new Map<string, NearbyMark | undefined>();
  for (const mark of marks) ids.set(mark.id, ids.has(mark.id) ? undefined : mark);
  const index = createIndex(
    marks.map(({ x, y }) => ({ x, y })),
    { strategy },
  );
  return { marks, ids, index };
}

/** An exact ID always anchors on that dot. A stale, ambiguous or invisible ID can never snap to a neighbor. */
export function picker(
  read: () => readonly NearbyMark[],
  box: SearchBox | undefined,
  { createIndex, strategy }: NearbyOptions,
) {
  let picture: ReturnType<typeof snapshot> | undefined;
  const current = () => (picture ??= snapshot(read, box, { createIndex, strategy }));
  function pick(target: Point | string | PickRegion, { k = 1, maxDistance = 12, onPick }: NearbyOptions): boolean {
    const { marks, ids, index } = current();
    let hits: readonly number[];
    if (typeof target !== 'string' && 'mode' in target) {
      if (target.mode === 'radius') hits = index.radius(target.center, target.radius);
      else if (target.mode === 'box') hits = index.box(target.box);
      else hits = index.lasso(target.vertices);
    } else {
      const center = typeof target === 'string' ? ids.get(target) : target;
      if (!center || !inside(center, box)) return false;
      hits = index.nearest({ x: center.x, y: center.y }, { k, maxDistance });
    }
    // A stale or malformed adapter result must never turn into a partial selection.
    if (!hits.length || hits.length > marks.length) return false;
    const seen = new Set<number>();
    const picked: NearbyMark[] = [];
    for (const i of hits) {
      if (!Number.isInteger(i) || i < 0 || i >= marks.length || seen.has(i)) return false;
      seen.add(i);
      picked.push(marks[i]!);
    }
    const complete = picked.every(verified);
    onPick?.({
      markIds: picked.map((p) => p.id),
      rowIds: complete ? distinctIds(picked.flatMap((p) => p.rowIds!)) : undefined,
    });
    return true;
  }
  return Object.assign(pick, { marks: () => current().marks });
}
