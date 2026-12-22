/** Random networks from a fixed seed: circles, loops, repeated edges, lone nodes and several pieces, every node with a size of its own. */
import { makeRng } from '../../fdr/rng.js';
import type { LayoutInput } from './slot.js';

export function randomNetworks(count: number, seed = 20261222): LayoutInput[] {
  const rng = makeRng(seed);
  const whole = (below: number) => Math.floor(rng.next() * below);
  return Array.from({ length: count }, (_, at) => {
    const n = at < 3 ? at : 1 + whole(30);
    const nodes = Array.from({ length: n }, () => ({ width: 20 + whole(200), height: 10 + whole(90) }));
    const edges = Array.from({ length: whole(n * 2) }, () => ({ source: whole(n), target: whole(n) }));
    return { nodes, edges: [...edges, ...edges.slice(0, whole(3))], directed: whole(2) === 1, options: {} };
  });
}
