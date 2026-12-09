import { endIssue, readEnd } from '../../data/index.js';

/**
 * WHAT IS WRONG WITH A RAW `filter.range`, in words, or `null` when it is a
 * range the `FilterRange` shape holds (`src/data`'s `IntervalBounds`, judged
 * here at fire time since Mode B cannot enforce per-verb shape ahead of the
 * call): exactly two ends; each a number, an ISO date string, `null` (no bound
 * on that side) or `{ "exclusive": v }` (leave `v` itself out) holding a
 * number or a string; not both null (that is not "open-ended both ways", it is
 * malformed — `range: null` on the whole call is how a model clears a filter);
 * and the ends that hold a value hold ONE kind — a number beside a date is
 * never a legal interval (see `IntervalClause` in `src/data/types.ts`).
 *
 * An end's own faults (a marker with another or an extra key, a marker holding
 * `null`, an object or an array) are the library's door rule, asked here
 * (`endIssue`) and read through its one reader (`readEnd`), never a second
 * reading of the marker.
 */
export function filterRangeIssue(range: unknown): string | null {
  if (!Array.isArray(range) || range.length !== 2) return 'it is not a pair of two ends';
  const kinds = new Set<string>();
  for (const [at, end] of [range[0], range[1]].entries()) {
    const name = at === 0 ? 'the low end' : 'the high end';
    const issue = endIssue(end);
    if (issue !== null) return `${name}: ${issue}`;
    const value = readEnd(end)?.value;
    if (value === undefined) continue;
    if (typeof value !== 'number' && typeof value !== 'string') return `${name} holds ${typeof value === 'boolean' ? String(value) : 'a date object'}, which is neither a number nor an ISO date string`;
    kinds.add(typeof value);
  }
  if (kinds.size === 0) return 'both ends are null';
  return kinds.size === 2 ? 'one end is a number and the other a date string' : null;
}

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

/** A plain value a match list may carry — a string, number, boolean, or null (IS NULL). */
export function isScalarValue(v: unknown): boolean {
  return v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
}

/**
 * WHAT IS WRONG WITH A RAW cell `values` (D30, fire-time — Mode B cannot
 * enforce per-verb shape ahead of the call), in words naming the side, or
 * `null` when it holds two sides. An array side must be a legal interval:
 * `filterRangeIssue`, the filter's own rule and words, an end that leaves its
 * value out included — the two disciplines never fork. Any other side must be
 * a plain JSON scalar (number/string/boolean/null — `null` is a real IS-NULL
 * constraint, never a per-side clear). `values: null` (clear the cell) is the
 * caller's to read before asking.
 */
export function cellValuesIssue(values: unknown): string | null {
  if (!Array.isArray(values) || values.length !== 2) return 'values is not a pair of two sides';
  for (const [at, side] of [values[0], values[1]].entries()) {
    const name = at === 0 ? 'the x side' : 'the y side';
    if (Array.isArray(side)) {
      const issue = filterRangeIssue(side);
      if (issue !== null) return `${name}: ${issue}`;
    } else if (!isScalarValue(side)) {
      return `${name} is neither a plain value nor a [lo, hi] pair of range ends`;
    }
  }
  return null;
}

/** The whole cell payload: exactly two string fields + two valid sides (or values: null to clear). */
export function isValidCellFields(fields: unknown): fields is readonly [string, string] {
  return Array.isArray(fields) && fields.length === 2 && fields.every((f) => typeof f === 'string');
}
