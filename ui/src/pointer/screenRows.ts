/** Shared wire limits and value checks. No browser or mounted chart dependencies. */
export { invalidRows, text } from '../contract/screenBar.js';

export const MAX_BYTES = 4096;

/** The wire budget counts UTF-8 bytes on both sides of the measurement chain. */
export function packetBytes(packet: object): number {
  return new TextEncoder().encode(JSON.stringify(packet)).length;
}
