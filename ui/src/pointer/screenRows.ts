/** Shared wire limits and value checks. No browser or mounted chart dependencies. */
import type { ScreenBar } from '../contract/screenBar.js';

export const MAX_BYTES = 4096;
export const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

/** The wire budget counts UTF-8 bytes on both sides of the measurement chain. */
export function packetBytes(packet: object): number {
  return new TextEncoder().encode(JSON.stringify(packet)).length;
}

/** Both bar and mark ports accept host-provided rows. Check even the
 * off-page labels, because the locator searches the entire chart. */
export function invalidRows(rows: readonly ScreenBar[]) {
  const labels = new Set<string>();
  for (const { label, measure, outline } of rows) {
    if (!text(label) || !Number.isFinite(measure) || !['none', 'selected', 'excluded'].includes(outline)) return 'unsupported';
    if (labels.has(label)) return 'ambiguous';
    labels.add(label);
  }
  return undefined;
}
