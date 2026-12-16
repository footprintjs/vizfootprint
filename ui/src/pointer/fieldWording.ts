import { rowIdText } from 'vizfootprint/def';
import { numberText } from '../primitives/amount.js';

/** Presentation for one step. Never changes the field used by a tool or the record. */
export interface FieldWording {
  /** Display label for a step that refers to one field. */
  readonly fieldLabel?: string;
  /** The view's verified unique row key. Omit on other fields. */
  readonly rowField?: string;
}

export function fieldName(field: string, wording?: FieldWording): string {
  const label = wording?.fieldLabel;
  return typeof label === 'string' && label.trim() ? label : field;
}

/** A requested row count is meaningful only for IDs on a known key.
 * Match the locator's row identity, including aliases such as 1 and '1'. */
export function rowWords(field: string, values: readonly unknown[], wording?: FieldWording): string | undefined {
  if (wording?.rowField !== field || !values.length) return undefined;
  const ids = new Set<string>();
  for (const value of values) {
    const id = rowIdText(value);
    if (id === undefined) return undefined;
    ids.add(id);
  }
  return ids.size === 1 ? '1 row' : numberText(ids.size) + ' rows';
}
