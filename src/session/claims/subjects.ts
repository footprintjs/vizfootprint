/**
 * WHICH RECORDS TO CHECK, AND AGAINST WHICH LINEAGE. Every slot at the cursor
 * whose refs carry a claim, in a fixed order — the subject's name, then slot
 * order — so the same position always picks the same claims under the limit,
 * however the session reached it. The lineage of the words is root→the
 * `describe` commit that landed them; words the definition declares have no
 * such commit and stand at every position, so theirs is root→the cursor.
 */
import { foldStateAt } from '../../branches/index.js';
import type { CommitRecord } from '../../log/index.js';
import { PROSE_SLOTS, carriesClaim, type ProseRecord, type ProseSlot } from '../../prose/index.js';
import { branchPathOf } from '../branchPath.js';
import { claimKey, type ClaimSubject } from './checkClaims.js';

export function claimSubjectsAt(records: readonly CommitRecord[], cursor: string | null, prose: ReadonlyMap<string, ReadonlyMap<ProseSlot, ProseRecord>>): ClaimSubject[] {
  const claimed: { readonly subject: string; readonly slot: ProseSlot; readonly refs: NonNullable<ProseRecord['refs']> }[] = [];
  for (const [subject, slots] of prose) for (const [slot, record] of slots) if (carriesClaim(record.refs)) claimed.push({ subject, slot, refs: record.refs! });
  if (claimed.length === 0) return []; // the common case: nothing to fold, nothing to walk
  claimed.sort((a, b) => (a.subject < b.subject ? -1 : a.subject > b.subject ? 1 : PROSE_SLOTS.indexOf(a.slot) - PROSE_SLOTS.indexOf(b.slot)));
  const landings = new Map<string, string>();
  for (const entry of foldStateAt(records, cursor).values()) if (entry.kind === 'prose') landings.set(claimKey(entry.viewId, entry.slot), entry.commitId);
  const lineages = new Map<string | null, ReadonlySet<string>>();
  const lineageOf = (tip: string | null): ReadonlySet<string> => {
    let ids = lineages.get(tip);
    if (ids === undefined) lineages.set(tip, (ids = new Set(branchPathOf(records, tip).map((r) => r.id))));
    return ids;
  };
  return claimed.map(({ subject, slot, refs }) => {
    const key = claimKey(subject, slot);
    const landedBy = landings.get(key);
    return { key, refs, lineage: lineageOf(landedBy ?? cursor), ...(landedBy !== undefined ? { landedBy } : {}) };
  });
}
