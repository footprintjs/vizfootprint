import { readStoredRange } from '../../data/rangeEnd.js';
import { type ExprNode, verbatim, and, gt, gte, column, literal, lt, lte, or, not, isIn } from './peers.js';
import {
  executablePredicateSQL, type IntervalClause, readEnd, type CellSide, holdsExclusiveEnd,
  type MatchValue, type NeighbourhoodValue, pointValueFromWire,
} from '../../data/index.js';
import type { CauseClauseSpec } from '../../selection/index.js';
import type { FactoryOptions, NativeCauseMetadata } from './types.js';
import { clauseInterval, clausePoint, type SelectionClause } from './peers.js';
import type { Cause } from '../../cause/index.js';

/**
 * IS THIS A RANGE OF MOMENTS? The one reading of a stored range
 * (`../data/rangeEnd.ts` · `readStoredRange`): both ends documented dates, or
 * one with no bound on the other side.
 */
function readsAsMoments(bounds: unknown): boolean {
  return readStoredRange(bounds).reads === 'instant';
}

/**
 * A RANGE OF MOMENTS, AS The shared rule COMPARES IT. Mosaic's own factories
 * read a date string as a column name (`isBetween` → `asNode`) or, as a
 * literal, compare its text; neither is the comparison the data engines run
 * (each cell as the moment it is, by its column's own type, against each end
 * as its moment). So the predicate that stands on the live `Selection` is the
 * rule's own SQL, written by its one owner (`executablePredicateSQL`) and
 * handed to Mosaic verbatim: a coordinator's query keeps the rows the SQL
 * provider keeps for the same clause. No second comparison is written here.
 */
function momentsPredicate(field: string, bounds: unknown): ExprNode {
  return verbatim(executablePredicateSQL({ kind: 'interval', field, value: bounds as IntervalClause['value'] }));
}

/** Does this spec hold a range of moments — an interval, or a cell with such a side? Its predicate is then the rule's, not a factory's. */
export function holdsMoments(spec: CauseClauseSpec): boolean {
  if (spec.kind === 'interval') return spec.value !== null && readsAsMoments(spec.value);
  return spec.kind === 'cell' && spec.value !== null && spec.value.some((side) => Array.isArray(side) && readsAsMoments(side));
}

/**
 * A range with an END THAT LEAVES ITS VALUE OUT. `clauseInterval` is always
 * `isBetween` (both ends kept), so this is the real `and` over one real
 * comparison per present end — `gte`/`gt` low, `lte`/`lt` high — each value
 * through `literal`. One end alone is the real `and` of one, which renders it
 * unwrapped. A range of moments never comes here ({@link momentsPredicate}).
 */
function comparedEnds(field: string, bounds: readonly unknown[]): ExprNode {
  const lo = readEnd(bounds[0]);
  const hi = readEnd(bounds[1]);
  return and(
    ...(lo === null ? [] : [(lo.exclusive ? gt : gte)(column(field), literal(lo.value))]),
    ...(hi === null ? [] : [(hi.exclusive ? lt : lte)(column(field), literal(hi.value))]),
  );
}

/** One cell side through the real factory for its shape: an array side is `clauseInterval`, anything else `clausePoint`; a range of moments is the rule's own SQL. */
function cellSidePredicate(field: string, side: CellSide, opts: FactoryOptions): ExprNode {
  if (Array.isArray(side) && readsAsMoments(side)) return momentsPredicate(field, side);
  if (Array.isArray(side) && holdsExclusiveEnd(side)) return comparedEnds(field, side);
  // WHY `as never`: Mosaic's .d.ts types the extent as `[number, number]`; the call is proven
  // non-throwing for every side shape the judge admits (src/data/predicate.test.ts)
  const built = Array.isArray(side) ? clauseInterval(field, side as never, opts) : clausePoint(field, side, opts);
  // WHY `!`: the judge has already refused every side that would build without a predicate (an undefined side)
  return built.predicate!;
}

/** The IN-list of a match: every entry through the real `clausePoint`, the arms through the real `or`, the polarity through the real `not`. */
function matchPredicate(field: string, body: Exclude<MatchValue, null>, opts: FactoryOptions): ExprNode {
  const arms = body.values.map((v) => clausePoint(field, v, opts).predicate!); // same proof as cellSidePredicate
  const inList: ExprNode = arms.length === 0 ? literal(false) : arms.length === 1 ? arms[0]! : or(...arms);
  return body.exclude === true ? not(inList) : inList;
}

