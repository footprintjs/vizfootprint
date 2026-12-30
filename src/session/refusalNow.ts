/**
 * WOULD THE SESSION REFUSE THIS NOW? Asked before a person is asked for a yes, so that nobody is asked about an act
 * that cannot land as things stand.
 *
 * There is one rule book: the act's own door. The same door runs, on a session that stops the act where it would
 * land (`./runtime/changes/refusalNow.ts`). So the answer here and the answer of a land cannot drift apart.
 *
 * It is asked of what is known without reading a row: the views, the columns, the position, the names. What only
 * a run can show (the rows that a calculation reads, how far a walk goes) is judged at the land, as it always was.
 *
 * Asked only of a session whose functions are the ones that the library gave it. A page can put its own door before one:
 * a function in the place of the session's, an object made from it, a Proxy. What that door would answer, only the page knows. It
 * may hand on another act, or allow none. So nothing is said for it, and its land is judged as it always was.
 *
 * Every session names its judge here as it is built, as `./walkSelection/source.ts` has it. The agent port is the one
 * that asks (`../agent/judged.ts`).
 */
import type { InteractionSession } from './contract.js';

/** What a call asks of a session, answered as its land answers it. `withYes`: as if a person had said yes to it. */
export type Asks<Answer> = (session: InteractionSession, withYes: boolean) => Promise<Answer>;
export type Judge = <Answer extends { readonly ok?: unknown }>(asks: Asks<Answer>) => Promise<Answer | undefined>;

const judges = new WeakMap<InteractionSession, Judge>();

export function registerJudgedSession(session: InteractionSession, judge: Judge): void {
  judges.set(session, judge);
}

/**
 * The refusal of `asks` as things stand, recorded as every refusal is. `undefined` when the call would land, when it
 * has nothing to land and is no refusal, when it throws, or when this session is not judged: then nothing is recorded.
 * It never lands anything.
 */
export async function refusalNow<Answer extends { readonly ok?: unknown }>(session: InteractionSession, asks: Asks<Answer>): Promise<Answer | undefined> {
  return judges.get(session)?.(asks);
}
