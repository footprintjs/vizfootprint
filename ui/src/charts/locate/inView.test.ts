/**
 * A TABLE ROW'S PLACE IS A PART OF IT IN VIEW (`rowInView`), READ WITHOUT
 * MOVING ANYTHING, and the separate step that brings a row into view
 * (`revealRow`), on a stubbed layout laid out as a browser lays it: a frame of
 * 200 × 120 px of client area at (10, 20) with a 1 px border, header CELLS of
 * 24 px that stick to the frame's top whatever it is scrolled (the stylesheet
 * makes the `th` sticky, not the `thead`), rows of 30 px, cells of the widths
 * given. Every expected number is worked by hand, and a seeded sweep checks the
 * laws against an oracle.
 *
 * | layout                                              | answer                                                  |
 * |-----------------------------------------------------|---------------------------------------------------------|
 * | a row in view, not scrolled                         | its first cell                                          |
 * | a row wider than the frame, scrolled right past cell 1 | cell 2, cut at the frame's left edge                  |
 * | scrolled to the far right                           | the last cell, cut to the frame                         |
 * | a frozen first column, scrolled right               | the frozen cell, which never scrolls                    |
 * | a cell showing a sliver narrower than a press       | the next cell shown at least `MIN_PRESS_WIDTH` wide     |
 * | every cell's part narrower than a press             | the widest part                                         |
 * | a row below the view / wholly under the header      | `scrolled-out`, and nothing scrolls                     |
 * | a row partly under the header                       | its part below the header                               |
 * | `revealRow`: a row below / under the header         | the least vertical scroll that shows it whole           |
 * | `revealRow`: a row taller than the view             | aligned to the view's top                               |
 * | a frame whose height is all header, or of no width  | `not-laid-out` (and `revealRow` leaves it as it is)     |
 * | a row of no cells, or of cells of no size           | `not-drawn`                                             |
 * | a table drawn smaller or larger (`transform`, `zoom`) | the same row, and the scroll in the frame's own pixels |
 * | a frame whose size is no whole number               | as at its own size: a rounding is no scale              |
 */
import { describe, expect, it } from 'vitest';
import { MIN_PRESS_WIDTH, revealRow, rowInView, type RowLayout, type ScrollFrame } from './inView.js';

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
    // the header's cells stick at the frame's top (21) however far the rows scroll; the frozen first one never scrolls sideways
    header: header === null ? null : o.widths.map((w, j) => ({ getBoundingClientRect: () => ({ left: o.frozen === true && j === 0 ? 11 : 11 - scrollLeft + o.widths.slice(0, j).reduce((a, b) => a + b, 0), top: 21, width: w, height: header }) })),
    row: { getBoundingClientRect: () => ({ left: 11 - scrollLeft, top: top(), width: total, height: rowHeight }), cells },
  };
  return { layout, frame };
}

