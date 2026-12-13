import type { ChartDescription } from '../chartContext/snapshot.js';

// A new optional property must be accounted for, even if it is absent from every example.
const description = {
  viewId: true, kind: true, title: true, channels: true, details: true,
  selections: true, resolve: true, outline: true, marks: true, omitted: true,
  unavailable: true, actions: true, hovered: true, partlyHovered: true,
  hoveredKeys: true, partial: true, facets: true,
} satisfies Record<keyof ChartDescription, true>;

/** Public top-level names only. This is neither a schema nor a read grant. */
export const CHART_DESCRIPTION_KEYS = Object.freeze(Object.keys(description) as (keyof ChartDescription)[]);
