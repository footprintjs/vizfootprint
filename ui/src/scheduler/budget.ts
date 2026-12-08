import type { BudgetRule, SliceTiming } from './types.js';

/**
 * The default slice budget: 8 ms, about half a 60 Hz frame (16.7 ms). The
 * other half is the browser's, for input, style, layout and paint, so a
 * pointer still answers during a long draw.
 */
export const FRAME_BUDGET_MS = 8;

/** One frame at 60 Hz, the rate a browser paints at on most screens. */
export const FRAME_MS = 1000 / 60;

/** The least an adaptive budget shrinks to: 2 ms. Below that a step does little more than start and stop. */
export const ADAPTIVE_FLOOR_MS = 2;

/**
 * The most an adaptive budget grows to: 12 ms. Past that a 60 Hz frame leaves
 * the browser under 5 ms to style, lay out and paint, and frames drop.
 */
export const ADAPTIVE_CEILING_MS = 12;

/** What an adaptive budget adds after a slice that fitted: 1 ms, so it creeps up and never overshoots by much. */
export const ADAPTIVE_GROW_MS = 1;

/**
 * A frame ran long when the next slice began more than one and a half frames
 * after the last: at least one paint was missed. Below that is the ordinary
 * jitter of a frame clock.
 */
export const LONG_FRAME_FACTOR = 1.5;

const isPositive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

function requirePositive(value: unknown, what: string): number {
  if (!isPositive(value)) throw new RangeError(`${what} must be a finite number of milliseconds above 0; it was ${String(value)}.`);
  return value;
}

/** The same budget for every slice. Default `FRAME_BUDGET_MS`. */
export function fixed(ms: number = FRAME_BUDGET_MS): BudgetRule {
  const budget = requirePositive(ms, 'a fixed budget');
  return Object.freeze({ name: `fixed ${budget} ms`, next: () => budget, observe: () => undefined });
}

export interface AdaptiveOptions {
  /** The first slice's budget. Default `FRAME_BUDGET_MS`. */
  readonly start?: number;
  /** Default `ADAPTIVE_FLOOR_MS`. */
  readonly floor?: number;
  /** Default `ADAPTIVE_CEILING_MS`. */
  readonly ceiling?: number;
  /** The frame the page is drawn at. Default `FRAME_MS` (60 Hz). */
  readonly frame?: number;
}

/**
 * A budget that follows the page: after a slice that ran past its budget, or
 * a frame that ran long (`LONG_FRAME_FACTOR`), it halves; after one that
 * fitted it grows by `ADAPTIVE_GROW_MS`; never below `floor` or above
 * `ceiling`. Additive increase, multiplicative decrease: a jank is answered at
 * once, and room is taken back slowly.
 */
export function adaptive(options: AdaptiveOptions = {}): BudgetRule {
  const floor = requirePositive(options.floor ?? ADAPTIVE_FLOOR_MS, 'an adaptive floor');
  const ceiling = requirePositive(options.ceiling ?? ADAPTIVE_CEILING_MS, 'an adaptive ceiling');
  const start = requirePositive(options.start ?? FRAME_BUDGET_MS, 'an adaptive start');
  const frame = requirePositive(options.frame ?? FRAME_MS, 'an adaptive frame');
  if (floor > ceiling) throw new RangeError(`an adaptive floor (${floor} ms) must not be above its ceiling (${ceiling} ms).`);
  if (start < floor || start > ceiling) throw new RangeError(`an adaptive start (${start} ms) must lie from its floor (${floor} ms) to its ceiling (${ceiling} ms).`);
  let budget = start;
  return Object.freeze({
    name: 'adaptive',
    next: () => budget,
    observe(timing: SliceTiming) {
      const long = timing.used > timing.budget || (timing.interval !== undefined && timing.interval > frame * LONG_FRAME_FACTOR);
      budget = Math.min(ceiling, Math.max(floor, long ? budget / 2 : budget + ADAPTIVE_GROW_MS));
    },
  });
}
