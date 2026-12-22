// @vitest-environment jsdom
/**
 * A MARK IN A FRAME THAT SCROLLS BOTH WAYS, on a frame of 200 by 100 px of client area at (11, 21), inside a border of
 * 1 px. Marks are given where they are in the map, and the frame moves them as a browser does.
 *
 * | the mark                                | the answer                                         |
 * |-----------------------------------------|----------------------------------------------------|
 * | whole in the frame                      | its own box, and nothing scrolls                   |
 * | cut by an edge                          | the part in the frame                              |
 * | less than a pixel of it in the frame    | `scrolled-out`; `reveal` scrolls the least it takes |
 * | larger than the frame                   | its left and its top are shown                     |
 * | in a part of the page drawn smaller     | the same, in the pixels of the frame               |
 */
import { describe, expect, it } from 'vitest';
import { locatePort, type Place, type ScreenBox } from '../../contract/locate.js';
import { bringIntoView, centreInView, portInFrame, shownPart } from './scrolled.js';

function frameOf(scrollLeft = 0, scrollTop = 0): HTMLElement {
  const frame = document.createElement('div');
  Object.defineProperties(frame, { clientLeft: { value: 1 }, clientTop: { value: 1 }, clientWidth: { value: 200 }, clientHeight: { value: 100 } });
  frame.getBoundingClientRect = () => new DOMRect(10, 20, 202, 102);
  Object.assign(frame, { scrollLeft, scrollTop });
  return frame;
}
const on = (frame: Element, x: number, y: number, width = 40, height = 20): ScreenBox => ({ left: 11 + x - frame.scrollLeft, top: 21 + y - frame.scrollTop, width, height });
const scrolls = (frame: Element) => [frame.scrollLeft, frame.scrollTop];

describe('a frame that scrolls both ways', () => {
  it('shows a box whole, a part of it, or nothing', () => {
    const frame = frameOf(100, 50);
    expect(shownPart(frame, on(frame, 120, 60))).toEqual({ left: 31, top: 31, width: 40, height: 20 });
    expect(shownPart(frame, on(frame, 85, 45))).toEqual({ left: 11, top: 21, width: 25, height: 15 });
    expect(shownPart(frame, on(frame, 275, 135))).toEqual({ left: 186, top: 106, width: 25, height: 15 });
    // one pixel is still in, less is out: on each of the four sides
    for (const [x, y] of [[61, 60], [299, 60], [120, 31], [120, 149]] as const) expect(shownPart(frame, on(frame, x, y)), `${x},${y}`).toBeDefined();
    for (const [x, y] of [[60, 60], [300, 60], [120, 30], [120, 150]] as const) expect(shownPart(frame, on(frame, x, y)), `${x},${y}`).toBeUndefined();
    // a point on the border is in
    for (const [x, y, shown] of [[100, 50, true], [300, 150, true], [99, 60, false], [301, 60, false], [120, 49, false], [120, 151, false]] as const) expect(shownPart(frame, on(frame, x, y, 0, 0)) !== undefined, `${x},${y}`).toBe(shown);
  });

  it('brings a box in by the least that shows it with room around it', () => {
    for (const [at, moved] of [[[120, 60], [100, 50]], [[50, 60], [45, 50]], [[400, 60], [245, 50]], [[120, 10], [100, 5]], [[120, 300], [100, 225]], [[100, 50], [95, 45]]] as const) {
      const frame = frameOf(100, 50);
      bringIntoView(frame, on(frame, at[0], at[1]), 5);
      expect(scrolls(frame), at.join()).toEqual(moved);
    }
    const large = frameOf(100, 50);
    bringIntoView(large, on(large, 300, 200, 500, 300), 5);
    expect(scrolls(large)).toEqual([295, 195]);
  });

  it('puts the middle of a box in the middle', () => {
    const frame = frameOf(100, 50);
    centreInView(frame, on(frame, 500, 300));
    expect(scrolls(frame)).toEqual([420, 260]);
  });
});

