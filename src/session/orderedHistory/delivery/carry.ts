/**
 * CARRIERS: a recorded value read as what it is, or named as an issue.
 *
 * Flat values (a scalar, a list of scalars) are checked before they are
 * encoded, so a large input cannot make an unbounded wire draft. A cell, a
 * walk and a range with an end that leaves its value out are read field by
 * field from own data properties and built fresh, so nothing else on the
 * recorded objects rides along. Only the ordinary projection carries them; a
 * version-1 receiver never sees one (its flat reading refuses the marker, so
 * it is never handed the range with the marker stripped).
 */
import { readEnd } from '../../../data/index.js';
import { nativeEntries } from '../nativeEntries.js';
import { recordById } from '../../../log/log.js';
import type { OrderedHistory } from '../journal.js';
import type { OmissionReason } from '../sentence/actSentence.js';
import { byteLimit } from './bodies.js';

export type Act = NonNullable<ReturnType<OrderedHistory['at']>>;
export type Issue = OmissionReason;
export type Carried = { readonly value: unknown } | { readonly issue: Issue };

const finiteScalar = (value: unknown): boolean =>
  value === null || typeof value === 'boolean' || typeof value === 'string' ||
  (typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0));

/** Why a flat value cannot ride, or `undefined` when it can. */
export function flatValueIssue(value: unknown): Issue | undefined {
  if (typeof value === 'string' && value.length > byteLimit) return 'too-large';
  if (value === null || value === undefined) return;
  if (typeof value === 'number' && (!Number.isFinite(value) || Object.is(value, -0))) return 'unsupported-value';
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') return;
  if (!Array.isArray(value)) return 'unsupported-value';
  if (value.length > byteLimit) return 'too-large';
  let units = value.length;
  for (let index = 0; index < value.length; index++) {
    if (!Object.hasOwn(value, index)) return 'unsupported-value';
    const item: unknown = value[index];
    if (typeof item === 'string') units += item.length;
    else if (typeof item === 'number') {
      if (!Number.isFinite(item) || Object.is(item, -0)) return 'unsupported-value';
    } else if (item !== null && typeof item !== 'boolean') return 'unsupported-value';
    if (units > byteLimit) return 'too-large';
  }
}

export const flat = (value: unknown): Carried => {
  const issue = flatValueIssue(value);
  return issue ? { issue } : { value };
};

/** An own data property, read once; a getter is never run. */
const own = (value: object, key: string): PropertyDescriptor | undefined => Object.getOwnPropertyDescriptor(value, key);

const isPair = (value: unknown): value is readonly [unknown, unknown] =>
  Array.isArray(value) && value.length === 2 && Object.hasOwn(value, 0) && Object.hasOwn(value, 1);

/** One range end as it may ride — a scalar or `null`, or `{ exclusive: scalar }` built fresh — or `undefined`. */
function rangeEnd(item: unknown): { readonly end: unknown; readonly units: number } | undefined {
  // the marker's value as its one judgement read it (`readEnd`), never a second read of the object
  const read = readEnd(item);
  const marked = read?.exclusive === true;
  const value = marked ? read.value : item;
  if (!finiteScalar(value)) return undefined;
  return { end: marked ? { exclusive: value } : value, units: typeof value === 'string' ? value.length : 0 };
}

/** A range's two ends, built fresh, with the text they carry; or the issue. */
function rangeEnds(value: unknown): { readonly ends: readonly unknown[]; readonly units: number } | { readonly issue: Issue } {
  if (!isPair(value)) return { issue: 'unsupported-value' };
  const lo = rangeEnd(value[0]);
  const hi = rangeEnd(value[1]);
  if (lo === undefined || hi === undefined) return { issue: 'unsupported-value' };
  return { ends: [lo.end, hi.end], units: lo.units + hi.units };
}

/**
 * A RANGE WITH AN END THAT LEAVES ITS VALUE OUT, as what it is: `[lo, hi]`,
 * each end a scalar, `null`, or `{ exclusive: scalar }`. A range without one
 * rides as the flat value it always was ({@link flat}).
 */
