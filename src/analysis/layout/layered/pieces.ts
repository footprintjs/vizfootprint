/** The pieces of a network: nodes that edges join, one way or another. The biggest comes first, then the one with the first node. */
export function piecesOf(below: readonly (readonly number[])[]): readonly (readonly number[])[] {
  const beside: number[][] = below.map((nodes) => [...nodes]);
  below.forEach((nodes, v) => nodes.forEach((w) => beside[w]!.push(v)));
  const seen = new Uint8Array(below.length);
  const pieces: number[][] = [];
  for (let i = 0; i < below.length; i += 1) {
    if (seen[i] === 1) continue;
    seen[i] = 1;
    const piece = [i];
    for (const v of piece) {
      for (const w of beside[v]!) {
        if (seen[w] === 1) continue;
        seen[w] = 1;
        piece.push(w);
      }
    }
    pieces.push(piece.sort((a, b) => a - b));
  }
  return pieces.sort((a, b) => b.length - a.length || a[0]! - b[0]!);
}
