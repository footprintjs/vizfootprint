import { thrownWords } from '../contract/layers/failure.js';

export { thrownWords };

/** A job by name in a sentence: `job 3`, or `job 3 ("points")` when it draws a layer. */
export const jobName = (id: number, key: string | undefined): string => (key === undefined ? `job ${id}` : `job ${id} ("${key}")`);

/** Milliseconds for a reader: to a tenth. */
export const ms = (value: number): string => `${Math.round(value * 10) / 10} ms`;

/** A progress for a reader, rounded DOWN so a job is never said to be at 100% before it is done. */
export const percent = (progress: number): string => `${Math.floor(progress * 100)}%`;

/** What a step returned instead of a progress, in words. */
export function notProgress(result: unknown): string {
  if (result !== null && typeof result === 'object' && typeof (result as { then?: unknown }).then === 'function') {
    return 'returned a promise; a step works synchronously until its deadline and returns a progress from 0 to 1';
  }
  let shown: string;
  try {
    shown = typeof result === 'string' ? `"${result}"` : String(result);
  } catch {
    shown = 'a value that cannot be read as text';
  }
  return `returned ${shown}, not a progress from 0 to 1`;
}

/** Overruns said after a job's end, or nothing when every step kept its deadline. */
export const overrunWords = (overruns: number): string =>
  overruns === 0 ? '' : overruns === 1 ? ' 1 of its steps ran past its deadline.' : ` ${overruns} of its steps ran past their deadline.`;
