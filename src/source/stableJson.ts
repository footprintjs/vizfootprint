/**
 * ONE STABLE TEXT FOR A VALUE — the text two equal values share, whatever
 * order their keys were written in.
 *
 * It sits beside the repository's one hash (`./hash.ts`) because every caller
 * either hashes this text or compares two of them: a compact analysis receipt (`../agent/`) and the
 * session's own comparisons (`../session/columnHistory/`). No folder that uses it owns it. A definition's
 * revision no longer reads it (4.0.0): it is the content name of `canonicalDefinitionText` (`../name/`).
 */

/**
 * A stable serialization: object keys in SORTED order, so two equal values
 * written in a different key order give one text. `undefined`-valued keys
 * are dropped, exactly as `JSON.stringify` drops them, so a key written and
 * left undefined never moves the text.
 */
export function stableJson(value: unknown): string {
  if (typeof value === 'function') return JSON.stringify(`[function ${value.name === '' ? 'anonymous' : value.name}]`);
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  const own = value as { toJSON?: unknown };
  // a value with its own `toJSON` (a Date in an inline row) serializes as JSON says it does, never as its empty own-key set
  if (typeof own.toJSON === 'function') return stableJson((own.toJSON as () => unknown).call(value));
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).filter((k) => record[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(record[k])}`).join(',')}}`;
}
