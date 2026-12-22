import { isPlainDate } from '../../data/index.js';
import { copyRange, newRangeIssue } from '../../data/rangeEnd.js';
import { walksOffered } from '../../session/walkNames.js';

/**
 * WHAT IS WRONG WITH A RAW `filter.range`, in words, or `null` when it is a
 * range the `FilterRange` shape holds, judged here at fire time since Mode B
 * cannot enforce per-verb shape ahead of the call. The rule is the library's
 * ONE rule for a NEW act's range (`src/data/rangeEnd.ts` · `newRangeIssue`, the
 * rule the session's door asks too), asked of the copy `copyRange` reads once: exactly two ends;
 * each a finite number, a documented ISO 8601 date string, `null` (no bound on
 * that side) or `{ "exclusive": v }` (leave `v` itself out); not both null;
 * one kind for both; the low end not above the high end. What is this door's
 * alone is the wire: a call arrives as JSON, so a date OBJECT is never a
 * model's end, and is named as one.
 */
export function filterRangeIssue(range: unknown): string | null {
  const copy = copyRange(range);
  if (!copy.ok) return copy.issue;
  const issue = newRangeIssue(copy.range);
  if (issue !== null) return issue;
  // the copy, never the caller's range again: it holds the ends this door just judged
  const at = copy.range.findIndex((end) => isPlainDate(end) || (end !== null && typeof end === 'object' && isPlainDate((end as { exclusive?: unknown }).exclusive)));
  return at < 0 ? null : `${at === 0 ? 'the low end' : 'the high end'} holds a date object, which is neither a number nor an ISO date string`;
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
 * number — a payload, not a question. `directed` is whether this dashboard
 * declares a direction, so the names it lists are the ones the menu offers.
 */
export function walkPayloadError(walk: unknown, directed = false): string | null {
  if (walk === undefined) return null;
  if (walk === null || typeof walk !== 'object' || Array.isArray(walk)) {
    return 'walk must be an object naming the walk to run — { derivation }, plus hops for "ego" or to for "path"; omit it for one hop of "ego"';
  }
  const asked = walk as Record<string, unknown>;
  if (asked['derivation'] !== undefined && typeof asked['derivation'] !== 'string') {
    const names = walksOffered(directed).map((name) => `"${name}"`);
    return `walk.derivation must be a string: ${names.slice(0, -1).join(', ')} or ${names.at(-1)}`;
  }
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
