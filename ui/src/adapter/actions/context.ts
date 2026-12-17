import type { Actor } from 'vizfootprint/cause';
import type { nativePosition } from '../nativePosition.js';
import type { DispatchAction } from 'vizfootprint/session';
import type { PollEndpoints, SessionViewSource } from '../session/sources.js';
import type { SessionViewOptions, DescribeOutcome } from '../session/outcomes.js';
import type { SessionView } from '../session/contract.js';
import { actionTransport } from './transport.js';

/** Shared dispatch, identity and refresh policy for one store instance. */
export function actionContext(
  source: SessionViewSource,
  options: SessionViewOptions,
  endpoints: PollEndpoints,
  doFetch: typeof fetch,
  getState: SessionView['getState'],
  position: ReturnType<typeof nativePosition>,
  refresh: SessionView['refresh'],
) {
  const as: Actor = options.as ?? 'user';
  const refreshOnAction = options.refreshOnAction ?? true;
  const transport = actionTransport(doFetch, endpoints);
  const { postForOutcome } = transport;

  /** Who asked, and the words that go with the act. None leaves `intent` out: an empty reason is not one. */
  const cause = (intent?: string): { requestedBy: Actor; computedBy: Actor; intent?: string } =>
    ({ requestedBy: as, computedBy: as, ...(intent !== undefined && { intent }) });

  async function afterAction(): Promise<void> {
    if (refreshOnAction) await refresh();
  }

  async function dispatch(action: DispatchAction, body: Record<string, unknown>): Promise<DescribeOutcome> {
    let outcome: DescribeOutcome;
    if (source.kind === 'session') {
      const r = await Promise.resolve(source.session.dispatch(action, { as }));
      outcome = r.ok ? { ok: true } : { ok: false, sentence: r.rejection.detail };
    } else {
      outcome = await postForOutcome(endpoints.dispatch, body);
    }
    await afterAction();
    return outcome;
  }

  return { as, source, options, refreshOnAction, getState, position, cause, dispatch, afterAction, endpoints, doFetch, ...transport };
}

export type ActionContext = ReturnType<typeof actionContext>;
