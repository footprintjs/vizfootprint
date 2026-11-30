import type { CommitRecord } from '../log/index.js';

export const validCommitId = (id: unknown): id is string =>
  typeof id === 'string' && id.length > 0 && id.length <= 128;

type Window =
  | { ok: true; entries: CommitRecord[] }
  | { ok: false; reason: 'source-unavailable' | 'not-ancestor' | 'history-not-authorized' | 'entry-limit' };

/** Only the complete interval (after, current] can establish authority for an overflow.
 * Keep checking fields after the output buffer fills. At the visit limit an unseen
 * ancestor may be outside the grant, even when every visited field was allowed.
 */
export function readCommittedWindow(
  lookup: (id: string) => CommitRecord | undefined,
  current: string | null,
  after: string | null,
  admit: (record: CommitRecord) => 'skip' | 'include' | 'denied',
): Window {
  const seen = new Set<string>();
  const entries: CommitRecord[] = [];
  let overflow = false;
  let id = current;
  while (id !== after) {
    if (id === null) return { ok: false, reason: 'not-ancestor' };
    if (seen.size === 256) return { ok: false, reason: 'history-not-authorized' };
    if (!validCommitId(id) || seen.has(id)) return { ok: false, reason: 'source-unavailable' };
    seen.add(id);
    const record = lookup(id);
    if (!record || record.id !== id || !validCommitId(record.viewId) ||
        (record.parent !== null && !validCommitId(record.parent))) {
      return { ok: false, reason: 'source-unavailable' };
    }
    const decision = admit(record);
    if (decision === 'denied') return { ok: false, reason: 'history-not-authorized' };
    if (decision === 'include') {
      if (entries.length < 20) entries.push(record);
      else overflow = true;
    }
    id = record.parent;
  }
  if (overflow) return { ok: false, reason: 'entry-limit' };
  return { ok: true, entries: entries.reverse() };
}
