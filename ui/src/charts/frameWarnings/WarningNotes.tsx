import { WarningBadge } from './WarningBadge.js';
import { WarningItems } from './WarningItems.js';
import type { Note } from './reports.js';

/** Where a chart shows its one warning collection. Both show every entry; neither hides a warning from a sighted reader. */
export type WarningPlacement = 'list' | 'badge';

/** The option every renderer that shows the collection accepts. Absent = `'list'`. */
export interface WarningPlacementOption {
  readonly warningPlacement?: WarningPlacement;
}

/** The plot rectangle inside the chart's box, in pixels from its top-left corner. */
export interface PlotBox { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }

/**
 * The collection in the place the host chose. Only `'badge'` selects the badge: any other value is
 * the default list, the rule a scatter's `brushAxis` follows (only `'y'` and `'xy'` select anything but x).
 */
export function WarningNotes({ notes, placement, plot }: { readonly notes: readonly Note[]; readonly placement: WarningPlacement; readonly plot: PlotBox }) {
  return placement === 'badge' ? <WarningBadge notes={notes} plot={plot} /> : <WarningItems notes={notes} />;
}
