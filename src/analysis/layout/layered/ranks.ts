/**
 * THE LAYER OF EACH NODE, 0 at the top: one below the lowest node that points
 * at it, so every edge goes down. A node nothing points at then moves down to
 * stand right above its nearest target. `below` must hold no circle.
 */
export function ranksOf(below: readonly (readonly number[])[]): readonly number[] {
  const n = below.length;
  const waiting = new Uint32Array(n);
  for (const nodes of below) for (const w of nodes) waiting[w]! += 1;
  const starts = [...waiting.keys()].filter((v) => waiting[v] === 0);

  const rank: number[] = new Array<number>(n).fill(0);
  const queue = [...starts];
  for (const v of queue) {
    for (const w of below[v]!) {
      rank[w] = Math.max(rank[w]!, rank[v]! + 1);
      waiting[w]! -= 1;
      if (waiting[w] === 0) queue.push(w);
    }
  }
  for (const v of starts) if (below[v]!.length > 0) rank[v] = below[v]!.reduce((least, w) => Math.min(least, rank[w]!), n) - 1;
  return rank;
}
