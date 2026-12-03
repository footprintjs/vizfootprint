/**
 * The `rows` measure: the rows selected at the cited position with every
 * filter then in force — one engine count, no row materialised.
 */
import type { MeasureReader } from './port.js';

export const rowsReader: MeasureReader = {
  measure: 'rows',
  async read(_claim, stand, port) {
    const count = await port.count(stand.table, stand.clauses, stand.extent);
    return count === null ? { reason: 'unreadable' } : { value: count };
  },
};
