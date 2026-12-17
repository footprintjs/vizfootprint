import {
  DerivedTableStore,
  type DerivedTable,
  type Row,
  type DataProvider,
  memoryProvider,
  FilledTableStore,
  type FilledTable,
} from '../../data/index.js';
import { unlandedProvider } from '../declaredTable.js';
import { withdrawnTableRefusal } from '../actFilled.js';

/**
 * The two things a derived table's slot IS, minted and dropped together: a row
 * provider registered under the act's physical name, and the registry entry
 * that says which act it belongs to.
 *
 * ONE owner for both, because a provider without its entry is a table nobody
 * can resolve a name to, and an entry without its provider is a name that
 * resolves to nothing. The providers map is the live one `providerFor` reads,
 * which is why a table cut by an act is readable the instant it lands and
 * unreadable the instant its parent moves.
 */
export interface DerivedTableSlots {
  /** The registry a session resolves a derived table NAME through, at its cursor. */
  readonly store: DerivedTableStore;
  /** Land one: a fresh memory provider under the act's slot, then the entry. */
  land(table: DerivedTable, rows: readonly Row[]): void;
  /** Drop every table cut from one parent — and every table cut from THOSE — answering the names, oldest first. */
  drop(of: string): readonly string[];
}

export function derivedTableSlots(providers: Map<string, DataProvider>): DerivedTableSlots {
  const store = new DerivedTableStore();
  return {
    store,
    land: (table, rows) => {
      // A FRESH provider per act: the rows were computed once, at one cursor, and
      // two acts that cut the same name are two tables (`src/data/derivedTables.ts`).
      //
      // DETACHED on the way in (`../../detach/README.md`): these row objects are also
      // in the answer the act already handed its caller, and a store that shared them
      // would serve whatever that caller wrote into them, with no commit anywhere.
      // One shallow copy per row; the cells are borrowed values nobody writes to.
      providers.set(table.physical, memoryProvider(rows.map((row) => ({ ...row })), { tableName: table.physical }));
      store.record(table);
    },
    drop: (of) => {
      const dropped = store.clear(of);
      for (const table of dropped) providers.delete(table.physical);
      return dropped.map((table) => table.name);
    },
  };
}

/**
 * The twin of {@link DerivedTableSlots} at the other door: the slot an ACT
 * fills a DECLARED table's rows into.
 *
 * Two things differ, both because the table is declared. Nothing is minted —
 * the name, the key and the relations are the def's — so this owner holds only
 * the provider and the registry entry. And a DROP does not remove a table: the
 * declared name keeps the refusing provider it was built with, so the instant
 * the slot goes the name resolves back to it and every read is refused in the
 * words that name the act again (`../actFilled.ts` · `unfilledTableRefusal`).
 * Unlanded is a state, not an error, and a dropped fill returns to it.
 */
export interface FilledTableSlots {
  /** The registry a session resolves an act-filled table NAME through, at its cursor. */
  readonly store: FilledTableStore;
  /** Land one: a fresh memory provider under the act's slot, then the entry. */
  land(table: FilledTable, rows: readonly Row[]): void;
  /**
   * Drop every fill computed from one parent (and, by the store's own
   * generations, from those in turn), answering the names, oldest first.
   * `refreshed` is the table whose refresh set this off — the ORIGIN, which a
   * grandchild's refusal names, because that is the event a reader needs.
   */
  drop(of: string, refreshed: string): readonly string[];
}

export function filledTableSlots(providers: Map<string, DataProvider>): FilledTableSlots {
  const store = new FilledTableStore();
  return {
    store,
    land: (table, rows) => {
      // A FRESH provider per act, and DETACHED on the way in — both for
      // `derivedTableSlots`' reasons, word for word: two acts that fill one
      // name are two sets of rows, and these row objects are also in the answer
      // the act handed its caller.
      providers.set(table.physical, memoryProvider(rows.map((row) => ({ ...row })), { tableName: table.physical }));
      store.record(table);
    },
    drop: (of, refreshed) => {
      const dropped = store.clear(of);
      for (const table of dropped) {
        providers.delete(table.physical);
        // …AND THE DECLARED NAME'S REFUSAL IS REPLACED, which is the second half of the
        // drop: the name resolves back to the provider the BUILD installed, and that one
        // says "it has not landed" — true of this instant, and a reader could take it for
        // the whole answer. The rows landed and were WITHDRAWN, and the repair is to
        // perform the act again, so the sentence says so (`../actFilled.ts` ·
        // `withdrawnTableRefusal`). Said dashboard-wide because the withdrawal is: every
        // fill of that parent is gone, on every branch, and none can be recomputed from
        // bytes that no longer exist. The two writers of this key are the build (the first
        // sentence) and this line (every one after it).
        providers.set(table.name, unlandedProvider('memory', withdrawnTableRefusal(table.name, table.analysisId, refreshed)));
      }
      return dropped.map((table) => table.name);
    },
  };
}

/**
 * EVERY COMPUTED TABLE THAT DIES WITH ONE TABLE'S ROWS — a FIXPOINT over the
 * two registries, and the door that holds both is the only place it can be
 * computed.
 *
 * Each store is generational within itself, but a parent and a child can live
 * in DIFFERENT stores — an aggregate cut from an act-filled table, a fill
 * computed from an aggregate — so neither store can finish the job and a caller
 * that walks one level finishes it wrongly. That was the defect: a fill
 * computed from a fill, and a fill computed from a derived table, both survived
 * the refresh that destroyed their parent and went on answering as landed.
 *
 * A worklist, not a level count: drop from both stores, and every NAME that
 * falls is a parent to ask both stores about again, until nothing new falls. So
 * `derivedLost` and `filledLost` are true BY CONSTRUCTION. It terminates
 * because a store entry can be dropped only once and both stores are finite.
 */
export function dropComputedFrom(derivedTables: DerivedTableSlots, filled: FilledTableSlots, of: string): { readonly derivedLost: readonly string[]; readonly filledLost: readonly string[] } {
  const derivedLost: string[] = [];
  const filledLost: string[] = [];
  const parents = [of];
  for (let at = 0; at < parents.length; at += 1) {
    for (const name of derivedTables.drop(parents[at]!)) {
      derivedLost.push(name);
      parents.push(name);
    }
    for (const name of filled.drop(parents[at]!, of)) {
      filledLost.push(name);
      parents.push(name);
    }
  }
  return { derivedLost, filledLost };
}
