import { pathEventAt, pathEventCount } from '../branches/pathEventAccess.js';
import type { BranchRefs, RefEvent } from '../branches/index.js';
import type { Overview, PathInfo, PathsState } from './types.js';

export const pathEventOverview = Symbol('paged path event overview');
const eventLimit = 1024;

export type OverviewProjection = Omit<Overview, 'paths'> & { paths?: PathsState };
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
  if (refs[pathEventCount]() > eventLimit) return undefined;
  let prefix: PathEventPrefix | undefined;
  const overview = await build(() => {
    if (!authorized() || !canCapture() || refs !== current()) return undefined;
    const end = refs[pathEventCount]();
    if (end > eventLimit) return undefined;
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
