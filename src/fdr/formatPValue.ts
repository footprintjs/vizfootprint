import { isPValue } from './fromLog.js';

/**
 * The smallest p printed as a number. Four decimals is the ledger's own
 * precision; anything smaller would round to "0.0000", which reads as certain.
 */
const P_VALUE_FLOOR = 0.0001;

/**
 * THE ONE WAY a p-value is put into words: `p = 0.0312` at four decimals, and
 * below {@link P_VALUE_FLOOR} the bound `p < 0.0001` — never `p = 0`, which no
 * finite set of rows can show. What is not a p-value by {@link isPValue} is
 * said to be missing (`no p`), never printed as a number.
 */
export function formatPValue(p: unknown): string {
  if (!isPValue(p)) return 'no p';
  return p < P_VALUE_FLOOR ? `p < ${P_VALUE_FLOOR.toFixed(4)}` : `p = ${p.toFixed(4)}`;
}
