import type { ChartDescriptionInput } from './types.js';

const MAX_DETAILS = 16;
/** The built-in details that name what the data holds. */
const NAMES_VALUES = new Set(['sortNotice', 'openMap']);
type Value = string | number | boolean;

/** Details carry printable facts. Never retain a custom renderer’s objects or invoke their getters. */
export function readDetails(
  input: Pick<ChartDescriptionInput, 'kind' | 'details'>, includeValues: boolean, text: (s: string) => string, omit: () => void,
): ChartDescriptionInput['details'] {
  // A renderer may put measured values in any detail, including a key.
  if (!includeValues && input.kind === 'custom') return undefined;
  try {
    const property = Object.getOwnPropertyDescriptor(input, 'details');
    if (!property) return undefined;
    const source: unknown = property.value;
    if ('value' in property && source === undefined) return undefined;
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      omit();
      return undefined;
    }
    const keys = Object.keys(source);
    if (keys.length > MAX_DETAILS) omit();
    const entries: [string, Value][] = [];
    for (const key of keys.slice(0, MAX_DETAILS)) {
      const descriptor = Object.getOwnPropertyDescriptor(source, key);
      if (!descriptor || !('value' in descriptor) || key.length > 160) {
        omit();
        continue;
      }
      const value: unknown = descriptor.value;
      if (value === undefined) continue;
      if (typeof value !== 'string' && typeof value !== 'boolean' && !(typeof value === 'number' && Number.isFinite(value))) {
        omit();
        continue;
      }
      const safe = !includeValues && NAMES_VALUES.has(key) ? 'unavailable' : value;
      entries.push([key, typeof safe === 'string' ? text(safe) : safe]);
    }
    return Object.fromEntries(entries);
  } catch {
    // Revocation during inspection leaves the rest of this chart readable.
    omit();
    return undefined;
  }
}
