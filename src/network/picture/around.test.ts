import { describe, expect, it } from 'vitest';
import { clearWays, nodesInTheWay, placesOut, waysAround, type Way } from './around.js';
import { placedNode, type PlacedNode } from './shape.js';

const circle = (node: number, x: number, y: number, r = 10): PlacedNode => placedNode({ x, y, r }, node)!;
const LINE = [{ x: 0, y: 0 }, { x: 300, y: 0 }];

describe('nodesInTheWay', () => {
  it('tells a node the line runs behind from one it runs too close to, and leaves out the two it joins', () => {
    const look = nodesInTheWay([circle(0, 0, 0), circle(1, 300, 0), circle(2, 100, 5), circle(3, 150, 12), circle(4, 200, 14), circle(5, 250, 40)]);
    expect(look(LINE, 0, 1, Infinity)).toEqual({ behind: 1, crowded: 2 });
    expect(look([...LINE].reverse(), 1, 0, Infinity)).toEqual({ behind: 1, crowded: 2 });
    expect(look(LINE, 7, 8, Infinity)).toEqual({ behind: 3, crowded: 4 });
  });

  it('keeps the same room beside a line that runs down', () => {
    const down = [{ x: 0, y: 0 }, { x: 0, y: 300 }];
    for (const [x, crowded] of [[12, 1], [-12, 1], [14, 0], [-14, 0]] as const) expect(nodesInTheWay([circle(2, x, 100)])(down, 0, 1, Infinity)).toEqual({ behind: 0, crowded });
  });

  it('finds a large node whose middle is far from the line', () => {
    const wide = placedNode({ x: 150, y: 200, width: 40, height: 402 }, 2)!, long = placedNode({ x: 600, y: 0, width: 602, height: 10 }, 3)!;
    expect(nodesInTheWay([circle(0, 0, 0), wide, long])(LINE, 0, 1, Infinity)).toEqual({ behind: 2, crowded: 2 });
  });

  it('stops once it is behind more nodes than it may be', () => {
    const look = nodesInTheWay(Array.from({ length: 10 }, (_, i) => circle(i + 2, 30 + i * 25, 0)));
    expect(look(LINE, 0, 1, Infinity).behind).toBe(10);
    expect(look(LINE, 0, 1, 3).behind).toBe(4);
  });

  it.each([
    ['level', LINE, (i: number) => ({ x: 1000 + (i % 40) * 50, y: 600 + Math.floor(i / 40) * 50 })],
    // In the far corner of the box the line slants through.
    ['slanting', [{ x: 0, y: 0 }, { x: 3000, y: 3000 }], (i: number) => ({ x: 2000 + (i % 40) * 25, y: Math.floor(i / 40) * 25 })],
    ['bowed', Array.from({ length: 13 }, (_, i) => ({ x: i * 250, y: i * 250 + 40 * Math.sin(i * Math.PI / 12) })), (i: number) => ({ x: (i % 40) * 25, y: 2000 + Math.floor(i / 40) * 25 })],
  ])('does not look at nodes far away from a %s line, however many there are', (_, line, place) => {
    const looksAt = (far: number, large = false) => {
      let looks = 0;
      const counted = (node: PlacedNode): PlacedNode => Object.defineProperties({ ...node }, Object.fromEntries((['x', 'y', 'halfWidth', 'halfHeight'] as const)
        .map((name) => [name, { get: () => { looks++; return node[name]; } }])));
      const onLine = (t: number) => ({ x: line[0]!.x + (line.at(-1)!.x - line[0]!.x) * t, y: line[0]!.y + (line.at(-1)!.y - line[0]!.y) * t });
      const near = [onLine(0.001), onLine(0.999)].map(({ x, y }, i) => circle(i + 2, x, y));
      const nodes = [...near, ...Array.from({ length: far }, (_, i) => counted(circle(i + 4, place(i).x, place(i).y, 5)))];
      // It reaches over the whole map, but stands clear of the line.
      if (large) nodes.push(placedNode({ x: -4000, y: -4000, width: 7000, height: 7000 }, 2000)!);
      const look = nodesInTheWay(nodes);
      const building = looks;
      expect(look(line, 0, 1, Infinity)).toEqual({ behind: 2, crowded: 2 });
      return { building, looking: looks - building };
    };
    for (const far of [10, 100, 1000]) {
      expect(looksAt(far).building).toBeGreaterThan(far); // the counter does count
      expect(looksAt(far).looking).toBe(0);
      expect(looksAt(far, true).looking).toBe(0); // one large node widens no search but its own
    }
  });
});

