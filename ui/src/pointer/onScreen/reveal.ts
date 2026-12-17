import { REVEAL_WITHIN } from './checks.js';
import { LONGEST_TIMER } from '../ask.js';
import type { readLandOptions } from 'vizfootprint/agent';

/**
 * Bring a view on screen, best effort: `true` when the call was stopped first. The reveal is released when it
 * settles (or throws), when the stop comes, or when `within` ms pass, whichever is first. `signal` is not yet aborted.
 */
export function bringOnScreen(reveal: (viewId: string) => void | Promise<void>, viewId: string, signal: AbortSignal | undefined, within = REVEAL_WITHIN): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = (stopped: boolean): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onStop);
      resolve(stopped);
    };
    const onStop = (): void => done(true);
    signal?.addEventListener('abort', onStop, { once: true });
    // NaN or a negative wait is no wait; past the longest timer is waited without one
    if (!(within > LONGEST_TIMER)) timer = setTimeout(() => done(false), within > 0 ? within : 0);
    try {
      // the host could not bring the view on screen: the place is asked anyway, and the play says what it found
      Promise.resolve(reveal(viewId)).then(() => done(false), () => done(false));
    } catch {
      done(false);
    }
  });
}

/** The approval a host stated at a land, as the port's reader read it; `undefined` when it stated none. */
export type StatedApproval = Extract<ReturnType<typeof readLandOptions>, { readonly ok: true }>['approval'];
/** Whether two lands state the same approval: the same kind of actor under the same label. */
export const sameApproval = (a: NonNullable<StatedApproval>, b: StatedApproval): boolean => a.by === b?.by && a.approver === b?.approver;
