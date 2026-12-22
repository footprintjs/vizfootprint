// @vitest-environment jsdom
/**
 * A `domain` THAT IS A WINDOW ON THE DATA: the new drawing shows the map the classic one shows. Nodes outside the window
 * are cut off and never shrink the rest, and the frame grows only for what belongs to nodes inside it.
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { VizNetwork, type NetworkEdge, type NetworkNode, type VizNetworkProps } from '../VizNetwork.js';

afterEach(cleanup);
const [WIDTH, HEIGHT] = [420, 340];
const svgOf = (props: Omit<VizNetworkProps, 'keyField'>) => render(<VizNetwork keyField="item" width={WIDTH} height={HEIGHT} {...props} />).container.querySelector('svg')!;
const boxOf = (svg: Element) => svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];

function dice(seed: number) {
  let state = seed;
  return () => { state = (state * 48271) % 2147483647; return state / 2147483647; };
}

describe('a window smaller than the data', () => {
  it('keeps every node where the classic drawing has it, and holds what belongs to the nodes inside, over 200 networks', () => {
    let grown = 0, cut = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const next = dice(seed * 7919), why = `seed ${seed}`;
      const reach = [1.2, 3, 1000][seed % 3]!;
      const nodes = Array.from({ length: 2 + Math.floor(next() * 9) }, (_, i): NetworkNode => ({ id: `item ${i}`, x: 0.5 + (next() - 0.5) * reach, y: 0.5 + (next() - 0.5) * reach }));
      const any = () => nodes[Math.floor(next() * nodes.length)]!;
      const edges = Array.from({ length: Math.floor(next() * 14) }, (): NetworkEdge => { const [a, b] = [any(), any()]; return { source: a.id, target: b.id, sx: a.x, sy: a.y, tx: b.x, ty: b.y }; });
      const r = [6, 24][seed % 2]!;
      const given = { nodes, edges, domain: { x: [0, 1], y: [0, 1] } } as const;

      const classic = new Map([...svgOf(given).querySelectorAll('[data-node]')].map((dot) => [dot.getAttribute('data-node'), [Number(dot.getAttribute('cx')), Number(dot.getAttribute('cy'))]]));
      const svg = svgOf({ ...given, directed: true, node: { shape: { r }, draw: () => null } });
      const at = new Map([...svg.querySelectorAll('[data-node]')].map((mark) => [mark.getAttribute('data-node'), /\((.*)\)/.exec(mark.getAttribute('transform')!)![1]!.split(',').map(Number)]));
      expect(at, why).toEqual(classic);

      const inside = [...at.values()].filter(([x, y]) => x! >= 0 && x! <= WIDTH && y! >= 0 && y! <= HEIGHT) as [number, number][];
      const [left, top, width, height] = boxOf(svg);
      // all of each node inside, with its ring; and no wider than a loop or a bow of such a node can ask for
      for (const [x, y] of inside) expect(left <= x - r - 4.99 && top <= y - r - 4.99 && left + width >= x + r + 4.99 && top + height >= y + r + 4.99, why).toBe(true);
      expect(width, why).toBeLessThan(WIDTH * 2);
      if (inside.length === 0) expect([left, top, width, height], why).toEqual([0, 0, WIDTH, HEIGHT]);
      grown += Number(width > WIDTH);
      cut += Number(inside.length < nodes.length);
      cleanup();
    }
    expect({ grown: grown > 30, cut: cut > 100 }).toEqual({ grown: true, cut: true });
  });

  it('grows for the loop of a node inside, and not for an edge that leaves the window or for a node far out', () => {
    const at = (id: string, x: number, y = 0.5): NetworkNode => ({ id, x, y });
    const edge = (source: string, target: string): NetworkEdge => ({ source, target, sx: 0, sy: 0, tx: 1, ty: 1 });
    const nodes = [at('flour', 0.2), at('dough', 0.5, 1), at('bread', 1_000_000)];
    const domain = { x: [0, 1], y: [0, 1] } as const;
    expect(boxOf(svgOf({ nodes, edges: [edge('flour', 'bread'), edge('bread', 'flour'), edge('bread', 'bread')], domain, directed: true }))).toEqual([0, 0, WIDTH, HEIGHT]);
    expect(boxOf(svgOf({ nodes, edges: [edge('dough', 'dough')], domain, directed: true }))[1]).toBeLessThan(0);
  });

  it('says in words that a node is too far out to draw, and stands', () => {
    const nodes: NetworkNode[] = [{ id: 'flour', x: 0, y: 0 }, { id: 'bread', x: 1, y: 1 }, { id: 'jam', x: 10_000_000, y: 0 }];
    const { container } = render(<VizNetwork keyField="item" nodes={nodes} edges={[]} directed domain={{ x: [0, 1], y: [0, 1] }} />);
    expect(container.querySelector('svg')).toBeNull();
    expect(container.querySelector('[role=status]')!.textContent).toMatch(/^this network cannot be drawn: Node 2 reaches too far out/);
  });
});
