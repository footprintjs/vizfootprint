import type { ColumnView } from '../model/charts.js';
import type { TableView, RefreshRecordView, RefreshOutcomeView, RefreshDeltaView } from '../model/tables.js';

/** The act that cut a table, off the wire — dropped whole unless every part of it reads, because half an origin is a claim about an act nobody can check. */
function mapDerived(raw: unknown): TableView['derived'] | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const d = raw as { of?: unknown; groupBy?: unknown; measures?: unknown; at?: unknown };
  if (typeof d.of !== 'string' || typeof d.at !== 'string' || !Array.isArray(d.groupBy) || !Array.isArray(d.measures)) return undefined;
  return { of: d.of, groupBy: d.groupBy.map(String), measures: d.measures.map(String), at: d.at };
}

/** One `{ field, states }` off the wire, or undefined when it is not one. */
function absenceEntryOf(raw: unknown): { readonly field: string; readonly states: readonly string[] } | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const e = raw as { field?: unknown; states?: unknown };
  return typeof e.field === 'string' && Array.isArray(e.states) ? { field: e.field, states: e.states.map(String) } : undefined;
}

/**
 * The table's state columns off the wire — a LIST, because silence belongs to a
 * column and a table may declare one per measured quantity.
 *
 * A BARE object is still read, and read as a list of one: this is a defensive
 * wire reader, and a host on an older build sends the shape it always sent. Both
 * spellings mean the same table, so neither is dropped.
 */
function absenceOf(raw: unknown): readonly { readonly field: string; readonly states: readonly string[] }[] | undefined {
  const entries = (Array.isArray(raw) ? raw : [raw]).map(absenceEntryOf).filter((entry): entry is { field: string; states: readonly string[] } => entry !== undefined);
  return entries.length === 0 ? undefined : entries;
}

/** Every table visible at the cursor off the wire — a named table always counts; a source that cannot be read is `unstated`, never invented. */
export function mapTables(raw: unknown): readonly TableView[] {
  if (!Array.isArray(raw)) return [];
  const out: TableView[] = [];
  for (const t of raw) {
    const o = t as Partial<TableView>;
    if (typeof o.name !== 'string' || typeof o.engine !== 'string' || typeof o.declaredColumns !== 'number') continue;
    const src = (typeof o.source === 'object' && o.source !== null ? o.source : {}) as { format?: unknown; via?: unknown; at?: unknown; inline?: unknown; rows?: unknown; computed?: unknown };
    const source: TableView['source'] =
      typeof src.format === 'string' && typeof src.via === 'string'
        ? { format: src.format, via: src.via, ...(typeof src.at === 'string' ? { at: src.at } : {}) }
        : src.inline === 'rows' || src.inline === 'csv'
          ? { inline: src.inline, ...(typeof src.rows === 'number' ? { rows: src.rows } : {}) }
          : src.computed === 'aggregate'
            ? { computed: 'aggregate' }
            : { unstated: true };
    const derived = mapDerived(o.derived);
    const absence = absenceOf(o.absence);
    const g = (typeof o.grain === 'object' && o.grain !== null ? o.grain : null) as { bucket?: unknown; reducer?: unknown; collapsedFrom?: unknown; note?: unknown } | null;
    const grain = g === null ? undefined : { ...(typeof g.bucket === 'string' ? { bucket: g.bucket } : {}), ...(typeof g.reducer === 'string' ? { reducer: g.reducer } : {}), ...(typeof g.collapsedFrom === 'number' ? { collapsedFrom: g.collapsedFrom } : {}), ...(typeof g.note === 'string' ? { note: g.note } : {}) };
    out.push({
      name: o.name,
      source,
      engine: o.engine,
      ...(typeof o.key === 'string' ? { key: o.key } : {}),
      ...(Array.isArray(o.levels) ? { levels: o.levels.map(String) } : {}),
      ...(o.boxRows === true ? { boxRows: true as const } : {}),
      ...(grain !== undefined ? { grain } : {}),
      ...(absence !== undefined ? { absence } : {}),
      declaredColumns: o.declaredColumns,
      ...(derived !== undefined ? { derived } : {}),
      ...(o.unread === true ? { unread: true as const } : {}),
    });
  }
  return out;
}

/** One refresh outcome off the wire, validated against its three arms — anything else is kept as `unreadable`, never rendered into a crash and never dropped. */
function mapOutcome(raw: unknown): RefreshOutcomeView {
  if (typeof raw !== 'object' || raw === null) return { unreadable: true };
  const o = raw as Record<string, unknown>;
  if (o.unchanged === true && typeof o.version === 'string') return { unchanged: true, version: o.version };
  if (o.refused === true && typeof o.reason === 'string' && typeof o.message === 'string') return { refused: true, reason: o.reason, message: o.message };
  if (o.changed === true && typeof o.from === 'string' && typeof o.to === 'string' && typeof o.retrievedAt === 'string' && typeof o.rows === 'number' && typeof o.delta === 'object' && o.delta !== null) {
    const d = o.delta as Record<string, unknown>;
    const delta: RefreshDeltaView | null =
      d.keyed === true && typeof d.key === 'string' && typeof d.added === 'number' && typeof d.updated === 'number' && typeof d.removed === 'number' && typeof d.unkeyed === 'number'
        ? { keyed: true, key: d.key, added: d.added, updated: d.updated, removed: d.removed, unkeyed: d.unkeyed }
        : d.keyed === false && typeof d.replaced === 'number'
          ? { keyed: false, replaced: d.replaced, ...(typeof d.keyAbsent === 'string' ? { keyAbsent: d.keyAbsent } : {}) }
          : null;
    if (delta === null) return { unreadable: true };
    const lost = Array.isArray(o.materialisedLost) ? o.materialisedLost.map(String) : undefined;
    return { changed: true, from: o.from, to: o.to, retrievedAt: o.retrievedAt, rows: o.rows, delta, ...(lost !== undefined ? { materialisedLost: lost } : {}) };
  }
  return { unreadable: true };
}

/** The data journal off the wire — a record without a time or a tables map is dropped, and so is any outcome that is not one of the three arms. */
export function mapJournal(raw: unknown): readonly RefreshRecordView[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    const o = r as Partial<RefreshRecordView>;
    if (typeof o.at !== 'string' || typeof o.tables !== 'object' || o.tables === null) return [];
    const tables: Record<string, RefreshOutcomeView> = {};
    for (const [table, outcome] of Object.entries(o.tables)) tables[table] = mapOutcome(outcome);
    return [{ at: o.at, asked: Array.isArray(o.asked) ? o.asked.map(String) : Object.keys(tables), tables }];
  });
}

export function mapColumns(
  columns: Readonly<Record<string, readonly { field: string; type: string; role?: string; absence?: readonly string[]; label?: unknown; unit?: unknown }[]>> | undefined,
): Record<string, readonly ColumnView[]> {
  const out: Record<string, readonly ColumnView[]> = {};
  for (const [table, cols] of Object.entries(columns ?? {})) {
    // The role, the absence declaration, the label and the unit ride through untouched: the app must
    // never re-spell any of them. A label or unit that is not a string is not one, and is left off.
    out[table] = cols.map((c) => ({
      field: c.field,
      type: String(c.type),
      ...(c.role !== undefined ? { role: String(c.role) } : {}),
      ...(c.absence !== undefined ? { absence: c.absence } : {}),
      ...(typeof c.label === 'string' ? { label: c.label } : {}),
      ...(typeof c.unit === 'string' ? { unit: c.unit } : {}),
    }));
  }
  return out;
}