/**
 * The neighbourhood: the AND of two real `isIn` lists over ONE walked id set —
 * a row is kept when BOTH endpoint columns name a node in it, the induced ego
 * subgraph the chart draws. The list of literal nodes is built once and handed
 * to both arms, so the two arms cannot be lists of different things.
 *
 * WHY every id through `literal()`: `isIn` maps its arguments through Mosaic's
 * `asNode`, which reads a bare string as a COLUMN reference — a walked id is a
 * VALUE, so it is made a literal before the factory sees it.
 *
 * WHY `isIn` and not `clausePoint` (which the match arm above uses): a
 * neighbourhood's ids were MATERIALIZED by a walk, never typed by a person, so
 * the `IS NULL` fallback is not wanted, and `clausePoint`'s `isInDistinct`
 * null-handling would quietly rewrite one into an `IS NULL` that keeps every
 * row with a missing endpoint; a null that does reach the list renders the
 * literal `NULL`, which keeps no row. An empty set is the real `literal(false)`
 * — the same always-false an empty match keep-list already renders.
 */
function neighbourhoodPredicate(fields: readonly [string, string], body: Exclude<NeighbourhoodValue, null>): ExprNode {
  if (body.ids.length === 0) return literal(false);
  const ids = body.ids.map((id) => literal(id));
  return and(isIn(column(fields[0]), ids), isIn(column(fields[1]), ids));
}

/**
 * Build the real Mosaic clause for a spec the judge already admitted. Mosaic
 * has no compound point×interval or two-column-membership factory of its own,
 * and its one IN-list factory (`clausePoints`) renders a flat `IN (a, b)` with
 * no `exclude` polarity — a different byte from the `or`-of-`clausePoint`
 * spelling `CommitRecord.predicateSQL` is pinned to — so the cell, match and
 * neighbourhood clause literals are assembled here from genuine factory output; `meta.type` is an open string, so
 * `'cell'`/`'match'`/`'neighbourhood'` are legal. The cause
 * rides `meta` as a superset of `ClauseMetadata`: Mosaic's pre-aggregation
 * reads a clause's metadata by destructuring KNOWN fields only
 * (PreAggregator.js:192-206) and never enumerates or rejects unknown keys.
 */
export function nativeOf(spec: CauseClauseSpec, cause: Cause, opts: FactoryOptions): SelectionClause {
  let clause: SelectionClause;
  switch (spec.kind) {
    case 'point':
      // WHY through `pointValueFromWire`: the one-translation law — the judge read the wire's `null` the same way
      clause = clausePoint(spec.field, pointValueFromWire(spec.value), opts);
      break;
    case 'interval':
      // a range of moments has no `clauseInterval` either: the rule's own SQL, and NO `scales`/`bin` meta, so
      // Mosaic's pre-aggregation never answers this clause as a `BETWEEN` over the raw column, which it is not
      if (spec.value !== null && readsAsMoments(spec.value)) {
        clause = { meta: { type: 'interval' }, ...opts, value: spec.value, predicate: momentsPredicate(spec.field, spec.value) };
        break;
      }
      // an end that leaves its value out has no `clauseInterval`: the real comparisons, and NO `scales`/`bin`
      // meta, so Mosaic's pre-aggregation never answers this clause as the `BETWEEN` it is not
      if (spec.value !== null && holdsExclusiveEnd(spec.value)) {
        clause = { meta: { type: 'interval' }, ...opts, value: spec.value, predicate: comparedEnds(spec.field, spec.value) };
        break;
      }
      // WHY `as never`: Mosaic's .d.ts types the extent as `[number, number]`; the
      // call is proven non-throwing for every shape the spec accepts (predicate.test.ts)
      clause = clauseInterval(spec.field, spec.value as never, opts);
      break;
    case 'cell': {
      const predicate =
        spec.value === null
          ? null
          : and(cellSidePredicate(spec.fields[0], spec.value[0], opts), cellSidePredicate(spec.fields[1], spec.value[1], opts));
      clause = { meta: { type: 'cell' }, ...opts, value: spec.value, predicate };
      break;
    }
    case 'match': {
      const predicate = spec.value === null ? null : matchPredicate(spec.field, spec.value, opts);
      clause = { meta: { type: 'match' }, ...opts, value: spec.value, predicate };
      break;
    }
    case 'neighbourhood': {
      const predicate = spec.value === null ? null : neighbourhoodPredicate(spec.fields, spec.value);
      clause = { meta: { type: 'neighbourhood' }, ...opts, value: spec.value, predicate };
      break;
    }
  }
  // the factory's own meta (its `type` is the kind already) with the cause laid on top
  const meta: NativeCauseMetadata = { ...clause.meta, type: spec.kind, cause };
  return { ...clause, meta };
}
