import type { CommitRecord } from '../../../log/index.js';
import { branchPathOf } from '../../branchPath.js';
import type { LiveSession } from '../state.js';

/** This position's own lineage, root→cursor — the read law 5 is about. See `../../branchPath.ts`. */
export function branchPath(session: LiveSession, cursorId: string | null): CommitRecord[] {
  return branchPathOf(session.log.records, cursorId);
}

/**
 * R4 — note the commit that landed one or more props on a keyed fold, last
 * wins. WHY one helper for two maps: the encoding fold and the layout fold
 * are the same shape (a key, a prop map, last-wins per prop), and both are
 * written twice — once live by their door, once by `rebuildFold` on a seek.
 * Four copies of one rule is how a fold and its commit-id twin drift apart.
 */
export function noteFoldCommits(session: LiveSession, into: Map<string, Record<string, string>>, key: string, props: readonly string[], commitId: string): void {
  const current = into.get(key) ?? {};
  into.set(key, Object.freeze({ ...current, ...Object.fromEntries(props.map((prop) => [prop, commitId])) }));
}
