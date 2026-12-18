/**
 * THE INDEX A HOVER IS DRAWN FROM: row id → the marks that draw that row,
 * built once per data. A hover is a short list of row ids over a long list of
 * marks; with the index a chart asks only the marks a hovered id names, and
 * never walks the others.
 *
 * It finds the marks; it does not judge them. Whether a mark is hovered, by
 * how many of its rows and in what words is still the shared rule (`../hover` ·
 * `markHover`), asked for each mark the index names.
 */
import { markHover, type HoverPort, type MarkHover } from '../hover/index.js';
import { sliceOf, type SlicePlan } from './slices.js';

/** A row id → the mark that draws it, or the marks when several do. */
export type RowIndex = ReadonlyMap<string, number | readonly number[]>;

/** One mark's rows, one entry per row (`HoverRows.rowIds`); `undefined` or empty for a mark that names none. */
export type RowIdsOf = (mark: number) => readonly (string | undefined)[] | undefined;

/** Builds the index over `marks` marks: one pass, each id pointing at every mark that lists it (once per mark, however often it lists it). */
export function rowIndex(marks: number, rowIdsOf: RowIdsOf): RowIndex {
  const index = new Map<string, number | number[]>();
  for (let mark = 0; mark < marks; mark++) {
    for (const id of rowIdsOf(mark) ?? []) {
      if (id === undefined) continue;
      const held = index.get(id);
      if (held === undefined) index.set(id, mark);
      else if (typeof held === 'number') {
        if (held !== mark) index.set(id, [held, mark]);
      } else if (held[held.length - 1] !== mark) held.push(mark);
    }
  }
  return index;
}

/** The marks any hovered id names (wholly or in part), each once, in mark order. */
export function hoveredMarks(port: HoverPort | undefined, index: () => RowIndex): readonly number[] {
  const whole = port?.hovered ?? null;
  const partly = port?.partly;
  if (whole === null && partly === undefined) return [];
  const marks = new Set<number>();
  const names = index();
  for (const ids of [whole, partly]) {
    for (const id of ids ?? []) {
      const held = names.get(id);
      if (typeof held === 'number') marks.add(held);
      else for (const mark of held ?? []) marks.add(mark);
    }
  }
  return [...marks].sort((a, b) => a - b);
}

/** Each slice's hovered marks: the mark → its hover (`markHover`). A slice with none has no entry. */
export type SliceHovers = ReadonlyMap<number, ReadonlyMap<number, MarkHover>>;

/**
 * The hover as each slice draws it: for every mark a hovered id names, the one
 * rule's answer (`markHover` over the mark's rows and its row count), filed
 * under the slice that holds the mark. The index is asked for only when
 * something is hovered, so a chart nobody hovers never builds it.
 */
export function sliceHovers(port: HoverPort | undefined, index: () => RowIndex, plan: SlicePlan, rowIdsOf: RowIdsOf, rowsOf: (mark: number) => number = () => 0): SliceHovers {
  const bySlice = new Map<number, Map<number, MarkHover>>();
  for (const mark of hoveredMarks(port, index)) {
    const slice = sliceOf(plan, mark);
    const hovers = bySlice.get(slice) ?? new Map<number, MarkHover>();
    hovers.set(mark, markHover(port, rowIdsOf(mark), rowsOf(mark)));
    bySlice.set(slice, hovers);
  }
  return bySlice;
}
