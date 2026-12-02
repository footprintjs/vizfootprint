import type { OrderedHistory } from '../journal.js';
import { nativeHistoryOwners } from '../nativeEntries.js';
import { completeNative } from '../recording.js';
import type { Entry } from '../types.js';
import { recordById } from '../../../log/recordIndex.js';
import type { CommitRecord } from '../../../log/index.js';
import { recentScanLimit, type RecentWork } from './limits.js';

export interface RecentRowGrant {
  readonly witness: string;
  readonly row: boolean;
  readonly metadata: boolean;
  readonly value: boolean;
  readonly nullState: boolean;
  readonly omission: boolean;
}

export interface RecentCut {
  readonly from: number;
  readonly through: number;
  readonly fromWitness: string;
  readonly throughWitness: string;
  readonly rows: readonly RecentRowGrant[];
  readonly count: boolean;
}

export type Candidate = {
  readonly entry: Entry;
  readonly record?: CommitRecord;
  readonly grant: RecentRowGrant;
};

export function own(object: object, key: PropertyKey): unknown {
  return Object.getOwnPropertyDescriptor(object, key)?.value;
}

function allowedPosition(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function exactCut(history: OrderedHistory, cut: RecentCut): boolean {
  const owner = nativeHistoryOwners.get(history);
  if (!owner || !completeNative(owner.session, owner.log) || cut.through > owner.entries.length) return false;
  const witness = (position: number) => position === 0 ? owner.lineage : owner.entries[position - 1]?.witness;
  return witness(cut.from) === cut.fromWitness && witness(cut.through) === cut.throughWitness;
}

function copyRow(value: unknown): RecentRowGrant | undefined {
  if (!value || typeof value !== 'object') return;
  const witness = own(value, 'witness');
  const row = own(value, 'row'), metadata = own(value, 'metadata'), rawValue = own(value, 'value');
  const nullState = own(value, 'nullState'), omission = own(value, 'omission');
  if (typeof witness !== 'string' || witness.length !== 36 || typeof row !== 'boolean' ||
      typeof metadata !== 'boolean' || typeof rawValue !== 'boolean' ||
      typeof nullState !== 'boolean' || typeof omission !== 'boolean') return;
  return Object.freeze({ witness, row, metadata, value: rawValue, nullState, omission });
}

/** Only the trusted host invokes enrollment. No policy function enters the reader. */
export function copyRecentCut(source: RecentCut): RecentCut | undefined {
  if (!source || typeof source !== 'object') return;
  const from = own(source, 'from'), through = own(source, 'through'), count = own(source, 'count');
  const fromWitness = own(source, 'fromWitness'), throughWitness = own(source, 'throughWitness');
  if (!allowedPosition(from) || !allowedPosition(through) || through < from || through - from > recentScanLimit ||
      typeof count !== 'boolean' || typeof fromWitness !== 'string' || fromWitness.length !== 36 ||
      typeof throughWitness !== 'string' || throughWitness.length !== 36) return;
  const input = own(source, 'rows');
  if (!Array.isArray(input) || own(input, 'length') !== through - from) return;
  const rows: RecentRowGrant[] = [];
  for (let i = 0; i < through - from; i++) {
    const row = copyRow(own(input, i));
    if (!row) return;
    rows.push(row);
  }
  return Object.freeze({ from, through, fromWitness, throughWitness, count, rows: Object.freeze(rows) });
}

export function admitRecent(history: OrderedHistory, cut: RecentCut, limit: number, work: RecentWork): Candidate[] | undefined {
  const owner = nativeHistoryOwners.get(history);
  if (!owner || cut.through - cut.from > recentScanLimit || !exactCut(history, cut)) return;
  const selected: Candidate[] = [];
  for (let position = cut.through - 1; position >= cut.from; position--) {
    work.inspected++;
    const entry = owner.entries[position];
    const grant = cut.rows[position - cut.from];
    if (!entry || !grant?.row || !grant.metadata || entry.witness !== grant.witness) return;
    if (entry.kind === 'commit') {
      const record = recordById(owner.log, entry.id);
      if (!record || record.id !== entry.id) return;
      if (selected.length < limit) selected.push({ entry, record, grant });
    } else if (selected.length < limit) selected.push({ entry, grant });
  }
  return selected;
}
