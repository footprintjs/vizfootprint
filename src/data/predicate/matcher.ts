import { type ComparedEnd, type StoredRange, readStoredRange, instantOfValue, dateTimeOf, textOrder } from '../rangeEnd.js';
import { isSQLNull } from './literals.js';
import type { Row, PredicateClause } from '../types.js';
import { cellReader } from '../rowRecord.js';
import { isPlainDate, timeOf } from '../plainValue.js';
import { type Instant, compareInstants } from '../../derive/dates.js';
import { cellSideClause } from '../clauseFromWire.js';

/**
 * One end's test, decided once: absent tests nothing; kept is "not past it"
 * (`!(v < lo)`, the form every end was tested by before the marker); left out
 * is "strictly inside it" (`v > lo`). `order` places a row's value against the
 * end's: subtraction for numbers, {@link compareInstants} for moments.
 */
function endTest<T>(end: ComparedEnd<T> | null, side: 'low' | 'high', order: (v: T, bound: T) => number): ((v: T) => boolean) | null {
  if (end === null) return null;
  const bound = end.at;
  if (side === 'low') return end.exclusive ? (v) => order(v, bound) > 0 : (v) => !(order(v, bound) < 0);
  return end.exclusive ? (v) => order(v, bound) < 0 : (v) => !(order(v, bound) > 0);
}

const numberOrder = (v: number, bound: number): number => v - bound;
const keepsNone = (): boolean => false;

/**
 * THE MEMBERSHIP OF ONE IN-LIST — the set the memory engine asks per row, in
 * place of the list. `set` holds the list's entries that are values to the SQL
 * engine, under the Set's own SameValueZero (which is DuckDB's equality on
 * every value a list can carry: `0` and `-0` are one member, a string and a
 * number are two); `holdsNull` says whether an entry the engine reads as NULL
 * rode in the list ({@link isSQLNull}), because `NOT IN (…, NULL)` is never
 * TRUE and the exclude arm has to know.
 */
export interface Membership {
  readonly set: ReadonlySet<unknown>;
  readonly holdsNull: boolean;
}

/**
 * The membership of ONE list, built once and kept for as long as the list's
 * own array is alive. `matchesClause` is asked per ROW, and the question does
 * not change between rows — a match with 10,000 values over 20,598 rows cost
 * 185 ms when every row scanned the list (`bench/via/README.md`), and a
 * neighbourhood asks the same membership twice per row (once per endpoint) —
 * so the set is built outside the per-row call, once per array. TWO arms, ONE
 * membership: the match arm and the neighbourhood arm both ask here.
 *
 * Keyed by the ARRAY and not the clause object: the two doors that build a
 * clause from one commit (`clauseFromWire`, and a session's own live clause)
 * hand back different clause objects over the SAME borrowed array, and both
 * should meet the set the first of them built.
 *
 * THE BORROW LAW this rests on: a `values` or `ids` array is minted once and
 * never mutated after — a walk's recorded answer, a travel's folded near
 * values (`../session/session.ts` · `nearValues`, `travelByIdentity`, both a
 * fresh array), the log's deep-frozen record. The session's live clause is
 * built over the RECORD's array, never the dispatcher's (`session.ts` ·
 * `doProbe`), so a caller that keeps mutating the array it passed changes
 * nothing. A hand-built clause must build a NEW array rather than push into a
 * live one: the set is read ONCE per array; a later push would be seen by
 * `resolvePredicateSQL` (which re-reads the array) and not by this filter,
 * and one clause would have two readings.
 *
 * WHY NULL entries are dropped from the set and remembered beside it: SQL's
 * `IN (NULL)` is never TRUE, so the renderers keep no row for one — a Set
 * carrying `null` would instead keep every row whose value is missing, which
 * is the very hazard `../session/neighbourhood.ts`'s walk refuses at the
 * producer; and the same is true of NaN and ±Infinity, which `literalToSQL`
 * renders as `NULL` too. A `Date` cell is a member by its moment as well, which
 * the set alone cannot say: {@link holderOf}.
 */
const memberships = new WeakMap<readonly unknown[], Membership>();

export function membershipOf(list: readonly unknown[]): Membership {
  const known = memberships.get(list);
  if (known !== undefined) return known;
  const set = new Set<unknown>();
  let holdsNull = false;
  for (const entry of list) {
    if (isSQLNull(entry)) holdsNull = true;
    else set.add(entry);
  }
  const built: Membership = { set, holdsNull };
  memberships.set(list, built);
  return built;
}

/** The moments each list names, worked out once per list and only when a `Date` cell asks. */
const momentsOfLists = new WeakMap<readonly unknown[], ReadonlySet<number>>();

