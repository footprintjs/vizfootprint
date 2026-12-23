import { unknownSentence } from '../../primitives/unknownWrite.js';
import type { RefusedOutcome } from '../session/outcomes.js';

/** An endpoint as its sentences name it. */
export interface Door {
  readonly name: string;
  /** Asking twice does no harm (a seek moves the cursor and records nothing), so a lost answer is said plainly. */
  readonly repeatable?: true;
}

/** What the library's doors answer, read structurally off the wire: a dispatch refuses with `rejection`, a navigation with `gap`, a saved selection with `rejected`. */
interface WireAnswer {
  readonly ok?: unknown;
  readonly rejection?: { readonly detail?: unknown } | null;
  readonly gap?: { readonly detail?: unknown } | null;
  readonly rejected?: unknown;
  readonly error?: unknown;
}

/** The session's own answer as it came, or why there is none a door can use. */
export type WriteReply = { readonly answer: Record<string, unknown>; readonly status: number } | RefusedOutcome;

const refused = (sentence: string): RefusedOutcome => ({ ok: false, sentence });
const unknown = (said: string): RefusedOutcome => ({ ok: false, sentence: unknownSentence(said), status: 'unknown' });

/** Nothing readable came back, and the request had gone out. */
const unheard = (door: Door, said: string): RefusedOutcome => (door.repeatable ? refused(`could not reach ${door.name}`) : unknown(said));

const wordsOf = (value: unknown): string | undefined => (typeof value === 'string' && value.length > 0 ? value : undefined);

/** A server that refuses a request with one of these did not run it. A 408 may come after it did. */
const turnedDown = (status: number): boolean => status >= 400 && status < 500 && status !== 408;

function judge(res: Response, body: unknown, door: Door): WriteReply {
  const answer: WireAnswer = typeof body === 'object' && body !== null ? body : {};
  const answered: WriteReply = { answer: answer as Record<string, unknown>, status: res.status };
  // the session's own yes or no stands whatever the status says: no gateway writes one
  if (answer.ok === true) return answered;
  const no = wordsOf(answer.rejection?.detail) ?? wordsOf(answer.gap?.detail) ?? wordsOf(answer.rejected);
  if (no !== undefined) return refused(no);
  const error = wordsOf(answer.error);
  if (res.ok) {
    if (error !== undefined) return refused(error);
    return answer.ok === false ? answered : unheard(door, `the answer from ${door.name} could not be read`);
  }
  const said = error ?? `${door.name} answered ${res.status}`;
  return turnedDown(res.status) || door.repeatable ? refused(said) : unknown(said);
}

/**
 * Send one act and say what is known about it: the session answered, it was turned down or never sent, or nobody
 * knows (`status: 'unknown'`). An act nobody knows about may be on the record already, so it is never called a failure.
 */
export async function sendWrite(doFetch: typeof fetch, url: string, body: unknown, door: Door): Promise<WriteReply> {
  let payload: string;
  try {
    payload = JSON.stringify(body);
  } catch {
    return refused(`could not reach ${door.name}`); // it cannot be put into JSON, so it never left
  }
  let res: Response;
  try {
    res = await doFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload });
  } catch {
    return unheard(door, `${door.name} did not answer`);
  }
  let answer: unknown;
  try {
    answer = await res.json();
  } catch {
    // cut off, empty or not JSON: the status is all that is left to judge
  }
  return judge(res, answer, door);
}
