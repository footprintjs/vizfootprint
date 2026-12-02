import type { CommitRecord } from '../../../log/log.js';

type Scalar = null | boolean | number | string;
type WireValue = Scalar | Scalar[] | { values: Scalar[]; exclude?: boolean } | undefined;
type ValueIssue = { issue: 'unsupported' | 'too-large' };
type ValueProjection = { value: WireValue } | ValueIssue;

function scalar(input: unknown): input is Scalar {
  return input === null || typeof input === 'boolean' || typeof input === 'string' ||
    (typeof input === 'number' && Number.isFinite(input) && !Object.is(input, -0));
}

/** Copy only bounded own data slots so the page encoder never sees source objects. */
function flat(input: unknown, limit: number): ValueProjection {
  if (input === undefined || scalar(input)) {
    if (typeof input === 'string' && input.length > limit) return { issue: 'too-large' };
    return { value: input };
  }
  return Array.isArray(input) ? flatArray(input, limit) : { issue: 'unsupported' };
}

function flatArray(input: readonly unknown[], limit: number): { value: Scalar[] } | ValueIssue {
  const length = Object.getOwnPropertyDescriptor(input, 'length')?.value;
  if (typeof length !== 'number' || !Number.isSafeInteger(length) || length < 0) return { issue: 'unsupported' };
  if (length > limit) return { issue: 'too-large' };

  const values: Scalar[] = [];
  let units = 0;
  for (let index = 0; index < length; index++) {
    const slot = Object.getOwnPropertyDescriptor(input, index);
    if (!slot || !('value' in slot) || !scalar(slot.value)) return { issue: 'unsupported' };
    if (typeof slot.value === 'string') units += slot.value.length;
    if (units > limit) return { issue: 'too-large' };
    values.push(slot.value);
  }
  return { value: values };
}

export function projectValue(record: CommitRecord, value: unknown, kind: string, limit: number): ValueProjection {
  if (record.kind !== 'match' || kind !== 'select' || value === null || typeof value !== 'object' || Array.isArray(value)) {
    return flat(value, limit);
  }

  const items = Object.getOwnPropertyDescriptor(value, 'values');
  const exclude = Object.getOwnPropertyDescriptor(value, 'exclude');
  if (!items || !('value' in items) || !Array.isArray(items.value) ||
      (exclude && (!('value' in exclude) || typeof exclude.value !== 'boolean'))) return { issue: 'unsupported' };
  const projected = flatArray(items.value, limit);
  if ('issue' in projected) return projected;
  return { value: { values: projected.value, ...(exclude && { exclude: exclude.value as boolean }) } };
}
