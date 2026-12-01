import type { CauseSelectionSession, CommitRecord } from './log.js';

// Internal readers share the writer's index without adding a method to the public log.
const canonicalRecords = new WeakMap<CauseSelectionSession, ReadonlyMap<string, CommitRecord>>();

export function recordCount(log: CauseSelectionSession): number {
  return canonicalRecords.get(log)?.size ?? 0;
}

export function recordById(log: CauseSelectionSession, id: string): CommitRecord | undefined {
  return canonicalRecords.get(log)?.get(id);
}

export function registerRecordIndex(log: CauseSelectionSession, index: ReadonlyMap<string, CommitRecord>): void {
  canonicalRecords.set(log, index);
}
