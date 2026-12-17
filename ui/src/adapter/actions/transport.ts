import type { RawAdoptResult, PollEndpoints } from '../session/sources.js';
import type { DescribeOutcome } from '../session/outcomes.js';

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
   * UI shows (`adoptPath`). An unreachable or refusing endpoint answers with an
   * honest `error`, never a fabricated success.
   */
  async function postForJson(url: string, body: unknown): Promise<RawAdoptResult> {
    try {
      const res = await doFetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) return { ok: false, error: `the paths endpoint answered ${res.status}` };
      return (await res.json()) as RawAdoptResult;
    } catch {
      return { ok: false, error: 'could not reach the paths endpoint' };
    }
  }

  /**
   * POST a gesture and read whether it landed — a refusal's sentence comes back, an unreachable
   * door answers honestly.
   *
   * The library refuses in TWO shapes across its own doors: a dispatch answers with a `rejection`
   * and a navigation with a typed `gap` ({@link SeekResult}). Both are read here, in one place, so
   * a consumer never has to know which door it went through — two readers would be two chances to
   * drop one of them.
   */
  async function postForOutcome(url: string, body: unknown): Promise<DescribeOutcome> {
    try {
      const res = await doFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const raw = (await res.json()) as { ok?: boolean; error?: string; rejection?: { detail?: string }; gap?: { detail?: string } };
      if (raw.ok === true) return { ok: true };
      return { ok: false, sentence: raw.rejection?.detail ?? raw.gap?.detail ?? raw.error ?? `the session answered ${res.status}` };
    } catch {
      return { ok: false, sentence: 'could not reach the session' };
    }
  }

  /**
   * POST to the saved-picture door and read the SESSION'S OWN answer back
   * (`SaveSelectionResult` / `ApplySavedResult`, verbatim). A door that cannot
   * be reached answers with a refusal in the same shape — never a fabricated
   * success, and never a fabricated sentence.
   */
  async function postSaved(body: unknown): Promise<Record<string, unknown>> {
    try {
      const res = await doFetch(endpoints.saved, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) return { ok: false, rejected: `the saved-selection door answered ${res.status}` };
      return (await res.json()) as Record<string, unknown>;
    } catch {
      return { ok: false, rejected: 'could not reach the saved-selection door' };
    }
  }

  return { postJson, postForJson, postForOutcome, postSaved };
}
