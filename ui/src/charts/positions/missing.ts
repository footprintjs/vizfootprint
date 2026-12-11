/** A blank cell has no position. Zero, false and the literal category "null" are values. */
export function missingPosition(value: unknown): boolean {
  return value == null || Number.isNaN(value) || (typeof value === 'string' && value.trim() === '');
}

/** A stock adapter retains the category cell beside its display name. Direct charts can supply just the name. */
export function missingSlot(name: unknown, datum: { readonly cell?: unknown }): boolean {
  return missingPosition(name) || ('cell' in datum && missingPosition(datum.cell));
}
