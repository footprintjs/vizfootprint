import type { FrameSource } from '../types.js';
import { thrownWords } from '../words.js';
import type { SchedulerAdapterCase } from './types.js';

/** A case as read once: its name and its turn, or why it could not be read. */
export type ReadCase = { readonly label: string; readonly turn: (() => void | Promise<void>) | undefined } | { readonly label: string; readonly refused: string };

/**
 * The source as the check uses it: its fields read once, guarded, and its
 * clock watched. A reading that is not finite, that goes back, or a clock
 * that throws is kept as a sentence for `clock`, and the check goes on with
 * the last good reading.
 */
export interface WatchedSource extends FrameSource {
  readonly clockIssues: string[];
}

export function readSource(adapter: unknown): { readonly source: WatchedSource } | { readonly refused: string } {
  try {
    if (typeof adapter !== 'object' || adapter === null) return { refused: `the adapter is ${adapter === null ? 'null' : typeof adapter}, not a frame source.` };
    const { name, now, request } = adapter as Record<string, unknown>;
    const missing: string[] = [];
    if (typeof name !== 'string' || name.trim() === '') missing.push('a name (a non-empty string)');
    if (typeof now !== 'function') missing.push('now()');
    if (typeof request !== 'function') missing.push('request(run)');
    if (missing.length > 0) return { refused: `the adapter lacks ${missing.join(', ')}.` };
    const clockIssues: string[] = [];
    let last: number | undefined;
    const read = (): number => {
      let reading: unknown;
      try {
        reading = (now as () => unknown).call(adapter);
      } catch (thrown) {
        clockIssues.push(`now() threw ${thrownWords(thrown)}`);
        return last ?? 0;
      }
      if (typeof reading !== 'number' || !Number.isFinite(reading)) {
        clockIssues.push(`now() read ${String(reading)}, not a finite number`);
        return last ?? 0;
      }
      if (last !== undefined && reading < last) clockIssues.push(`now() went back from ${last} to ${reading}`);
      last = reading;
      return reading;
    };
    return {
      source: {
        name: name as string,
        now: read,
        request: (run) => (request as FrameSource['request']).call(adapter, run),
        clockIssues,
      },
    };
  } catch (thrown) {
    return { refused: `reading the adapter threw ${thrownWords(thrown)}.` };
  }
}

export function readCases(cases: unknown): readonly ReadCase[] | { readonly refused: string } {
  try {
    if (!Array.isArray(cases)) return { refused: 'the cases are not a list.' };
    if (cases.length === 0) return { refused: 'no case was given: a case says how the host gives the source its turns.' };
    return cases.map((one: unknown, index): ReadCase => {
      try {
        const { name, turn } = (one ?? {}) as Record<string, unknown>;
        const label = typeof name === 'string' && name !== '' ? `"${name}"` : `[${index}]`;
        if (typeof name !== 'string' || name === '') return { label, refused: 'it has no name' };
        if (turn !== undefined && typeof turn !== 'function') return { label, refused: 'its turn is not a function' };
        return { label, turn: turn as SchedulerAdapterCase['turn'] };
      } catch (thrown) {
        return { label: `[${index}]`, refused: `reading it threw ${thrownWords(thrown)}` };
      }
    });
  } catch (thrown) {
    return { refused: `reading the cases threw ${thrownWords(thrown)}.` };
  }
}
