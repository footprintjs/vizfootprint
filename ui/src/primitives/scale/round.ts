import { roundTickFormat } from '../roundTickFormat.js';
import { ticks } from './linear.js';
import type { ScaleKind } from './log.js';

/**
 * A ROUND STEP for about `target` intervals across `span`: 1, 2 or 5 times a
 * power of ten, the steps a person counts in. 0 when there is no span to step
 * across.
 */
export function roundStep(span: number, target: number): number {
  const parts = stepParts(span, target);
  return parts === undefined ? 0 : stepValue(parts, 1);
}

/** A round step as the two whole numbers it is made of: `lead` (1, 2 or 5) times ten to the `exponent`. */
interface StepParts {
  readonly lead: number;
  readonly exponent: number;
}

function stepParts(span: number, target: number): StepParts | undefined {
  if (!(span > 0) || !Number.isFinite(span) || !(target > 0)) return undefined;
  const raw = span / target;
  const exponent = Math.floor(Math.log10(raw));
  const lead = raw / 10 ** exponent; // about 1 ≤ lead < 10
  // the cut points are the geometric middles between 1, 2, 5 and 10 (the usual rule)
  if (lead < Math.SQRT2) return { lead: 1, exponent };
  if (lead < Math.sqrt(10)) return { lead: 2, exponent };
  if (lead < Math.sqrt(50)) return { lead: 5, exponent };
  return { lead: 1, exponent: exponent + 1 };
}

/**
 * `index` steps, as a number. WHOLE-NUMBER ARITHMETIC, on purpose: a step
 * below one is reached by DIVIDING by a whole power of ten, never by
 * multiplying by a fractional one. A whole power of ten is an exact number and
 * a division is rounded once, so every JavaScript engine gives the same tick;
 * `10 ** -4` is not exact, differs in its last bit between engine versions,
 * and that bit decided whether an axis starting at 12,345 had a tick there.
 */
function stepValue({ lead, exponent }: StepParts, index: number): number {
  return exponent < 0 ? (index * lead) / 10 ** -exponent : index * lead * 10 ** exponent;
}

/** How many steps `value` is from zero: the inverse of {@link stepValue}, by the same arithmetic. */
function stepIndex({ lead, exponent }: StepParts, value: number): number {
  return exponent < 0 ? (value * 10 ** -exponent) / lead : value / (lead * 10 ** exponent);
}

/** How many decimals a step needs to be written exactly: 0.2 → 1, 0.05 → 2, 25 → 0. Capped, so a step with float noise in it cannot ask for sixteen. */
export function stepDecimals(step: number): number {
  if (!(step > 0) || !Number.isFinite(step)) return 0;
  for (let d = 0; d <= 12; d++) {
    const scaled = step * 10 ** d;
    // a whole number of at least one: a step far below one must not read as "a whole number, zero"
    if (Math.round(scaled) >= 1 && Math.abs(scaled - Math.round(scaled)) < 1e-9 * scaled) return d;
  }
  return 12;
}

/** More ticks than this is not an axis a person can read; no call may make more. */
export const MAX_TICKS = 100;

/** The most significant digits a run of ticks may need to be told apart. */
const MAX_TICK_DIGITS = 13;

/** One tick on a linear axis: where it is, and what it says. */
export interface RoundTick {
  readonly value: number;
  readonly label: string;
}

/**
 * THE TICKS OF A LINEAR AXIS: the multiples of a round step that lie inside
 * `[lo, hi]`, each with its label.
 *
 * WHY multiples of a step, and not `n` even cuts of the span ({@link ticks}):
 * even cuts land wherever the data's extent happens to put them (4.3, 5.8,
 * 7.3), and the labels then have to be rounded to be readable — which is how a
 * −0.5…0.5 axis came to read "0 0 0 0 1": five different places, rounded to
 * two numbers. A tick at a round value needs no rounding, so its label is
 * the value.
 *
 * THE LABEL IS WRITTEN TO THE STEP'S PRECISION, the same for every tick on the
 * axis: a step of 0.2 gives one decimal, 0.05 two, 25 none; zero is always
 * "0", and only the tick AT zero is. Large values are
 * written against ONE unit for the whole axis (k, M, B, T — the largest one
 * the biggest tick reaches), to the precision the step has in that unit:
 * −3,710,000…−3,704,000 in steps of 2,000 reads −3.710M … −3.704M. An axis
 * whose ticks are all below 10,000 in size is written in full.
 *
 * A step finer than a thousandth of the unit, or a magnitude decimals cannot
 * carry (below a ten-thousandth, from 1e15 up), changes the way of writing
 * rather than drop digits: in full, or in exponent form with as many digits as it
 * takes to tell one tick from the next. No two ticks of an axis read alike.
 *
 * A flat span has one tick, at the value. A span that is not finite has none.
 * A span no run of round ticks can honestly cover has two, its ends, written
 * in full (the function body lists the cases).
 */
export function roundTicks(lo: number, hi: number, target: number): RoundTick[] {
  // `String` writes a number so that it reads back as itself: two different ends never read alike
  return roundRun(lo, hi, target)?.ticks ?? [Math.min(lo, hi), Math.max(lo, hi)].map((value) => ({ value, label: String(value) }));
}

/** `roundTicks` without its last resort: `undefined` where no honest run of round ticks exists, so a caller that can do better than the two ends knows to. */
export interface RoundAxis {
  readonly ticks: RoundTick[];
  readonly format: (value: number) => string;
}

