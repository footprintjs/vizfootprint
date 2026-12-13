/**
 * THE TIMELINE RAIL — where each step sits on the rail, and which step a point
 * on the rail names.
 *
 * The rail takes the width the bar gives it, and the steps share it evenly: the
 * first step at the left end, the last at the right end. A step is a thin tick,
 * never dropped however many there are, so every step stays reachable by
 * pointer and by key. Pure: numbers in, numbers out; the component measures.
 */

/**
 * Where step `index` of `count` sits along the rail, from 0 (the left end) to
 * 1 (the right end). A lone step sits at the right end: it is now.
 */
export function railPlace(index: number, count: number): number {
  return count <= 1 ? 1 : Math.min(1, Math.max(0, index / (count - 1)));
}

/**
 * The step a point on the rail names: `fraction` is how far along the rail it
 * is (0 the left end, 1 the right end); the answer is the nearest step's
 * index, or null for an empty rail. A point past either end names that end.
 */
export function railIndexAt(fraction: number, count: number): number | null {
  if (!Number.isInteger(count) || count <= 0) return null;
  if (count === 1 || !Number.isFinite(fraction)) return count === 1 ? 0 : null;
  return Math.round(Math.min(1, Math.max(0, fraction)) * (count - 1));
}

/** What the rail is showing, for {@link railScope} to put into words. */
export interface RailScope {
  /** Bars on the rail — the lineage it drew. */
  readonly shown: number;
  readonly hidden?: number;
  /** Steps in the whole story, every path counted. */
  readonly total: number;
  /** The named path the rail's bars belong to, when the host knows it names THESE bars. */
  readonly pathName?: string;
  /** How many named paths the story has. */
  readonly pathCount?: number;
  /** True when the rail is drawing a lane the HEAD is not on — "now" is elsewhere. */
  readonly offLane?: boolean;
  /** True when the cursor names a commit that is not in the log, so no bar carries it. */
  readonly cursorMissing?: boolean;
}

/**
 * WHAT THE RAIL IS SHOWING, in words — the sentence beside the bars.
 *
 * The rail draws ONE path (the lineage the cursor is standing on), not the
 * whole story. Fork from a past cursor and it honestly redraws: fifty-three
 * bars become eleven. Said out loud that is a new path; said in silence it
 * reads as data loss, which is exactly how it read before this line existed.
 *
 * When the cursor has walked onto a lane the HEAD is not on, no bar can wear
 * the head marker — so the sentence says where "now" went, instead of leaving
 * a reader to notice that the mark they navigate by has quietly gone missing.
 *
 * `null` when there is nothing to explain — one path, every step of it on the
 * rail, the head among them — because a note that is always there stops being
 * read.
 */
export function railScope(scope: RailScope): string | null {
  const { shown, total, pathName, pathCount = 1, offLane = false, cursorMissing = false } = scope;
  if (shown >= total && pathCount <= 1 && !offLane && !cursorMissing) return null;
  const path = pathName !== undefined && pathName !== '' ? `path “${pathName}”` : 'this path';
  const of = pathCount > 1 ? ` of ${String(pathCount)}` : '';
  const now = offLane ? ' · now is on another path' : '';
  // said in words because the mark a reader navigates by is absent: no bar is the cursor's
  const lost = cursorMissing ? ' · the cursor is not among the recorded steps' : '';
  const hidden = scope.hidden ? ` · ${String(scope.hidden)} hidden on this path` : '';
  return `${String(shown)} of ${String(total)} steps · ${path}${of}${now}${lost}${hidden}`;
}
