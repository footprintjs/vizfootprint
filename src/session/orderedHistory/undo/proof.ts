import type { CommitRecord } from '../../../log/index.js';
import type { CommitEntry, Entry, UndoWitness } from '../types.js';

type Pair = readonly [number, number];

export function numericRange(value: unknown): value is Pair {
  return Array.isArray(value) && value.length === 2 &&
    [value[0], value[1]].every(item => typeof item === 'number' && Number.isFinite(item) && !Object.is(item, -0));
}

export function equalRange(value: unknown, expected: unknown): boolean {
  return numericRange(value) && numericRange(expected) && value[0] === expected[0] && value[1] === expected[1];
}

function ordinary(record: CommitRecord): boolean {
  const { revertOf, replayedFrom, replacedBy, conflicts } = record.cause;
  return revertOf === undefined && replayedFrom === undefined && replacedBy === undefined && conflicts === undefined;
}

export function undoPrefix(rows: readonly Entry[], position: number, lookup: (id: string) => CommitRecord | undefined) {
  const [before, target, between] = rows.slice(position - 3, position);
  if (position < 3 || before?.kind !== 'commit' || target?.kind !== 'commit' || between?.kind !== 'commit' ||
      before.routed === undefined || target.routed !== 'advance' || between.routed !== 'advance') return;
  const prior = lookup(before.id), original = lookup(target.id), via = lookup(between.id);
  if (!prior || !original || !via || prior.kind !== 'interval' || !numericRange(prior.value) ||
      original.kind !== 'interval' || !numericRange(original.value) || equalRange(prior.value, original.value) ||
      !ordinary(prior) || !ordinary(original) || !ordinary(via) || original.parent !== prior.id ||
      original.viewId !== prior.viewId || original.field !== prior.field || via.parent !== original.id ||
      via.kind !== 'point' || via.value == null || via.viewId === original.viewId) return;
  return { prior, target, original, via };
}

export function matchesUndo(record: CommitRecord, prefix: NonNullable<ReturnType<typeof undoPrefix>>): boolean {
  return record.kind === 'interval' && record.parent === prefix.via.id &&
    record.viewId === prefix.original.viewId && record.field === prefix.original.field &&
    equalRange(record.value, prefix.prior.value) && record.cause.revertOf === prefix.original.id &&
    record.cause.conflicts === undefined && record.cause.replayedFrom === undefined && record.cause.replacedBy === undefined;
}

export function validUndoWitness(value: unknown): value is UndoWitness {
  if (!value || typeof value !== 'object') return false;
  const witness = value as Partial<UndoWitness>;
  return Object.keys(witness).length === 3 && typeof witness.target === 'string' &&
    typeof witness.targetWitness === 'string' && typeof witness.ref === 'string' && witness.ref.length > 0;
}

export function verifiesUndo(row: CommitEntry, record: CommitRecord, prefix: ReturnType<typeof undoPrefix>): boolean {
  const witness = row.undo;
  return row.id === record.id && row.routed === 'advance' && validUndoWitness(witness) && !!prefix &&
    witness.target === prefix.target.id && witness.targetWitness === prefix.target.witness && matchesUndo(record, prefix);
}
