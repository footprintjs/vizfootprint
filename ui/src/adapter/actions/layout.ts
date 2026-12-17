import { COCKPIT_LAYOUT_SCOPE, COCKPIT_ORDER_PROP, layoutViewId, cellOrderToLayoutValue } from '../../layout/arrangement.js';
import {
  arrangementToLayoutValue,
  arrangementWords,
  sheetArrangementOf,
  sheetLayoutViewId,
  SHEET_SORT_PROP,
} from '../../sheet/arrangement.js';
import { type DescribeOutcome, NOTHING_REFUSED } from '../session/outcomes.js';
import type { SessionView } from '../session/contract.js';
import type { ActionContext } from './context.js';

type LayoutActions = Pick<SessionView, 'setLayoutNote' | 'setLayout' | 'setSheetArrangement' | 'setSheetSort'>;

export function layoutActions(context: ActionContext): LayoutActions {
  const { getState, position, source, as, refreshOnAction, cause, dispatch } = context;

  const view: LayoutActions = {
    async setLayoutNote(note, confirmation) {
      // THE ONE THING THIS DOOR JUDGES, and it is the one the session cannot:
      // the words ride the CAUSE, which the session takes as given, so a blank
      // sentence would land an act whose only account is a value. Refused
      // before anything is dispatched — nothing lands.
      const { words, scope, prop, value } = note;
      if (words.trim().length === 0) {
        return { ok: false, sentence: 'a layout note needs the words that say what it did — a rail is the only account a reader has of an act, and this door will not write them for you' };
      }
      const asOf = confirmation && confirmation.as === as && as === 'user' &&
        refreshOnAction && source.kind === 'session' && position.stamp(source.session, confirmation.at);
      if (confirmation && !asOf) {
        return { ok: false, sentence: 'Refresh the native viewer session before confirming a layout change.' };
      }
      // Everything else is the SESSION's to answer (a bare scope, a blank prop,
      // a value it will not carry) and its own sentence comes back on the
      // refused arm — never re-worded here, and never a second judge.
      return dispatch(
        { verb: 'navigate', viewId: layoutViewId(scope), field: prop, value,
          cause: cause(words), ...(asOf && { asOf }) },
        { verb: 'navigate', viewId: layoutViewId(scope), field: prop, value, intent: words },
      );
    },

    async setLayout(change) {
      // One commit per provided prop (usually exactly one gesture = one prop),
      // each with the plain words the commit log will show — and each through
      // the generic door above, so there is ONE place a layout note is landed.
      const notes: { prop: string; value: string; words: string }[] = [];
      if (change.preset !== undefined) notes.push({ prop: 'preset', value: change.preset, words: `layout = ${change.preset}` });
      if (change.focusId !== undefined) notes.push({ prop: 'focus', value: change.focusId, words: `layout = focus on ${change.focusId}` });
      // the cell order rides the cockpit's ONE codec (`../layout/arrangement.ts`):
      // byte-identical to the joined string for every id that holds no separator,
      // JSON for the ones that do — which used to come back as two cells
      if (change.order !== undefined) notes.push({ prop: COCKPIT_ORDER_PROP, value: cellOrderToLayoutValue(change.order), words: `layout order: ${change.order.join(', ')}` });
      // every prop is still landed whatever any one of them answers; the answer
      // is the FIRST refusal, exactly as clearAll's is.
      let answer: DescribeOutcome = NOTHING_REFUSED;
      for (const n of notes) {
        const one = await view.setLayoutNote({ scope: COCKPIT_LAYOUT_SCOPE, ...n });
        if (!one.ok && answer.ok) answer = one;
      }
      return answer;
    },

    async setSheetArrangement(viewId, prop, next) {
      // ONE commit per prop, whatever the arrangement: the value round-trips
      // exactly and the plain words a reader sees ride the cause, exactly as
      // setLayout's do.
      const layoutViewId = sheetLayoutViewId(viewId);
      const value = arrangementToLayoutValue(prop, next);
      // BEFORE comes off the fold this view already holds at the cursor, never
      // from the caller: "hid cases" and "showed cases" are the same act with the
      // sign reversed, and only the trace can say which one this is.
      const intent = arrangementWords(viewId, prop, sheetArrangementOf(getState().layouts, viewId, prop), next);
      return dispatch(
        { verb: 'navigate', viewId: layoutViewId, field: prop, value, cause: cause(intent) },
        { verb: 'navigate', viewId: layoutViewId, field: prop, value, intent },
      );
    },

    // the sort's own door, kept because it was public before the other three
    // existed — a wrapper, so there is exactly one act and one sentence writer
    async setSheetSort(viewId, sort) {
      return view.setSheetArrangement(viewId, SHEET_SORT_PROP, sort);
    },
  };
  return view;
}
