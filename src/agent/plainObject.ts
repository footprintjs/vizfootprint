/**
 * ONE GUARD — "an object that is not `null` and not a list".
 *
 * The delta door (`./admitDelta.ts`), its overlay (`./narrow.ts`) and the
 * budgeted form (`./overviewBudget/consume.ts`) all ask this before they read
 * a field, so it has one owner and two call shapes.
 */
export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** The same guard, as the value or nothing. */
export const asPlainObject = (value: unknown): Record<string, unknown> | undefined => (isPlainObject(value) ? value : undefined);
