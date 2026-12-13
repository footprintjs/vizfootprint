import type { CommitView } from '../adapter/types.js';
import { railKeyTarget } from './railKeys.js';

/** Filter after tracing ancestry. Filtering the log first orphans visible descendants. */
export function visibleSteps(path: readonly CommitView[], cursor: string | null, skip: (step: CommitView) => boolean) {
  const visible: CommitView[] = [];
  let before = -1;
  for (const step of path) {
    if (step.id === cursor) before = visible.length;
    if (!skip(step)) visible.push(step);
  }
  const gap = before >= 0 && visible[before]?.id !== cursor ? before : undefined;
  const back = visible[before - 1]?.id ?? null;
  const forward = before < 0 ? null : visible[gap ?? before + 1]?.id ?? null;
  return { visible, back, forward, gap, hidden: path.length - visible.length };
}

/** The hidden cursor sits between two bars. One arrow reaches the nearest visible bar. */
export function keyFromGap(count: number, gap: number, key: string): number | null {
  if (key === 'Home' || key === 'End') return railKeyTarget(count, 0, key);
  const to = railKeyTarget(count + 1, gap, key);
  if (to === null || to === gap) return null;
  return to < gap ? to : to - 1;
}