/** What the way at a slot meets: how many nodes it is behind, how many it crowds. No entry: clear. `null`: it would run into its own two nodes. */
type Met = Record<number, readonly [number, number] | null>;
const wayIn = (met: Met, tried: number[] = [], limits: number[] = []) => (slot: number, most: number): Way | undefined => {
  tried.push(slot);
  limits.push(most);
  const way = met[slot] === undefined ? [0, 0] as const : met[slot];
  return way ? { slot, behind: way[0], crowded: way[1], route: [], points: [] } : undefined;
};

describe('placesOut', () => {
  it('goes from the middle outward, slot by slot, to 220 px', () => {
    expect(placesOut(0, 22, 1)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(placesOut(1.5, 22, 1)).toEqual([0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5, 9.5]);
    expect(placesOut(2, 50, 1)).toEqual([0, 1, 2, 3, 4]);
  });

  it('looks beyond its own places as far apart as a bundle that does not stand closer', () => {
    expect(placesOut(1, 22 / 4, 4)).toEqual([0, 1, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40]);
    expect(placesOut(2.5, 22 / 4, 4)).toEqual([0.5, 1.5, 2.5, 6, 10, 14, 18, 22, 26, 30, 34, 38]);
    expect(placesOut(0.5, 22 / 2 ** 30, 2 ** 30)).toEqual([0.5, ...Array.from({ length: 10 }, (_, i) => (i + 0.5) * 2 ** 30)]);
  });
});

describe('clearWays', () => {
  const ways = (slots: number[], met: Met, sides = [1, -1]) => {
    const tried: number[] = [];
    return { found: clearWays(slots, placesOut(Math.abs(slots.at(-1)!), 22, 1), sides, wayIn(met, tried)).map((way) => way?.slot), tried };
  };

  it('keeps the slots that are clear, and asks for no other', () => {
    expect(ways([-0.5, 0.5], {})).toEqual({ found: [-0.5, 0.5], tried: [-0.5, 0.5] });
  });

  it('moves a line to the nearest clear slot, right before left', () => {
    expect(ways([0], { 0: [1, 1] }).found).toEqual([1]);
    expect(ways([0], { 0: [1, 1], 1: [0, 1] }).found).toEqual([-1]);
    expect(ways([0], { 0: [1, 1], 1: [1, 2], [-1]: null }).found).toEqual([2]);
    expect(ways([0], { 0: [0, 1] }).found).toEqual([1]); // too close to a node is not clear
  });

  it('gives no two lines one slot', () => {
    expect(ways([-1, 0, 1], { 0: [1, 1] }).found).toEqual([-1, 2, 1]);
    expect(ways([-0.5, 0.5], { [-0.5]: [1, 1], 0.5: [1, 1] }).found).toEqual([1.5, -1.5]);
  });

  it('looks on the open sides only, also when nothing there is clear', () => {
    expect(ways([0.5, 1.5], { 0.5: [1, 1] }, [1])).toEqual({ found: [2.5, 1.5], tried: [0.5, 1.5, 0.5, 2.5] });
    expect(ways([-0.5], { [-0.5]: [1, 1], [-1.5]: [0, 1] }, [-1]).found).toEqual([-2.5]);
    const right = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 0.5, [2, 2] as [number, number]]));
    expect(ways([0.5], { ...right, 3.5: [1, 2] }, [1]).found).toEqual([3.5]);
  });

  it('asks for no way beyond the first clear one', () => {
    expect(ways([0], { 0: [1, 1], 1: [1, 1], [-1]: [1, 1], 2: [1, 1] }).tried).toEqual([0, 0, 1, -1, 2, -2]);
  });

  it('counts no further than the best way so far', () => {
    const limits: number[] = [];
    clearWays([0], placesOut(0, 22, 1), [1, -1], wayIn({ 0: [5, 5], 1: [3, 3], [-1]: [4, 4], 2: [2, 2], [-2]: [2, 2] }, [], limits));
    expect(limits).toEqual([0, Infinity, 5, 3, 3, 2, 2]);
  });

  it('takes the way behind the fewest nodes when none is clear, then the least crowded, then the nearest', () => {
    const all = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [i - 10, [2, 3] as [number, number]]));
    expect(ways([0], all).found).toEqual([0]);
    expect(ways([0], { ...all, 4: [1, 5], 7: [1, 5] }).found).toEqual([4]);
    expect(ways([0], { ...all, 4: [1, 5], 7: [1, 4] }).found).toEqual([7]);
    expect(Math.max(...ways([0], all).tried)).toBe(10); // 220 px out and no farther
  });

  it('passes over a slot whose line would run into its own two nodes', () => {
    const none = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [i - 10, null]));
    expect(ways([0], { ...none, 0: [1, 1] }).found).toEqual([0]);
    expect(ways([0], { ...none, 0: [1, 1], 5: [0, 0] }).found).toEqual([5]);
  });
});

