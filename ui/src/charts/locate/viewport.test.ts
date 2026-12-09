/**
 * USER UNITS TO THE PAGE. The screen matrix is used when the element has one;
 * otherwise the box, the viewBox and `preserveAspectRatio` give the map by the
 * SVG rule. Every expected number below is worked by hand.
 */
import { describe, expect, it } from 'vitest';
import { screenBoxOf, screenMapOf, toPage, type MeasuredSvg } from './viewport.js';

function svg(rect: { left: number; top: number; width: number; height: number }, attrs: Record<string, string> = {}, ctm?: MeasuredSvg['getScreenCTM']): MeasuredSvg {
  return { getBoundingClientRect: () => rect, getAttribute: (name) => attrs[name] ?? null, ...(ctm === undefined ? {} : { getScreenCTM: ctm }) };
}

describe('screenMapOf', () => {
  it.each([
    // viewBox 0 0 100 50 in a 200 × 100 box: scale 2, no offset
    ['an exact fit', svg({ left: 10, top: 20, width: 200, height: 100 }, { viewBox: '0 0 100 50' }), [25, 10], [60, 40]],
    // a box twice as wide as the viewBox wants: meet keeps scale 2 and centres it (offset 100)
    ['meet, centred', svg({ left: 0, top: 0, width: 400, height: 100 }, { viewBox: '0 0 100 50' }), [0, 0], [100, 0]],
    ['meet, aligned to the start', svg({ left: 0, top: 0, width: 400, height: 100 }, { viewBox: '0 0 100 50', preserveAspectRatio: 'xMinYMin meet' }), [0, 0], [0, 0]],
    ['meet, aligned to the end', svg({ left: 0, top: 0, width: 400, height: 100 }, { viewBox: '0 0 100 50', preserveAspectRatio: 'xMaxYMax' }), [0, 0], [200, 0]],
    // slice takes the larger scale (4) and crops: the viewBox's height overflows by 100, centred → −50
    ['slice', svg({ left: 0, top: 0, width: 400, height: 100 }, { viewBox: '0 0 100 50', preserveAspectRatio: 'xMidYMid slice' }), [0, 0], [0, -50]],
    ['none stretches each axis', svg({ left: 0, top: 0, width: 400, height: 100 }, { viewBox: '0 0 100 50', preserveAspectRatio: 'none' }), [10, 10], [40, 20]],
    // a viewBox that does not start at the origin
    ['an offset viewBox', svg({ left: 0, top: 0, width: 100, height: 100 }, { viewBox: '50 50 100 100' }), [60, 70], [10, 20]],
    // no viewBox (or a broken one): user units are CSS pixels from the box's corner
    ['no viewBox', svg({ left: 5, top: 6, width: 100, height: 100 }), [10, 10], [15, 16]],
    ['a broken viewBox', svg({ left: 5, top: 6, width: 100, height: 100 }, { viewBox: '0 0 0 10' }), [10, 10], [15, 16]],
    ['an unreadable aspect rule reads as the default', svg({ left: 0, top: 0, width: 400, height: 100 }, { viewBox: '0 0 100 50', preserveAspectRatio: 'sideways' }), [0, 0], [100, 0]],
    // the screen matrix wins when there is one: here a scale of 3 and a shift
    ['the screen matrix', svg({ left: 0, top: 0, width: 1, height: 1 }, { viewBox: '0 0 100 50' }, () => ({ a: 3, b: 0, c: 0, d: 3, e: 7, f: 8 })), [1, 2], [10, 14]],
    ['a missing screen matrix falls back to the box', svg({ left: 0, top: 0, width: 200, height: 100 }, { viewBox: '0 0 100 50' }, () => null), [1, 2], [2, 4]],
  ] as const)('%s', (_, element, [x, y], [px, py]) => {
    const map = screenMapOf(element)!;
    expect(map(x, y).x).toBeCloseTo(px, 9);
    expect(map(x, y).y).toBeCloseTo(py, 9);
  });

  it('an element of no size has no map', () => {
    expect(screenMapOf(svg({ left: 0, top: 0, width: 0, height: 10 }))).toBeUndefined();
    expect(screenMapOf(svg({ left: 0, top: 0, width: 10, height: Number.NaN }))).toBeUndefined();
  });
});

describe('screenBoxOf and toPage', () => {
  it('a rotated box is the box round its four corners, as the page measures it', () => {
    // a quarter turn: (x, y) → (−y, x)
    const turned = (x: number, y: number) => ({ x: -y, y: x });
    expect(screenBoxOf(turned, { left: 0, top: 0, right: 10, bottom: 4 })).toEqual({ left: -4, top: 0, width: 4, height: 10 });
  });

  it('a position and a box are carried through the map', () => {
    const double = (x: number, y: number) => ({ x: 2 * x, y: 2 * y });
    expect(toPage(double, { found: true, kind: 'position', x: 1, y: 2 })).toEqual({ found: true, kind: 'position', point: { x: 2, y: 4 } });
    expect(toPage(double, { found: true, kind: 'box', box: { left: 1, top: 1, right: 2, bottom: 3 } })).toEqual({ found: true, kind: 'box', box: { left: 2, top: 2, width: 2, height: 4 } });
  });
});
