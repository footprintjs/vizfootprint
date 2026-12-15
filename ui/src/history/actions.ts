import type { DescribeOutcome, SessionView } from '../adapter/sessionView.js';
import type { SessionViewState } from '../adapter/types.js';
import type { ExploreModel, TimeTravelModel } from './model.js';

/** Every move returns the session's answer, including a reason for a refusal. */
export interface HistoryActions {
  readonly onSeek: (commitId: string) => Promise<DescribeOutcome>;
  readonly onStepBack: () => Promise<DescribeOutcome>;
  readonly onStepForward: () => Promise<DescribeOutcome>;
  readonly onNameBookmark: (label: string) => Promise<void | DescribeOutcome>;
  readonly onReturnToNow: () => Promise<DescribeOutcome>;
}

/** A session snapshot and the actions shared by the time bar and custom controls. */
export interface TimeTravel extends HistoryActions {
  readonly model: TimeTravelModel;
  /** The cursor is behind the head: acting now starts a new path. */
  readonly viewingPast: boolean;
  /** Behind the head: the tables whose data moved since this point (`SessionViewState.notJudged`); absent otherwise. */
  readonly notJudged?: SessionViewState['notJudged'];
  readonly notJudgedReports?: SessionViewState['notJudgedReports'];
}

/** With a visibility filter, both step buttons seek the displayed neighbour by ID. */
export function requestStep<T>(
  explore: ExploreModel | undefined,
  direction: 'back' | 'forward',
  seek?: (id: string) => T,
  step?: () => T,
): T | undefined {
  if (explore?.coverage.hidden === undefined) return step?.();
  const target = explore[direction];
  if (target !== null) return seek?.(target);
}

/**
 * Use the session's native steps by default. For a filtered timeline, pass
 * `timeTravelOf(state, { skip }).explore` again whenever the state changes.
 * At a visible boundary the move succeeds without changing the cursor.
 */
export function historyActions(view: SessionView, projected?: ExploreModel): HistoryActions {
  const onSeek = (id: string) => view.seek(id);
  const move = (direction: 'back' | 'forward', step: () => Promise<DescribeOutcome>): Promise<DescribeOutcome> =>
    requestStep(projected, direction, onSeek, step) ?? Promise.resolve({ ok: true });
  return {
    onSeek,
    onStepBack: () => move('back', () => view.stepBack()),
    onStepForward: () => move('forward', () => view.stepForward()),
    onNameBookmark: (label) => view.tryBookmark ? view.tryBookmark(label) : view.bookmark(label),
    onReturnToNow: () => view.returnToNow(),
  };
}
