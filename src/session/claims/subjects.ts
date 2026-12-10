/**
 * WHICH RECORDS TO CHECK, AND AGAINST WHICH LINEAGE. Every slot at the cursor
 * whose record cites anything — its refs carry a claim, or it holds a ref at
 * all, so a ref that no longer reaches its target can be said (`./checkClaims.ts`
 * serves a record with no claim only when one does not) — in a fixed order — the subject's name, then slot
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

/** Whether the stored refs hold any ref at all (read as unknown data: a replay does not judge them). */
const cites = (refs: unknown): boolean => Array.isArray(refs) && refs.length > 0;

export function claimSubjectsAt(records: readonly CommitRecord[], cursor: string | null, prose: ReadonlyMap<string, ReadonlyMap<ProseSlot, ProseRecord>>): ClaimSubject[] {
  const claimed: { readonly subject: string; readonly slot: ProseSlot; readonly refs: NonNullable<ProseRecord['refs']>; readonly text: unknown }[] = [];
  for (const [subject, slots] of prose) for (const [slot, record] of slots) if (carriesClaim(record.refs) || cites(record.refs)) claimed.push({ subject, slot, refs: record.refs!, text: record.text });
  if (claimed.length === 0) return []; // the common case: no words cite anything — nothing to fold, nothing to walk
  claimed.sort((a, b) => (a.subject < b.subject ? -1 : a.subject > b.subject ? 1 : PROSE_SLOTS.indexOf(a.slot) - PROSE_SLOTS.indexOf(b.slot)));
  const landings = new Map<string, string>();
  for (const entry of foldStateAt(records, cursor).values()) if (entry.kind === 'prose') landings.set(claimKey(entry.viewId, entry.slot), entry.commitId);
  const lineages = new Map<string | null, ReadonlySet<string>>();
  const lineageOf = (tip: string | null): ReadonlySet<string> => {
    let ids = lineages.get(tip);
    if (ids === undefined) lineages.set(tip, (ids = new Set(branchPathOf(records, tip).map((r) => r.id))));
    return ids;
  };
  return claimed.map(({ subject, slot, refs, text }) => {
    const key = claimKey(subject, slot);
    return { key, refs, text, lineage: lineageOf(landings.get(key) ?? cursor) };
  });
}
