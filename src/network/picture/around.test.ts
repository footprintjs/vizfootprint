import { describe, expect, it } from 'vitest';
import { clearWays, nodesInTheWay, type Try } from './around.js';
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
    const looksAt = (far: number) => {
      let looks = 0;
      const counted = (node: PlacedNode): PlacedNode => Object.defineProperties({ ...node }, Object.fromEntries((['x', 'y', 'halfWidth', 'halfHeight'] as const)
        .map((name) => [name, { get: () => { looks++; return node[name]; } }])));
      const onLine = (t: number) => ({ x: line[0]!.x + (line.at(-1)!.x - line[0]!.x) * t, y: line[0]!.y + (line.at(-1)!.y - line[0]!.y) * t });
      const near = [onLine(0.001), onLine(0.999)].map(({ x, y }, i) => circle(i + 2, x, y));
      const nodes = [...near, ...Array.from({ length: far }, (_, i) => counted(circle(i + 4, place(i).x, place(i).y, 5)))];
      const look = nodesInTheWay(nodes);
      const building = looks;
      expect(look(line, 0, 1, Infinity)).toEqual({ behind: 2, crowded: 2 });
      return { building, looking: looks - building };
    };
    for (const far of [10, 100, 1000]) {
      expect(looksAt(far).building).toBeGreaterThan(far); // the counter does count
      expect(looksAt(far).looking).toBe(0);
    }
  });
});

describe('clearWays', () => {
  /** Ways that meet what `met` says at each slot: how many behind, how many crowded. No entry: clear. `null`: no room. */
  const ways = (slots: number[], met: Record<number, [number, number] | null>, sides = [1, -1], step = 22) => {
    const tried: number[] = [];
    const found = clearWays(slots, step, sides, (slot) => {
      tried.push(slot);
      const [behind, crowded] = met[slot] === undefined ? [0, 0] : met[slot] ?? [-1, -1];
      return behind < 0 ? undefined : { slot, behind, crowded, route: [], points: [] } satisfies Try;
    });
    return { found: found.map((way) => way?.slot), tried };
  };

  it('keeps the slots that are clear, and asks for no other', () => {
    expect(ways([-0.5, 0.5], {})).toEqual({ found: [-0.5, 0.5], tried: [-0.5, 0.5] });
  });

  it('moves a line to the nearest clear slot, right before left', () => {
    expect(ways([0], { 0: [1, 1] }).found).toEqual([1]);
    expect(ways([0], { 0: [1, 1], 1: [0, 1] }).found).toEqual([-1]);
    expect(ways([0], { 0: [1, 1], 1: [1, 2], [-1]: null }).found).toEqual([2]);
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

  it('takes the way behind the fewest nodes when none is clear, then the least crowded, then the nearest', () => {
    const all = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [i - 10, [2, 3] as [number, number]]));
    expect(ways([0], all).found).toEqual([0]);
    expect(ways([0], { ...all, 4: [1, 5], 7: [1, 5] }).found).toEqual([4]);
    expect(ways([0], { ...all, 4: [1, 5], 7: [1, 4] }).found).toEqual([7]);
    expect(Math.max(...ways([0], all).tried)).toBe(10); // 220 px out and no farther
  });

  it('answers fewer when no more can be seen', () => {
    const none = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [i - 10, null]));
    expect(ways([0], none).found).toEqual([undefined]);
    expect(ways([-1, 0, 1], { ...none, 0: [1, 1], 5: [0, 0] }).found).toEqual([5, 0, undefined]);
  });
});
