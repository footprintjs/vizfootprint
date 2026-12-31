/**
 * WHICH NAMES EACH COMMIT LANDED. A name is held by the act of the path that landed it last
 * (`./rule.ts`), and this is where the session looks that up.
 *
 * A name is held from its commit on: the commit is the record of the act, and its values are
 * written after it. While they are being written the act before still holds the name too, for the
 * write may fail. An act that throws there leaves it open whether it wrote them, and so both stay.
 *
 * It is held for as long as the path goes on, also where its values are gone since: a refresh of
 * the table drops its computed columns, a table that is cut again starts without them, and a
 * replay cannot make every act again. Whoever lands the name then takes it from that act. Which
 * columns went with a table that was cut or filled again, the ledger says (`HeldName.gone`).
 *
 * An older log does not always show whether a step took a name. Those that may have kept it hold
 * it beside the step then (`NameLanded.beside`, `../runtime/replay/stepLanded.ts`).
 *
 * It speaks of commits only: whose analysis a commit ran is the session's to say. And it is
 * bookkeeping, not a lock: nothing waits on it.
 */
import type { LandedName } from './rule.js';

/** A name that a commit landed. */
export interface NameLanded extends LandedName {
  /** The commits before it on its path that hold the name still. */
  readonly beside?: readonly string[];
}

/** A name that is held where a path ends. */
export interface HeldName {
  /** The commits that hold it: the last that landed it, those that hold it beside that one, and any after it that is still writing it. */
  readonly commitIds: readonly string[];
  /** It is a column of a table that was cut or filled again since, without it. No later step of the path has it, nor does the log make it again. */
  readonly gone: boolean;
}

export class NameLedger {
  private readonly byCommit = new Map<string, { readonly names: readonly NameLanded[]; readonly writing: boolean }>();

  /** The commit lands these names, and writes their values from now on. */
  landing(commitId: string, names: readonly LandedName[]): void {
    this.byCommit.set(commitId, { names, writing: true });
  }

  /** The commit landed these names: its writes are done, or it is read back from a log. */
  landed(commitId: string, names: readonly NameLanded[]): void {
    this.byCommit.set(commitId, { names, writing: false });
  }

  /**
   * The names held where `path` ends (its commits, the first one first). For `column`, the
   * columns of `table`; for `table`, every table (`table` is ignored).
   */
  held(kind: LandedName['kind'], table: string, path: Iterable<string>): ReadonlyMap<string, HeldName> {
    const held = new Map<string, HeldName>();
    for (const commitId of path) {
      const { names, writing } = this.byCommit.get(commitId) ?? NONE;
      const isNewTable = kind === 'column' && !writing && names.some((name) => name.kind === 'table' && name.name === table);
      if (isNewTable) for (const [name, { commitIds }] of held) held.set(name, { commitIds, gone: true });
      for (const name of names) {
        if (name.kind !== kind || (kind === 'column' && name.table !== table)) continue;
        const before = (writing ? held.get(name.name)?.commitIds : name.beside) ?? [];
        held.set(name.name, { commitIds: [...before, commitId], gone: false });
      }
    }
    return held;
  }
}

const NONE = { names: [], writing: false };
