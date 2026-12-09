/**
 * The answer of a `viz.dispatch` that landed a selection, with the app's
 * meaning of the act just made beside the facts it already carries. See
 * `./README.md`.
 */
import { isClearedSelection } from '../../branches/fold.js';
import { keepsPlainly } from '../../session/orderedHistory/sentence/declared.js';
import type { VizServedDispatchResult } from '../toolCall/results.js';
import type { DeclaredActs } from './table.js';

/**
 * `result` with `declared: { means, from: 'app' }` when it landed a selection
 * the app declared a meaning for; otherwise `result` itself, unchanged. The act
 * is named by its commit: the exact address it landed on (`commit.viewId`, as
 * recorded) and the kind the commit records (`CommitRecord.kind`, written once
 * when the session lands it). A meaning is the plain keeping form's only
 * (`keepsPlainly`): a match with `exclude` or naming no value gets none. A
 * clear is no act with a meaning; neither is any verb but `select` and `filter`.
 */
export function withDeclared(result: VizServedDispatchResult, acts: DeclaredActs | undefined): VizServedDispatchResult {
  if (acts === undefined || !result.ok || (result.verb !== 'select' && result.verb !== 'filter')) return result;
  const commit = result.commit;
  if (commit === undefined || isClearedSelection(commit) || !keepsPlainly(commit.kind, commit.value)) return result;
  const declared = acts.meaningOf(commit.viewId, commit.kind);
  return declared === undefined ? result : { ...result, declared };
}
