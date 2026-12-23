import type { RefusedOutcome } from '../adapter/session/outcomes.js';
import { toHost } from './hostError.js';

/** What is said of a write whose answer was lost: `said` names what happened to the answer, never to the act. */
export const unknownSentence = (said: string): string => `${said} — it is not known whether this was recorded, so check before trying again`;

/** The same, of a write whose promise rejected in the caller's hands. */
export const unansweredSentence = (error: unknown): string =>
  unknownSentence(`the session did not answer: ${error instanceof Error ? error.message : String(error)}`);

/**
 * Ask the host's write door and always come back with an answer. A door that throws or rejects says nothing about
 * the act, so it answers `status: 'unknown'`; its error goes to the host, never into silence.
 */
export async function heardWrite<Answer>(ask: () => Answer | Promise<Answer>): Promise<Answer | RefusedOutcome> {
  try {
    return await ask();
  } catch (error) {
    toHost(error);
    return { ok: false, sentence: unansweredSentence(error), status: 'unknown' };
  }
}
