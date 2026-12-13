import type { DispatchAction } from 'vizfootprint/session';

/** A step through the record, made with the time-travel bar's buttons. */
export interface StepAct {
  readonly step: 'back' | 'forward';
}

/** A move of the cursor to one named commit, made with that commit's chip on the commit rail. */
export interface SeekAct {
  readonly seek: string;
}

/** A pointer at one mark, which selects nothing (an agent's hover): placed where a press for a select on it would be, and pointed at. */
export interface LookAct {
  readonly look: { readonly viewId: string; readonly field: string; readonly value: unknown };
}

/**
 * A pointer at a whole view, or at one whole column of it (`field`), which selects nothing (an agent's hover with no
 * value, `VizPrepared.looksAt`): pointed at where the view names the column (its axis title, its legend, its header),
 * or at the view's own element (`./columnLook.ts`).
 */
export interface LooksAtAct {
  readonly looksAt: { readonly viewId: string; readonly field?: string };
}

/** What a host may hand in: an act as the session records it, a step, a move to a commit, a look at a mark, or a look at a whole view or column. */
export type RecordedAct = DispatchAction | StepAct | SeekAct | LookAct | LooksAtAct;
