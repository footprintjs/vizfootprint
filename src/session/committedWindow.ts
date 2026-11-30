import type { CommitRecord } from '../log/index.js';
import type { InteractionSession } from './session.js';

export type CommittedSource = Pick<InteractionSession, 'cursor'> & {
  readonly log: { recordById(id: string): CommitRecord | undefined };
};

export const validCommitId = (id: unknown): id is string =>
  typeof id === 'string' && id.length > 0 && id.length <= 128;

type Window =
  | { ok: true; entries: CommitRecord[] }
  | { ok: false; reason: 'source-unavailable' | 'not-ancestor' | 'scan-limit' | 'entry-limit' };

/** Internal, synchronous ancestor read. Each visit uses the writer's canonical index. */
export function readCommittedWindow(
  source: CommittedSource,
  current: string | null,
  after: string | null,
  include: (record: CommitRecord) => boolean,
): Window {
  const seen = new Set<string>();
  const entries: CommitRecord[] = [];
  let id = current;
  while (id !== after) {
    if (id === null) return { ok: false, reason: 'not-ancestor' };
    if (!validCommitId(id) || seen.has(id)) return { ok: false, reason: 'source-unavailable' };
    if (seen.size === 256) return { ok: false, reason: 'scan-limit' };
    seen.add(id);
    const record = source.log.recordById(id);
    if (!record || record.id !== id || !validCommitId(record.viewId) ||
        (record.parent !== null && !validCommitId(record.parent))) {
      return { ok: false, reason: 'source-unavailable' };
    }
    if (include(record)) {
      if (entries.length === 20) return { ok: false, reason: 'entry-limit' };
      entries.push(record);
    }
    id = record.parent;
  }
  return { ok: true, entries: entries.reverse() };
}
