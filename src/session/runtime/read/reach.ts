import { kindsIn } from '../../../def/builtin/kinds/index.js';
import { tableReachOf } from '../../../def/tableReach.js';
import type { TableReach } from '../../../links/index.js';
import { narrowedByDef } from '../../clausesReaching.js';
import type { ReachingClause } from '../../types.js';
import type { LiveSession } from '../state.js';
import { derivedAt, derivedTablesAt } from './derived.js';

/**
 * The reach at the cursor (`tableReachAt`): `TableReach` plus the tables whose
 * column list here is what the engine LANDED — the definition declared none,
 * `runtime.landedColumns` spoke. Named because one judgement differs for them
 * (`narrowedAt`: an aim that missed stays unmarked where a landing is the only
 * reason it was found); every other reader treats the list as any other.
 */
export interface ReachAt extends TableReach {
  readonly landed: ReadonlySet<string>;
}

/**
 * What the DEFINITION says about the tables AT THIS CURSOR — `tableReachOf`'s
 * reading of the def, with two live corrections layered on top: a MINTED
 * table's real column list (from the act that actually cut it, overriding a
 * stale or absent static reading), then the derived columns visible on this
 * branch added to every list now known.
 *
 * WHY the minted override comes FIRST, and from `derivedTablesAt()` rather
 * than trusting `tableReachOf`'s own `mintedTables(def)` alone: an aggregate
 * declared in `def.analyses` is only a DEFAULT — `declareAnalysis(id, {def})`
 * may register a session-local decl for that SAME id (`registerAnalysis`,
 * `this.localAnalyses`, which `this.analysis()` prefers over the runtime's),
 * and the table it actually mints (`writeTable` → `mintDerivedTable` →
 * `runtime.landDerivedTable`) is recorded in `derivedTablesAt()`, never
 * written back into `this.runtime.def`. Reading the static def alone would
 * judge a column that genuinely exists as `absent` — the false mark this
 * whole packet exists to prevent — the moment an override adds a measure the
 * def never declared. The live record is the ground truth; the static
 * reading is only ever a fallback for a table nothing has minted yet.
 *
 * WHY the derived-COLUMN names must be added on top, and only to lists now
 * known: a column an act computed is not in the definition, so a def-only
 * reading would call it `absent` and a clause naming it would be marked as
 * judging nothing — the same false mark, one level down. A table nothing
 * declares and nothing mints stays unknown: adding only its derived names
 * would make every declared column of it look absent.
 *
 * WHY what the engine LANDED stands in where the definition declares no
 * columns (`../../../links/reach.ts` · `columnStanding`'s `undeclared`), and only
 * there: declared columns are a PROMISE the def door judged, and the promise
 * is what a reach is a claim about; landed columns are what ARRIVED
 * (`runtime.landedColumns`, written at build and at each re-land — never a
 * cache, `../../../data/landedColumns.ts`), and where the def promised nothing,
 * what arrived is all there is. A table with declared columns is judged
 * byte-identically to a reach read before the registry existed. So a bare
 * `rows` table is no longer silent to `why()`: the same knowledge the read
 * door narrows on and the overview marks with is the knowledge this reading
 * carries — ONE knowledge, three judges. The tables that stand on a landing
 * are NAMED in the answer (`ReachAt.landed`), because one judgement differs
 * for them (`narrowedAt`). A table nothing landed (a stub; a landing that
 * failed) has no entry and stays `undeclared` — ignorance narrows nothing.
 *
 * Cursor-scoped, like `effectiveColumnsOf` and for the same reason: a minted
 * table or a derived column lives on the branch whose act cut it —
 * `derivedTablesAt()`/`derivedAt()` already resolve that at the cursor, so a
 * seek back that un-mints the target table drops its override here too. The
 * landed list is NOT cursor-scoped — a landing is a fact of the dashboard,
 * like the version beside it — and the derived names are laid over it below
 * exactly as over a declared list, so a column an act computed on a bare
 * `rows` table is known here as it always was.
 */
export function tableReachAt(session: LiveSession): ReachAt {
  const base = tableReachOf(session.runtime.def, kindsIn(session.runtime));
  const columns: Record<string, readonly string[]> = { ...base.columns };
  for (const table of derivedTablesAt(session).values()) {
    columns[table.name] = [...table.groupBy, ...table.measures.map((m) => m.as)];
  }
  const landed = new Set<string>();
  for (const table of session.runtime.tables) {
    if (table in columns) continue; // the definition (or the act that minted it) speaks — the promise is the claim
    const entry = session.runtime.landedColumns.get(table);
    if (entry === undefined) continue; // nothing landed, nothing claimed
    columns[table] = entry.columns.map((c) => c.name);
    landed.add(table);
  }
  for (const [table, declared] of Object.entries(columns)) {
    const derived = [...derivedAt(session, table).values()].map((d) => d.name);
    columns[table] = derived.length === 0 ? declared : [...declared, ...derived];
  }
  return { relations: base.relations, columns, landed };
}

/**
 * THE ONE JUDGEMENT of "did this clause filter nothing at this table" — asked
 * by `why()`'s {@link reachingCommits} for one view and by the overview's
 * {@link reachedBySource} at every address, over the same
 * {@link tableReachAt} reading, so the two can never mark differently.
 *
 * `narrowedByDef` over the reach is the whole answer where the definition
 * speaks. The ONE exception, where the table stands on a LANDING alone
 * (`ReachAt.landed`): AN AIM THAT MISSED IS NOT AN ACCIDENT (`viewClauses`'s
 * own law) — a column an edge's `mapping` named by hand is an author error
 * the read door refuses by name, never an ordinary "filtered nothing", so it
 * is left unmarked rather than softened into a chip's note. Where the
 * definition itself knows the aimed column is missing (a live minted table
 * outran its static declaration) the mark stands, as it always has: there the
 * def door accepted the aim, and the projection may say what the def can say.
 */
export function narrowedAt(session: LiveSession, c: ReachingClause, table: string, reach: ReachAt): ReturnType<typeof narrowedByDef> {
  // A TRAVELLED CLAUSE IS NEVER NARROWED: it was re-phrased onto a column this table HAS — the far end of the relation,
  // chosen by `travelOf` as `present` by the same reading — so it was judged. Asserted, not re-checked: one owner of the choice.
  if (c.via !== undefined) return undefined;
  const narrowed = narrowedByDef(c.clause, table, reach);
  if (narrowed !== undefined && reach.landed.has(table) && c.mappedFields?.some((m) => m.to === narrowed.column) === true) return undefined;
  return narrowed;
}
