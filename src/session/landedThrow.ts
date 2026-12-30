import type { GapRow } from './types.js';

/** What an invocation had put on the log when it threw. */
interface Landing {
  readonly error: unknown;
  readonly commitIds: readonly string[];
}

/**
 * Kept beside the `effect-failed` row that files it, never on the row: a row is served and saved as it is, its
 * `detail` is words nobody parses, and its `target` names one commit where an invocation may land several.
 */
const landings = new WeakMap<GapRow, Landing>();

export function noteLanding(row: GapRow, error: unknown, commitIds: readonly string[]): void {
  landings.set(row, { error, commitIds });
}

/**
 * The commits that landed before `error` was thrown, as `filed` proves it: the rows filed while the caller waited.
 * The error alone is no proof, because a source may throw one error twice; nor are the rows, because an act beside
 * the caller files its own. Two callers at the same time who get the very same error object cannot be told apart.
 */
export function landedBefore(filed: readonly GapRow[], error: unknown): readonly string[] {
  return filed.flatMap((row) => {
    const landing = landings.get(row);
    return landing !== undefined && Object.is(landing.error, error) ? landing.commitIds : [];
  });
}
