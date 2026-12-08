/**
 * THE PIECES OF A CONNECTED MARK THAT ONE SLICE DRAWS. A line's path joins a
 * run of points; drawn in slices, each slice draws the stretch of path that
 * ends inside it. A piece starts one point BEFORE its slice when the run was
 * already under way, so it meets the piece before it and the line has no gap
 * at a slice's edge. A run drawn in one slice is one piece: the path the
 * chart always drew.
 */

/** A stretch of one run: the points `from` (included) to `to` (not included), counted within the series. */
export interface PathPiece {
  readonly from: number;
  readonly to: number;
}

/**
 * The pieces the slice `[from, to)` draws of a series whose runs start at
 * `runStarts` (ascending, the first at 0) and which holds `count` points. A
 * stretch of fewer than two points draws no path, so it is no piece.
 */
export function pathPieces(runStarts: readonly number[], count: number, from: number, to: number): PathPiece[] {
  const pieces: PathPiece[] = [];
  // the last run that starts at or before `from`: the run `from` is in
  let lo = 0;
  let hi = runStarts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (runStarts[mid]! <= from) lo = mid;
    else hi = mid - 1;
  }
  for (let run = lo; run < runStarts.length && runStarts[run]! < to; run++) {
    const start = runStarts[run]!;
    const end = run + 1 < runStarts.length ? runStarts[run + 1]! : count;
    const first = from > start ? from - 1 : start;
    const last = Math.min(end, to);
    if (last - first >= 2) pieces.push({ from: first, to: last });
  }
  return pieces;
}
