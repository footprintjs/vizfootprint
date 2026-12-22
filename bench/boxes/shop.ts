/** An invented shop of any size: areas, two departments deep, from one seed. The same size gives the same rows. */
import { mulberry32 } from '../../src/fdr/rng.js';

export interface ShopSize {
  readonly nodes: number;
  readonly boxes: number;
  readonly edges: number;
}

/** `boxes` boxes on three levels: each area holds four departments, and each of those four corners. */
export function shopOf({ nodes, boxes, edges }: ShopSize) {
  const random = mulberry32(20261221);
  const below = (n: number) => Math.floor(random() * n);
  const areas = Math.floor(boxes / 21);
  const paths = Array.from({ length: areas }, (_, a) => [[`area ${a}`], ...Array.from({ length: 4 }, (_, d) => [[`area ${a}`, `dept ${a}.${d}`], ...Array.from({ length: 4 }, (_, c) => [`area ${a}`, `dept ${a}.${d}`, `corner ${a}.${d}.${c}`])]).flat()]).flat();
  for (let extra = 0; paths.length < boxes; extra += 1) paths.push([`yard ${extra}`]);
  // each box holds a node first, so that it is there; the rest fall where they fall
  const rows = Array.from({ length: nodes }, (_, at) => {
    const [area = null, dept = null, corner = null] = paths[at < paths.length ? at : below(paths.length)]!;
    return { key: `thing ${at}`, area, dept, corner };
  });
  const end = () => `thing ${below(nodes)}`;
  return { levels: ['area', 'dept', 'corner'], nodes: rows, edges: Array.from({ length: edges }, () => ({ from: end(), to: end() })) };
}