export function roundRun(lo: number, hi: number, target: number): RoundAxis | undefined {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { ticks: [], format: String };
  const [a, b] = lo <= hi ? [lo, hi] : [hi, lo];
  if (a === b) return { ticks: [{ value: a, label: String(a) }], format: String };
  const parts = stepParts(b - a, target);
  const step = parts === undefined ? 0 : stepValue(parts, 1);
  // a bound that IS a multiple of the step must count as one, whatever the last bit of the division
  // says: the allowance grows with the index (its rounding does), and at the thirteen digits a run of
  // ticks may need it is still only a fiftieth of a step
  const fromIndex = parts === undefined ? Number.NaN : stepIndex(parts, a);
  const toIndex = parts === undefined ? Number.NaN : stepIndex(parts, b);
  const first = Math.ceil(fromIndex - (1e-9 + Math.abs(fromIndex) * 2e-15));
  const count = Math.floor(toIndex + (1e-9 + Math.abs(toIndex) * 2e-15)) - first;
  // how many significant digits it takes to tell one tick from the next
  const largestBound = Math.max(Math.abs(a), Math.abs(b));
  const digits = Math.ceil(Math.log10(largestBound / step) + 1e-9) + 1;
  // THE ENDS, WRITTEN IN FULL, when no honest run of round ticks exists:
  //  - the span overflowed, or no step could be found for it;
  //  - A COUNT, NEVER A WALK TO A BOUND: a span tiny beside its own offset (1e16 … 1e16 + 2) gives
  //    indices past the largest exact integer, where adding one changes nothing, and a loop that
  //    counted up to the last index would never end;
  //  - more ticks were asked for than an axis can hold, or no round value lies inside the span;
  //  - the ticks would differ only past the thirteenth digit: a number here holds fifteen or
  //    sixteen, and two are kept back so a tick's own rounding stays far below one step.
  if (parts === undefined || !(step > 0) || !Number.isFinite(step) || !Number.isSafeInteger(first) || !Number.isSafeInteger(first + count) || count < 0 || count > MAX_TICKS || digits > MAX_TICK_DIGITS) {
    return undefined;
  }
  // a round step is 1, 2 or 5 times a power of ten: its decimals are that power's
  const power = parts.exponent;
  const largest = Math.max(Math.abs(first), Math.abs(first + count)) * step;
  const { write, format } = roundTickFormat(largest, power, digits);
  const ticks: RoundTick[] = [];
  for (let i = 0; i <= count; i++) {
    const index = first + i;
    // the multiple at index zero IS zero, and is written "0" whatever the axis's way of writing
    const value = stepValue(parts, index);
    ticks.push(index === 0 ? { value: 0, label: '0' } : { value, label: write(value) });
  }
  return { ticks, format };
}

/** The fewest significant digits a pointer's value keeps on a logarithmic axis. */
const LOG_POINTER_DIGITS = 4;

/** A number holds fifteen digits it can be trusted with. */
const MAX_POINTER_DIGITS = 15;

/**
 * A POINTER'S VALUE ON AN AXIS, rounded to what the axis can show: a hundredth,
 * or a thousandth of the span's own decade when that is finer. A drag across an
 * axis from 0 to 0.001 used to be rounded to a hundredth like every other, and
 * recorded the range [0, 0]. An axis of ten or more is still rounded to a
 * hundredth. The one difference there is a value that sits exactly on a half
 * (2.675): it is now rounded by the number's true value, where the older
 * arithmetic rounded the product. A pointer's value is practically never one.
 *
 * FOR SHOWING A VALUE, NOT FOR RECORDING ONE. A chart records the value under
 * the pointer as it is (`VizScatter`, `VizLine`): rounding a recorded bound
 * moves it, and a moved bound either drops a mark the pointer covered or
 * claims one it did not. This is for the place a person reads the number.
 *
 * A LOGARITHMIC axis (`kind: 'log'`) is rounded to significant digits and
 * `span` is not read: enough digits to tell one pixel from the next at this
 * value (`pixel`, what one pixel is worth there), and never fewer than four.
 */
export function roundToAxis(value: number, span: number, kind?: ScaleKind, pixel?: number): number {
  // ON A LOGARITHMIC AXIS a value is rounded to SIGNIFICANT DIGITS, never to a number of decimals:
  // decimals are a linear idea (a drag around 0.001 rounded to a hundredth is [0, 0]), and such an
  // axis has no one span to choose them by, because a pixel is worth more the further along it is.
  // HOW MANY DIGITS is what it takes to tell this pixel from the next one, and two more: `pixel` is
  // what one pixel is worth at this value. Never fewer than four. A fixed four was tried and on a
  // narrow axis (1000 … 1001) one step of the fourth digit is the whole axis, so a drag over one
  // point recorded a range that held every point.
  if (kind === 'log') {
    if (!Number.isFinite(value) || value === 0) return value;
    // a pixel worth NOTHING a number can hold (an axis narrower than one part in about 1e13) needs
    // every digit there is; a pixel nobody measured gets the four
    const needed = pixel === undefined || !Number.isFinite(pixel) || pixel < 0 ? LOG_POINTER_DIGITS : pixel === 0 ? MAX_POINTER_DIGITS : Math.ceil(Math.log10(Math.abs(value) / pixel)) + 2;
    return Number(value.toPrecision(Math.min(MAX_POINTER_DIGITS, Math.max(LOG_POINTER_DIGITS, needed))));
  }
  const fine = span > 0 && Number.isFinite(span) ? 3 - Math.floor(Math.log10(span) + 1e-9) : 2;
  const decimals = Math.min(100, Math.max(2, fine));
  return Number(value.toFixed(decimals));
}
