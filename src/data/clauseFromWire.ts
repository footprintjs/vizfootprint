/**
 * clauseFromWire — the ONE reading of a commit's wire triple as a clause.
 *
 * A `PredicateClause` is the shape this folder EVALUATES. It is not the shape
 * a commit CARRIES. A commit carries a flat triple — `{kind, field, value}`
 * (plus `fields` for a cell or a neighbourhood) — and the two disagree in
 * four places:
 *
 *   - a `match`'s list and polarity ride INSIDE `value` as a
 *     {@link MatchValueBody}; the clause carries `values`/`exclude` as sibling
 *     fields of its own;
 *   - a `cell`'s `field` is a DISPLAY label (`"price × category"`), never a
 *     column; the authoritative pair rides `fields`;
 *   - a `neighbourhood`'s walked `ids` ride INSIDE `value`, beside the seed,
 *     derivation and hops that produced them — the clause keeps only the
 *     `ids`, as a match keeps only its `values`, and its `field` is a display
 *     label too (`"source ↔ target"`);
 *   - "cleared" is ONE spelling on the wire — `null`, for every kind — and it
 *     is not the clause tier's, which keeps Mosaic's own three-way point split
 *     (`undefined` clears, `null` is a real IS NULL). This function is where
 *     the two meet, and {@link pointValueFromWire} is that one line.
 *
 * Reading a triple is therefore a real translation with real rules, and until
 * now the library kept it to itself — so every consumer that held a commit and
 * wanted to know which rows it selects had to write the rules again. A second
 * evaluator over one agreed clause shape can only differ in speed; a second
 * TRANSLATION can disagree about what a triple MEANS, silently, and the answer
 * on screen would be the one nobody tested. That is the half this function
 * closes (`ui/src/adapter/README.md`, Law 3 — the fix is the door, not the
 * helper).
 *
 * ```ts
 * import { clauseFromWire, matchesClause } from 'vizfootprint/data';
 *
 * const c = session.log.records.at(-1)!;                       // a landed commit
 * const clause = clauseFromWire(c.kind, c.field, c.value, c.fields);
 * rows.filter((row) => matchesClause(row, clause));            // the rows it selects
 * ```
 *
 * TOTAL, and cleared is the only fallback. Every input answers — the function
 * never throws and never returns `undefined`. A value the wire's declared shape
 * does not cover (a match body that is not an object, a cell or interval value
 * that is not a pair, a neighbourhood body carrying no id list, a cell or
 * neighbourhood whose `fields` never arrived) — and a KIND this version has no
 * reading for, the one shape a newer build's log can hand an older reader —
 * reads as CLEARED,
 * which keeps every row. That is this library's standing answer to a wire it
 * cannot read: keep-all is the only honest fallback, because narrowing on a
 * value nobody can interpret would drop rows for a reason no one could state.
 *
 * It does NOT compile. `matchesClause` interprets the clause it returns, once
 * per row; a consumer over a hot table (a chart re-folding 90k rows per frame)
 * compiles the same clause into a closure instead. Two evaluators over ONE
 * clause differ only in speed, which is why the compiler is deliberately not
 * here — see `ui/src/contract/selection.ts`, which builds its compiled
 * predicate from exactly this translation.
 */

import type {
  CellSide,
  IntervalBounds,
  IntervalClause,
  MatchValueBody,
  NeighbourhoodValueBody,
  PointClause,
  PredicateClause,
} from './types.js';
// the door rule for one range end: a pair holding an end it refuses is not a range this reader can read
import { endIssue } from './rangeEnd.js';

/** The five selection kinds a commit's wire triple can carry. */
export type WireClauseKind = 'point' | 'interval' | 'match' | 'cell' | 'neighbourhood';

/**
 * The shape split {@link CellSide} documents: an array side IS the interval
 * side. (A typed wrapper over `Array.isArray` — the built-in's `any[]`
 * predicate cannot narrow a union that contains `string` cleanly.)
 */
