import { missingPosition } from 'vizfootprint/data';
export { missingPosition };

/** A stock adapter retains the category cell beside its display name. Direct charts can supply just the name. */
export function missingSlot(name: unknown, datum: { readonly cell?: unknown }): boolean {
  return missingPosition(name) || ('cell' in datum && missingPosition(datum.cell));
}