function momentsOf(list: readonly unknown[]): ReadonlySet<number> {
  const known = momentsOfLists.get(list);
  if (known !== undefined) return known;
  const moments = new Set(list.map(dateTimeOf).filter((time): time is number => time !== null));
  momentsOfLists.set(list, moments);
  return moments;
}

/** A cell that is a `Date`. The type is asked first, so a column of text or numbers pays one comparison. */
const isDateCell = (cell: unknown): cell is Date => typeof cell === 'object' && isPlainDate(cell);

/** Does the list hold this cell? By value, and a `Date` cell by the moment it is. */
function holderOf(list: readonly unknown[]): (cell: unknown) => boolean {
  const { set } = membershipOf(list);
  return (cell) => set.has(cell) || (isDateCell(cell) && momentsOf(list).has(timeOf(cell)));
}

/**
 * Evaluate a clause against one row IN-PROCESS (the memory engine's actual
 * filter — `resolvePredicateSQL` above is the honest SQL text, this is the
 * real work). Semantics mirror the resolved SQL exactly:
 *   - cleared (`clause === null`, or a point/interval clause whose own value
 *     clears it) matches every row;
 *   - point `IS NULL` matches `row[field] == null` (null OR undefined —
 *     SQL NULL has no undefined/missing distinction) and an invalid `Date`,
 *     which lands as NULL ({@link isSQLNull});
 *   - point `IN (v)` uses strict JS equality — documented simplification: no
 *     SQL-style implicit type coercion between e.g. `"5"` and `5`;
 *   - A `Date` CELL IS A MOMENT, in every arm that compares one value: a point,
 *     a list, a cell side, a walk. A value names it when it names the same
 *     moment (`./rangeEnd.ts` · `dateTimeOf`): a `Date`, or ISO text, which is
 *     what a saved record holds a `Date` as. A TEXT cell is compared as text,
 *     so no `Date` names one. Measured against DuckDB, with the places the two
 *     engines differ (engineInvariant.test.ts);
 *   - an interval's two ends are read as the record holds them (`./rangeEnd.ts`
 *     · `readStoredRange`): a NUMBER range keeps only number rows; a range of
 *     MOMENTS keeps a row whose value is a moment — a documented ISO date
 *     string or a real `Date` — compared as an instant, never as text, the
 *     same reading `momentRangeSQL` renders; a range of TEXT recorded before that
 *     rule keeps string rows compared as text (`textSQL`); `[null, null]`
 *     keeps every row, `(TRUE)`; any other shape keeps none, `(FALSE)`;
 *   - match `IN (...)` / `NOT IN (...)` is SQL's own three-valued answer over
 *     ONE set built per list ({@link membershipOf}, SameValueZero — DuckDB's
 *     equality on every value a list can carry, and no coercion either). The
 *     odd values — NaN, ±Infinity, null, undefined — are NULL to the engine in
 *     the list AND in the row ({@link isSQLNull}): `IN (…)` keeps a row only
 *     when its value is a member, so a NULL entry keeps no row and a NULL row
 *     is kept by no list; `NOT IN (…)` keeps a row only when its value is NOT
 *     NULL, is no member, and the list holds no NULL — `NULL NOT IN (1)` and
 *     `2 NOT IN (1, NULL)` are both NULL, never TRUE. Measured against a real
 *     DuckDB (engineInvariant.test.ts): the two engines answer alike on every
 *     one. An EMPTY list is the renderer's rule, untouched: `(FALSE)` keeps
 *     nothing, `(TRUE)` keeps everything, NULL rows included.
 *   - a NEIGHBOURHOOD keeps a row when BOTH endpoint columns hold one of the
 *     walked ids (the AND its SQL renders — the induced ego subgraph); an
 *     empty id set keeps nothing, and "no filter" is the absent clause, never
 *     an empty set. A nullish endpoint is kept by NO neighbourhood, even one
 *     whose recorded set carries a null: `IN (NULL)` is not `IS NULL`. Its
 *     `ids` array is read ONCE per array (the borrow law at `membershipOf`);
 *   - a HALF-OPEN interval (one bound `null`) only tests the side that is
 *     present — `[150, null]` matches every row `>= 150`, `[null, hi]` every
 *     row `<= hi` — never a fabricated opposite bound; an end that leaves
 *     its value out (`{ exclusive: v }`) tests `> v` / `< v` instead.
 */
// every cell is read by the reading law (./rowRecord.ts): a name `Object.prototype` carries is a cell only when the row owns it
export function matchesClause(row: Row, clause: PredicateClause | null): boolean {
  return clauseMatcher(clause)(row);
}

const keepsEvery = (): boolean => true;