describe('a table in a part of the page that is drawn smaller or larger', () => {
  /** The same layout as seen from the page: every measured box is `scale` times as large, and the frame's own sizes stay. */
  function seen({ layout }: ReturnType<typeof lay>, scale: number, offset = { offsetWidth: 202, offsetHeight: 122 }): RowLayout {
    const through = ({ getBoundingClientRect: measure }: { getBoundingClientRect(): { left: number; top: number; width: number; height: number } }) => ({ getBoundingClientRect: () => { const { left, top, width, height } = measure(); return { left: left * scale, top: top * scale, width: width * scale, height: height * scale }; } });
    const { frame, header, row } = layout;
    return {
      frame: Object.defineProperty({ ...through(frame), ...offset, clientLeft: 1, clientTop: 1, clientWidth: frame.clientWidth, clientHeight: frame.clientHeight, scrollTop: 0 }, 'scrollTop', { get: () => frame.scrollTop, set: (to: number) => { frame.scrollTop = to; } }),
      header: Array.from(header!, through), row: { ...through(row), cells: Array.from(row.cells, through) },
    };
  }

  it.each([.5, 2])('at %d: a row is in view, scrolled out, and brought in as at its own size', (scale) => {
    const plain = lay({ widths: [300, 300], row: 5 }), drawn = lay({ widths: [300, 300], row: 5 });
    const layout = seen(drawn, scale);
    expect([rowInView(plain.layout), rowInView(layout)]).toEqual([{ found: false, reason: 'scrolled-out' }, { found: false, reason: 'scrolled-out' }]);
    revealRow(plain.layout);
    revealRow(layout);
    expect([plain.frame.scrollTop, drawn.frame.scrollTop]).toEqual([84, 84]);
    expect(rowInView(layout)).toEqual({ found: true, box: { left: 11 * scale, top: 111 * scale, width: 200 * scale, height: 30 * scale } });
  });

  it('takes the rounding of a laid-out size for no scale, and nothing where a frame has no size', () => {
    for (const offset of [{ offsetWidth: 203, offsetHeight: 121 }, { offsetWidth: 0, offsetHeight: 0 }]) {
      const near = { ...offset, offsetWidth: offset.offsetWidth && 202.6, offsetHeight: offset.offsetHeight && 121.4 };
      expect(rowInView(seen(lay({ widths: [80] }), 1, near))).toEqual(rowInView(lay({ widths: [80] }).layout));
    }
  });
});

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

  it('a cell showing a sliver narrower than a press is passed over for the next cell shown at least a press wide', () => {
    // cells of 100 scrolled 99.5 right: the first shows half a pixel (11..11.5), the second 11.5..111.5
    const { layout } = lay({ widths: [100, 100, 100], scrollLeft: 99.5 });
    expect(rowInView(layout)).toEqual({ found: true, box: { left: 11.5, top: 45, width: 100, height: 30 } });
    // 23 px of the first cell is still under a press's width: the second is chosen
    expect(rowInView(lay({ widths: [100, 100, 100], scrollLeft: 77 }).layout)).toEqual({ found: true, box: { left: 34, top: 45, width: 100, height: 30 } });
    // exactly a press wide: the first is chosen
    expect(rowInView(lay({ widths: [100, 100, 100], scrollLeft: 100 - MIN_PRESS_WIDTH }).layout)).toEqual({ found: true, box: { left: 11, top: 45, width: MIN_PRESS_WIDTH, height: 30 } });
  });

  it('when no cell shows a press\'s width, the widest part shown is the place', () => {
    // a frame 30 px wide over cells of 20: scrolled 15, the first shows 5 px, the second 20, the third 5
    expect(rowInView(lay({ widths: [20, 20, 20], scrollLeft: 15, width: 30 }).layout)).toEqual({ found: true, box: { left: 16, top: 45, width: 20, height: 30 } });
    // two parts of one width: the first of them
    expect(rowInView(lay({ widths: [10, 10], width: 30 }).layout)).toEqual({ found: true, box: { left: 11, top: 45, width: 10, height: 30 } });
  });

  it('a row below the view is scrolled-out, and nothing is scrolled', () => {
    // row 5 stands at 45 + 150 = 195..225; the view ends at 21 + 120 = 141
    const { layout, frame } = lay({ widths: [300, 300], row: 5, scrollLeft: 350 });
    expect(rowInView(layout)).toEqual({ found: false, reason: 'scrolled-out' });
    expect(frame.scrollTop).toBe(0);
  });

  it('a row wholly under the stuck header cells is scrolled-out; one partly under them is its part below them', () => {
    // scrolled 60: row 1 stands at 45 + 30 − 60 = 15..45, wholly under the header (21..45)
    const covered = lay({ widths: [80], row: 1, scrollTop: 60 });
    expect(rowInView(covered.layout)).toEqual({ found: false, reason: 'scrolled-out' });
    expect(covered.frame.scrollTop).toBe(60);
    // scrolled 50: row 1 stands at 25..55, its part 45..55 is below the header
    expect(rowInView(lay({ widths: [80], row: 1, scrollTop: 50 }).layout)).toEqual({ found: true, box: { left: 11, top: 45, width: 80, height: 10 } });
  });

  it('revealRow: the least vertical scroll that shows a row below the view whole, never sideways', () => {
    const { layout, frame } = lay({ widths: [300, 300], row: 5, scrollLeft: 350 });
    revealRow(layout);
    // 225 − 141 = 84 up
    expect(frame.scrollTop).toBe(84);
    expect(rowInView(layout)).toEqual({ found: true, box: { left: 11, top: 111, width: 200, height: 30 } });
  });

  it('revealRow: a row under the stuck header is scrolled down to stand just below it; a row in view is left where it is', () => {
    // scrolled 50: row 1 stands at 25, under the header (21..45): back by 20
    const { layout, frame } = lay({ widths: [80], row: 1, scrollTop: 50 });
    revealRow(layout);
    expect(frame.scrollTop).toBe(30);
    revealRow(layout);
    expect(frame.scrollTop).toBe(30);
    expect(rowInView(layout)).toEqual({ found: true, box: { left: 11, top: 45, width: 80, height: 30 } });
  });

  it('revealRow: a row taller than the view is aligned to the view\'s top, and the part in view is its place', () => {
    // a row of 200 px at row 1 (245..445) in a view of 45..141: aligned to its top, 200 px down
    const { layout, frame } = lay({ widths: [80], row: 1, rowHeight: 200 });
    revealRow(layout);
    expect(frame.scrollTop).toBe(200);
    expect(rowInView(layout)).toEqual({ found: true, box: { left: 11, top: 45, width: 80, height: 96 } });
  });

  it('revealRow on a frame that cannot scroll far enough: the part of the row in view is the place', () => {
    const { layout, frame } = lay({ widths: [80], row: 3, maxScrollTop: 10 });
    revealRow(layout);
    // row 3 at 135..165, scrolled the most the frame goes (10): 125..155, in view to 141
    expect(frame.scrollTop).toBe(10);
    expect(rowInView(layout)).toEqual({ found: true, box: { left: 11, top: 125, width: 80, height: 16 } });
  });

  it('with no header, the view is the whole client area', () => {
    expect(rowInView(lay({ widths: [80], header: null }).layout)).toEqual({ found: true, box: { left: 11, top: 21, width: 80, height: 30 } });
  });

  it('a frame whose height is all header, or of no width, has no room for a row, and revealRow leaves it as it is', () => {
    expect(rowInView(lay({ widths: [80], height: 24 }).layout)).toEqual({ found: false, reason: 'not-laid-out' });
    const narrow = lay({ widths: [80], width: 0, row: 9 });
    expect(rowInView(narrow.layout)).toEqual({ found: false, reason: 'not-laid-out' });
    revealRow(narrow.layout);
    expect(narrow.frame.scrollTop).toBe(0);
  });

  it('an empty list of header cells covers nothing', () => {
    const { layout } = lay({ widths: [80], header: null });
    expect(rowInView({ ...layout, header: [] })).toEqual(rowInView(layout));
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

describe('rowInView and revealRow — the laws, over 500 seeded layouts', () => {
  it('asking moves nothing; a row out of the view is scrolled-out; a found box is in the view and in the cell the press-width rule picks; revealRow then finds it', () => {
    const view = { left: 11, top: 45, right: 211, bottom: 141 };
    for (let seed = 1; seed <= 500; seed += 1) {
      const rand = seeded(seed);
      const widths = Array.from({ length: 1 + Math.floor(rand() * 6) }, () => 2 + Math.floor(rand() * 200));
      const total = widths.reduce((a, b) => a + b, 0);
      const scrollLeft = rand() * Math.max(1, total - 200);
      const o: Lay = { widths, scrollLeft, row: Math.floor(rand() * 20), scrollTop: Math.floor(rand() * 400), frozen: rand() < 0.3 };
      const { layout, frame } = lay(o);
      const before = frame.scrollTop;
      const place = rowInView(layout);
      expect(frame.scrollTop, `seed ${seed}: asking scrolled`).toBe(before);
      const whole = layout.row.getBoundingClientRect();
      const meets = whole.top + whole.height > view.top && whole.top < view.bottom;
      if (!meets) {
        expect(place, `seed ${seed}`).toEqual({ found: false, reason: 'scrolled-out' });
        revealRow(layout);
        expect(rowInView(layout).found, `seed ${seed}: revealed and still not found`).toBe(true);
        continue;
      }
      if (!place.found) throw new Error(`seed ${seed}: no place in ${JSON.stringify(o)}`);
      const { box } = place;
      expect(box.left >= view.left && box.top >= view.top && box.left + box.width <= view.right && box.top + box.height <= view.bottom, `seed ${seed}`).toBe(true);
      // the oracle's own pick: each cell's shown width, the first at least a press wide, else the widest (the first of equals)
      const cells = Array.from(layout.row.cells as ArrayLike<{ getBoundingClientRect(): { left: number; top: number; width: number; height: number } }>).map((c) => c.getBoundingClientRect());
      const shown = cells.map((c) => Math.min(c.left + c.width, view.right) - Math.max(c.left, view.left));
      let pick = shown.findIndex((w) => w >= MIN_PRESS_WIDTH);
      if (pick < 0) pick = shown.indexOf(Math.max(...shown));
      const cell = cells[pick]!;
      expect(box.left >= cell.left && box.left + box.width <= cell.left + cell.width && box.top >= cell.top && box.top + box.height <= cell.top + cell.height, `seed ${seed}`).toBe(true);
      expect(box.width, `seed ${seed}`).toBeCloseTo(shown[pick]!, 9);
      // the middle a press lands on is on the row and in view
      const middle = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      expect(middle.x > view.left && middle.x < view.right && middle.y > view.top && middle.y < view.bottom, `seed ${seed}`).toBe(true);
    }
  });
});
