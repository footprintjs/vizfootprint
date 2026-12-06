import { WarningBadge } from './WarningBadge.js';
import { WarningItems } from './WarningItems.js';
import type { Note } from './reports.js';

/** Where a chart shows its one warning collection. Both show every entry; neither hides a warning from a sighted reader. */
export type WarningPlacement = 'list' | 'badge';

/** The option every renderer that shows the collection accepts. Absent = `'list'`. */
export interface WarningPlacementOption {
  readonly warningPlacement?: WarningPlacement;
}

/** The collection in the place the host chose. */
export function WarningNotes({ notes, placement }: { readonly notes: readonly Note[]; readonly placement: WarningPlacement }) {
  return placement === 'badge' ? <WarningBadge notes={notes} /> : <WarningItems notes={notes} />;
}
