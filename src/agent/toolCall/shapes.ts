import type { CellValues } from '../../session/index.js';

/** One bound of a `filter` range as it arrives off the wire: a concrete value, or `null` (open-ended). */
type RawBound = number | string | null;

/**
 * Validate a raw `filter.range` array against the `FilterRange` shape
 * (mirrors `src/data`'s `IntervalBounds`, fire-time validated here since Mode
 * B cannot enforce per-verb shape ahead of the call): exactly two elements,
 * each a number, a string, or null; not both null (that is not "open-ended
 * both ways", it is malformed — `range: null` on the whole call is how a
 * model clears a filter); and non-null bounds must share a type — a
 * [number, string] pair is never a legal interval (see `IntervalClause` in
 * `src/data/types.ts`: numeric and date-string bounds never mix).
 */
export function isValidFilterRange(range: unknown): range is readonly [RawBound, RawBound] {
  if (!Array.isArray(range) || range.length !== 2) return false;
  const isBound = (v: unknown): v is RawBound => v === null || typeof v === 'number' || typeof v === 'string';
  const [lo, hi] = range as [unknown, unknown];
  if (!isBound(lo) || !isBound(hi)) return false;
  if (lo === null && hi === null) return false;
  if (lo !== null && hi !== null && typeof lo !== typeof hi) return false;
  return true;
}

/**
 * Validate ONE cell side (D30, fire-time — Mode B cannot enforce per-verb
 * shape ahead of the call): an array side must be a legal interval (the
 * `isValidFilterRange` rules verbatim — the two disciplines never fork);
 * anything else must be a plain JSON scalar (number/string/boolean/null —
 * `null` is a real IS-NULL constraint, never a per-side clear).
 */
/** A plain value a match list may carry — a string, number, boolean, or null (IS NULL). */
/**
 * Is this payload a walk QUESTION at all? A sentence when it is not, `null`
 * when it is (including when it is absent — a walk nobody asked for is the
 * default one).
 *
 * SHAPE only, and deliberately: which walks exist, which slots each one takes
 * and how far an ego walk may go are the session's laws
 * (`../session/neighbourhood.ts`, `walkRefusal`) — restating them here would
 * be two owners of one rule, and the agent would get whichever copy drifted
 * last. What this judges is what no session should have to: a `walk` that is
 * not an object, a `derivation` that is not a string, a `hops` that is not a
 * number — a payload, not a question.
 */
export function walkPayloadError(walk: unknown): string | null {
  if (walk === undefined) return null;
  if (walk === null || typeof walk !== 'object' || Array.isArray(walk)) {
    return 'walk must be an object naming the walk to run — { derivation }, plus hops for "ego" or to for "path"; omit it for one hop of "ego"';
  }
  const asked = walk as Record<string, unknown>;
  if (asked['derivation'] !== undefined && typeof asked['derivation'] !== 'string') return 'walk.derivation must be a string: "ego", "path" or "component"';
  if (asked['hops'] !== undefined && typeof asked['hops'] !== 'number') return 'walk.hops must be a number (1 or 2), and only an "ego" walk takes one';
  if (asked['to'] !== undefined && !isScalarValue(asked['to'])) return 'walk.to must be one plain value naming the node the path runs to (a string, number or boolean)';
  return null;
}

export function isScalarValue(v: unknown): boolean {
  return v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
}

export function isValidCellSide(side: unknown): side is CellValuesSide {
  if (Array.isArray(side)) return isValidFilterRange(side);
  return side === null || typeof side === 'number' || typeof side === 'string' || typeof side === 'boolean';
}

type CellValuesSide = NonNullable<CellValues>[number];

/** The whole cell payload: exactly two string fields + two valid sides (or values: null to clear). */
export function isValidCellFields(fields: unknown): fields is readonly [string, string] {
  return Array.isArray(fields) && fields.length === 2 && fields.every((f) => typeof f === 'string');
}
