import { thrownWords } from '../failure.js';

/**
 * WHAT THE ADAPTER HANDS BACK, READ ONCE AND GUARDED. A value from outside may
 * be anything (a hostile Proxy, an object with no prototype, a BigInt), so
 * the checker reads it once, as it arrives, into plain data, and judges only
 * that data: a judge never touches an outside value and never throws.
 */

/** A value as text for a sentence: JSON where JSON prints it, else its text, else that it cannot be read. */
export function printed(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    try {
      return String(value);
    } catch {
      return 'a value that cannot be read as text';
    }
  }
}

/** One `context.report`, read once: the sentences it handed, or what it handed instead, in words. */
export type Report = { readonly sentences: readonly string[] } | { readonly not: string };

export function reportOf(warnings: unknown): Report {
  try {
    if (Array.isArray(warnings)) {
      const list: unknown[] = [...warnings];
      if (list.every((one) => typeof one === 'string' && one.length > 0)) return { sentences: list as string[] };
    }
    return { not: printed(warnings) };
  } catch (thrown) {
    return { not: `a list whose reading threw ${thrownWords(thrown)}` };
  }
}

/** One emission, read once: its kind (text in its encoding) and its keys, or what it was instead, in words. */
export type EmissionRead = { readonly kind: string; readonly keys: readonly string[] } | { readonly not: string };

export function emissionOf(emission: unknown): EmissionRead {
  try {
    if (typeof emission !== 'object' || emission === null) return { not: printed(emission) };
    const keys = Object.keys(emission);
    const encoding: unknown = (emission as { readonly encoding?: unknown }).encoding;
    const kind: unknown = typeof encoding === 'object' && encoding !== null ? (encoding as { readonly kind?: unknown }).kind : undefined;
    return typeof kind === 'string' ? { kind, keys } : { not: printed(emission) };
  } catch (thrown) {
    return { not: `an emission whose reading threw ${thrownWords(thrown)}` };
  }
}

/** A value's type, for a sentence: `null`, `undefined`, `a string`, `an object`. */
export function typeWords(value: unknown): string {
  if (value === null || value === undefined) return String(value);
  const type = typeof value;
  return `${/^[aeiou]/.test(type) ? 'an' : 'a'} ${type}`;
}
