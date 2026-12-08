/**
 * LAYERS 2 AND 3 AS A CHART HOLDS THEM: what the selection lays on each mark, and
 * which marks the hover lights, each filed by slice so the all-marks layer
 * (`MarkSlices`) can lay them on. Each is decided from ALL the chart's marks,
 * drawn or not yet, so a slice that arrives later is drawn in the look it
 * already has.
 */
import { useMemo, useRef } from 'react';
import type { HoverPort } from '../hover/index.js';
import type { SliceSelections } from './MarkSlices.js';
import { rowIndex, sliceHovers, type RowIdsOf, type RowIndex, type SliceHovers } from './rowIndex.js';
import type { SlicePlan } from './slices.js';

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.every((byte, at) => byte === b[at]);

/** What the selection lays on one slice's marks under `codeOf`, or `undefined` when it lays nothing on any. */
function selectionOf(from: number, to: number, codeOf: (mark: number) => number): Uint8Array | undefined {
  const codes = new Uint8Array(to - from);
  let any = false;
  for (let mark = from; mark < to; mark++) {
    const code = codeOf(mark);
    if (code === 0) continue;
    codes[mark - from] = code;
    any = true;
  }
  return any ? codes : undefined;
}

/**
 * LAYER 2, THE SELECTION: what it lays on each slice's marks, decided again
 * only when the selection (`codeOf`) or the plan changes. `codeOf` answers a
 * mark's code (`MarkLook.selection`: 0 for nothing, else the chart's own, up
 * to 255); `null` is a selection that lays nothing on any mark, and costs
 * nothing. A slice the selection did not change keeps the very array it had,
 * so its group does not render.
 */
export function useSliceSelections(plan: SlicePlan, codeOf: ((mark: number) => number) | null): SliceSelections {
  const last = useRef<{ readonly plan: SlicePlan; readonly selections: SliceSelections } | undefined>(undefined);
  return useMemo(() => {
    const before = last.current?.plan === plan ? last.current.selections : undefined;
    const selections = plan.slices.map((slice, at) => {
      const codes = codeOf === null ? undefined : selectionOf(slice.from, slice.to, codeOf);
      const was = before?.[at];
      return codes !== undefined && was !== undefined && sameBytes(was, codes) ? was : codes;
    });
    last.current = { plan, selections };
    return selections;
  }, [plan, codeOf]);
}

/** What layer 3 hands a chart: the hover by slice, and the index it was read from. */
export interface SliceHover {
  readonly hovers: SliceHovers;
  /** Row id → marks, built the first time it is asked and kept for this data. */
  readonly index: () => RowIndex;
}

/**
 * LAYER 3, THE HOVER: each slice's hovered marks, found through an index of
 * row id → marks that is built once per data (`rowIdsOf` is memoised by the
 * chart on its data), and only when something is first hovered. A hover that
 * names three rows asks three ids; it never walks the marks.
 */
export function useSliceHovers(plan: SlicePlan, port: HoverPort | undefined, rowIdsOf: RowIdsOf, rowsOf?: (mark: number) => number): SliceHover {
  const index = useMemo(() => {
    let built: RowIndex | undefined;
    return (): RowIndex => (built ??= rowIndex(plan.marks, rowIdsOf));
  }, [plan, rowIdsOf]);
  const hovered = port?.hovered;
  const partly = port?.partly;
  const hovers = useMemo(
    () => sliceHovers(port, index, plan, rowIdsOf, rowsOf),
    // a port is its two sets: a host that hands the same hover in a new port object changes nothing here
    [hovered, partly, index, plan, rowIdsOf, rowsOf],
  );
  return { hovers, index };
}
