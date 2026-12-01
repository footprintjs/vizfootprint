import type { BranchRefs } from '../branches/index.js';
import type { CommitRecord } from '../log/index.js';
import type { PathInfo, PathsListOptions } from './types.js';

export function listSessionPaths(refs: BranchRefs, records: readonly CommitRecord[], branchPath: (id: string) => readonly CommitRecord[], opts: PathsListOptions): readonly PathInfo[] {
  const byId = new Map(records.map((r) => [r.id, r]));
  const current = refs.currentBranch();
  return Object.entries(refs.branches({ includeArchived: opts.includeArchived === true })).map(([name, tip]) => ({
    name,
    tip,
    steps: branchPath(tip).length,
    // Session-authored refs only ever point at commits in THIS log (noteCommit
    // routes landed records; newPathAt validates the id first), so the tip is
    // always resolvable.
    lastTs: (byId.get(tip) as CommitRecord).ts,
    active: name === current,
    // TL-1: flagged only when hidden, so a plain listing keeps its old shape.
    ...(refs.isArchived(name) ? { archived: true as const } : {}),
  }));
}

/**
 * Which path's ref `discardFromHere` would move, or the honest reason none
 * can. On a named path it is THAT path (and `at` must be on it — only your
 * own future is discardable); while detached it is the single visible path
 * that continues past `at`.
 */
export function pathToRewind(refs: BranchRefs, branchPath: (id: string) => readonly CommitRecord[], at: string): { name: string; tip: string } | { detail: string } {
  const current = refs.currentBranch();
  if (current !== null) {
    const tip = refs.tipOf(current) as string; // an attached HEAD always names a born ref
    if (!branchPath(tip).some((r) => r.id === at)) {
      return { detail: `commit "${at}" is not on your path "${current}" — only your own future is discardable; switch to the path it lives on first` };
    }
    if (tip === at) return { detail: `you are already at the end of "${current}" — there is nothing after here to discard` };
    return { name: current, tip };
  }
  const heirs = Object.entries(refs.branches()).filter(
    ([, tip]) => tip !== at && branchPath(tip).some((r) => r.id === at),
  );
  if (heirs.length === 0) return { detail: `no path continues past commit "${at}" — there is nothing to discard` };
  if (heirs.length > 1) {
    return { detail: `commit "${at}" branches into ${heirs.length} paths (${heirs.map(([n]) => n).join(', ')}) — switch to the one you mean first` };
  }
  const [name, tip] = heirs[0] as [string, string];
  return { name, tip };
}
