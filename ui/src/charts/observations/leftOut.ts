import type { LeftOutRows } from 'vizfootprint/data';
import { undrawnWords } from '../../contract/marks/words.js';
import { numberText } from '../../primitives/amount.js';

export const NOTHING_LEFT_OUT: LeftOutRows = { noValue: 0, notANumber: 0, ambiguous: 0, overflow: 0 };

/** What a bar and a line say about what they leave out, or undefined when they leave out nothing. `also` is a reason only one of them has. */
export function leftOutWords({ noValue, notANumber, ambiguous, overflow }: LeftOutRows, also?: string | false): string | undefined {
  return [
    undrawnWords({ filtered: 0, noValue, notANumber, outside: 0 }, { takes: 'number' }),
    also,
    // (never one row: a label is shared by the rows of two values or more)
    ambiguous && `${numberText(ambiguous)} rows draw nothing: their label stands for more than one value`,
    overflow && `${numberText(overflow)} ${overflow === 1 ? 'sum exceeds' : 'sums exceed'} the numeric range`,
  ].filter(Boolean).join('. ') || undefined;
}
