import type { RawAdoptResult, PollEndpoints } from '../session/sources.js';
import type { DescribeOutcome } from '../session/outcomes.js';
import { sendWrite, type Door } from './writeReply.js';

/** Keep wire failures and the session's returned refusal text distinct. */
export function actionTransport(doFetch: typeof fetch, endpoints: PollEndpoints) {
  async function postJson(url: string, body: unknown): Promise<void> {
    try {
      await doFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    } catch {
      /* swallow — a stale/failed action just no-ops; the next refresh reconciles */
    }
  }

  /**
   * POST and READ THE ANSWER BACK — for the one lifecycle action whose result the
   * UI shows (`adoptPath`). What became of the write is judged in one place
   * ({@link sendWrite}); here its sentence only takes this door's own shape.
   */
  async function postForJson(url: string, body: unknown): Promise<RawAdoptResult> {
    const reply = await sendWrite(doFetch, url, body, { name: 'the paths endpoint' });
    if ('answer' in reply) return reply.answer as unknown as RawAdoptResult;
    const { sentence, ...rest } = reply;
    return { ...rest, error: sentence };
  }

  async function outcomeFrom(url: string, body: unknown, door: Door): Promise<DescribeOutcome> {
    const reply = await sendWrite(doFetch, url, body, door);
    if (!('answer' in reply)) return reply;
    return reply.answer['ok'] === true ? { ok: true } : { ok: false, sentence: `${door.name} answered ${reply.status}` };
  }

  /** POST a gesture and read whether it landed: a refusal's sentence comes back, and an answer that never came is `status: 'unknown'`. */
  const postForOutcome = (url: string, body: unknown): Promise<DescribeOutcome> => outcomeFrom(url, body, { name: 'the session' });

  const postSeek = (body: unknown): Promise<DescribeOutcome> => outcomeFrom(endpoints.seek, body, { name: 'the session', repeatable: true });

  /**
   * POST to the saved-picture door and read the SESSION'S OWN answer back
   * (`SaveSelectionResult` / `ApplySavedResult`, verbatim). An answer that is
   * not the session's comes back as a refusal in the same shape — never a
   * fabricated success, and never a fabricated sentence.
   */
  async function postSaved(body: unknown): Promise<Record<string, unknown>> {
    const reply = await sendWrite(doFetch, endpoints.saved, body, { name: 'the saved-selection door' });
    if ('answer' in reply) return reply.answer;
    const { sentence, ...rest } = reply;
    return { ...rest, rejected: sentence };
  }

  return { postJson, postForJson, postForOutcome, postSeek, postSaved };
}
