/**
 * HOW MANY TIES CROSS between the layers, each two neighbouring layers by
 * themselves. Two ties cross when their upper ends and their lower ends stand
 * in opposite orders. The ties are taken from left to right, and a counting
 * tree (Fenwick) says how many lower ends so far lie further right, so the
 * work grows with the ties and not with their square.
 */
export function crossingsOf(layers: readonly (readonly number[])[], down: readonly (readonly number[])[], position: readonly number[]): number {
  let crossings = 0;
  for (let at = 0; at + 1 < layers.length; at += 1) {
    const room = layers[at + 1]!.length;
    const tree = new Uint32Array(room + 1);
    let seen = 0;
    for (const spot of layers[at]!) {
      const ends = down[spot]!.map((w) => position[w]!);
      for (const end of ends) {
        let upToEnd = 0;
        for (let i = end + 1; i > 0; i -= i & -i) upToEnd += tree[i]!;
        crossings += seen - upToEnd;
      }
      for (const end of ends) for (let i = end + 1; i <= room; i += i & -i) tree[i]! += 1;
      seen += ends.length;
    }
  }
  return crossings;
}
