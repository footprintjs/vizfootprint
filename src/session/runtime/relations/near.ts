import { isRejection, cellOf, type DataProvider, type EvaluateResult, type DataProviderRejection, type PredicateClause } from '../../../data/index.js';
import { foldGrown, type NearFold } from '../../nearFold.js';
import { messageOf } from '../../gapLedger.js';
import type { ReadRefusal } from '../../viewReadTypes.js';
import type { LiveSession } from '../state.js';
import type { TravelRecord } from './facts.js';
import { providerOf } from '../read/providers.js';

/**
 * The distinct values of each of `nears` over `table`'s rows under `clause` —
 * ONE engine ask with every near column projected, through the same door
 * every read takes (`ask`, so a derived source table answers under its act's
 * slot). A `null`/`undefined` near value is dropped: a null key joins
 * nothing, and SQL's `IN (NULL)` is never true.
 *
 * WHEN THE JOINT ASK IS REFUSED (or throws), each near column is asked on its
 * own, so each relation gets the answer it would get alone: one absent near
 * column (a formula not landed yet) is refused in the engine's words naming
 * it, and every other relation still travels. WHY not project only the
 * columns the table "has": the engine is the judge of what it can project
 * (the memory engine reads column names off its rows, so a declared column
 * the rows lack is refused there), and a guess made beside it could differ
 * from its answer. The extra asks are paid only when the joint one fails.
 */
export async function nearValues(session: LiveSession, table: string, clause: PredicateClause, nears: readonly string[], grow?: { readonly prev?: TravelRecord; readonly to: number; readonly marks: readonly number[] }): Promise<Map<string, NearFold | ReadRefusal>> {
  const provider = providerOf(session, table);
  /* v8 ignore next -- the act's own door read this table's columns through the same provider a moment ago (`effectiveColumnsOf`), so it resolves here too */
  if (provider === undefined) return new Map(nears.map((near) => [near, { rejected: `no provider for table "${table}"` }] as const));
  const joint = await nearScan(session, table, provider, clause, nears, grow);
  if (!('rejected' in joint) || nears.length === 1) return 'rejected' in joint ? new Map([[nears[0]!, joint]]) : joint;
  const out = new Map<string, NearFold | ReadRefusal>();
  for (const near of nears) {
    const alone = await nearScan(session, table, provider, clause, [near], grow);
    out.set(near, 'rejected' in alone ? alone : alone.get(near)!);
  }
  return out;
}

/** One engine ask projecting `nears`, folded per column — or the engine's refusal (or throw) in its own words, never thrown on. Every column's values and the count come from this one scan. */
export async function nearScan(session: LiveSession, table: string, provider: DataProvider, clause: PredicateClause, nears: readonly string[], grow?: { readonly prev?: TravelRecord; readonly to: number; readonly marks: readonly number[] }): Promise<Map<string, NearFold> | ReadRefusal> {
  let res: EvaluateResult | DataProviderRejection;
  try {
    // every landed row, never the cursor's extent (`ask`); on a stamped table the rows below `grow.to`, each with its position — read once, never kept
    res = await session.ask(table, provider, [clause], { mode: 'rows', columns: [...nears], ...(grow === undefined ? { extent: undefined } : { extent: grow.to, indices: true }) });
  } catch (error) {
    return { rejected: `the ${provider.engine} engine threw: ${messageOf(error)}` };
  }
  /* v8 ignore next -- every provider's reject() (memory/wasm/server, src/data/*Provider.ts) always supplies a `detail`; `res.reason` fallback is unreachable via the public API */
  if (isRejection(res)) return { rejected: res.detail ?? res.reason, rejection: res };
  /* v8 ignore next -- the ask is `{ mode: 'rows' }`, and every shipped provider sets `.rows` in that mode; the `?? []` fallback is unreachable via the public API */
  const rows = res.rows ?? [];
  const out = new Map<string, NearFold>();
  for (const near of nears) {
    /* v8 ignore next -- asked with `indices: true`, every shipped provider answers them (`../../../data/types.ts` · `EvaluateResult.indices`); without them the fold is the plain one, read whole at every position, never a throw */
    if (grow !== undefined && res.indices !== undefined) {
      const prev = grow.prev?.near.get(near);
      out.set(near, foldGrown(prev === undefined || 'rejected' in prev ? undefined : prev, { at: res.indices, values: rows.map((r) => cellOf(r, near)) }, grow.to, grow.marks));
      continue;
    }
    const values = new Set<unknown>();
    for (const row of rows) {
      const v = cellOf(row, near);
      if (v !== null && v !== undefined) values.add(v);
    }
    out.set(near, { values: [...values], rows: res.count });
  }
  return out;
}
