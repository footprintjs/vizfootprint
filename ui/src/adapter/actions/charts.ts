import { windowAskOf } from '../viewWindow.js';
import { sortIntentOf } from '../viewSort.js';
import type { SessionView } from '../session/contract.js';
import type { ActionContext } from './context.js';

type ChartActions = Pick<
  SessionView,
  | 'link'
  | 'reencode'
  | 'describe'
  | 'propose'
  | 'acceptProposal'
  | 'declineProposal'
  | 'reencodeSet'
  | 'navigate'
  | 'setSort'
>;

export function chartActions(context: ActionContext): ChartActions {
  const { getState, cause, dispatch } = context;

  return {
    async link(edge, intent) {
      const label = intent ?? `${edge.source} ${edge.kind} → ${edge.target}: ${edge.response ?? 'back to the rule'}`;
      const body = {
        verb: 'link' as const,
        source: edge.source,
        kind: edge.kind,
        target: edge.target,
        response: edge.response,
        ...(edge.mapping !== undefined ? { mapping: edge.mapping } : {}),
        ...(edge.channels !== undefined ? { channels: edge.channels } : {}),
        ...(edge.onClear !== undefined ? { onClear: edge.onClear } : {}),
        ...(edge.fold !== undefined ? { fold: edge.fold } : {}),
      };
      return dispatch({ ...body, cause: cause(label) }, { ...body, intent: label });
    },

    async reencode(viewId, channel, field, intentWord) {
      // UI-0 (fe6e5b5): reencode is the 8th dispatch verb — it rides the SAME
      // dispatch path as every other act (there is no session.reencode method).
      const intent = intentWord ?? `reencode ${viewId}.${channel} → ${field}`;
      return dispatch(
        { verb: 'reencode', viewId, channel, field, cause: cause(intent) },
        { verb: 'reencode', viewId, channel, field, intent },
      );
    },

    async describe(viewId, slot, record, intentWord) {
      const intent = intentWord ?? (record === null ? `${viewId}.${slot}: back to the declaration` : `describe ${viewId}.${slot}`);
      const body = { verb: 'describe' as const, viewId, slot, record };
      return dispatch({ ...body, record: record as never, cause: cause(intent) }, { ...body, intent });
    },

    async propose(viewId, slot, record, intentWord) {
      const intent = intentWord ?? `propose ${viewId}.${slot}`;
      const body = { verb: 'describe' as const, viewId, slot, record, proposal: true };
      return dispatch({ ...body, record: record as never, cause: cause(intent) }, { ...body, intent });
    },

    async acceptProposal(viewId, slot, proposal, intentWord) {
      const intent = intentWord ?? `accept the proposal for ${viewId}.${slot}`;
      const body = { verb: 'describe' as const, viewId, slot, record: null, accept: proposal };
      return dispatch({ ...body, cause: cause(intent) }, { ...body, intent });
    },

    async declineProposal(viewId, slot, proposal, reason, intentWord) {
      const intent = intentWord ?? `decline the proposal for ${viewId}.${slot}`;
      const body = { verb: 'describe' as const, viewId, slot, record: null, decline: { proposal, reason } };
      return dispatch({ ...body, cause: cause(intent) }, { ...body, intent });
    },

    async reencodeSet(viewId, bindings, intentWord) {
      // encoding plane: several channels in ONE act — judged as a whole, one commit (a swap never lands twice)
      const intent = intentWord ?? `reencode ${viewId} ${Object.entries(bindings).map(([c, f]) => `${c} → ${f}`).join(', ')}`;
      return dispatch(
        { verb: 'reencode', viewId, bindings, cause: cause(intent) },
        { verb: 'reencode', viewId, bindings, intent },
      );
    },

    async navigate(viewId, viewState) {
      // RP-1: the view state is also said in the intent, human-readable and never parsed back. With a
      // state the record is the view's WINDOW (one layout note, `./viewWindow.ts`); without one nothing
      // lands. Either way navigate never filters.
      const described = viewState
        ? ' ' +
          Object.entries(viewState)
            .map(([channel, [lo, hi]]) => `${channel}:[${String(lo)}, ${String(hi)}]`)
            .join(' ')
        : '';
      const intent = `navigate ${viewId}${described}`;
      if (viewState === undefined) return dispatch({ verb: 'navigate', viewId, cause: cause(intent) }, { verb: 'navigate', viewId, intent });
      // a view state is the whole window the view is asked to show next: recorded as the view's window, filtering nothing (`./viewWindow.ts`)
      const window = windowAskOf(viewState);
      return dispatch({ verb: 'navigate', viewId, window, cause: cause(intent) }, { verb: 'navigate', viewId, window, intent });
    },

    async setSort(viewId, sort, intent) {
      // the whole order rides as asked: the session's sort door reads it once and judges it (`vizfootprint/session` · sortAsk)
      const label = getState().views.find((v) => v.viewId === viewId)?.label;
      const words = intent ?? sortIntentOf({ viewId, ...(label !== undefined ? { label } : {}) }, sort);
      return dispatch({ verb: 'navigate', viewId, sort, cause: cause(words) }, { verb: 'navigate', viewId, sort, intent: words });
    },
  };
}