function isIntervalSide(side: CellSide): side is IntervalBounds<number> | IntervalBounds<string> {
  return Array.isArray(side);
}

/**
 * A two-element wire pair — the shape BOTH an interval's bounds and a cell's
 * side tuple arrive in. Anything else in that slot is not a pair this library
 * can read, and the caller answers CLEARED rather than narrowing on it.
 */
function isPair(value: unknown): value is readonly [unknown, unknown] {
  return Array.isArray(value) && value.length === 2;
}

/**
 * Lift ONE side of a cell into the clause the point/interval arms already
 * handle: an array side is an interval, anything else is a point (see
 * {@link CellSide}). The cell's semantics are therefore single-sourced — the
 * same numeric/string discipline, half-open included, and the same three-way
 * point split.
 *
 * Exported because it is the other half of this translation: a consumer that
 * compiles a cell's two sides SEPARATELY (as the ui contract tier does, to keep
 * the per-row work out of the loop) would otherwise restate "an array side is
 * an interval" in its own words — one rule, two spellings, two answers.
 */
export function cellSideClause(field: string, side: CellSide): PointClause | IntervalClause {
  return isIntervalSide(side)
    ? { kind: 'interval', field, value: side }
    : { kind: 'point', field, value: side };
}

/**
 * A point's WIRE value, as the clause tier reads it — the one line where the
 * two spellings of "cleared" meet.
 *
 * The wire has one: `null`, whatever the kind (`../branches/fold.ts`'s
 * `isClearedSelection`, and `../session/README.md` beside law 6 for why —
 * `undefined` does not survive JSON, so a log that meant it came back meaning
 * something else). The clause tier has Mosaic's own: `undefined` clears a
 * point, `null` is a real IS NULL. A `null` inside a COMPOUND — a cell side, a
 * value in a match list — never passes through here, because there the null is
 * a value in a clause and not the clause itself.
 *
 * Both readers of a point triple call this: {@link clauseFromWire} below, and
 * every selection port's `clause()` — the shared judge in
 * `src/selection/judge.ts` and the Mosaic adapter's `nativeOf` — which mint
 * the live clause the same commit lands on. Two translations of one rule
 * would be two answers, and the two doors of a single act would disagree
 * about whether it cleared.
 */
export function pointValueFromWire(value: unknown): unknown {
  return value === null ? undefined : value;
}

/**
 * Read a commit's wire triple as the clause it means, or `null` when it means
 * "no filter" (see the header: cleared is the one fallback, and the only shape
 * `PredicateClause` has no room for).
 *
 * `fields` rides with the two-column kinds — `cell` and `neighbourhood` — and
 * is the authoritative pair; without it either is cleared rather than guessed
 * at from its display label.
 */
export function clauseFromWire(
  kind: WireClauseKind,
  field: string,
  value: unknown,
  fields?: readonly [string, string],
): PredicateClause | null {
  switch (kind) {
    case 'point':
      // the wire's `null` is CLEARED (one spelling, every kind); the clause tier's own three-way
      // split — `undefined` cleared, `null` a real IS NULL, else equality — is what it reads as
      return { kind: 'point', field, value: pointValueFromWire(value) };
    case 'interval':
      // a pair of readable ends is the bounds verbatim (half-open, left-out and ISO-string ends included);
      // anything else — a pair with an end the door would refuse among them — is cleared
      return { kind: 'interval', field, value: isPair(value) && value.every((end) => endIssue(end) === null) ? (value as IntervalBounds<number> | IntervalBounds<string>) : null };
    case 'match': {
      // the list and its polarity ride INSIDE the value; a body without a list is not a list to test against
      const values = listOnBody(value, 'values');
      if (values === undefined) return null;
      const body = value as Partial<MatchValueBody>;
      return { kind: 'match', field, values, ...(body.exclude === true ? { exclude: true } : {}) };
    }
    case 'cell':
      // `field` here is the display label ("price × category") — never a column, so a cell
      // whose pair never arrived is cleared rather than split out of its own words
      if (fields === undefined) return null;
      return { kind: 'cell', fields, value: isPair(value) ? (value as readonly [CellSide, CellSide]) : null };
    case 'neighbourhood': {
      // the endpoint pair is authoritative here too: `field` is the joint label ("source ↔ target")
      if (fields === undefined) return null;
      // the WALKED ids are the predicate; the seed, derivation and hops ride beside them as the
      // question that produced them, and a body carrying no set is not a set to test membership in
      const ids = listOnBody(value, 'ids');
      if (ids === undefined) return null;
      return { kind: 'neighbourhood', fields, ids };
    }
    default: {
      // WHY an arm at all, when the switch above is exhaustive over the declared union: `kind`
      // is the one slot that GROWS, and a triple written by a newer build reaches this typed
      // door as a plain JSON string. Keep-all is the header's standing answer to a wire this
      // version cannot read — never a fall off the end, which would hand back `undefined` and
      // break the row loop the header's own example shows.
      // The `never` binding keeps the compiler's pin: a declared kind that loses its arm lands
      // here as something other than `never` and fails the build.
      const unreadKind: never = kind;
      void unreadKind;
      return null;
    }
  }
}

