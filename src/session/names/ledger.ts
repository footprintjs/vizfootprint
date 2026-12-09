/**
 * THE NAMES STILL BEING WRITTEN — the one piece of name bookkeeping the
 * session's state does not already hold.
 *
 * A name is HELD from the moment the commit that lands it is in the log: the
 * commit is the record of the act. Writing the values behind it awaits a
 * provider, so between the commit and the write the cursor does not show it
 * yet. The ledger carries it across that gap: an act notes the names its
 * commit lands ({@link NameLedger.landing}) and releases them once its writes
 * settle, however they settle.
 *
 * It is bookkeeping, not a lock. Nothing waits on it and no act is refused for
 * it unless an agent's act is the one asking (`./decide.ts`): every act notes
 * its names, and only an agent's judgement reads them.
 */
import type { LandedName } from './rule.js';

/** A key no two names share: the parts as a JSON array, so no character inside a name can join two of them. */
const keyOf = (name: LandedName): string => JSON.stringify(name.kind === 'table' ? ['table', name.name] : ['column', name.table, name.name]);

export class NameLedger {
  /** key → the analyses whose committed acts are writing it → how many of their acts are. */
  private readonly writing = new Map<string, { readonly name: LandedName; readonly by: Map<string, number> }>();

  /** Note that `analysisId`'s commit lands `names`; the answer releases them, once. */
  landing(analysisId: string, names: readonly LandedName[]): () => void {
    const byKey = new Map(names.map((name) => [keyOf(name), name] as const));
    const keys = [...byKey.keys()];
    byKey.forEach((name, key) => {
      const entry = this.writing.get(key) ?? { name, by: new Map<string, number>() };
      entry.by.set(analysisId, (entry.by.get(analysisId) ?? 0) + 1);
      this.writing.set(key, entry);
    });
    let released = false;
    return () => {
      if (released) return;
      released = true;
      for (const key of keys) {
        const entry = this.writing.get(key)!;
        const left = entry.by.get(analysisId)! - 1;
        if (left === 0) entry.by.delete(analysisId);
        else entry.by.set(analysisId, left);
        if (entry.by.size === 0) this.writing.delete(key);
      }
    };
  }

  /**
   * `landed` (name → the analysis whose act landed it at the cursor) with the
   * names still being written added: name → every analysis holding it.
   */
  held(kind: 'column' | 'table', table: string, landed: ReadonlyMap<string, string>): ReadonlyMap<string, readonly string[]> {
    const out = new Map<string, string[]>();
    for (const [name, analysisId] of landed) out.set(name, [analysisId]);
    for (const { name, by } of this.writing.values()) {
      if (name.kind !== kind || (kind === 'column' && name.table !== table)) continue;
      const holders = out.get(name.name) ?? [];
      for (const analysisId of by.keys()) if (!holders.includes(analysisId)) holders.push(analysisId);
      out.set(name.name, holders);
    }
    return out;
  }
}
