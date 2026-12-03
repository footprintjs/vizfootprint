import { pathEventAt, pathEventCount } from '../branches/pathEventAccess.js';
import type { BranchRefs, RefEvent } from '../branches/index.js';
import type { Overview, PathInfo, PathsState } from './types.js';

export const pathEventOverview = Symbol('paged path event overview');

export type OverviewProjection = Omit<Overview, 'paths'> & { paths?: PathsState };
/**
 * One cut of the path journal: every event the journal held when the cut was
 * taken, whatever their number. It copies no event. It keeps the journal and
 * the count, and reads one row by index when a page asks for it.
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
    const end = refs[pathEventCount]();
    prefix = Object.freeze({
      end, current: () => refs === current(),
      at(index: number) {
        if (index < 0 || index >= end) throw new RangeError('path event outside captured prefix');
        return refs[pathEventAt](index);
      },
    });
    return projectPaths(refs, () => paths(refs), () => []);
  });
  return prefix && { overview, prefix };
}
