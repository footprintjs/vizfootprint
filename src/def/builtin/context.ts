import type { RelationEdge, AbsenceDecl } from '../types.js';
import { cellOf, nameRecord, setCell } from '../../data/rowRecord.js';
import { frozenCopy } from '../../detach/index.js';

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
   * The table whose rows an act reads: a derived column or an aggregate whose record
   * names no table keeps that one's absence vocabulary ({@link absenceRead}). Absent
   * where no act is running.
   */
  readonly reads?: string;
  /**
   * The table a record that an ACT brings is given where it names none
   * ({@link unnamedTable}). Absent for every other record: what the definition declares,
   * the host registers or a log carries is taken as it is written.
   */
  readonly table?: string;
}

/**
 * What a definition says for every record on its dashboard. Whoever builds a calculation, or asks its kind about one, takes it from
 * here, so all of them know the same. A session adds what its act reads (`../../session/runtime/analysis/context.ts`).
 *
 * All that is in it is frozen, as a kind that a page brought is handed it too (`./brought/readOnly.ts`). What the definition still
 * holds unfrozen is copied for that.
 */
export function contextOf(data: Readonly<Record<string, { readonly absence?: AbsenceDecl | readonly AbsenceDecl[]; readonly key?: string }>>, relations: readonly RelationEdge[]): BuiltinAnalysisContext {
  return { relations: frozenCopy(relations), absence: Object.freeze(absenceByTable(data)), keys: Object.freeze(keysByTable(data)) };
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
 *
 * A map with no prototype (`nameRecord`), so a table of any name is a key.
 */
export function absenceByTable(data: Readonly<Record<string, { readonly absence?: AbsenceDecl | readonly AbsenceDecl[] }>>): Record<string, AbsenceDecl | readonly AbsenceDecl[]> {
  const out = nameRecord<AbsenceDecl | readonly AbsenceDecl[]>();
  for (const [table, decl] of Object.entries(data)) {
    if (decl.absence !== undefined) setCell(out, table, frozenCopy(decl.absence));
  }
  return out;
}

/** The table a formula, a clustering and a derived column are written into when their record names none. */
const DEFAULT_TABLE = 'data';

/** One table's declared absence vocabulary, or nothing where it declares none. */
export function absenceOf({ absence = {} }: BuiltinAnalysisContext, table: string): AbsenceDecl | readonly AbsenceDecl[] | undefined {
  return cellOf(absence, table) as AbsenceDecl | readonly AbsenceDecl[] | undefined;
}

/** The column whose value names a row of a table, or nothing where the definition declares none. */
export function keyOf({ keys = {} }: BuiltinAnalysisContext, table: string): string | undefined {
  return cellOf(keys, table) as string | undefined;
}

/**
 * The absence vocabulary a derived column or an aggregate keeps: that of the table its
 * record names, else of the table the act reads.
 *
 * WHY the act is asked: a record that names no table was taken to be about a table
 * `data`, also where its rows came from another. Its vocabulary was then of a table the
 * rows are not from, or of none, and a cell that says "not reported" was counted as a
 * number.
 */
export function absenceRead(decl: { readonly table?: string }, context: BuiltinAnalysisContext): AbsenceDecl | readonly AbsenceDecl[] | undefined {
  return absenceOf(context, decl.table ?? context.reads ?? DEFAULT_TABLE);
}

/**
 * The table a record that an act brings is given where it names none — the context field
 * {@link BuiltinAnalysisContext.table} wants, from the tables the dashboard declares and
 * the table the act reads.
 *
 * The column of such a record is for the table `data`, and nothing makes a dashboard call
 * a table that. Where there is none the column would land nowhere, and the act that brings
 * the record says which table it is about: the one it reads. Where `data` is declared
 * nothing is given, and the record stays as it was written.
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
