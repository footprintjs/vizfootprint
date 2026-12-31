/**
 * THE NAMES STILL BEING WRITTEN — the one piece of name bookkeeping the
 * session's state does not already hold.
 *
 * A name is HELD from the moment the commit that lands it is in the log: the
 * commit is the record of the act. Writing the values behind it awaits a
 * provider, so between the commit and the write the cursor does not show it
 * yet. The ledger carries it across that gap: an act notes the names its
 * commit lands ({@link NameLedger.landing}) and releases them once its writes
 * settle, however they settle. It speaks of commits only: whose analysis a
 * commit ran is the session's to say.
 *
 * It is bookkeeping, not a lock. Nothing waits on it and no act is refused for
 * it unless an agent's act is the one asking (`./decide.ts`): every act notes
 * its names, and only an agent's judgement reads them.
 */
import type { LandedName } from './rule.js';

/** A key no two names share: the parts as a JSON array, so no character inside a name can join two of them. */
const keyOf = (name: LandedName): string => JSON.stringify(name.kind === 'table' ? ['table', name.name] : ['column', name.table, name.name]);

export class NameLedger {
  /** key → the commits that are writing it, the earliest first. */
  private readonly writing = new Map<string, { readonly name: LandedName; readonly by: Set<string> }>();

  /** Note that the commit `commitId` lands `names`; the answer releases them. */
  landing(commitId: string, names: readonly LandedName[]): () => void {
    for (const name of names) {
      const entry = this.writing.get(keyOf(name)) ?? { name, by: new Set<string>() };
      entry.by.add(commitId);
      this.writing.set(keyOf(name), entry);
    }
    return () => {
      for (const [key, { by }] of this.writing) if (by.delete(commitId) && by.size === 0) this.writing.delete(key);
    };
  }

  /**
   * `landed` (name → the commit that landed it at the cursor) with the names
   * still being written added: name → every commit holding it, the one that
   * landed it first.
   */
  held(kind: 'column' | 'table', table: string, landed: ReadonlyMap<string, string>): ReadonlyMap<string, readonly string[]> {
    const out = new Map<string, string[]>();
    for (const [name, commitId] of landed) out.set(name, [commitId]);
    for (const { name, by } of this.writing.values()) {
      if (name.kind !== kind || (kind === 'column' && name.table !== table)) continue;
      out.set(name.name, [...(out.get(name.name) ?? []), ...by]);
    }
    return out;
  }
}
