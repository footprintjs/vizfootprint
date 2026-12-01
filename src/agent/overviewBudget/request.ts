import { SURFACE_PART_NAMES } from '../surfaceParts.js';

export interface OverviewRequest {
  readonly of?: ReadonlySet<string>;
  readonly since?: string;
}

/** Opt-in input admission keeps arbitrary strings and accessors out of refusal details. */
export function readBudgetRequest(args: object, maxBytes: number): OverviewRequest | undefined {
  try {
    const proto = Object.getPrototypeOf(args);
    if (proto !== Object.prototype && proto !== null) return undefined;
    if (Reflect.ownKeys(args).some(key => key !== 'of' && key !== 'since')) return undefined;
    const since = Object.getOwnPropertyDescriptor(args, 'since');
    if (since && (!('value' in since) || typeof since.value !== 'string' || since.value.length > maxBytes)) {
      return undefined;
    }
    const of = Object.getOwnPropertyDescriptor(args, 'of');
    if (!of) return since ? { since: since.value } : {};
    if (!('value' in of) || !Array.isArray(of.value)) return undefined;
    const length = of.value.length;
    if (!Number.isSafeInteger(length) || length < 0) return undefined;
    const names = new Set<string>();
    for (let index = 0; index < length; index++) {
      const part = Object.getOwnPropertyDescriptor(of.value, index);
      if (!part || !('value' in part) || !SURFACE_PART_NAMES.has(part.value)) return undefined;
      names.add(part.value);
    }
    return { of: names, ...(since && { since: since.value }) };
  } catch {
    return undefined;
  }
}
