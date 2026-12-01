import type { InteractionSession } from '../../session.js';
import { OriginPairs } from './pairs.js';

export class OriginRecorder {
  readonly pairs = new OriginPairs();
  private phase: 'ready' | 'writing' | 'incomplete' = 'ready';
  constructor(readonly prefix: number) {}

  get eligible(): boolean { return this.phase === 'ready'; }

  move<T>(write: (pairs?: OriginPairs) => T): T {
    if (this.phase === 'writing') throw new Error('path move already in progress');
    if (this.phase === 'incomplete') return write();
    this.phase = 'writing';
    try {
      const result = write(this.pairs);
      this.phase = 'ready';
      return result;
    } catch (error) {
      this.phase = 'incomplete';
      throw error;
    }
  }
}

const owners = new WeakMap<InteractionSession, OriginRecorder>();
export function enroll(session: InteractionSession, recorder: OriginRecorder): void {
  owners.set(session, recorder);
}
export function pathRecorder(session: InteractionSession) { return owners.get(session); }
