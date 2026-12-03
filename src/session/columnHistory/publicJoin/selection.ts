import { stableJson } from '../../../source/stableJson.js';
import type { Checkpoint } from '../../orderedHistory/journal.js';
import type { StreamIdentity } from '../../orderedHistory/types.js';
import type { DashboardJoinCustody, DashboardJoinSelection } from './contract.js';

export type SourceSelection = DashboardJoinSelection & {kind: 'source'};

export function sameIdentity(left: StreamIdentity, right: StreamIdentity) {
  return left.stream === right.stream && left.generation === right.generation &&
    left.dataRevision === right.dataRevision;
}

export function sameCheckpoint(left: Checkpoint, right: Checkpoint) {
  return left.sha256 === right.sha256 && left.body === right.body;
}

export function sameSelection(actual: DashboardJoinCustody | undefined, expected: DashboardJoinSelection) {
  if (!actual || actual.kind !== expected.kind) return false;
  return sameIdentity(actual.identity, expected.identity) && sameCheckpoint(actual.checkpoint, expected.checkpoint) &&
    actual.pointer === expected.pointer && actual.holder === expected.holder && actual.epoch === expected.epoch &&
    actual.readerKey === expected.readerKey && actual.inboxId === expected.inboxId &&
    (actual.kind !== 'successor' || expected.kind !== 'successor' ||
      stableJson(actual.transition) === stableJson(expected.transition));
}
