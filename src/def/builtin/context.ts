import type { RelationEdge, AbsenceDecl } from '../types.js';
import { nameRecord, setCell } from '../../data/rowRecord.js';

/**
 * What the DASHBOARD knows that a record does not say — everything a builtin
 * needs which is declared elsewhere in the def.
 *
 * `bringOver` and `rollup` follow the declared relations, and a record may not
 * name a join of its own (that is what keeps the relation the permission).
 * Absent means "none declared", which those two refuse in a sentence at the
 * door and every other builtin but the layout is indifferent to.
 */
export interface BuiltinAnalysisContext {
  readonly relations?: readonly RelationEdge[];
  /**
   * Each table's declared absence vocabulary, by table name — the def's
   * `data[<table>].absence`, verbatim: the WHOLE declaration, one entry or a
   * list of them.
   *
   * A derived column has to keep the absence law of the table it reads (a cell
   * whose governing state column is not `present` is absent), and the law is
   * the DEF's to state. It rides beside the record for the same reason the
   * relations do. Verbatim and never narrowed to one entry, because silence
   * belongs to a COLUMN: a table with three state columns has three, and the
   * derive act adapts them to the port at its own door
   * (`../../data/silence.ts` · `silenceOfDecl`).
   */
  readonly absence?: Readonly<Record<string, AbsenceDecl | readonly AbsenceDecl[]>>;
  /**
   * Each table's declared row key, by table name — the def's `data[<table>].key`.
   *
   * A keyed column joins the host's values on it, and the key is the DEF's to
   * declare: a record that could name its own join column could name one nobody
   * declared. A table with no entry declares no key, and the keyed column is
   * refused at the door in a sentence.
   */
  readonly keys?: Readonly<Record<string, string>>;
  /**
   * The table a record that names none is about, on a dashboard that declares no
   * table `data` ({@link unnamedTable}): the one its act reads. Absent where `data`
   * is declared, and for a caller with no dashboard: the default is then `data`.
   */
  readonly table?: string;
}

/**
 * Each table's declared absence vocabulary, by table name — the context field
 * {@link BuiltinAnalysisContext.absence} wants, read off the def's own
 * `data`.
 *
 * One reader, so the dashboard build and the session hand a record the SAME
 * law. A table that declares no state column contributes no entry, and the
 * walker's law is then the half every engine already keeps: `null` is absent.
 *
 * It carries the table's WHOLE declaration and not one entry of it — the defect
 * a per-table reading was: a `measurements` table declares one state column per
 * measured quantity, and a context that carried the first would have blanked
 * the other two columns on every row (`../../data/silence.ts`).
 *
 * ```ts
 * absenceByTable({ cells: { absence: { field: 'report_state', states: ['present', 'unknown'] } }, pop: {} });
 * // { cells: { field: 'report_state', states: [...] } }
 * ```
 */
export function absenceByTable(data: Readonly<Record<string, { readonly absence?: AbsenceDecl | readonly AbsenceDecl[] }>>): Record<string, AbsenceDecl | readonly AbsenceDecl[]> {
  const out: Record<string, AbsenceDecl | readonly AbsenceDecl[]> = {};
  for (const [table, decl] of Object.entries(data)) {
    if (decl.absence !== undefined) out[table] = decl.absence;
  }
  return out;
}

/** The table a formula, a clustering, a derived column and an aggregate are about when their record names none. */
const DEFAULT_TABLE = 'data';

/**
 * The table a record that names none is about — the context field
 * {@link BuiltinAnalysisContext.table} wants, from the tables the dashboard declares
 * and the table the act reads.
 *
 * Nothing makes a dashboard call a table `data`. On one that does not, the default
 * named a table nobody declared: a formula ran and its column landed nowhere, and an
 * aggregate looked up the absence vocabulary of no table and counted the cells its
 * own table calls absent.
 *
 * ```ts
 * unnamedTable(['data', 'stops'], 'stops'); // {}
 * unnamedTable(['stops', 'legs'], 'legs');  // { table: 'legs' }
 * ```
 */
export function unnamedTable(tables: readonly string[], reads: string): Pick<BuiltinAnalysisContext, 'table'> {
  return tables.includes(DEFAULT_TABLE) ? {} : { table: reads };
}

/**
 * Each table's declared row key, by table name — the context field
 * {@link BuiltinAnalysisContext.keys} wants, read off the def's own `data`.
 * A map with no prototype (`nameRecord`), so a table of any name is a key.
 *
 * ```ts
 * keysByTable({ cells: { key: 'id' }, pop: {} }); // { cells: 'id' }
 * ```
 */
export function keysByTable(data: Readonly<Record<string, { readonly key?: string }>>): Record<string, string> {
  const out = nameRecord<string>();
  for (const [table, decl] of Object.entries(data)) {
    if (decl.key !== undefined) setCell(out, table, decl.key);
  }
  return out;
}
