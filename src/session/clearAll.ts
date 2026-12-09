/**
 * CLEAR EVERY SELECTION IN FORCE, AS ONE GESTURE — the one rule, below any
 * screen or port. The screen's clear buttons (`vizfootprint-ui`, `clear` and
 * `clearAll`) and the agent's `clear_all` all build their acts here.
 *
 *   - every selection given is cleared, in the order given (the order the
 *     overview lists them);
 *   - each one kind-faithfully, as its own commit: the clear `clearAction`
 *     (`./wire.ts`) makes for its kind, the one owner of that rule;
 *   - more than one is ONE gesture: `group` is asked once, and every act
 *     carries its answer as `correlationId`, so a reader says them together
 *     ("cleared 3 selections", `groupedSentences`). One selection is one step
 *     and carries none, stored exactly as a single clear is; `group` is not
 *     asked.
 *
 * Nothing in force is no act at all: the list is empty, and a clear of
 * nothing is never sent. The caller lands the acts in order.
 */
import type { Cause } from '../cause/index.js';
import type { PredicateClause } from '../data/index.js';
import type { DispatchAction, SelectionInfo } from './types.js';
import { clearAction } from './wire.js';

/** What a clear reads off a live selection: where it is, its kind, and its field (or its two fields). */
export type ClearableSelection = Pick<SelectionInfo, 'viewId' | 'kind' | 'field' | 'fields'>;

/**
 * The acts that clear every selection given, one per selection, in order. With more than one, `group` is asked
 * once and every act carries its answer as `correlationId`; without `group`, or with one selection, none does.
 */
export function clearAllActions(selections: readonly ClearableSelection[], cause: Cause, group?: () => string): Extract<DispatchAction, { verb: 'select' | 'filter' }>[] {
  const acts = selections.map((s) => {
    // the clear reads only the kind and the field(s) of a clause: the value it held is not needed to clear it
    const clause = { kind: s.kind, field: s.field, ...(s.fields !== undefined ? { fields: s.fields } : {}) } as unknown as PredicateClause;
    return clearAction(s.viewId, clause, cause);
  });
  if (acts.length < 2 || group === undefined) return acts;
  const correlationId = group();
  return acts.map((act) => ({ ...act, correlationId }));
}