describe.each([.5, 2])('the same frame drawn %d times as large', (scale) => {
  // its corner stays at 10, 20. Its own sizes and scrolls do not change, and what is measured does
  function scaled(scrollLeft: number, scrollTop: number): HTMLElement {
    const frame = frameOf(scrollLeft, scrollTop);
    Object.defineProperties(frame, { offsetWidth: { value: 202 }, offsetHeight: { value: 102 } });
    frame.getBoundingClientRect = () => new DOMRect(10, 20, 202 * scale, 102 * scale);
    return frame;
  }
  const seen = (frame: Element, x: number, y: number, width = 40, height = 20): ScreenBox => ({ left: 10 + (1 + x - frame.scrollLeft) * scale, top: 20 + (1 + y - frame.scrollTop) * scale, width: width * scale, height: height * scale });

  it('scrolls by as much as at its own size, and shows the same marks', () => {
    for (const [at, moved] of [[[120, 60], [100, 50]], [[50, 60], [45, 50]], [[400, 60], [245, 50]], [[120, 300], [100, 225]]] as const) {
      const frame = scaled(100, 50);
      expect(shownPart(frame, seen(frame, at[0], at[1])) !== undefined, at.join()).toBe(at[0] === 120 && at[1] === 60);
      bringIntoView(frame, seen(frame, at[0], at[1]), 5);
      expect(scrolls(frame), at.join()).toEqual(moved);
      expect(shownPart(frame, seen(frame, at[0], at[1]))).toEqual(seen(frame, at[0], at[1]));
    }
    const middle = scaled(100, 50);
    centreInView(middle, seen(middle, 500, 300));
    expect(scrolls(middle)).toEqual([420, 260]);
  });
});

describe('a frame of another size', () => {
  it('is what a mark was in view of before the page changed', () => {
    const frame = frameOf(100, 50), mark = on(frame, 320, 60);
    expect([shownPart(frame, mark), shownPart(frame, mark, { clientWidth: 400, clientHeight: 100 })]).toEqual([undefined, mark]);
  });
});

describe('a port over such a frame', () => {
  const ask = { kind: 'mark', mark: { by: 'row', id: 'flour' } } as const;
  const over = (frame: HTMLElement, place: () => Place) => {
    const port = locatePort(), taken = portInFrame(port, () => frame, 5).attach(place);
    return { port, taken };
  };

  it('answers what is in view, says what is scrolled out, and brings it in when it is asked to', () => {
    const frame = frameOf();
    const { port, taken } = over(frame, () => ({ found: true, kind: 'box', box: on(frame, 240, 90) }));
    expect(port.locate(ask)).toMatchObject({ found: false, reason: 'scrolled-out' });
    port.reveal!(ask);
    expect(scrolls(frame)).toEqual([85, 15]);
    expect(port.locate(ask)).toMatchObject({ found: true, kind: 'box', box: { left: 166, top: 96, width: 40, height: 20 } });
    frame.scrollLeft = 55;
    expect(port.locate(ask)).toMatchObject({ box: { left: 196, width: 15 } });
    taken();
    expect(port.locate(ask)).toMatchObject({ found: false, reason: 'not-mounted' });
  });

  it('does the same for a point, and leaves a mark that is not there alone', () => {
    const frame = frameOf();
    const point = over(frame, () => { const { left, top } = on(frame, 300, 50); return { found: true, kind: 'position', point: { x: left, y: top } }; }).port;
    expect(point.locate(ask)).toMatchObject({ found: false, reason: 'scrolled-out' });
    point.reveal!(ask);
    expect([scrolls(frame), point.locate(ask)]).toEqual([[105, 0], expect.objectContaining({ kind: 'position', point: { x: 206, y: 71 } })]);
    const gone = over(frame, () => ({ found: false, reason: 'no-mark' }) as Place).port;
    gone.reveal!(ask);
    expect([scrolls(frame), gone.locate(ask)]).toEqual([[105, 0], expect.objectContaining({ found: false, reason: 'no-mark' })]);
  });
});
