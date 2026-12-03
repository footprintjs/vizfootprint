import { pathEventAt, pathEventCount } from '../branches/pathEventAccess.js';
import type { BranchRefs, RefEvent } from '../branches/index.js';
import type { Overview, PathInfo, PathsState } from './types.js';

export const pathEventOverview = Symbol('paged path event overview');

export type OverviewProjection = Omit<Overview, 'paths'> & { paths?: PathsState };
/**
 * One cut of the path journal: every event the journal held when the cut was
 * taken, whatever their number. It copies no event. It keeps the count and a
 * weak reference to the journal, and reads one row by index when a page asks
 * for it. Once the session replaces its journal the cut is no longer
 * current, and it does not keep the old journal alive.
 */
export interface PathEventPrefix {
  readonly end: number;
  current(): boolean;
  at(index: number): RefEvent;
}
type Projection = { overview: OverviewProjection; prefix?: PathEventPrefix };
export interface PathEventOverviewOwner {
  [pathEventOverview](actors: boolean, includePaths: boolean, authorized: () => boolean): Promise<Projection | undefined>;
}

export function projectPaths(refs: BranchRefs, paths: () => readonly PathInfo[], events: () => readonly RefEvent[]): PathsState {
  const head = refs.head;
  return {
    current: refs.currentBranch(), detachedAt: 'detached' in head ? head.detached : null,
    list: paths(), archived: refs.archivedNames().length, events: events(),
  };
}

export async function capturePathEventOverview(
  current: () => BranchRefs, paths: (refs: BranchRefs) => readonly PathInfo[],
  build: (readPaths: () => PathsState | undefined) => Promise<OverviewProjection>,
  includePaths: boolean, authorized: () => boolean, canCapture: () => boolean,
): Promise<Projection | undefined> {
  if (!includePaths) return { overview: await build(() => undefined) };
  if (!authorized() || !canCapture()) return undefined;
  const refs = current();
  let prefix: PathEventPrefix | undefined;
  const overview = await build(() => {
    if (!authorized() || !canCapture() || refs !== current()) return undefined;
    prefix = cutOf(new WeakRef(refs), refs[pathEventCount](), current);
    return projectPaths(refs, () => paths(refs), () => []);
  });
  return prefix && { overview, prefix };
}

/** Made outside the capture, so the cut's functions close over the weak reference and never over the journal. */
function cutOf(journal: WeakRef<BranchRefs>, end: number, current: () => BranchRefs): PathEventPrefix {
  return Object.freeze({
    end, current: () => journal.deref() === current(),
    at(index: number) {
      const refs = journal.deref();
      if (index < 0 || index >= end) throw new RangeError('path event outside captured prefix');
      /* v8 ignore next -- a page reads rows right after `current()` held, in the same turn, so the journal is alive. */
      if (refs === undefined) throw new RangeError('path journal released');
      return refs[pathEventAt](index);
    },
  });
}
