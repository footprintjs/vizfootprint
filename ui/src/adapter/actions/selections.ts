import { type CellValues, type DispatchAction, clearAllAction, clearAllActions } from 'vizfootprint/session';
import type { SelectionView } from '../model/selections.js';
import { type DescribeOutcome, NOTHING_REFUSED } from '../session/outcomes.js';
import type { SessionView } from '../session/contract.js';
import type { ActionContext } from './context.js';

/**
 * A clear act as the wire's dispatch door reads it: the act's own fields in its order, and the reason given for it as
 * `intent` (the door builds the cause).
 */
function clearBody(act: DispatchAction, reason: { readonly intent?: string }): Record<string, unknown> {
  const { cause: _cause, ...rest } = act;
  return { ...rest, ...reason };
}

/**
 * The reason that goes with an act on a selection: the caller's, or none. Such an act says itself, since its step is
 * labelled, and a path it starts is named, by the field and the value. The doors that write words of their own do it
 * where the value does not say the act: which chart was rebound, which edge, which layout, which analysis.
 */
const reasonOf = (intent: string | undefined): { readonly intent?: string } => (intent === undefined ? {} : { intent });

type SelectionActions = Pick<SessionView, 'emit' | 'clear' | 'clearAll' | 'setPolarity'>;

export function selectionActions(context: ActionContext): SelectionActions {
  const { getState, cause, dispatch } = context;

  /**
   * Land a clear the session's one rule makes (`vizfootprint/session`): one selection is the kind-faithful clear
   * of it (`clearAllActions`); several are ONE act naming each view the screen shows (`clearAllAction`), one commit,
   * or nothing when it is refused. Nothing shown is the documented no-op: nothing was asked of the session, so
   * nothing was refused — see NOTHING_REFUSED.
   */
  async function landClear(selections: readonly SelectionView[], intent?: string): Promise<DescribeOutcome> {
    if (selections.length === 0) return NOTHING_REFUSED;
    const act = selections.length === 1 ? clearAllActions(selections, cause(intent))[0]! : clearAllAction(cause(intent), selections.map((s) => s.viewId));
    return dispatch(act, clearBody(act, reasonOf(intent)));
  }

  return {
    async emit(viewId, emission, intent) {
      const reason = reasonOf(intent);
      if (emission.encoding.kind === 'cell') {
        // D30: the compound cell rides the SELECT verb's cell form — one
        // gesture, ONE commit (fields + values; values null clears the cell).
        const fields = emission.encoding.fields;
        const values = emission.rawValue as CellValues;
        return dispatch(
          { verb: 'select', viewId, fields, values, cause: cause(intent) },
          { verb: 'select', viewId, fields, values, ...reason },
        );
      }
      if (emission.encoding.kind === 'neighbourhood') {
        // protocol 1.3: the walk rides the SELECT verb's SEED form. The chart
        // asks — one node id, on one endpoint column — and the SESSION answers:
        // it walks the edge rows once at the cursor and lands ONE commit
        // carrying the question beside the ids it found. A chart never walks,
        // exactly as it never bins.
        const seed = emission.rawValue;
        const field = emission.encoding.field;
        // protocol 1.4: WHICH walk rides through UNREAD — the chart named the question, and the
        // session owns every judgement about it (which walks exist, how far an ego walk may go,
        // which slot belongs to which). An absent `walk` is the one-hop ego walk, so a 1.3
        // renderer's emission lands the byte-identical act it always did.
        const walk = emission.encoding.walk === undefined ? {} : { walk: emission.encoding.walk };
        return dispatch(
          { verb: 'select', viewId, field, seed, ...walk, cause: cause(intent) },
          { verb: 'select', viewId, field, seed, ...walk, ...reason },
        );
      }
      if (emission.encoding.kind === 'match') {
        // SET-1: the match rides the SELECT verb's values form — one gesture, ONE commit; null clears
        const body = emission.rawValue as { readonly values: readonly unknown[]; readonly exclude?: boolean } | null;
        const field = emission.encoding.field;
        const values = body === null ? null : body.values;
        const polarity = body?.exclude === true ? { exclude: true } : {};
        return dispatch(
          { verb: 'select', viewId, field, values, ...polarity, cause: cause(intent) },
          { verb: 'select', viewId, field, values, ...polarity, ...reason },
        );
      }
      if (emission.encoding.kind === 'interval') {
        // the discriminant sits on `encoding.kind` (nested), so `rawValue` does
        // not auto-narrow — assert the interval payload the guard guarantees
        const range = emission.rawValue as readonly [number, number] | null;
        return dispatch(
          { verb: 'filter', viewId, field: emission.encoding.field, range, cause: cause(intent) },
          { verb: 'filter', viewId, field: emission.encoding.field, range, ...reason },
        );
      } else {
        const value = emission.rawValue;
        return dispatch(
          { verb: 'select', viewId, field: emission.encoding.field, value, cause: cause(intent) },
          { verb: 'select', viewId, field: emission.encoding.field, value, ...reason },
        );
      }
    },

    clear(viewId, intent) {
      return landClear(getState().selections.filter((s) => s.viewId === viewId).slice(0, 1), intent);
    },

    async clearAll(intent) {
      // ONE act, one commit: the session clears every selection the screen shows at once, or nothing ("cleared 3
      // selections: …"); one selection is the ordinary clear of it, stored as a single clear is.
      return landClear(getState().selections, intent);
    },

    async setPolarity(viewId, exclude, intent) {
      const own = getState().selections.find((s) => s.viewId === viewId);
      // no live point or match on that view → nothing to flip (an interval, a cell, an unknown view, or a
      // cleared clause — which is `null` whatever the kind: one spelling, src/session/README.md beside law 6)
      // the documented no-op: nothing was asked of the session, so nothing was refused
      if (own === undefined || own.value === null || (own.kind !== 'point' && own.kind !== 'match')) return NOTHING_REFUSED;
      const values: readonly unknown[] = own.kind === 'point' ? [own.value] : (own.value as { readonly values: readonly unknown[] }).values;
      const polarity = exclude ? { exclude: true } : {};
      return dispatch(
        { verb: 'select', viewId, field: own.field, values, ...polarity, cause: cause(intent) },
        { verb: 'select', viewId, field: own.field, values, ...polarity, ...reasonOf(intent) },
      );
    },
  };
}
