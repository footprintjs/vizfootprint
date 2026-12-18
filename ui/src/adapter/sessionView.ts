/**
 * `createSessionView(source)` — the framework-light store every component reads.
 *
 * A SOURCE is one of two things:
 *   • an in-process {@link SessionLike} (a live vizfootprint InteractionSession),
 *     read via `overview()` + `commits('anywhere')` + `gaps/branches/bookmarks`;
 *   • a polled state ENDPOINT (the demo's `/api/state` shape), fetched on a timer.
 * Both normalize into the ONE {@link SessionViewState}. The store exposes
 * `getState()` + `subscribe()` (so a React `useSyncExternalStore`, or any other
 * framework, can bind) and a small set of ACTION methods that route to whichever
 * source is behind it, then refresh. Components never touch the source directly.
 *
 * UI-0 CONTRACT (landed, fe6e5b5): `reencode(viewId, channel, field, intent?)` rides
 * `dispatch({ verb: 'reencode', … })` — the 8th verb; there is deliberately NO
 * `session.reencode()` method. `Overview.encodings[viewId]` (a channel→field
 * convenience projection) and `views[].encodings` feeds the
 * state's `encodings` map; the old point/interval sense
 * of `ViewInfo.encodings` is now `selectionKinds`.
 */

import { sessionUpdates } from './session/updates.js';
import { nativePosition } from './nativePosition.js';
import { emptyState, type SessionViewState } from './model/state.js';
import { rememberedNotebook } from './notebook.js';
import { type RawPollState, type PollEndpoints, type SessionViewSource, DEFAULT_ENDPOINTS } from './session/sources.js';
import { mapSession, pollState } from './read/snapshot.js';
import type { SessionViewOptions } from './session/outcomes.js';
import type { SessionView } from './session/contract.js';
import { actionContext } from './actions/context.js';
import { selectionActions } from './actions/selections.js';
import { chartActions } from './actions/charts.js';
import { layoutActions } from './actions/layout.js';
import { analysisActions } from './actions/analysis.js';
import { historyActions } from './actions/history.js';
import { savedActions } from './actions/saved.js';
import { bookmarkActions } from './actions/bookmarks.js';
import { pathActions } from './actions/paths.js';

export {
  type SessionLike,
  type RawPath,
  type RawAdoptResult,
  type RawChart,
  type RawPollState,
  type RawPollPaths,
  type SessionSourceInput,
  type PollEndpoints,
  type PollSourceInput,
  type SessionViewSource,
  sessionSource,
  pollingSource,
} from './session/sources.js';
export { aggregateIntent } from './actions/analysis.js';
export { mapSaved } from './read/selections.js';
export { LAYOUT_DASHBOARD_VIEW_ID } from './read/layout.js';
export { summarizeAdopt } from './actions/paths.js';
export { mapPollState } from './read/snapshot.js';
export type { SessionViewOptions, LinkEdit, DescribeOutcome, ApplySavedOutcome } from './session/outcomes.js';
export type { SessionView } from './session/contract.js';

export function createSessionView(source: SessionViewSource, options: SessionViewOptions = {}): SessionView {
  const endpoints: PollEndpoints = source.kind === 'poll' ? { ...DEFAULT_ENDPOINTS, ...source.endpoints } : DEFAULT_ENDPOINTS;
  const doFetch: typeof fetch = source.kind === 'poll' && source.fetchImpl ? source.fetchImpl : (globalThis.fetch as typeof fetch);

  let state = emptyState();
  const position = nativePosition();
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | undefined;

  const notify = (): void => {
    for (const l of listeners) l();
  };
  const setState = (next: SessionViewState): void => {
    state = next;
    notify();
  };

  // Two guards on the poll: a SEQUENCE number so a slow response can never
  // overwrite a newer one, and an unchanged-skip so an idle 1 Hz poll does not
  // re-render every subscriber every second (the whole log rides each poll).
  let pollSeq = 0;
  let lastPollText = '';
  // the notebook is folded once per log change, not once per state build (`./notebook.ts` · `rememberedNotebook`)
  const notebook = rememberedNotebook();
  async function refresh(): Promise<void> {
    if (source.kind === 'session') {
      return position.refresh(() => mapSession(source.session, options.defaultLayout, notebook), setState, updates?.historySize);
    }
    const mine = ++pollSeq;
    try {
      const res = await doFetch(endpoints.state);
      if (!res.ok) return;
      const raw = (await res.json()) as RawPollState;
      if (mine !== pollSeq) return; // a newer poll already landed — this one is stale
      const text = JSON.stringify(raw);
      if (text === lastPollText) return; // nothing changed — no re-render
      lastPollText = text;
      setState(pollState(raw, options.defaultLayout, notebook));
    } catch {
      /* swallow — keep the last good snapshot */
    }
  }

  const getState: SessionView['getState'] = () => state;
  const updates = source.kind === 'session' && options.refreshOnAction !== false
    ? sessionUpdates(source.session, refresh, position.invalidate)
    : undefined;
  const actions = actionContext(source, options, endpoints, doFetch, getState, position, updates?.afterAction ?? refresh);
  const view: SessionView = {
    getState,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    refresh: updates?.read ?? refresh,
    ...selectionActions(actions),
    ...chartActions(actions),
    ...layoutActions(actions),
    ...analysisActions(actions),
    ...historyActions(actions),
    ...savedActions(actions),
    ...bookmarkActions(actions),
    ...pathActions(actions),

    dispose() {
      updates?.dispose();
      position.dispose();
      if (timer) clearInterval(timer);
      listeners.clear();
    },
  };

  // Poll sources tick on their own interval.
  if (source.kind === 'poll' && source.intervalMs && source.intervalMs > 0) {
    timer = setInterval(() => void refresh(), source.intervalMs);
  }
  void view.refresh().catch(() => {});

  return view;
}
