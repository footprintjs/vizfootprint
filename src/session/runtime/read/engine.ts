import {
  isRejection,
  renameClauseFields,
  renameRowSlots,
  type DataProvider,
  type EvaluateOptions,
  type EvaluateResult,
  type DataProviderRejection,
  type FindOptions,
  type FindResult,
  type PredicateClause,
  type Row,
} from '../../../data/index.js';
import type { FindDoor, ReadRefusal } from '../../viewReadTypes.js';
import type { LiveSession } from '../state.js';
import { extentHere } from './extent.js';
import { derivedAt, physicalTableOf, derivedSlotsOf } from './derived.js';
import { providerOf } from './providers.js';

/** What a read of a table that nobody provides answers. No engine refused it: there was none to ask. */
export const noProviderFor = (table: string): ReadRefusal => ({ rejected: `no provider for table "${table}"` });

// ── data reads ───────────────────────────────────────────────────────────────
// Both readers surface a provider REJECTION as a typed `{ rejected }` (never a
// misleading empty array) so a REQUEST-boundary caller (doProbe / declareAnalysis)
// can file a `needs-backend-data` gap rather than silently dropping (R14).
export async function allRows(session: LiveSession, table: string, clauses: readonly PredicateClause[] = [], requireComplete = false): Promise<readonly Row[] | ReadRefusal> {
  const provider = providerOf(session, table);
  if (!provider) return noProviderFor(table);
  // the whole live selection is ONE query to the engine — the session never folds rows in JS after the answer
  const res = await session.ask(table, provider, clauses, { mode: 'rows' });
  // THE ENGINE'S OWN REJECTION rides along, not just the sentence: a read that
  // was refused BY an engine is UNAVAILABLE (`../../../analysis/types.ts`), and the
  // caller cannot tell that from a string. A table with no provider carries
  // none — nothing rejected it; there was nothing to ask.
  /* v8 ignore next -- every provider's reject() (memory/wasm/server, src/data/*Provider.ts) always supplies a `detail`; `res.reason` fallback is unreachable via the public API */
  if (isRejection(res)) return { rejected: res.detail ?? res.reason, rejection: res };
  if (requireComplete && (!res.rows || !Number.isSafeInteger(res.count) || res.count !== res.rows.length)) {
    return { rejected: `analysis requires complete input for table ${table}; provider returned ${res.rows?.length ?? 0} of ${res.count} rows` };
  }
  /* v8 ignore next -- allRows always requests { mode: 'rows' }, and the only non-rejecting provider (memory) always sets `.rows` in that mode; the `?? []` fallback is unreachable via the public API */
  return res.rows ?? [];
}

/**
 * THE ONE DOOR from a clause to an engine. Everything a caller says is in
 * LOGICAL names — the names on the commits, the charts and the screen. The
 * store spells a derived column by the act that made it, so this is where the
 * two meet: fields, sort keys and the column projection go in translated, and
 * the rows come back wearing the names the caller asked for.
 *
 * A table with no derived column resolved at the cursor takes the untouched
 * path — no map, no rewrite, no per-row allocation — which is every table on
 * every dashboard until an analysis lands a column.
 *
 * The `sql` descriptor deliberately keeps the PHYSICAL spelling: it is a
 * record of the column the engine actually read, and that name is the act
 * that produced it. Nothing outside `src/data` reads it.
 */
export async function ask(session: LiveSession,
  table: string,
  provider: DataProvider,
  clauses: readonly PredicateClause[],
  options: EvaluateOptions,
  at?: string,
): Promise<EvaluateResult | DataProviderRejection> {
  // the WHOLE physical set, not just this cursor's: a slot another branch's act landed is in
  // the shared store too, and the row door must drop it rather than hand it out as a column
  const physical = physicalTableOf(session, table, at); // a derived table answers under its act's own slot
  const slots = derivedSlotsOf(session, table, at);
  // THE EXTENT THIS READ IS ANSWERED OVER (`extentHere`). A caller that named one itself
  // keeps it — the read at a commit, `rowsAtTip`, or a travel's fold (`nearValues`), whose
  // `extent` key holding `undefined` says "read every row that has landed": a position reads
  // that fold over its own rows (`../../nearFold.ts` · `nearAt`), so the fold is never cut here; everything else is bounded by where the cursor stands, which is
  // `undefined` unless something declared it grows.
  const extent = 'extent' in options ? options.extent : extentHere(session, table);
  const bounded: EvaluateOptions = extent === undefined ? options : { ...options, extent };
  if (slots.size === 0) return provider.evaluate(physical, clauses.length === 0 ? null : clauses, bounded);
  const here = derivedAt(session, table, at);
  const slot = (field: string): string => here.get(field)?.physical ?? field;
  const asked: EvaluateOptions = {
    ...bounded,
    ...(options.columns !== undefined ? { columns: options.columns.map(slot) } : {}),
    ...(options.sort !== undefined ? { sort: options.sort.map((k) => ({ ...k, field: slot(k.field) })) } : {}),
  };
  const mapped = clauses.map((c) => renameClauseFields(c, slot));
  const res = await provider.evaluate(physical, mapped.length === 0 ? null : mapped, asked);
  if (isRejection(res) || res.rows === undefined) return res;
  const back = new Map([...here.values()].map((d) => [d.physical, d.name] as const));
  return { ...res, rows: res.rows.map((r) => renameRowSlots(r, back, slots)) };
}

/**
 * The same door for a FIND — the logical/physical translation `ask` owns, over
 * the one question only an engine can answer cheaply.
 *
 * WHY it is a second method and not a flag on `ask`: `ask` hands back rows and
 * a count, a find hands back a POSITION, and one function that returned either
 * would make every caller narrow a union to find out which question it had
 * asked. The translation itself is the same and stays a fast path: a table with
 * nothing derived at this cursor pays no map and no rewrite.
 */
export async function askFind(session: LiveSession,
  table: string,
  find: FindDoor,
  clauses: readonly PredicateClause[],
  options: FindOptions,
): Promise<FindResult | DataProviderRejection> {
  const physical = physicalTableOf(session, table);
  const slots = derivedSlotsOf(session, table);
  if (slots.size === 0) return find(physical, clauses.length === 0 ? null : clauses, options);
  const here = derivedAt(session, table);
  const slot = (field: string): string => here.get(field)?.physical ?? field;
  const asked: FindOptions = {
    ...options,
    columns: options.columns.map(slot),
    ...(options.sort !== undefined ? { sort: options.sort.map((k) => ({ ...k, field: slot(k.field) })) } : {}),
  };
  const mapped = clauses.map((c) => renameClauseFields(c, slot));
  const res = await find(physical, mapped.length === 0 ? null : mapped, asked);
  if (isRejection(res) || res.position === null) return res;
  const back = new Map([...here.values()].map((d) => [d.physical, d.name] as const));
  return { ...res, row: renameRowSlots(res.row, back, slots) };
}
