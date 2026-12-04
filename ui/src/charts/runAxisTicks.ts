interface Position {
  readonly at: number;
  readonly key: string;
}

/** Keep both ends and include the middle tick when its label fits between them. */
export function runAxisTicks(positions: readonly Position[], x: (at: number) => number) {
  const TICK_LABEL_W = 62;
  const tickSpecs: { key: string; at: number; anchor: 'start' | 'middle' | 'end' }[] = [];
  if (positions.length > 0) {
    const first = positions[0]!;
    const last = positions[positions.length - 1]!;
    tickSpecs.push({ ...first, anchor: positions.length === 1 ? 'middle' : 'start' });
    if (positions.length > 2) {
      const mid = positions[Math.round((positions.length - 1) / 2)]!;
      const fits =
        x(mid.at) - TICK_LABEL_W / 2 > x(first.at) + TICK_LABEL_W + 8 &&
        x(mid.at) + TICK_LABEL_W / 2 < x(last.at) - TICK_LABEL_W - 8;
      if (fits) tickSpecs.push({ ...mid, anchor: 'middle' });
    }
    if (positions.length > 1) tickSpecs.push({ ...last, anchor: 'end' });
  }
  return tickSpecs;
}
