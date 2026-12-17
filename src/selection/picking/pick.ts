import type { Point } from '../../interaction/search/bounds.js';
import type { SearchBox } from '../../interaction/pointIndex.js';
import { isCoordinate } from '../../interaction/coordinates.js';
import { rectHolds } from '../../interaction/contains.js';
import { distinctIds } from '../../data/rowId.js';
import { validateNearby } from './options.js';
import type { NearbyMark, MarkPickerOptions, PickRegion } from './types.js';

export function pickInside(point: Point, box?: SearchBox): boolean {
  return isCoordinate(point.x) && isCoordinate(point.y) && (!box || rectHolds(box, point));
}

function verified(mark: NearbyMark): boolean {
  if (!mark.rowIds?.length) return false;
  for (const id of mark.rowIds) if (typeof id !== 'string') return false;
  return true;
}

// Keyboard vertices may be complete marks. Keep identity local on every query.
const coordinates = ({ x, y }: Point): Point => ({ x, y });

/** Build only on the first request for this picture. Give the spatial index coordinates alone. */
function snapshot(
  read: () => readonly NearbyMark[],
  box: SearchBox | undefined,
  { createIndex, strategy }: Pick<MarkPickerOptions, 'createIndex' | 'strategy'>,
) {
  const marks = read().filter((point) => pickInside(point, box));
  const ids = new Map<string, NearbyMark | undefined>();
  for (const mark of marks) ids.set(mark.id, ids.has(mark.id) ? undefined : mark);
  const index = createIndex(marks.map(coordinates), { strategy });
  return { marks, ids, index };
}

export function pickMethod(target: Point | string | PickRegion) {
  return typeof target === 'string' || !('mode' in target) ? 'nearest' : target.mode;
}

/** An exact ID always anchors on that dot. A stale, ambiguous or invisible ID can never snap to a neighbor. */
export function picker(
  read: () => readonly NearbyMark[],
  box: SearchBox | undefined,
  options: MarkPickerOptions,
) {
  validateNearby(options);
  const { createIndex, strategy } = options;
  let picture: ReturnType<typeof snapshot> | undefined;
  const current = () => (picture ??= snapshot(read, box, { createIndex, strategy }));
  function pick(target: Point | string | PickRegion, { k = 1, maxDistance = 12, onPick }: MarkPickerOptions = options) {
    const { marks, ids, index } = current();
    let hits: readonly number[];
    if (typeof target !== 'string' && 'mode' in target) {
      // A region can extend beyond the plot. Reject bad coordinates without
      // clipping a shape or asking the index to select a different region.
      if (target.mode === 'radius') {
        if (!pickInside(target.center)) return 'invalid';
        hits = index.radius(coordinates(target.center), target.radius);
      } else if (target.mode === 'box') {
        const { left, top, right, bottom } = target.box;
        if (![left, top, right, bottom].every(isCoordinate)) return 'invalid';
        hits = index.box({ left, top, right, bottom });
      } else {
        if (!target.vertices.every(point => pickInside(point))) return 'invalid';
        hits = index.lasso(target.vertices.map(coordinates));
      }
    } else {
      const center = typeof target === 'string' ? ids.get(target) : target;
      if (!center || !pickInside(center, box)) return 'miss';
      hits = index.nearest(coordinates(center), { k, maxDistance });
    }
    // A stale or malformed adapter result must never turn into a partial selection.
    if (!hits.length) return 'miss';
    if (hits.length > marks.length) return 'invalid';
    const seen = new Set<number>();
    const picked: NearbyMark[] = [];
    for (const i of hits) {
      if (!Number.isInteger(i) || i < 0 || i >= marks.length || seen.has(i)) return 'invalid';
      seen.add(i);
      picked.push(marks[i]!);
    }
    const complete = picked.every(verified);
    onPick?.({
      markIds: picked.map((p) => p.id),
      rowIds: complete ? distinctIds(picked.flatMap((p) => p.rowIds!)) : undefined,
    });
    return 'hit';
  }
  return Object.assign(pick, { marks: () => current().marks });
}
