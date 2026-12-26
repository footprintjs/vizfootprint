import type { ColumnInfo, ColumnType } from '../../data/types.js';
import { isObject } from '../record.js';
import { nameRecord } from '../../data/rowRecord.js';
import type { BringsAnalyses } from './brought/index.js';
import { kindsFrom, type Kinds } from './kinds/index.js';
import { isBuiltinRecord } from './validate.js';
import { resultTypeOf } from '../../derive/index.js';

/**
 * A TABLE AN ACT LANDS, as the DECLARATION already states it.
 *
 * An {@link AggregateDecl} names the table it lands (`name`), the group
 * columns that become its columns (`groupBy`, in order) and the measures that
 * follow them (`measures[].as`, in the order they land) — so a minted table's
 * name and its whole column list are known at declaration time, before a
 * single row is folded. Nothing here is guessed: the order is
 * `../../derive/aggregate.ts` · `schemaOf`'s order, and the key is the one the
 * session mints the relation back to the parent from.
 *
 * And it carries their TYPES, because the declaration already knows them: a
 * GROUP column keeps the parent table's declared type, and a MEASURE is a
 * reducer tree whose `yields` row says what it lands ({@link resultTypeOf}).
 * Where the parent declared nothing the type is `'unknown'` — the honest answer
 * the encoding door already declines to judge, never a guess.
 *
 * What it still does NOT carry: FACETS. A minted column has no `ColumnDecl`, so
 * it declares no role, no scale, no label and no unit; a rule that needs one
 * simply does not match it.
 */
export interface MintedTable {
  /** The analysis id under `def.analyses` whose act lands the table. */
  readonly analysisId: string;
  /**
   * Its columns, TYPED: the group columns in declared order, then the measures
   * in the order they land.
   *
   * WHY the typed shape won over the names-only one it replaced, rather than
   * both living here: two lists of the same columns are two things that can
   * disagree, and the one that would go stale is always the one fewer callers
   * read. A reader that wants only the names derives them with
   * {@link mintedColumnNames} — a function over this list, never a second copy
   * of it. It is `ColumnInfo` and not a new shape because that is exactly what
   * the encoding door's `resolveFacets` already takes.
   */
  readonly columns: readonly ColumnInfo[];
  /** Its key — the one group column, when there is exactly one. Absent for a grouped-by-many or whole-table aggregate. */
  readonly key?: string;
}

/**
 * Every table this definition's declared analyses MINT, by name.
 *
 * THE ONE OWNER of "which table names an act lands", so the def door (a
 * layer's table), the field judge (its columns) and the probe door (which act
 * to name when it has not landed) can never disagree about what the same
 * definition says. It lives beside {@link absenceByTable} because this is
 * where a def's analyses are already read as data.
 *
 * Total over `unknown`, like every reader on this boundary: a malformed
 * aggregate is refused on its own line by {@link validateBuiltinAnalysis}, and
 * is read here for whatever it does state (a record with no usable `name`
 * mints nothing).
 *
 * ```ts
 * // `data.planets` declares planet: string, radius: number; the measure is min(radius)
 * mintedTables({ data: { planets: { columns: { planet: { type: 'string' }, radius: { type: 'number' } } } }, analyses: { radiiPerPlanet: { builtin: 'aggregate', name: 'radii_per_planet', table: 'planets', ops: 1, groupBy: ['planet'], measures: [{ as: 'radius', expr: { op: 'min', args: [{ col: 'radius' }] } }] } } });
 * // Map { 'radii_per_planet' => { analysisId: 'radiiPerPlanet', columns: [{ name: 'planet', type: 'string' }, { name: 'radius', type: 'number' }], key: 'planet' } }
 * ```
 */
export function tablesMintedBy(def: unknown, kinds: Kinds): ReadonlyMap<string, MintedTable> {
  const out = new Map<string, MintedTable>();
  if (!isObject(def) || !isObject(def.analyses)) return out;
  for (const [analysisId, slot] of Object.entries(def.analyses)) {
    const minted = mintedBy(analysisId, slot, def, kinds);
    // WHY first-declared wins: two acts claiming one name is a question for the act door (the
    // session refuses landing a table whose name is already taken), not for a reader of the def
    if (minted !== undefined && !out.has(minted.name)) out.set(minted.name, minted.table);
  }
  return out;
}

