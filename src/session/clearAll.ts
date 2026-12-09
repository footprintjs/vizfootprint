/**
 * CLEAR EVERY SELECTION IN FORCE, AS ONE GESTURE — the one rule, below any
 * screen or port.
 *
 *   - every live selection is cleared, in the order the overview lists them;
 *   - each one kind-faithfully, as its own commit: the clear `clearAction`
 *     (`./wire.ts`) makes for its kind, the one owner of that rule;
 *   - all of them under one `correlationId` when one is given, so a reader
 *     says them together ("cleared 3 selections", `groupedSentences`).
 *
 * Nothing in force is no act at all: the list is empty. The caller lands the
 * acts in order and decides the group's id (a host's turn label, or one it
 * mints); one selection is one step and may carry none.
 */
import type { Cause } from '../cause/index.js';
import type { PredicateClause } from '../data/index.js';
import type { DispatchAction, SelectionInfo } from './types.js';
import { clearAction } from './wire.js';

/** What a clear reads off a live selection: where it is, its kind, and its field (or its two fields). */
export type ClearableSelection = Pick<SelectionInfo, 'viewId' | 'kind' | 'field' | 'fields'>;

/** The acts that clear every selection given, one per selection, in order, each under `correlationId` when one is given. */
export function clearAllActions(selections: readonly ClearableSelection[], cause: Cause, correlationId?: string): DispatchAction[] {
  return selections.map((s) => {
    // the clear reads only the kind and the field(s) of a clause: the value it held is not needed to clear it
    const clause = { kind: s.kind, field: s.field, ...(s.fields !== undefined ? { fields: s.fields } : {}) } as unknown as PredicateClause;
    const act = clearAction(s.viewId, clause, cause);
    return correlationId === undefined ? act : { ...act, correlationId };
  });
}
