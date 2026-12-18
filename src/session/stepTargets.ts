/**
 * WHICH STEP "BACK" AND "FORWARD" LEAD TO — the shared rule, below any screen.
 *
 * History is a TREE: acting from a past cursor branches, so back and forward
 * are a rule over parent pointers, not slider arithmetic:
 *
 *   BACK    = the cursor's parent (null at the root, or with no cursor).
 *   FORWARD = the next commit along the cursor's lane — the child on the ACTIVE
 *             path (root → head) if one is on it, else the earliest-created
 *             child (the lineage's own first continuation). null at a leaf.
 *
 * Both answer a commit id to hand to `session.seek`, or null: nothing to move
 * to. A caller with no screen (an agent, a server, a test) moves the same way a
 * person's back and forward buttons do:
 *
 *   const to = stepBackTarget(session.log.records, session.cursor());
 *   if (to !== null) session.seek(to, 'agent', { agentCall });
 *
 * `records` must be in append order (a parent before its children — true of
 * every log), so "earliest-created" is the first child in the list. Ids are
 * the log's own, never empty; an empty cursor or head reads as none. The walk
 * is the session's own (`./branchPath.ts`), cycle-guarded like every walk there.
 * The screen's adapter (`vizfootprint/ui`, `adapter/stepNav.ts`) calls these.
 */
import { branchPathOf } from './branchPath.js';

/** The two fields the rule reads off a commit. */
export interface StepNode {
  readonly id: string;
  readonly parent: string | null;
}

/** Step back: the cursor's parent, or null at the root (or with no cursor). */
export function stepBackTarget<T extends StepNode>(records: readonly T[], cursor: string | null): string | null {
  if (!cursor) return null;
  return records.find((r) => r.id === cursor)?.parent ?? null;
}

/** Step forward: the child on the active path, else the earliest child; null at a leaf or with no cursor. */
export function stepForwardTarget<T extends StepNode>(records: readonly T[], cursor: string | null, head: string | null): string | null {
  if (!cursor) return null;
  const children = records.filter((r) => r.parent === cursor);
  if (children.length === 0) return null;
  if (children.length === 1) return children[0]!.id;
  const active = new Set(head ? branchPathOf(records, head).map((r) => r.id) : []);
  return (children.find((c) => active.has(c.id)) ?? children[0]!).id;
}
