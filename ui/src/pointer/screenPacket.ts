/** The data both sides can read. Keep the port and the mounted elements out. */
import type { ScreenBar } from '../contract/screenBar.js';
import type { ScreenAxis } from './screenFields.js';

export type ScreenReadiness = 'suspended' | 'unhanded' | 'unmounted' | 'duplicate' | 'unavailable' | 'hidden' | 'empty' | 'drawn';

export interface ScreenReadRefusal {
  readonly ok: false;
  readonly reason: string;
  readonly retry?: 'read_one_chart' | 'reduce_limit_or_filter' | 'narrow_source';
  readonly registered?: number;
  readonly charts?: readonly { readonly chart: string; readonly title: string; readonly unit: string }[];
}

export type Chart = ScreenAxis & { readonly chart: string; readonly title: string; readonly unit: string; readonly omitted: number };
type Row = ScreenBar & { readonly chart: string };
export type Mark = Row & { readonly mark: string };
export type Full = { readonly ok: true; readonly kind: 'full'; readonly snapshot: string; readonly charts: readonly Chart[]; readonly marks: readonly Mark[] };
export type Delta = {
  readonly ok: true;
  readonly kind: 'delta';
  readonly base: string;
  readonly snapshot: string;
  /** The new length and ALL current pointing IDs, in order. Chart metadata stays unchanged. */
  readonly markIds: readonly string[];
  /** Replace all fields at each listed zero-based position. Unlisted positions retain their fields. */
  readonly changes: readonly (Row & { readonly index: number })[];
};
export type ScreenContextResult = Full | Delta | ScreenReadRefusal;

/** The wire budget counts UTF-8 bytes on both sides of the measurement chain. */
export function packetBytes(packet: Full | Delta): number {
  return new TextEncoder().encode(JSON.stringify(packet)).length;
}