/**
 * The list a wire body carries under `key`, or `undefined` when the value is
 * not a body with that list — the ONE shape a match's `values` and a
 * neighbourhood's `ids` both arrive in, so "what counts as a body" is decided
 * once rather than once per kind.
 */
function listOnBody(value: unknown, key: 'values' | 'ids'): readonly unknown[] | undefined {
  if (value === null || typeof value !== 'object') return undefined;
  const list = (value as Record<string, unknown>)[key];
  return Array.isArray(list) ? (list as readonly unknown[]) : undefined;
}

/**
 * The QUESTION a neighbourhood commit recorded, read from its wire value — the
 * walk's `seed`, `derivation` and `hops` beside the `ids`
 * ({@link NeighbourhoodValueBody}), or `null` when the value carries no walked
 * list at all (the same CLEARED fallback {@link clauseFromWire} gives it).
 *
 * WHY this door exists beside the clause one: `clauseFromWire` keeps only the
 * PREDICATE (the ids), because that is all a row filter needs — but a chip, a
 * commit-log line and a chart that highlights the seed all need the question,
 * and each of them was writing the same three defaults by hand. This is the
 * one place they are written.
 *
 * Every slot is answered: an absent `seed` reads as `null` (UNNAMED, never a
 * node key), an unreadable `derivation` as this version's own `'ego'`, an
 * unreadable `hops` as `1`. A derivation another build minted is passed
 * through verbatim — it still selects by its recorded ids.
 *
 * THE WHOLE QUESTION RIDES THROUGH (R5), so a saved picture re-asks the walk it
 * saved rather than the one this door defaults to: a `hops` of `null` is
 * carried as `null` (a `'path'` walk that found no path answered that, and "no
 * path" is not "one hop"), and a `to` is carried when the body has one (the
 * `'path'` walk's far end). A body with no `to` gets no `to` key at all, so an
 * `'ego'` body is byte-identical to the one this door has always answered.
 *
 * ```ts
 * const c = session.log.records.at(-1)!;                  // a landed walk
 * const walk = neighbourhoodValueFromWire(c.value);       // { seed, derivation, hops, to?, ids } | null
 * ```
 */
export function neighbourhoodValueFromWire(value: unknown): NeighbourhoodValueBody | null {
  const ids = listOnBody(value, 'ids');
  if (ids === undefined) return null;
  const body = value as Partial<NeighbourhoodValueBody>;
  return {
    seed: body.seed ?? null,
    derivation: typeof body.derivation === 'string' ? body.derivation : 'ego',
    // `null` is an ANSWER ("no path"), so it rides through; anything unreadable is this door's own `1`
    hops: typeof body.hops === 'number' || body.hops === null ? body.hops : 1,
    // the ids above already proved this is an object, so the `in` needs no shape guard of its own
    ...('to' in body ? { to: body.to } : {}),
    ids,
  };
}
