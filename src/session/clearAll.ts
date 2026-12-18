/**
 * CLEAR EVERY SELECTION IN FORCE, AS ONE ACT — the shared rule, below any screen
 * or port. The screen's `clearAll` (`vizfootprint/ui`) and the agent's
 * `clear_all` both send the act it builds ({@link clearAllAction}); the
 * screen's one-view `clear` sends the kind-faithful clear of that one view
 * ({@link clearAllActions}).
 *
 *   - the act is the CLEAR form of `select` (`{ verb: 'select', clear: 'all' }`,
 *     or a list of view ids): the session reads what is in force at its
 *     position and lands ONE commit that clears every one of them, in the order
 *     the overview lists them — or lands nothing, when it is refused (a moved
 *     position, an offer that is stale, nothing in force). Never half;
 *   - the commit lands under the reserved identity `selections:clear`, its
 *     value `null`, and names what it cleared on `clears`
 *     (`../log/clears.ts`): each entry as that selection's own clear would name
 *     it ({@link clearedSelectionOf}). Undo is one step back past it;
 *   - ONE selection in force is one ordinary clear, stored exactly as a single
 *     clear is, so a clear-all of one selection keeps the bytes it always had.
 *
 * Nothing in force is refused in a sentence ({@link nothingToClear}); a caller
 * that knows nothing is in force sends nothing.
 *
 * Logs written before this rule hold one clear commit per selection, sharing a
 * `correlationId`. They are read and replayed exactly as they were written.
 */
import type { Cause } from '../cause/index.js';
import type { PredicateClause } from '../data/index.js';
import type { ClearedSelection } from '../log/index.js';
import { CLEAR_ALL_VIEW_ID } from '../branches/index.js';
import { quote } from '../name/quote.js';
import { listed } from '../prose/listed.js';
import type { DispatchAction, SelectionInfo } from './types.js';
import { clearAction } from './wire.js';

/** What a clear reads off a live selection: where it is, its kind, and its field (or its two fields). */
export type ClearableSelection = Pick<SelectionInfo, 'viewId' | 'kind' | 'field' | 'fields'>;

/**
 * The kind-faithful clear of each selection given, one act per selection, in order. The screen's one-view `clear`
 * sends one of these; a clear of several selections is ONE act ({@link clearAllAction}), never this list. With more than one, `group` is asked
 * once and every act carries its answer as `correlationId`; without `group`, or with one selection, none does.
 */
export function clearAllActions(selections: readonly ClearableSelection[], cause: Cause, group?: () => string): Exclude<Extract<DispatchAction, { verb: 'select' | 'filter' }>, { clear: unknown }>[] {
  const acts = selections.map((s) => {
    // the clear reads only the kind and the field(s) of a clause: the value it held is not needed to clear it
    const clause = { kind: s.kind, field: s.field, ...(s.fields !== undefined ? { fields: s.fields } : {}) } as unknown as PredicateClause;
    return clearAction(s.viewId, clause, cause);
  });
  if (acts.length < 2 || group === undefined) return acts;
  const correlationId = group();
  return acts.map((act) => ({ ...act, correlationId }));
}

/** The act that clears every selection in force (`'all'`), or those on the views named, as ONE act and one commit. */
export function clearAllAction(cause: Cause, clear: 'all' | readonly string[] = 'all'): Extract<DispatchAction, { clear: unknown }> {
  return { verb: 'select', viewId: 'selections:clear', clear: clear === 'all' ? 'all' : [...clear], cause };
}

/** The source meta a clear of several selections lands under: one per source, never an actor's — who acted lives in the cause. */
export const CLEAR_ALL_SOURCE_META = { actor: 'system', label: 'clear all' } as const;

/** What a clear act's `clear` names, read once as data: every selection, the views of a list, or the sentence refusing it. */
export function readClearAsk(viewId: unknown, clear: unknown): { readonly ok: true; readonly views?: ReadonlySet<string> } | { readonly ok: false; readonly issue: string } {
  if (viewId !== CLEAR_ALL_VIEW_ID) return { ok: false, issue: `a clear of several selections names the identity its commit lands under, viewId "${CLEAR_ALL_VIEW_ID}"` };
  if (clear === 'all') return { ok: true };
  if (Array.isArray(clear) && clear.length > 0 && clear.every((v) => typeof v === 'string' && v.length > 0)) return { ok: true, views: new Set(clear as string[]) };
  return { ok: false, issue: "select.clear must be 'all' or a list of view ids — the selections it clears in one act" };
}

/** A selection as the clear of it names it: its view, kind and field, and a pair kind's two columns. Never its value. */
export function clearedSelectionOf(s: ClearableSelection): ClearedSelection {
  return { viewId: s.viewId, kind: s.kind, field: s.field, ...(s.fields !== undefined ? { fields: [s.fields[0], s.fields[1]] as const } : {}) };
}

/** The selections a clear act clears: those in force, in their order, on the views named (every one with no list). */
export function clearedInForce(inForce: readonly ClearableSelection[], views?: ReadonlySet<string>): ClearedSelection[] {
  return inForce.filter((s) => views === undefined || views.has(s.viewId)).map(clearedSelectionOf);
}

/** The sentence of a clear act with nothing to clear; the views it named are quoted and cut by the one list rule. */
export function nothingToClear(views?: ReadonlySet<string>): string {
  return views === undefined
    ? 'nothing to clear — no selection is in force here'
    : `nothing to clear — no selection is in force here on ${listed([...views].map((v) => quote(v)), ', ')}`;
}