describe('waysAround', () => {
  const there = { edges: [0, 1], slots: [0.5, 1.5], sides: [1] } as const, back = { edges: [2], slots: [-0.5], sides: [-1] } as const;
  /** Every slot on one side of the bundle, met by the same. */
  const side = (sign: 1 | -1, way: readonly [number, number] | null): Met => Object.fromEntries(Array.from({ length: 10 }, (_, i) => [sign * (i + 0.5), way]));
  const ways = (met: Met, tried: number[] = []) => waysAround([there, back], placesOut(1.5, 22, 1), wayIn(met, tried)).map((lane) => lane.map((way) => way?.slot));

  it('keeps each line on its own side while a way there is behind no node', () => {
    expect(ways({})).toEqual([[0.5, 1.5], [-0.5]]);
    expect(ways({ 0.5: [1, 1], [-0.5]: [1, 1] })).toEqual([[2.5, 1.5], [-1.5]]);
    expect(ways({ ...side(-1, [2, 2]), [-3.5]: [0, 1] })).toEqual([[0.5, 1.5], [-3.5]]); // a tight way of its own
  });

  it('crosses to the nearest clear way that no other line has', () => {
    expect(ways(side(-1, [1, 1]))).toEqual([[0.5, 1.5], [2.5]]);
    expect(ways(side(1, [1, 1]))).toEqual([[-1.5, -2.5], [-0.5]]);
    expect(ways({ ...side(1, [1, 1]), [-0.5]: [1, 1], [-2.5]: [0, 1] })).toEqual([[-3.5, -4.5], [-1.5]]);
    expect(ways({ ...side(1, [1, 1]), [-1.5]: null })).toEqual([[-2.5, -3.5], [-0.5]]);
  });

  it('looks across only for the lines that are behind a node, and no farther than the first clear way for each', () => {
    const tried: number[] = [], met = { ...side(1, [1, 1]), 0.5: [0, 1] as const };
    expect(ways(met, tried)).toEqual([[0.5, -1.5], [-0.5]]); // the tight one stays, the blocked one crosses
    expect(tried.filter((slot) => slot < 0)).toEqual([-0.5, -1.5]);
  });

  it('takes a clear way on the other side before a nearer tight one, and a tight one before staying behind a node', () => {
    expect(ways({ ...side(1, [1, 1]), [-1.5]: [0, 1] })).toEqual([[-2.5, -3.5], [-0.5]]);
    expect(ways({ ...side(1, [1, 1]), ...side(-1, [1, 1]), [-0.5]: [0, 0], [-4.5]: [0, 1] })).toEqual([[0.5, -4.5], [-0.5]]);
  });

  it('lets the line behind the most nodes cross first, so the others keep the best ways of their own side', () => {
    const met = { ...side(1, [3, 3]), 0.5: [2, 2] as const, 1.5: [1, 1] as const, ...side(-1, [1, 1]), [-0.5]: [0, 0] as const, [-2.5]: [0, 0] as const };
    expect(ways(met)).toEqual([[1.5, -2.5], [-0.5]]);
    expect(ways({ ...met, [-3.5]: [0, 0] })).toEqual([[-2.5, -3.5], [-0.5]]);
  });

  it('stays behind the fewest nodes on its own side when the other has no clear way left', () => {
    const none = { ...side(1, [2, 2]), ...side(-1, [1, 1]), 3.5: [1, 2] as const };
    expect(ways(none)).toEqual([[3.5, 0.5], [-0.5]]);
    expect(ways({ ...none, [-9.5]: [0, 0] })).toEqual([[3.5, 0.5], [-9.5]]); // 209 px out
    expect(ways({ ...none, [-10.5]: [0, 0] })).toEqual([[3.5, 0.5], [-0.5]]); // 231 px out is too far
    expect(ways({ ...none, [-4.5]: [0, 0], [-0.5]: [0, 0] })).toEqual([[3.5, -4.5], [-0.5]]);
  });

  it('leaves a bundle with both sides open as it is', () => {
    const lane = { edges: [0], slots: [0], sides: [1, -1] } as const, tried: number[] = [];
    const met = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [i - 10, [1, 1] as const]));
    expect(waysAround([lane], placesOut(0, 22, 1), wayIn(met, tried))[0]![0]!.slot).toBe(0);
    expect(tried).toEqual(clearWaysTried(met));
  });
});

/** Every slot a single line asks for on its own. */
const clearWaysTried = (met: Met): number[] => {
  const tried: number[] = [];
  clearWays([0], placesOut(0, 22, 1), [1, -1], wayIn(met, tried));
  return tried;
};
