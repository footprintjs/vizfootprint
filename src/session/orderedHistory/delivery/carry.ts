/**
 * CARRIERS: a recorded value read as what it is, or named as an issue.
 *
 * Flat values (a scalar, a list of scalars) are checked before they are
 * encoded, so a large input cannot make an unbounded wire draft. A cell and a
 * walk are read field by field from own data properties and built fresh, so
 * nothing else on the recorded objects rides along. Only the ordinary
 * projection carries a cell or a walk; a version-1 receiver never sees one.
 */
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

/**
 * A CELL'S VALUE as what it is: two sides, each a point (one scalar) or an
 * interval (`[lo, hi]`, either bound a scalar or `null` for half-open).
 */
export function cellValue(value: unknown): Carried {
  if (!Array.isArray(value) || value.length !== 2 || !Object.hasOwn(value, 0) || !Object.hasOwn(value, 1)) return { issue: 'unsupported-value' };
  let units = 0;
  const sides: unknown[] = [];
  for (const side of [value[0], value[1]] as unknown[]) {
    const items = Array.isArray(side) ? side : [side];
    if (Array.isArray(side) && (side.length !== 2 || !Object.hasOwn(side, 0) || !Object.hasOwn(side, 1))) return { issue: 'unsupported-value' };
    for (const item of items) {
      if (!finiteScalar(item)) return { issue: 'unsupported-value' };
      if (typeof item === 'string') units += item.length;
    }
    if (units > byteLimit) return { issue: 'too-large' };
    sides.push(Array.isArray(side) ? [side[0], side[1]] : side);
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

/** The native record behind a commit act, when the journal row at `position` is that commit. */
export function recordAt(history: OrderedHistory, position: number, act: Act) {
  const row = nativeEntries.get(history)?.[position];
  return row?.kind === 'commit' && row.id === act.id ? recordById(history.session.log, row.id) : undefined;
}