/**
 * {@link matchesClause} decided once: the clause's test as a function of the
 * row, each column's reader chosen up front (`./rowRecord.ts` · `cellReader`),
 * so a walk over many rows does not decide the clause or the reading law again
 * per row. The ONE implementation of the arms; `matchesClause` is this, asked
 * for one row.
 */
export function clauseMatcher(clause: PredicateClause | null): (row: Row) => boolean {
  if (clause === null) return keepsEvery;
  switch (clause.kind) {
    case 'point': {
      const { value } = clause;
      if (value === undefined) return keepsEvery; // cleared
      const read = cellReader(clause.field);
      if (value === null) {
        // an object that is NULL to the engine is an invalid `Date`
        return (row) => {
          const v = read(row);
          return v == null || (typeof v === 'object' && isSQLNull(v));
        };
      }
      let moment: number | null | undefined; // read from the value when the first `Date` cell asks
      return (row) => {
        const v = read(row);
        if (v === value) return true;
        if (!isDateCell(v)) return false;
        if (moment === undefined) moment = dateTimeOf(value);
        return timeOf(v) === moment;
      };
    }
    case 'interval': {
      const bounds = clause.value;
      if (bounds === null) return keepsEvery; // cleared
      // the stored range as it reads (`./rangeEnd.ts` · `readStoredRange`), the reading the SQL asks too
      const stored: StoredRange = readStoredRange(bounds);
      if (stored.reads === 'every') return keepsEvery;
      if (stored.reads === 'nothing' || stored.reads === 'malformed') return keepsNone;
      const read = cellReader(clause.field);
      if (stored.reads === 'instant') {
        // a moment against moments: the cell read by the same reader as the ends, a cell that is not one kept by no range
        const above = endTest<Instant>(stored.lo, 'low', compareInstants) ?? keepsEvery;
        const below = endTest<Instant>(stored.hi, 'high', compareInstants) ?? keepsEvery;
        return (row) => {
          const at = instantOfValue(read(row));
          return at !== null && above(at) && below(at);
        };
      }
      if (stored.reads === 'text') {
        // a range recorded before the rule for two ends: text against text, a cell that is not a string kept by no range
        const above = endTest(stored.lo, 'low', textOrder) ?? keepsEvery;
        const below = endTest(stored.hi, 'high', textOrder) ?? keepsEvery;
        return (row) => {
          const v = read(row);
          return typeof v === 'string' && above(v) && below(v);
        };
      }
      const above = endTest(stored.lo, 'low', numberOrder) ?? keepsEvery;
      const below = endTest(stored.hi, 'high', numberOrder) ?? keepsEvery;
      return (row) => {
        const v = read(row);
        if (typeof v !== 'number' || Number.isNaN(v)) return false; // no cross-type coercion
        return above(v) && below(v);
      };
    }
    case 'match': {
      // an EMPTY list is the renderer's own rule (`resolveMatchSQL`): keep matches nothing
      // (real FALSE, not "cleared"), exclude excludes nothing — every row kept, NULL rows too
      if (clause.values.length === 0) return clause.exclude === true ? keepsEvery : () => false;
      const { holdsNull } = membershipOf(clause.values);
      const holds = holderOf(clause.values);
      const read = cellReader(clause.field);
      // IN: the set holds no NULL entry, so a NULL row is a member of no list — `NULL IN (…)` is never TRUE
      if (clause.exclude !== true) return (row) => holds(read(row));
      // NOT IN: three-valued — a NULL in the list or in the row makes the whole test NULL, never TRUE
      if (holdsNull) return () => false;
      return (row) => {
        const v = read(row);
        return !isSQLNull(v) && !holds(v);
      };
    }
    case 'cell': {
      if (clause.value === null) return keepsEvery; // whole cell cleared -> matches everything
      const [vx, vy] = clause.value;
      // Both sides must hold (the AND) — each side DELEGATES via
      // `cellSideClause` to the existing arms, so the semantics stay
      // single-sourced (an array side is an interval with the full
      // half-open/no-coercion discipline; anything else is a point with
      // strict equality / IS NULL).
      const x = clauseMatcher(cellSideClause(clause.fields[0], vx));
      const y = clauseMatcher(cellSideClause(clause.fields[1], vy));
      return (row) => x(row) && y(row);
    }
    case 'neighbourhood': {
      // BOTH endpoints in the set — the AND the SQL renders, over the prebuilt set (which
      // carries no NULL id, so a missing endpoint is kept by no walk, exactly as `IN (NULL)`
      // keeps no row). The SAME membership the match arm asks: one law for the two IN-lists.
      const holds = holderOf(clause.ids);
      const from = cellReader(clause.fields[0]);
      const to = cellReader(clause.fields[1]);
      return (row) => holds(from(row)) && holds(to(row));
    }
  }
}
