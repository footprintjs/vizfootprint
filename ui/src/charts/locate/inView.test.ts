/**
 * A TABLE ROW'S PLACE IS A PART OF IT IN VIEW (`rowInView`), on a stubbed
 * layout: a frame of 200 × 120 px of client area at (10, 20) with a 1 px
 * border, a sticky header of 24 px, rows of 30 px, cells of the widths given.
 * Every expected number is worked by hand, and a seeded sweep checks the one
 * law against an oracle: the box is inside the view and inside the row's first
 * cell the view shows.
 *
 * | layout                                              | answer                                                  |
 * |-----------------------------------------------------|---------------------------------------------------------|
 * | a row in view, not scrolled                         | its first cell                                          |
 * | a row wider than the frame, scrolled right past cell 1 | cell 2, cut at the frame's left edge                  |
 * | scrolled to the far right                           | the last cell, cut to the frame                         |
 * | a frozen first column, scrolled right               | the frozen cell, which never scrolls                    |
 * | a row below the view / under the header             | scrolled vertically (never sideways) into the view      |
 * | a row taller than the view                          | aligned to the view's top                               |
 * | a frame whose height is all header, or of no width  | `not-laid-out`                                          |
 * | a row of no cells, or of cells of no size           | `not-drawn`                                             |
 */
import { describe, expect, it } from 'vitest';
import { rowInView, type RowLayout, type ScrollFrame } from './inView.js';

interface Lay {
  /** The cells' widths, in the row's order. */
  readonly widths: readonly number[];
  /** Which row (0 first) is asked. */
  readonly row?: number;
  readonly scrollLeft?: number;
  readonly scrollTop?: number;
  /** The first cell stays at the frame's left edge (`position: sticky; left: 0`). */
  readonly frozen?: boolean;
  readonly height?: number;
  readonly width?: number;
  readonly rowHeight?: number;
  /** The frame scrolls no further than this. */
  readonly maxScrollTop?: number;
  readonly header?: number | null;
}

/** A stubbed layout: the frame's border is 1 px, its client area `width` × `height` from (11, 21). */
function lay(o: Lay): { readonly layout: RowLayout; readonly frame: ScrollFrame } {
  const height = o.height ?? 120;
  const width = o.width ?? 200;
  const rowHeight = o.rowHeight ?? 30;
  const header = o.header === undefined ? 24 : o.header;
  const max = o.maxScrollTop ?? Infinity;
  let scrollTop = o.scrollTop ?? 0;
  const frame: ScrollFrame = {
    getBoundingClientRect: () => ({ left: 10, top: 20, width: width + 2, height: height + 2 }),
    clientLeft: 1,
    clientTop: 1,
    clientWidth: width,
    clientHeight: height,
    get scrollTop() {
      return scrollTop;
    },
    set scrollTop(v: number) {
      scrollTop = Math.min(max, Math.max(0, v));
    },
  };
  const scrollLeft = o.scrollLeft ?? 0;
  const top = (): number => 21 + (header ?? 0) + (o.row ?? 0) * rowHeight - scrollTop;
  const total = o.widths.reduce((a, b) => a + b, 0);
  const cells = o.widths.map((w, j) => ({
    getBoundingClientRect: () => ({ left: o.frozen === true && j === 0 ? 11 : 11 - scrollLeft + o.widths.slice(0, j).reduce((a, b) => a + b, 0), top: top(), width: w, height: rowHeight }),
  }));
  const layout: RowLayout = {
    frame,
    header: header === null ? null : { getBoundingClientRect: () => ({ left: 11 - scrollLeft, top: 21, width: total, height: header }) },
    row: { getBoundingClientRect: () => ({ left: 11 - scrollLeft, top: top(), width: total, height: rowHeight }), cells },
  };
  return { layout, frame };
}

