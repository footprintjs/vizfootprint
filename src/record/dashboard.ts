import { absenceByTable, keysByTable, type BuiltinAnalysisContext } from '../def/builtin/context.js';
import { BUILT_IN_KINDS, type Kinds } from '../def/builtin/kinds/index.js';
import { relationEdges } from '../def/relations.js';
import type { DashboardDef, DataSourceDef, RelationEdge, ViewDecl } from '../def/types.js';
import { declaredViews } from '../def/views.js';
import { columnNamesOf } from '../data/memoryProvider/stores.js';
import { copyRow } from '../data/rowRecord.js';
import type { Row } from '../data/types.js';
import { placeOf, tableOf } from '../session/layers.js';
import { decodeRows } from '../source/decode.js';
import { SessionRecordError } from './types.js';

/** The columns of a table, as far as they are known. */
export interface KnownColumns {
  readonly names: ReadonlySet<string>;
  /** These are all of them. Where it is `false`, the table may have others. */
  readonly whole: boolean;
}

const NOTHING_KNOWN: KnownColumns = { names: new Set(), whole: false };

/** WHAT THE DEFINITION SAYS, AND NO STEP DOES: which charts there are, which table each one shows, and what is known of every table. */
export class Dashboard {
  readonly views: ReadonlyMap<string, ViewDecl>;
  /** The tables it declares, also those that a step fills. */
  readonly tables: readonly string[];
  readonly relations: readonly RelationEdge[];
  readonly defaultTable: string;
  readonly #context: BuiltinAnalysisContext;
  readonly #columns = new Map<string, KnownColumns>();

  constructor(
    readonly def: DashboardDef,
    defaultTable?: string,
    /** The kinds of calculation that a record of the log may name. */
    readonly kinds: Kinds = BUILT_IN_KINDS,
  ) {
    if (!isObject(def) || !isObject(def.data) || !isObject(def.actors)) throw new SessionRecordError('a definition has `data` and `actors`, and this one does not');
    this.views = declaredViews(def);
    this.tables = Object.keys(def.data);
    this.relations = relationEdges(def);
    this.defaultTable = defaultTable ?? def.defaultTable ?? this.tables[0] ?? '';
    this.#context = { relations: this.relations, absence: absenceByTable(def.data), keys: keysByTable(def.data) };
  }

  /** Is there a chart, or a layer of one, at this address? */
  holds(viewId: string): boolean {
    return placeOf(this.views, viewId) !== undefined;
  }

  /** The table that a chart shows: a layer's own, or the default one. The default one also for words that stand on no chart. */
  tableAt(viewId: string): string {
    const place = placeOf(this.views, viewId);
    return place === undefined ? this.defaultTable : tableOf(place, this.defaultTable);
  }

  /** Is what is picked there about one table only? A layer's pick is. A pick on a plain chart reaches every table that has its column. */
  keepsToItsTable(viewId: string): boolean {
    return placeOf(this.views, viewId)?.layer !== undefined;
  }

  /** What a record of a calculation leaves to the definition, for an act that read this table. */
  contextOver(table: string): BuiltinAnalysisContext {
    return { ...this.#context, reads: table };
  }

  /** The columns that a declared table has of its own. */
  columnsOf(table: string): KnownColumns {
    if (!this.tables.includes(table)) return NOTHING_KNOWN;
    const asked = this.#columns.get(table) ?? columnsIn(this.def.data[table]!);
    this.#columns.set(table, asked);
    return asked;
  }
}

/** The rows say it where the definition holds them, as every engine takes the columns of a table from its first row, copied. Else it is what is declared, and that may name some columns only. */
function columnsIn(data: DataSourceDef): KnownColumns {
  const names = columnNamesOf(rowsIn(data).slice(0, 1).map(copyRow));
  return names.length > 0 ? { names: new Set(names), whole: true } : { names: new Set(Object.keys(data.columns ?? {})), whole: false };
}

/** …and none where the rows come from somewhere else, or cannot be read. */
function rowsIn({ rows, csv, source }: DataSourceDef): readonly Row[] {
  const read = rows ?? (csv !== undefined ? decodeRows('csv', csv) : source?.via === 'inline' ? decodeRows(source.format, source.at, source.options) : []);
  return Array.isArray(read) ? read : [];
}

function isObject(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
