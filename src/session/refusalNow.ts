/**
 * WOULD THE SESSION REFUSE THIS NOW? Asked before a person is asked for a yes, so that nobody is asked about an act
 * that cannot land as things stand.
 *
 * There is one rule book: the act's own door. The same door runs, on a session that stops the act where it would
 * land (`./runtime/changes/refusalNow.ts`). So the answer here and the answer of a land cannot drift apart.
 *
 * It is asked of what is known without running anything: the views, the columns, the position, the names. What only
 * a run can show (the rows that a calculation reads, how far a walk goes) is judged at the land, as it always was.
 *
 * The door is a symbol, as `./shownAnalysis.ts` has it: a session the library built has it, and it is not on the
 * session's public interface. The agent port is its one caller (`../agent/prepared.ts`).
 */
import type { InteractionSession } from './contract.js';

export const refusalNow = Symbol('the refusal that a call would meet now');

/** What a call asks of a session, answered as its land answers it. `withYes`: as if a person had said yes to it. */
export type Asks<Answer> = (session: InteractionSession, withYes: boolean) => Promise<Answer>;

export interface RefusalNowOwner {
  /**
   * The refusal of `asks` as things stand, recorded as every refusal is. `undefined` when the call would land, when
   * it has nothing to land and is no refusal, or when it throws: then nothing is recorded. It never lands anything.
   */
  [refusalNow]<Answer extends { readonly ok?: unknown }>(asks: Asks<Answer>): Promise<Answer | undefined>;
}