/** {@link tablesMintedBy} for a page: one that brings kinds of its own hands them in here too. Kinds that no door would take are left out. */
export function mintedTables(def: unknown, { analyses }: BringsAnalyses = {}): ReadonlyMap<string, MintedTable> {
  return tablesMintedBy(def, kindsFrom(analyses, []));
}

/** A usable name in a raw record — the guard every list read here shares. */
const isNonEmpty = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/** A minted table's column NAMES, in landing order — the derived view for a reader that asks about EXISTENCE and not type. Never stored: see {@link MintedTable.columns}. */
export function mintedColumnNames(table: MintedTable): readonly string[] {
  return table.columns.map((column) => column.name);
}

/** The types a def DECLARES for one table's columns, as a plain map. The only evidence a minted column's type is read from — a column the def does not declare is simply absent here. */
function declaredTypesOf(def: Record<string, unknown>, table: string): Readonly<Record<string, ColumnType>> {
  // no prototype: a column named `__proto__` or `constructor` is a key like any other (../../data/rowRecord.ts)
  const types = nameRecord<ColumnType>();
  const data = def['data'];
  const src = isObject(data) ? data[table] : undefined;
  const columns = isObject(src) ? src['columns'] : undefined;
  if (!isObject(columns)) return types;
  for (const [name, decl] of Object.entries(columns)) {
    // total over `unknown` like every reader here: a malformed `columns` is refused by name on its own
    // line (../../encoding/shape.ts), and a type word this version does not know is read as no evidence
    const declared = isObject(decl) ? decl['type'] : undefined;
    if (typeof declared === 'string' && DECLARABLE_TYPES.has(declared)) types[name] = declared as ColumnType;
  }
  return types;
}

/** The type words a `ColumnDecl` may hold — the `ColumnType` vocabulary, read as data because this reader is handed a raw def. */
const DECLARABLE_TYPES: ReadonlySet<string> = new Set(['number', 'string', 'boolean', 'date', 'unknown']);

/**
 * A record that cuts a table, read for the three things a reader needs. One
 * whose `name` is unusable mints nothing nameable.
 *
 * `def` is here for the TYPES and nothing else: a group column keeps the parent
 * table's declared type, and a measure is resolved from the parent's types by
 * the one reader that owns that rule (`../../derive/resultType.ts`).
 */
function mintedBy(analysisId: string, slot: unknown, def: Record<string, unknown>, kinds: Kinds): { readonly name: string; readonly table: MintedTable } | undefined {
  const cut = isBuiltinRecord(slot) ? kinds.of(slot).cuts?.(slot) : undefined;
  if (cut === undefined) return undefined;
  const decl = cut as unknown as Record<string, unknown>; // the definition may not be judged yet, so nothing in it is certain
  const name = decl['name'];
  if (typeof name !== 'string' || name.length === 0) return undefined;
  const groupBy = Array.isArray(decl['groupBy']) ? decl['groupBy'].filter(isNonEmpty) : [];
  const measures = Array.isArray(decl['measures']) ? decl['measures'] : [];
  // the parent the record names, else `data`. Which table an act will read is not the definition's to know:
  // a type this reads is evidence, and one it cannot find is `unknown`, never a refusal
  const { table } = slot as { readonly table?: unknown };
  const parent = isNonEmpty(table) ? table : 'data';
  const types = declaredTypesOf(def, parent);
  const landed: ColumnInfo[] = [];
  for (const measure of measures) {
    if (!isObject(measure)) continue;
    const as = measure['as'];
    if (!isNonEmpty(as)) continue;
    landed.push({ name: as, type: resultTypeOf(measure['expr'], types) });
  }
  return {
    name,
    table: {
      analysisId,
      // a group column IS the parent's column, so it keeps the parent's declared type; undeclared → 'unknown'
      columns: [...groupBy.map((column) => ({ name: column, type: types[column] ?? 'unknown' })), ...landed],
      // the session mints the relation back to the parent from a SINGLE group column; two group columns are a compound nobody declared a key for
      ...(groupBy.length === 1 ? { key: groupBy[0]! } : {}),
    },
  };
}
