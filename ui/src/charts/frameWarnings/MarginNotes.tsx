import { useLayoutEffect, useRef, useState } from 'react';

/** One kind of sentence in a chart's margin stack, worn under its own class. */
export interface NoteGroup { readonly className: string; readonly notes: readonly string[] }

/** The distance from one line to the next. */
export const NOTE_STEP = 11;

/**
 * The room a chart adds to its top margin so every line of its stack stays ABOVE the plot. The first
 * line fits the margin every chart already has, so a chart with one line (or none) does not move.
 * Asked after render, because a chart learns its sentences late: the next render makes the room.
 */
export function useNoteMargin() {
  const [room, setRoom] = useState(0);
  const lines = useRef(0);
  useLayoutEffect(() => {
    const need = Math.max(0, lines.current - 1) * NOTE_STEP;
    if (need !== room) setRoom(need);
  });
  return {
    room,
    /** Tell the margin how many lines this render draws. */
    fit(groups: readonly NoteGroup[]) { lines.current = groups.reduce((n, group) => n + group.notes.length, 0); },
  };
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
