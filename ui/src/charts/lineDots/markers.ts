/** Which of a line's placed means receive a visible marker and its tooltip. */
export interface LineDotOptions {
  readonly dots?: 'none' | 'ends' | 'all';
}

/** Use the path's own nonempty runs, including a run too short to draw a path. */
export function markerPoints<T>(mode: LineDotOptions['dots'], points: readonly T[], runs: readonly (readonly T[])[]): readonly T[] {
  if (mode === 'none') return [];
  if (mode === 'ends') return runs.flatMap(run => run.length === 1 ? run : [run[0]!, run[run.length - 1]!]);
  return points;
}
