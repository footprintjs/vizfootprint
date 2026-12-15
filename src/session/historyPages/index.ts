import { validCommitId } from '../committedWindow.js';
import { MAX_POLICY_REVISION_LENGTH } from '../historyGrant.js';
import { lookup, project } from './lookup.js';
import type { HistoryPage, HistoryPageGrant, HistoryPages, HistoryPageSource, HistoryStep } from './types.js';

export type { HistoryIndex, HistoryPage, HistoryPageGrant, HistoryPages, HistoryPageSource, HistoryRow, HistoryStep } from './types.js';

function capture(source: HistoryPageSource, current: () => HistoryPageGrant | undefined) {
  try {
    const grant = current();
    if (!grant || grant.source !== source) return;
    const { revision } = grant;
    if (typeof revision !== 'string' || !revision.length || revision.length > MAX_POLICY_REVISION_LENGTH) return;
    const cursor = source.cursor();
    if (cursor === null || validCommitId(cursor)) return { grant, revision, cursor };
  } catch { /* An unreadable source cannot establish a starting point. */ }
}

/** Open a single cursor's ancestry. No row is read until a page is requested.
 * Never advance past a failed page or hand back even a prefix of a denied one. */
export function openHistoryPages(
  source: HistoryPageSource,
  currentGrant: () => HistoryPageGrant | undefined,
): HistoryPages {
  const seen = new Set<string>();
  const start = capture(source, currentGrant);
  let closed = false;
  let busy = false;
  let next = start?.cursor ?? null;

  function close() {
    closed = true;
    seen.clear();
  }

  function current() {
    if (closed || !start) return false;
    try {
      // The cursor can itself be a host call. Check permission on both sides.
      const authorized = () => currentGrant() === start.grant && start.grant.source === source &&
        start.grant.revision === start.revision && !closed;
      if (authorized() && source.cursor() === start.cursor && authorized()) return true;
    } catch { /* A failed authority read retires this reader. */ }
    close();
    return false;
  }

  function unavailable(): HistoryPage {
    close();
    return { ok: false, reason: 'unavailable' };
  }

  async function page(limit = 20, signal?: AbortSignal): Promise<HistoryPage> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) return { ok: false, reason: 'invalid-limit' };
    if (busy) return { ok: false, reason: 'busy' };
    busy = true;
    const cancelled = { ok: false, reason: 'cancelled' } as const;
    try {
      const steps: HistoryStep[] = [];
      const pending = new Set<string>();
      let id = next;
      if (!start || !current()) return unavailable();
      if (signal?.aborted) return cancelled;
      while (id !== null && steps.length < limit) {
        const raw = await lookup(source, id, signal);
        if (!current()) return unavailable();
        if (signal?.aborted) return cancelled;
        const entry = project(raw, id);
        if (!entry || !current()) return unavailable();
        if (signal?.aborted) return cancelled;
        if (start.grant.allows(entry.step) !== true || !current()) return unavailable();
        if (signal?.aborted) return cancelled;
        pending.add(id);
        steps.push(entry.step);
        id = entry.parent;
        if (id !== null && (seen.has(id) || pending.has(id))) return unavailable();
      }
      for (const key of pending) seen.add(key);
      next = id;
      return { ok: true, steps, more: id !== null };
    } catch {
      return signal?.aborted ? cancelled : unavailable();
    } finally {
      busy = false;
    }
  }

  return { page, current, close };
}
