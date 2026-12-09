/**
 * WHEN `viz.whats_here` COUNTS EACH SELECTION'S OWN ROWS (`activeSelections[i].keeps`).
 *
 * The counts cost one engine count per live selection and one per table, so the
 * reader asks for them only when the reply can carry them: a request whose `of`
 * leaves `activeSelections` out is answered without them. Where whether the
 * part is sent is known only after the answer is built (a `since` delta may
 * leave it out as unchanged, a byte budget as over-budget), they are counted.
 *
 * A count-less answer is still a whole answer for the ordinary reader's memo,
 * which keeps answers by position as delta bases. Two answers at one position
 * that differ only in the counts are the same answer, not two (`withoutCounts`).
 */

/** Whether an answer to a request with this `of` can carry `activeSelections` (no `of`: every part). */
export function countsWanted(of: ReadonlySet<string> | undefined): boolean {
  return of === undefined || of.has('activeSelections');
}

/** The bytes of a served answer with each selection's `keeps` / `keepsNotJudged` taken out, every other byte as it was. */
export function withoutCounts(bytes: string): string {
  const answer = JSON.parse(bytes) as { activeSelections: Record<string, unknown>[] };
  // the part keeps its place: a key that is already there is replaced where it stands
  return JSON.stringify({
    ...answer,
    activeSelections: answer.activeSelections.map((row) => {
      const { keeps: _keeps, keepsNotJudged: _notJudged, ...rest } = row;
      return rest;
    }),
  });
}
