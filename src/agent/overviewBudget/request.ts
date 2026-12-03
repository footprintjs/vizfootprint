import { SURFACE_PART_NAMES } from '../surfaceParts.js';
import type { Cause, Refused } from './refusal.js';

export interface OverviewRequest {
  readonly of?: ReadonlySet<string>;
  readonly since?: string;
}

/** The request as the caller will make it, read only once the reader holds a grant. */
export type OverviewAsk = () => OverviewRequest | Refused;

const TAKES = ['of', 'since'];
const refused = (cause: Cause): Refused => ({ refused: cause });

/**
 * Opt-in input admission: only plain data is read, so no getter runs. What is
 * not a request is handed back as a cause, never as the caller's own text
 * (`./refusal.ts` prints it).
 */
export function readBudgetRequest(args: object, maxBytes: number): OverviewRequest | Refused {
  try {
    const proto = Object.getPrototypeOf(args);
    if (proto !== Object.prototype && proto !== null) return refused({ why: 'arguments' });
    const unlisted = Reflect.ownKeys(args).filter(key => key !== 'of' && key !== 'since');
    if (unlisted.length > 0) return refused({ why: 'unlisted', keys: unlisted, takes: TAKES });
    const since = Object.getOwnPropertyDescriptor(args, 'since');
    if (since && (!('value' in since) || typeof since.value !== 'string' || since.value.length > maxBytes)) {
      return refused({ why: 'since', maxLength: maxBytes });
    }
    const of = Object.getOwnPropertyDescriptor(args, 'of');
    if (!of) return since ? { since: since.value } : {};
    if (!('value' in of) || !Array.isArray(of.value)) return refused({ why: 'of' });
    const length = of.value.length;
    if (!Number.isSafeInteger(length) || length < 0) return refused({ why: 'of' });
    const names = new Set<string>();
    for (let index = 0; index < length; index++) {
      const part = Object.getOwnPropertyDescriptor(of.value, index);
      if (!part || !('value' in part) || typeof part.value !== 'string') return refused({ why: 'of' });
      if (!SURFACE_PART_NAMES.has(part.value)) return refused({ why: 'part', sent: part.value });
      names.add(part.value);
    }
    return { of: names, ...(since && { since: since.value }) };
  } catch {
    return refused({ why: 'arguments' });
  }
}
