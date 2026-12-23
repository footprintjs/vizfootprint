import { isRejection, type ColumnInfo, type NamedColumn, type ResolvedColumn } from '../../../data/index.js';
import type { ReadRefusal } from '../../viewReadTypes.js';
import type { LiveSession } from '../state.js';
import { derivedAt, derivedTablesAt, physicalTableOf, derivedSlotsOf } from './derived.js';
import { providerOf } from './providers.js';

export async function columnsOf(session: LiveSession, table: string, at?: string): Promise<readonly ColumnInfo[] | ReadRefusal> {
  const provider = providerOf(session, table, at);
  if (!provider) return { rejected: `no provider for table "${table}"` };
  const res = await provider.columns(physicalTableOf(session, table, at));
  // the engine's own rejection rides along, for `allRows`' reason: an act judged
  // against a table an ENGINE could not describe is UNAVAILABLE, not degenerate
  /* v8 ignore next -- every provider's reject() (memory/wasm/server, src/data/*Provider.ts) always supplies a `detail`; `res.reason` fallback is unreachable via the public API */
  if (isRejection(res)) return { rejected: res.detail ?? res.reason, rejection: res };
  return res;
}

/**
 * The names on one table that are the MAP's: declared source data, present
 * before any act and not the trace's to edit. Every store column the derived
 * registry does not know is one — which is why a re-run of an analysis is not
 * a collision with itself (its own earlier output lives in a registered slot,
 * never under the bare name).
 */
export async function declaredColumnsOf(session: LiveSession, table: string): Promise<Set<string> | { rejected: string }> {
  const cols = await columnsOf(session, table);
  if ('rejected' in cols) return cols;
  const slots = derivedSlotsOf(session, table);
  return new Set(cols.map((c) => c.name).filter((name) => !slots.has(name)));
}

/**
 * The same names, known WITHOUT asking the engine: the columns an act cut a derived table
 * with, or the ones the build or a refresh landed (`runtime.landedColumns`). `undefined`
 * where neither is on record. For a judge that must answer at once; a caller about to
 * refuse on them asks {@link declaredColumnsOf} first, because a record is not the engine.
 */
export function ownColumnsOf(session: LiveSession, table: string): ReadonlySet<string> | undefined {
  const cut = derivedTablesAt(session).get(table);
  if (cut !== undefined) return new Set([...cut.groupBy, ...cut.measures.map((measure) => measure.as)]);
  const landed = session.runtime.landedColumns.get(table);
  return landed === undefined ? undefined : new Set(landed.columns.map((column) => column.name));
}

/**
 * The columns visible at the cursor — the store's columns, read through
 * {@link derivedAt}.
 *
 * This used to be a second mechanism: the provider stored a derived column
 * under its bare name and the session kept a parallel set of "names that are
 * materialized somewhere" to filter by. The name was branch-scoped and the
 * BYTES were not, so two branches' `risk` were one array and seeking picked
 * the wrong numbers with the right provenance on them. There is one source of
 * truth now — a derived column lives in a slot per ACT, and visibility is what
 * falls out of resolving a name at a position.
 *
 * A store column the registry does not know is DECLARED source data, and is
 * visible on every branch: the map does not move with the walker.
 */
export async function effectiveColumnsOf(session: LiveSession, table: string, at?: string): Promise<readonly ResolvedColumn[] | ReadRefusal> {
  const cols = await columnsOf(session, table, at);
  if ('rejected' in cols) return cols;
  const slots = derivedSlotsOf(session, table, at);
  if (slots.size === 0) return cols; // fast path: nothing derived on this table
  // physical → the whole registry row, not just its logical name: the row also carries WHAT THE
  // ACT SAID it was landing, and this is the one door that can say which act a logical name is
  // at this cursor (`../../../data/derivedColumns.ts` · `DerivedColumn.landed`).
  const here = new Map([...derivedAt(session, table, at).values()].map((d) => [d.physical, d] as const));
  const out: ResolvedColumn[] = [];
  for (const c of cols) {
    if (!slots.has(c.name)) {
      out.push(c); // declared source data
      continue;
    }
    const derived = here.get(c.name);
    // derived, and on this branch — carrying the act's own declaration when it made one, so the
    // encoding plane reads a rank as the rank's OWN author declared it and not as its type
    if (derived !== undefined) out.push({ name: derived.name, type: c.type, ...(derived.landed !== undefined ? { landed: derived.landed } : {}) });
  }
  return out;
}

/**
 * The columns of a table an analysis reads BESIDE its own, as its judge is told
 * of them (`judgeRelated`). An engine that reads its columns off the rows shows
 * none for a table without rows. What the definition declares of such a table,
 * and what earlier acts landed on it, is known all the same, so the names stand
 * in. No type does: a declared type is what a column means to a chart, and the
 * rows may arrive as another. A table nobody declares columns for stays
 * unknown, because its landed names alone would make every other look absent.
 */
export async function relatedColumnsOf(session: LiveSession, table: string): Promise<readonly NamedColumn[] | ReadRefusal> {
  const shown = await effectiveColumnsOf(session, table);
  const declared = session.runtime.def.data[table]?.columns;
  if ('rejected' in shown || shown.length > 0 || declared === undefined) return shown;
  return [...new Set([...Object.keys(declared), ...derivedAt(session, table).keys()])].map((name) => ({ name }));
}
