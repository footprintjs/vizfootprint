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
  return noteLinesRoom(groups.reduce((n, group) => n + group.notes.length, 0));
}

/** The top margin's growth for this many note lines: the first line stands in the margin the chart keeps, each further line adds a step. */
export function noteLinesRoom(lines: number): number {
  return Math.max(0, lines - 1) * NOTE_STEP;
}

/** The unscaled warning list line uses 12px type at line-height 1.35 (`.vzf-frame-warnings` in the stylesheet). */
export const LIST_LINE = 12 * 1.35;
/** The warning list's own padding above and below its lines (`.vzf-frame-warnings`, 4px each). */
export const LIST_PADDING = 8;

/**
 * The height of a plain view's warning list box, decided by a RULE, never measured: one line per entry
 * plus the list's padding, at most a third of the view (the bound a frame's list has had since 4.3.0).
 * An entry that wraps scrolls inside the box, which is focusable, so nothing is out of reach. A rule
 * gives the same answer in static HTML, in jsdom and in a browser, needs no second render, and cannot
 * go stale when a font loads or the page is zoomed. The chart is drawn `height − listRoom(…)` tall.
 */
export function listRoom(entries: number, height: number, scale = 1): number {
  if (entries === 0) return 0;
  return Math.min(Math.floor(height / 3), Math.ceil(entries * LIST_LINE * scale + LIST_PADDING));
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
