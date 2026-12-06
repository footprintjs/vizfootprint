/** One kind of sentence in a chart's margin stack, worn under its own class. */
export interface NoteGroup { readonly className: string; readonly notes: readonly string[] }

/** The distance from one line to the next. */
export const NOTE_STEP = 11;

/**
 * The room a chart adds to its top margin so every line of its stack stays ABOVE the plot. The first
 * line fits the margin every chart already has, so a chart with one line (or none) does not move.
 * A chart asks it BEFORE it lays out its plot: its sentences are decided by its data and the spans it
 * was given, never by the plot's pixels, so the first render (static markup included) is already right.
 */
export function noteRoom(groups: readonly NoteGroup[]): number {
  const lines = groups.reduce((n, group) => n + group.notes.length, 0);
  return Math.max(0, lines - 1) * NOTE_STEP;
}

/**
 * The stack: one sentence per line, from the first line of the top margin down, left-aligned, so no
 * two sentences share a baseline and none is drawn inside the plot or over an axis label.
 */
export function MarginNotes({ groups, x, y }: { readonly groups: readonly NoteGroup[]; readonly x: number; readonly y: number }) {
  let line = 0;
  return (
    <>
      {groups.flatMap(({ className, notes }) => notes.map((note) => {
        const at = line++;
        return <text key={at} className={className} x={x} y={y + at * NOTE_STEP} textAnchor="start">{note}</text>;
      }))}
    </>
  );
}
