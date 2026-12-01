import type { LinkDecl } from '../../../links/types.js';
import type { CauseSelectionSession, CommitRecord } from '../../../log/index.js';
import { recordById } from '../../../log/recordIndex.js';
import type { Entry } from '../types.js';

type CommitEntry = Extract<Entry, { kind: 'commit' }>;
export type NativeLinkValue = Readonly<{ source: string; kind: 'point'; target: string; response: 'highlight' }>;
type Proof = Readonly<{ log: CauseSelectionSession; record: CommitRecord; witness: string; value: NativeLinkValue }>;
const proofs = new WeakMap<CommitEntry, Proof>();

/** The native producer alone hands its validated four-field input to this append boundary. */
export function rememberNativeLink(log: CauseSelectionSession, entry: CommitEntry, record: CommitRecord, input: LinkDecl): void {
  if (typeof input.source !== 'string' || typeof input.target !== 'string' ||
      input.kind !== 'point' || input.response !== 'highlight' || input.mapping !== undefined ||
      input.channels !== undefined || input.onClear !== undefined || input.fold !== undefined ||
      record.cause.replayed || record.kind !== 'point' || record.field !== 'response' ||
      entry.id !== record.id || recordById(log, entry.id) !== record) return;
  const value = record.value;
  // The writer owns the fixed input. Its copy fallback retains that exact input.
  if (value === input || value === null || typeof value !== 'object' || !Object.isFrozen(value)) return;
  const { source, kind, target, response } = input;
  const snapshot = { source, kind, target, response } as const;
  for (const key of ['source', 'kind', 'target', 'response'] as const) {
    if (Object.getOwnPropertyDescriptor(value, key)?.value !== snapshot[key]) return;
  }
  proofs.set(entry, { log, record, witness: entry.witness, value: Object.freeze(snapshot) });
}

export function nativeLinkValue(log: CauseSelectionSession, entry: CommitEntry, record: CommitRecord): NativeLinkValue | undefined {
  const proof = proofs.get(entry);
  return proof?.log === log && proof.record === record && proof.witness === entry.witness ? proof.value : undefined;
}
