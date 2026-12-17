import type { Actor } from '../../../cause/index.js';
import type { CommitRecord } from '../../../log/index.js';
import { undoRows } from '../../orderedHistory/recording.js';
import { SORT_FIELD, encodeSort, sortLayoutId } from '../../viewSort.js';
import { LAYOUT_VIEW_PREFIX, planBringOver, planUndo, type PlanRecipe } from '../../../branches/index.js';
import type { BringOverResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { branchPath } from './lineage.js';
import { executePlan } from './applyRecipe.js';

// ── bring-over / undo (BR-1: plan via branches/, execute via NORMAL dispatch) ──

export async function bringOver(session: LiveSession, commitId: string, opts: { as?: Actor } = {}): Promise<BringOverResult> {
  const plan = planBringOver(session.log.records, commitId, session._cursor);
  if (!plan.ok) {
    return { ok: false, gap: session.gapLedger.file('guard-failed', 'bringOver', plan.detail, commitId) };
  }
  return executePlan(session, plan, { replayedFrom: commitId }, 'bringOver', opts.as);
}

export async function undo(session: LiveSession, commitId: string, opts: { as?: Actor } = {}): Promise<BringOverResult> {
  // a view's sort is a layout note with a prior state: its undo re-lands the order its view had before it
  const sortPlan = sortUndoPlan(session, commitId);
  if (sortPlan !== undefined) return executePlan(session, sortPlan, { revertOf: commitId }, 'undo', opts.as);
  const plan = planUndo(session.log.records, commitId, session._cursor);
  if (!plan.ok) {
    return { ok: false, gap: session.gapLedger.file('guard-failed', 'undo', plan.detail, commitId) };
  }
  const nativeUndo = plan.conflicts.length === 0 ? undoRows(session) : undefined;
  return executePlan(session, plan, { revertOf: commitId }, 'undo', opts.as, undefined, nativeUndo);
}

/**
 * The undo of a SORT commit (`../../viewSort.ts`), or `undefined` for any other
 * commit. A sort is a layout note, and a plain layout note is inert to
 * `planUndo`; but a sort is always WHOLE (each act records the entire
 * order), so the state before it is the last sort of the same view on the
 * commit's own path — or none, the table's own order. The recipe re-lands
 * that order through the sort's own door, like any bring-over. Conflicts:
 * the sorts of that view on the cursor's path the commit's path does not
 * hold (what the undo writes over).
 */
export function sortUndoPlan(session: LiveSession, commitId: string): { readonly recipe: PlanRecipe; readonly conflicts: readonly string[] } | undefined {
  const rec = session.log.records.find((r) => r.id === commitId);
  if (rec === undefined || rec.field !== SORT_FIELD || !rec.viewId.startsWith(sortLayoutId(''))) return undefined;
  const sameSort = (r: CommitRecord): boolean => r.viewId === rec.viewId && r.field === SORT_FIELD;
  const prior = branchPath(session, rec.parent).filter(sameSort).at(-1);
  const own = new Set(branchPath(session, rec.id).map((r) => r.id));
  const conflicts = branchPath(session, session._cursor).filter((r) => sameSort(r) && !own.has(r.id)).map((r) => r.id);
  const value = prior === undefined ? encodeSort([]) : String(prior.value);
  return { recipe: { apply: 'layout', scope: rec.viewId.slice(LAYOUT_VIEW_PREFIX.length), prop: SORT_FIELD, value }, conflicts };
}