describe('rowInView — the cases', () => {
  it('a row in view, not scrolled: its first cell, whole', () => {
    expect(rowInView(lay({ widths: [80, 80, 80] }).layout)).toEqual({ found: true, box: { left: 11, top: 45, width: 80, height: 30 } });
  });

  it('a row wider than the frame, scrolled right past its first cell: the second, cut at the frame\'s left edge', () => {
    // two cells of 300 from the frame's left (11): scrolled 350, the first spans −339..−39, the second −39..261
    const { layout } = lay({ widths: [300, 300], scrollLeft: 350 });
    expect(rowInView(layout)).toEqual({ found: true, box: { left: 11, top: 45, width: 200, height: 30 } });
  });

  it('scrolled to the far right: the last cell, cut to the frame', () => {
    // widths 150 × 4 = 600 in a frame of 200, scrolled 400: cells at −389, −239, −89..61, 61..211
    const { layout } = lay({ widths: [150, 150, 150, 150], scrollLeft: 400 });
    expect(rowInView(layout)).toEqual({ found: true, box: { left: 11, top: 45, width: 50, height: 30 } });
  });

  it('scrolled back to the left: the first cell again, cut at the frame\'s right edge', () => {
    const { layout } = lay({ widths: [300, 300], scrollLeft: 0 });
    expect(rowInView(layout)).toEqual({ found: true, box: { left: 11, top: 45, width: 200, height: 30 } });
  });

  it('a frozen first column, scrolled right: the frozen cell, which never scrolls', () => {
    const { layout } = lay({ widths: [60, 300, 300], scrollLeft: 300, frozen: true });
    expect(rowInView(layout)).toEqual({ found: true, box: { left: 11, top: 45, width: 60, height: 30 } });
  });

  it('a row below the view is scrolled into it, the least that shows it whole, and never sideways', () => {
    // row 5 stands at 45 + 150 = 195..225; the view ends at 21 + 120 = 141: up by 84
    const { layout, frame } = lay({ widths: [300, 300], row: 5, scrollLeft: 350 });
    expect(rowInView(layout)).toEqual({ found: true, box: { left: 11, top: 111, width: 200, height: 30 } });
    expect(frame.scrollTop).toBe(84);
  });

  it('a row under the sticky header is scrolled down to stand just below it', () => {
    // scrolled 50: row 1 stands at 45 + 30 − 50 = 25, under the header (21..45): back by 20
    const { layout, frame } = lay({ widths: [80], row: 1, scrollTop: 50 });
    expect(rowInView(layout)).toEqual({ found: true, box: { left: 11, top: 45, width: 80, height: 30 } });
    expect(frame.scrollTop).toBe(30);
  });

  it('a row taller than the view is aligned to the view\'s top, and the part in view is its place', () => {
    // a row of 200 px at row 1 (245..445) in a view of 45..141: aligned to its top, 200 px down
    const { layout, frame } = lay({ widths: [80], row: 1, rowHeight: 200 });
    expect(rowInView(layout)).toEqual({ found: true, box: { left: 11, top: 45, width: 80, height: 96 } });
    expect(frame.scrollTop).toBe(200);
  });

  it('a frame that cannot scroll far enough: the part of the row in view is the place', () => {
    const { layout, frame } = lay({ widths: [80], row: 3, maxScrollTop: 10 });
    // row 3 at 135..165, scrolled the most the frame goes (10): 125..155, in view to 141
    expect(rowInView(layout)).toEqual({ found: true, box: { left: 11, top: 125, width: 80, height: 16 } });
    expect(frame.scrollTop).toBe(10);
  });

  it('with no header, the view is the whole client area', () => {
    expect(rowInView(lay({ widths: [80], header: null }).layout)).toEqual({ found: true, box: { left: 11, top: 21, width: 80, height: 30 } });
  });

  it('a frame whose height is all header, or of no width, has no room for a row', () => {
    expect(rowInView(lay({ widths: [80], height: 24 }).layout)).toEqual({ found: false, reason: 'not-laid-out' });
    expect(rowInView(lay({ widths: [80], width: 0 }).layout)).toEqual({ found: false, reason: 'not-laid-out' });
  });

  it('a row of no cells, or of cells of no size, is not drawn', () => {
    expect(rowInView(lay({ widths: [] }).layout)).toEqual({ found: false, reason: 'not-drawn' });
    expect(rowInView(lay({ widths: [0, 0] }).layout)).toEqual({ found: false, reason: 'not-drawn' });
  });
});

/** mulberry32: a seeded generator, so a failure names the seed that made it. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('rowInView — the law, over 500 seeded layouts', () => {
  it('the box is inside the view and inside the first cell the view shows, and only the vertical scroll moved', () => {
    for (let seed = 1; seed <= 500; seed += 1) {
      const rand = seeded(seed);
      const widths = Array.from({ length: 1 + Math.floor(rand() * 6) }, () => 20 + Math.floor(rand() * 200));
      const total = widths.reduce((a, b) => a + b, 0);
      const scrollLeft = Math.floor(rand() * Math.max(1, total - 200));
      const o: Lay = { widths, scrollLeft, row: Math.floor(rand() * 20), scrollTop: Math.floor(rand() * 400), frozen: rand() < 0.3 };
      const { layout } = lay(o);
      const place = rowInView(layout);
      if (!place.found) throw new Error(`seed ${seed}: no place in ${JSON.stringify(o)}`);
      const { box } = place;
      // the oracle: the view, and the cells as laid (after the answer's own scroll)
      const view = { left: 11, top: 45, right: 211, bottom: 141 };
      expect(box.left >= view.left && box.top >= view.top && box.left + box.width <= view.right && box.top + box.height <= view.bottom, `seed ${seed}`).toBe(true);
      const cells = layout.row.cells as ArrayLike<{ getBoundingClientRect(): { left: number; top: number; width: number; height: number } }>;
      const shown = Array.from(cells).map((c) => c.getBoundingClientRect()).findIndex((c) => Math.min(c.left + c.width, view.right) > Math.max(c.left, view.left));
      const cell = cells[shown]!.getBoundingClientRect();
      expect(box.left >= cell.left && box.left + box.width <= cell.left + cell.width && box.top >= cell.top && box.top + box.height <= cell.top + cell.height, `seed ${seed}`).toBe(true);
      // the middle a press lands on is on the row and in view
      const middle = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      expect(middle.x > view.left && middle.x < view.right && middle.y > view.top && middle.y < view.bottom, `seed ${seed}`).toBe(true);
    }
  });
});
