import type { CommitRecord } from '../../../log/index.js';
import type { LiveSession } from '../state.js';

export function recordAt(session: LiveSession, id: string): CommitRecord | undefined {
  return session.log.records.find((record) => record.id === id);
}

export function sourceVersion(session: LiveSession, table: string): string | null {
  return session.runtime.sources[table]?.version ?? null;
}
