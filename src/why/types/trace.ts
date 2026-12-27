import type { KernelSliceLimits } from './result.js';

/** The steps of one run that led to a value. */
export interface RunSlice {
  /** The step that wrote the value. */
  readonly writerId: string;
  /** Every step it depends on, itself among them, by its name in the run. */
  readonly commitIds: readonly string[];
  /** The same steps by the name that they have in every run, in the same order. */
  readonly stageIds: readonly string[];
  /** Where the proof stops. */
  readonly limits: KernelSliceLimits;
}

/**
 * WHAT A CALCULATION LEAVES OF ITS RUN. The core lands columns from it and `why` walks into it, and neither knows what ran:
 * whoever runs a calculation makes this of its own record.
 */
export interface RunTrace {
  /** The name of the run, which tells its steps apart from those of another run. `null` where it has none. */
  readonly runId: string | null;
  /** What stood in the run at its end, by name. The values of a column stand here under the name of the column. */
  readonly state: Readonly<Record<string, unknown>>;
  /** The name under which the run wrote this very answer, a single value. `undefined` where it does not prove that. A run without `keyOf` proves it of none. */
  keyOf?(answer: { readonly value: unknown }): string | undefined;
  /** The steps that led to what stands under this name. `undefined` where no step wrote it. */
  leadTo(key: string): RunSlice | undefined;
}
