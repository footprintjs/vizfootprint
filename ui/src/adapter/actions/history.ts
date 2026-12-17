import { stepBackTarget, stepForwardTarget } from 'vizfootprint/session';
import { type DescribeOutcome, NOTHING_REFUSED } from '../session/outcomes.js';
import type { SessionView } from '../session/contract.js';
import type { ActionContext } from './context.js';

type HistoryActions = Pick<SessionView, 'seek' | 'stepBack' | 'stepForward' | 'returnToNow'>;

export function historyActions(context: ActionContext): HistoryActions {
  const { getState, source, as, endpoints, postForOutcome, afterAction } = context;

  const view: HistoryActions = {
    async seek(commitId) {
      // The session JUDGES a seek and moves nothing when it refuses (session README, law 1). That
      // answer used to be dropped on the floor here, so every consumer that wanted to know whether
      // a position was reachable re-derived it from `getState().commits` — a second implementation of a
      // rule the library already owns (README, law 3). It is carried now, over both sources.
      const outcome: DescribeOutcome =
        source.kind === 'session'
          ? ((answer) => (answer.ok ? { ok: true } : { ok: false, sentence: answer.gap.detail }))(source.session.seek(commitId, as))
          : await postForOutcome(endpoints.seek, { commitId });
      await afterAction();
      return outcome;
    },

    // BOTH hand back what `seek` said. The step used to drop it, which left a
    // consumer that wanted to know whether the cursor had moved asking
    // `getState().commits` the reachability question the session had already
    // answered — the same shape `seek` itself was widened for.
    async stepBack() {
      const state = getState();
      const target = stepBackTarget(state.commits, state.cursor);
      return target ? view.seek(target) : NOTHING_REFUSED;
    },
    async stepForward() {
      const state = getState();
      const target = stepForwardTarget(state.commits, state.cursor, state.head);
      return target ? view.seek(target) : NOTHING_REFUSED;
    },

    async returnToNow() {
      const { head } = getState();
      return head ? view.seek(head) : NOTHING_REFUSED;
    },
  };
  return view;
}
