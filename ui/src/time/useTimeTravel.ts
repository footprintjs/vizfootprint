/** React adapter for the same projection and session actions as a custom timeline. */
import { useMemo } from 'react';
import type { SessionView } from '../adapter/sessionView.js';
import { useSessionView } from '../adapter/useSessionView.js';
import { historyActions, type TimeTravel } from '../history/actions.js';
import { timeTravelOf, type TimeTravelInput } from '../history/model.js';

export { timeTravelOf };
export type { TimeTravel };

/** Subscribe to accepted state. Leave unfiltered actions stable across cursor moves. */
export function useTimeTravel(view: SessionView, { skip }: Pick<TimeTravelInput, 'skip'> = {}): TimeTravel {
  const state = useSessionView(view);
  const model = useMemo(() => timeTravelOf(state, { skip }), [state, skip]);
  const projected = skip ? model.explore : undefined;
  const actions = useMemo(() => historyActions(view, projected), [view, projected]);
  return {
    model,
    viewingPast: state.viewingPast,
    ...(state.notJudged !== undefined && { notJudged: state.notJudged }),
    ...(state.notJudgedReports !== undefined && { notJudgedReports: state.notJudgedReports }),
    ...actions,
  };
}
