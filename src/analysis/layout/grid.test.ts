import { describe, expect, it } from 'vitest';
import { grid, gridCellsOf } from './grid.js';
import { randomNetworks } from './networks.fixture.js';
import { placesOf } from './slot.js';

const sized = (n: number, width = 100, height = 20) => Array.from({ length: n }, () => ({ width, height }));
const COLUMNS = { row: 'shelf', column: 'slot' };

describe('grid', () => {
  it('fills a block in row order, as many columns as rows or one more', () => {
    const place = (n: number) => placesOf(grid, { nodes: sized(n), edges: [], directed: false, options: {} });
    expect(place(0)).toEqual([]);
    expect(place(1)).toEqual([[50, 10]]);
    expect(place(2)).toEqual([[50, 10], [198, 10]]);
    expect(place(5)).toEqual([[50, 10], [198, 10], [346, 10], [50, 78], [198, 78]]);
  });

  it('stands each node in the cell its columns name, row 0 on top, and keeps the gaps', () => {
    const rows = [{ shelf: 0, slot: 0 }, { shelf: 3, slot: 0 }, { shelf: null, slot: 1 }, { shelf: 1 }, { shelf: -1, slot: 2 }];
    const cells = gridCellsOf(rows, COLUMNS);
    expect(cells).toEqual([[0, 0], [3, 0], null, null, [-1, 2]]);
    expect(placesOf(grid, { nodes: sized(5), edges: [], directed: false, options: { cells } })).toEqual([[50, 10], [50, 214], null, null, [346, -58]]);
  });

  it('refuses a cell that is no whole number, and two nodes in one cell', () => {
    const refusal = (...rows: object[]) => expect(() => gridCellsOf(rows as never, COLUMNS));
    refusal({ shelf: 1.5, slot: 0 }).toThrow('the layout "grid" reads whole numbers from column "shelf", and one cell holds 1.5; write a whole number, or leave the cell empty for a node with no place');
    refusal({ shelf: 1, slot: '2' }).toThrow('from column "slot", and one cell holds "2"');
    refusal({ shelf: NaN, slot: 1 }).toThrow('one cell holds NaN');
    refusal({ shelf: 2 ** 53, slot: 1 }).toThrow('one cell holds 9007199254740992'); // too large to tell from the one beside it
    refusal({ shelf: new Date('2026-03-01'), slot: 1 }).toThrow('one cell holds 2026-03-01T00:00:00.000Z;'); // the same words in every time zone
    refusal({ shelf: 1, slot: 2 }, { shelf: 2, slot: 1 }, { shelf: 1, slot: 2 }).toThrow('the layout "grid" finds two nodes at "shelf" 1 and "slot" 2, and one would hide the other; give one of them another cell, or leave its cells empty');
  });

  it('keeps nodes of any size apart', () => {
    for (const { nodes } of randomNetworks(40)) {
      const places = placesOf(grid, { nodes, edges: [], directed: false, options: {} }) as [number, number][];
      places.forEach((a, i) => places.slice(0, i).forEach((b, j) => {
        const apart = Math.abs(a[0] - b[0]) >= (nodes[i]!.width + nodes[j]!.width) / 2 || Math.abs(a[1] - b[1]) >= (nodes[i]!.height + nodes[j]!.height) / 2;
        expect(apart).toBe(true);
      }));
    }
  });
});
