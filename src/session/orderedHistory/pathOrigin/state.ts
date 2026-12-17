import type { InteractionSession } from '../../contract.js';
import { OriginPairs } from './pairs.js';

export class OriginRecorder {
  readonly pairs = new OriginPairs();
  private depth = 0;
  private incomplete = false;
  constructor(readonly prefix: number) {}

  get moveInProgress(): boolean { return this.depth > 0; }
  get eligible(): boolean { return !this.incomplete && !this.moveInProgress; }

  move<T>(write: (pairs?: OriginPairs) => T): T {
    if (!this.incomplete && this.moveInProgress) throw new Error('path move already in progress');
    this.depth++;
    try {
      return this.incomplete ? write() : write(this.pairs);
    } catch (error) {
      this.incomplete = true;
      throw error;
    } finally {
      this.depth--;
    }
  }
}

const owners = new WeakMap<InteractionSession, OriginRecorder>();
export function enroll(session: InteractionSession, recorder: OriginRecorder): void {
  owners.set(session, recorder);
}
export function pathRecorder(session: InteractionSession) { return owners.get(session); }

/** Private to the native session. Incomplete recorders still run ordinary moves. */
export function pathMoveInProgress(session: InteractionSession): boolean {
  return owners.get(session)?.moveInProgress ?? false;
}
