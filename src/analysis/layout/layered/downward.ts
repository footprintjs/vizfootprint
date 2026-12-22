/**
 * TURN THE CIRCLES AROUND: which nodes stand below each node. A layered map
 * needs edges that never come back, so an edge that would close a circle is
 * read the other way round. The walk starts at the nodes nothing points at,
 * then at the rest, in the order of the nodes, so the same rows turn the same
 * edges. An edge to itself says nothing about layers and is left out, and an
 * edge that is there twice counts once.
 */
export function downwardOf(n: number, edges: readonly (readonly [number, number])[]): readonly (readonly number[])[] {
  const targets: number[][] = Array.from({ length: n }, () => []);
  const pointedAt = new Uint8Array(n);
  for (const [a, b] of edges) {
    if (a === b) continue;
    targets[a]!.push(b);
    pointedAt[b] = 1;
  }

  const below: Set<number>[] = Array.from({ length: n }, () => new Set());
  const [NEW, ON_THE_WAY, DONE] = [0, 1, 2];
  const state = new Uint8Array(n);
  const next = new Uint32Array(n);
  const walk = (root: number): void => {
    const path = [root];
    state[root] = ON_THE_WAY;
    while (path.length > 0) {
      const v = path[path.length - 1]!;
      const w = targets[v]![next[v]!++];
      if (w === undefined) {
        state[v] = DONE;
        path.pop();
        continue;
      }
      if (state[w] === ON_THE_WAY) below[w]!.add(v);
      else below[v]!.add(w);
      if (state[w] !== NEW) continue;
      state[w] = ON_THE_WAY;
      path.push(w);
    }
  };
  for (let i = 0; i < n; i += 1) if (pointedAt[i] === 0) walk(i);
  for (let i = 0; i < n; i += 1) if (state[i] === NEW) walk(i);
  return below.map((nodes) => [...nodes]);
}
