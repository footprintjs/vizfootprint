import type { SchedulerLog, SchedulerLogEntry } from './types.js';

/**
 * How many lines the log keeps: 200. A job writes a start, a line per step and
 * an end, so 200 lines hold the whole life of the last few dozen short jobs (a
 * hover, a selection) and the latest steps of a long draw, which is what a
 * reader in a test or in dev tools looks for. A long session of hovers cannot
 * grow it: past the limit the oldest line goes, and the log counts it.
 */
export const LOG_LIMIT = 200;

/** The scheduler's report of what it did. Bounded; it is never read by the scheduler itself. */
export interface LogBook {
  write(entry: SchedulerLogEntry): void;
  read(): SchedulerLog;
}

export function createLogBook(limit: number = LOG_LIMIT): LogBook {
  const entries: SchedulerLogEntry[] = [];
  let dropped = 0;
  return {
    write(entry) {
      entries.push(Object.freeze(entry));
      if (entries.length > limit) {
        entries.shift();
        dropped += 1;
      }
    },
    read: () => Object.freeze({ entries: Object.freeze(entries.slice()), dropped }),
  };
}
