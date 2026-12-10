// A field opts a view into a grid. A facet channel alone remains an ordinary binding.
export interface FacetDecl {
  readonly field: string;
  readonly columns?: number;
  readonly scales?: Readonly<Partial<Record<'x' | 'y', 'shared' | 'independent'>>>;
}

/** At most a four-by-four comparison: each cell owns a live chart, its axes and gesture handlers. */
export const MAX_FACETS = 16;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isFacetDecl(value: unknown): value is FacetDecl {
  if (!record(value) || typeof value.field !== 'string' || !value.field.trim()) return false;
  if (
    value.columns !== undefined &&
    (typeof value.columns !== 'number' ||
      !Number.isInteger(value.columns) ||
      value.columns < 1 ||
      value.columns > MAX_FACETS)
  )
    return false;
  return (
    value.scales === undefined ||
    (record(value.scales) &&
      Object.entries(value.scales).every(
        ([axis, mode]) => (axis === 'x' || axis === 'y') && (mode === 'shared' || mode === 'independent'),
      ))
  );
}

/** Seed the existing encoding fold once. Every subsequent rebind and replay uses the normal channel path. */
export function withFacetBinding<
  T extends { readonly channels: readonly string[]; readonly initial?: Readonly<Record<string, string>> },
>(view: T, facet: unknown): T {
  if (!isFacetDecl(facet)) return view;
  return Object.freeze({
    ...view,
    channels: view.channels.includes('facet') ? view.channels : Object.freeze([...view.channels, 'facet']),
    initial: Object.freeze({ ...view.initial, facet: facet.field }),
  });
}

export function validateFacet(view: Record<string, unknown>, at: string, problems: string[]): void {
  if (view.facet === undefined) return;
  if (!isFacetDecl(view.facet)) {
    problems.push(
      `${at}.facet needs a field, optional columns from 1 to ${MAX_FACETS}, and shared or independent scales on x and y`,
    );
  } else if (record(view.initial) && view.initial.facet !== undefined && view.initial.facet !== view.facet.field) {
    problems.push(`${at}.initial.facet and ${at}.facet.field must bind the same field`);
  }
}