export function intervalValue(value: unknown): Carried {
  const range = rangeEnds(value);
  if ('issue' in range) return range;
  return range.units > byteLimit ? { issue: 'too-large' } : { value: range.ends };
}

/**
 * A CELL'S VALUE as what it is: two sides, each a point (one scalar) or an
 * interval (`[lo, hi]`, either end a scalar, `null` for half-open, or one that
 * leaves its value out).
 */
export function cellValue(value: unknown): Carried {
  if (!isPair(value)) return { issue: 'unsupported-value' };
  let units = 0;
  const sides: unknown[] = [];
  for (const side of value) {
    const range = Array.isArray(side) ? rangeEnds(side) : finiteScalar(side) ? { ends: side, units: typeof side === 'string' ? side.length : 0 } : { issue: 'unsupported-value' as const };
    if ('issue' in range) return range;
    units += range.units;
    if (units > byteLimit) return { issue: 'too-large' };
    sides.push(range.ends);
  }
  return { value: sides };
}

/**
 * A NEIGHBOURHOOD'S VALUE as what it is: the walk's question (`seed`,
 * `derivation`, `hops`, and `to` on a path) with its answer (`ids`).
 */
export function neighbourhoodValue(value: object): Carried {
  const seed = own(value, 'seed'), derivation = own(value, 'derivation'), hops = own(value, 'hops'), to = own(value, 'to'), ids = own(value, 'ids');
  if (!seed || !finiteScalar(seed.value) || typeof derivation?.value !== 'string' || derivation.value.length > 64 ||
      !hops || !(hops.value === null || (Number.isSafeInteger(hops.value) && hops.value >= 0)) ||
      (to && !finiteScalar(to.value)) || !Array.isArray(ids?.value)) return { issue: 'unsupported-value' };
  const issue = flatValueIssue(ids.value) ?? (typeof seed.value === 'string' && seed.value.length > byteLimit ? 'too-large' : undefined);
  if (issue) return { issue };
  return { value: { seed: seed.value, derivation: derivation.value, hops: hops.value, ...(to && { to: to.value }), ids: [...ids.value as unknown[]] } };
}

/**
 * WHAT A CLEAR OF SEVERAL SELECTIONS CLEARED, as what it is: each selection's
 * view, kind and field, and a pair kind's two columns, built fresh from own data
 * properties (`CommitRecord.clears`).
 */
export function clearsValue(value: unknown): Carried {
  if (!Array.isArray(value) || value.length > byteLimit) return { issue: Array.isArray(value) ? 'too-large' : 'unsupported-value' };
  let units = 0;
  const entries: unknown[] = [];
  for (let index = 0; index < value.length; index++) {
    const entry: unknown = Object.hasOwn(value, index) ? value[index] : undefined;
    if (entry === null || typeof entry !== 'object') return { issue: 'unsupported-value' };
    const viewId = own(entry, 'viewId')?.value, kind = own(entry, 'kind')?.value, field = own(entry, 'field')?.value, fields = own(entry, 'fields');
    if (typeof viewId !== 'string' || typeof kind !== 'string' || typeof field !== 'string') return { issue: 'unsupported-value' };
    const pair = fields?.value;
    if (fields && !(isPair(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'string')) return { issue: 'unsupported-value' };
    units += viewId.length + kind.length + field.length + (fields ? (pair as readonly string[])[0]!.length + (pair as readonly string[])[1]!.length : 0);
    if (units > byteLimit) return { issue: 'too-large' };
    entries.push({ viewId, kind, field, ...(fields && { fields: [(pair as readonly string[])[0], (pair as readonly string[])[1]] }) });
  }
  return { value: entries };
}

/** The native record behind a commit act, when the journal row at `position` is that commit. */
export function recordAt(history: OrderedHistory, position: number, act: Act) {
  const row = nativeEntries.get(history)?.[position];
  return row?.kind === 'commit' && row.id === act.id ? recordById(history.session.log, row.id) : undefined;
}
