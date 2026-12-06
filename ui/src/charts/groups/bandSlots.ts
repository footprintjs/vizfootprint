/** One bar's place in its band: the datum drawn there (or none), its group, its x and width, and the room its value label has. */
export interface BandSlot<D> {
  readonly datum: D | undefined;
  readonly group: string;
  readonly x: number;
  readonly width: number;
  /** The width of its sub-slot, gaps included: the room its value label may take. */
  readonly room: number;
}

/** The surface gap kept between two bars of one band, at most. */
const GAP = 2;

/**
 * THE SUB-SLOTS OF ONE BAND, one per group in the groups' order, over the
 * middle 76% of the band an ordinary bar takes (`VizBar`), so a grouped band
 * and a plain one fill the same room. A group the band holds no row for keeps
 * its place, empty: the gap is the missing bar, never closed up.
 */
export function bandSlots<D>(start: number, band: number, groups: readonly string[], datumOf: (group: string) => D | undefined): BandSlot<D>[] {
  const left = start + band * 0.12;
  const room = (band * 0.76) / Math.max(1, groups.length);
  const gap = Math.min(GAP, room / 4);
  return groups.map((group, i) => ({ datum: datumOf(group), group, x: left + i * room + gap / 2, width: room - gap, room }));
}
