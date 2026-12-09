/**
 * The keys the overview gained after a byte test's pinned bytes were taken, and the one
 * helper that takes them back off, so a byte test compares everything else with what was
 * served before. Each key is listed with the part whose rows carry it; nothing else is
 * touched, at any depth.
 *
 *   - `views[].chartKind`: the kind the definition declares for the view.
 *   - `activeSelections[].keeps` / `keepsNotJudged`: the rows a selection keeps on its own
 *     (only on an overview that asks for counts, as `viz.whats_here` does).
 */
const ADDED_ON_ROWS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ['views', new Set(['chartKind'])],
  ['activeSelections', new Set(['keeps', 'keepsNotJudged'])],
]);

/** `value` with the keys listed above taken off every row of the part that carries them. */
export function withoutOverviewAdditions(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value, (key, v: unknown) => {
    const added = ADDED_ON_ROWS.get(key);
    if (added === undefined || !Array.isArray(v)) return v;
    return v.map((row: unknown) => (row !== null && typeof row === 'object' ? Object.fromEntries(Object.entries(row).filter(([k]) => !added.has(k))) : row));
  }));
}
