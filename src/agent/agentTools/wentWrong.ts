/** WHEN A CALL GOES WRONG AS A CALL. A refusal of the dashboard is not that: it is an answer, and says its own reason. */
import type { VizToolResult } from '../port.js';

const BROKE_OFF = 'BROKE_OFF';
const NOT_BEGUN = 'NOT_DONE';
const WRONG: ReadonlySet<unknown> = new Set([BROKE_OFF, NOT_BEGUN, 'UNKNOWN_TOOL']);

/** One that broke after a step had landed did do something. Told only that it broke, an assistant does it a second time. */
export function brokeOff(landed: readonly string[]): VizToolResult {
  if (landed.length === 0) return { ok: false, reason: BROKE_OFF, detail: 'The call broke off. Look how the dashboard stands before you repeat it.' };
  return {
    ok: false, reason: BROKE_OFF, landed,
    detail: `The call broke off after ${landed.join(', ')} landed. What landed stays on the record, and calling this tool again can do it a second time: look before you repeat it.`,
  };
}

export const NOT_DONE: VizToolResult = Object.freeze({ ok: false, reason: NOT_BEGUN, detail: 'Nobody waited for this call any more, so it was not begun.' });

export const isError = (answer: unknown): boolean => WRONG.has((answer as VizToolResult | null | undefined)?.['reason']);
