import { edgeId } from '../../../links/types.js';
import { recordById } from '../../../log/recordIndex.js';
import { linkViewId } from '../../namespaces.js';
import type { OrderedHistory } from '../journal.js';
import { nativeHistoryOwners } from '../nativeEntries.js';
import { nativeLinkValue, type NativeLinkValue } from './proof.js';

type Act = NonNullable<ReturnType<OrderedHistory['at']>>;
const edgeOverhead = 'link::point→highlight'.length;

export function linkNeedsProof(act: Act): boolean {
  return act.kind === 'link' && act.value !== null;
}

/** Resolve a protected value only through the exact current canonical entry. */
export function projectNativeLink(history: OrderedHistory, position: number, act: Act, rawLimit: number): NativeLinkValue | 'too-large' | undefined {
  const owner = nativeHistoryOwners.get(history);
  const entry = owner?.entries[position];
  if (!owner || !('value' in act) || entry?.kind !== 'commit' || entry.id !== act.id) return;
  const record = recordById(owner.log, entry.id);
  if (!record || record.value !== act.value || record.viewId !== act.viewId || record.field !== act.field ||
      record.cause.requestedBy !== act.by || record.cause.computedBy !== act.computedBy) return;
  const value = nativeLinkValue(owner.log, entry, record);
  if (!value) return;
  if (value.source.length + value.target.length + edgeOverhead > rawLimit) return 'too-large';
  return record.viewId === linkViewId(edgeId(value.source, value.kind, value.target)) ? value : undefined;
}
