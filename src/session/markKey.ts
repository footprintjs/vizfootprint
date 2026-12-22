import type { InteractionSession } from './contract.js';
import type { LiveSession } from './runtime/state.js';
import { liveQuestionOf } from './runtime/changes/guards.js';
import { keyOf } from './runtime/read/providers.js';
import { frameOf, sessionPlace, tableFor } from './runtime/read/views.js';
import { selectionInfoOf } from './wire.js';

export type DispatchPort = Pick<InteractionSession, 'dispatch'>;
const sources = new WeakMap<DispatchPort, LiveSession>();

export function registerMarkSession(session: LiveSession) {
  sources.set(session, session);
}

/** A dispatch-only host must state its row key. A native session always supplies its own. */
export function markKey(port: DispatchPort, address: string, hostKey?: string | null) {
  const session = sources.get(port);
  if (!session) return hostKey ?? undefined;
  const place = sessionPlace(session, address);
  if (!place || place.view.picture !== undefined || frameOf(session, address)) return;
  const table = tableFor(session, address);
  // A derived table may no longer exist after a seek.
  if (session.tablesAt().includes(table)) return keyOf(session, table);
}

/** What is selected now, read at the moment of asking. A dispatch-only host holds no session here, so it answers nothing. */
export function selectionsOf(port: DispatchPort) {
  const session = sources.get(port);
  return session && [...session.activeFilters].map(([viewId, clause]) => selectionInfoOf(viewId, clause, undefined, liveQuestionOf(session, viewId)));
}
