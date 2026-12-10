// @vitest-environment jsdom
/**
 * Case | Bounds on the drawn axis | Reading
 * inside | both bounds inside | drawn, edges = the scale's images of the bounds
 * reaching past one end | one bound past an end, or open (`null`) | drawn, cut at that end, `continues` names it in data terms
 * reaching past both ends | both | drawn across the plot, `continues: 'both'`
 * wholly past one end | both bounds past the same end | not drawn, said: "lies outside the drawn axis"
 * not readable here | a bound this axis cannot read | not drawn, said: "cannot be placed on this axis"
 * low above high | lo > hi | not drawn, said: "holds no value"
 * logarithmic | a bound at or below zero | stands below the low end
 * a y axis | drawn bottom-up | `continues` stays in data terms; the band is the same rectangle
 * Generated: for any axis extent (either direction) and any bounds, the edges are the independently computed
 * images of the bounds, clamped to the plot, and `continues` / outside agree with the bounds' place.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { linearScale, scaleFor } from './scales.js';
import { drawnSpan, endSaid, endValue, endsOnAxis, inForceOn, positionTest, rangeNote, spanOnAxis, undrawnRangeNote, type DrawnAxis } from './rangeInForce.js';
import { BrushBand, BrushBox } from './brushAxis.js';
import { selectionForView } from '../contract/selection.js';

afterEach(cleanup);

const X = { scale: linearScale(0, 100, 50, 450) };
const Y = { scale: linearScale(0, 10, 300, 20) };

describe('spanOnAxis — a range in force read onto one drawn axis', () => {
  it.each([
    { name: 'inside', bounds: [25, 75], axis: X, want: { drawn: { start: 150, span: 200 } } },
    { name: 'past the high end', bounds: [25, 900], axis: X, want: { drawn: { start: 150, span: 300, continues: 'high' } } },
    { name: 'open above', bounds: [25, null], axis: X, want: { drawn: { start: 150, span: 300, continues: 'high' } } },
    { name: 'past the low end', bounds: [-5, 50], axis: X, want: { drawn: { start: 50, span: 200, continues: 'low' } } },
    { name: 'open below', bounds: [null, 50], axis: X, want: { drawn: { start: 50, span: 200, continues: 'low' } } },
    { name: 'past both ends', bounds: [null, null], axis: X, want: { drawn: { start: 50, span: 400, continues: 'both' } } },
    { name: 'a range of one value', bounds: [50, 50], axis: X, want: { drawn: { start: 250, span: 0 } } },
    { name: 'on the ends exactly', bounds: [0, 100], axis: X, want: { drawn: { start: 50, span: 400 } } },
    { name: 'wholly above', bounds: [200, 300], axis: X, want: { missing: 'outside', side: 'high' } },
    { name: 'wholly below', bounds: [null, -1], axis: X, want: { missing: 'outside', side: 'low' } },
    { name: 'a date on a number axis', bounds: ['2026-01-01', 50], axis: X, want: { missing: 'unplaced' } },
    { name: 'low above high', bounds: [60, 40], axis: X, want: { missing: 'empty' } },
    { name: 'a y axis, inside', bounds: [2, 5], axis: Y, want: { drawn: { start: 160, span: 84 } } },
    { name: 'a y axis, past its top', bounds: [5, 99], axis: Y, want: { drawn: { start: 20, span: 140, continues: 'high' } } },
    { name: 'a log axis, a bound at zero', bounds: [0, 100], axis: { scale: scaleFor('log')(1, 1000, 0, 300), kind: 'log' as const }, want: { drawn: { start: 0, span: 200, continues: 'low' } } },
    { name: 'a read that places a date', bounds: ['2026-01-02', '2026-01-04'], axis: { scale: linearScale(1, 5, 0, 400), read: (b: unknown) => Number(String(b).slice(-2)) }, want: { drawn: { start: 100, span: 200 } } },
  ] as const)('$name', ({ bounds, axis, want }) => {
    const got = spanOnAxis(bounds, axis);
    if ('drawn' in want) {
      const wanted = want.drawn as { start: number; span: number; continues?: string };
      expect('drawn' in got).toBe(true);
      const drawn = drawnSpan(got)!;
      expect(drawn.start).toBeCloseTo(wanted.start);
      expect(drawn.span).toBeCloseTo(wanted.span);
      expect(drawn.continues).toBe(wanted.continues);
    } else {
      expect(got).toEqual(want);
      expect(drawnSpan(got)).toBeNull();
    }
  });

  it('GENERATED: for any axis extent and any range, the edges are the scale’s images of the bounds, cut at the plot (500 cases, seeded)', () => {
    let seed = 0x5eed;
    const random = (): number => {
      // mulberry32: a small seeded generator, so a failure names its case and repeats
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const between = (lo: number, hi: number): number => lo + random() * (hi - lo);
    for (let n = 0; n < 500; n += 1) {
      const d0 = between(-1000, 1000);
      const d1 = d0 + between(0.001, 2000);
      const [r0, r1] = random() < 0.5 ? [between(0, 100), between(200, 800)] : [between(200, 800), between(0, 100)];
      const a = between(d0 - (d1 - d0), d1 + (d1 - d0));
      const b = between(d0 - (d1 - d0), d1 + (d1 - d0));
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      const got = spanOnAxis([lo, hi], { scale: linearScale(d0, d1, r0, r1) });
      // the oracle: the share of the domain each bound stands at, never the scale under test
      const share = (v: number): number => (v - d0) / (d1 - d0);
      const [sLo, sHi] = [share(lo), share(hi)];
      const at = (s: number): number => r0 + Math.min(1, Math.max(0, s)) * (r1 - r0);
      const label = `case ${n}: domain ${d0}…${d1} on ${r0}…${r1}, range ${lo}…${hi}`;
      if (sHi < 0 || sLo > 1) {
        expect(got, label).toEqual({ missing: 'outside', side: sHi < 0 ? 'low' : 'high' });
        continue;
      }
      const drawn = drawnSpan(got)!;
      expect(drawn, label).not.toBeNull();
      expect(drawn.start, label).toBeCloseTo(Math.min(at(sLo), at(sHi)), 6);
      expect(drawn.start + drawn.span, label).toBeCloseTo(Math.max(at(sLo), at(sHi)), 6);
      const want = sLo < 0 && sHi > 1 ? 'both' : sLo < 0 ? 'low' : sHi > 1 ? 'high' : undefined;
      expect(drawn.continues, label).toBe(want);
    }
  });
});

// CHANGED ON PURPOSE (a stored range says its reading): the last two ranges are ones no act door admits; the one owner
// of range words says how each is compared, and the chart's own reason follows it
describe('the words for a range in force that is not drawn', () => {
  it.each([
    { missing: 'outside', bounds: [800, 900], want: 'the selected range of units, 800 – 900, lies outside the drawn axis' },
    { missing: 'outside', bounds: [null, -2], want: 'the selected range of units, up to -2, lies outside the drawn axis' },
    { missing: 'unplaced', bounds: ['x', null], want: 'the selected range of units, at least x (compared as text), cannot be placed on this axis' },
    { missing: 'empty', bounds: [9, 3], want: 'the selected range of units, 9 – 3 (keeps no row: the low end is above the high end), holds no value' },
  ] as const)('$want', ({ missing, bounds, want }) => {
    expect(rangeNote(missing, 'units', bounds)).toBe(want);
  });
  it('a range on a field no axis draws says the field', () => {
    expect(undrawnRangeNote('price')).toBe('the selected range is on price, which no axis here draws');
  });
});

describe('inForceOn — the chart’s own clause, as it draws it', () => {
  const axes: { x: DrawnAxis; y: DrawnAxis } = { x: { ...X, field: 'units', label: 'Units' }, y: { ...Y, field: 'price', label: 'Price (€)' } };
  const own = (clause: Record<string, unknown>) => selectionForView([{ viewId: 'v', ...clause } as never], 'v');
  it.each([
    { name: 'no selection', selection: undefined, want: { notes: [] } },
    { name: 'no clause of its own', selection: selectionForView([{ viewId: 'other', field: 'units', kind: 'interval', value: [1, 2] } as never], 'v'), want: { notes: [] } },
    { name: 'a point is not a range', selection: own({ field: 'units', kind: 'point', value: 4 }), want: { notes: [] } },
    { name: 'an interval on x', selection: own({ field: 'units', kind: 'interval', value: [25, 75] }), want: { x: { start: 150, span: 200 }, notes: [] } },
    { name: 'an interval on y', selection: own({ field: 'price', kind: 'interval', value: [2, 5] }), want: { y: { start: 160, span: 84 }, notes: [] } },
    { name: 'an interval outside', selection: own({ field: 'price', kind: 'interval', value: [20, 30] }), want: { notes: ['the selected range of Price (€), 20 – 30, lies outside the drawn axis'] } },
    { name: 'an interval on a field no axis draws', selection: own({ field: 'weight', kind: 'interval', value: [1, 2] }), want: { notes: ['the selected range is on weight, which no axis here draws'] } },
    { name: 'a cell is a box', selection: own({ field: 'units × price', fields: ['units', 'price'], kind: 'cell', value: [[25, 75], [2, 5]] }), want: { x: { start: 150, span: 200 }, y: { start: 160, span: 84 }, notes: [] } },
    { name: 'a cell named y first is the same box', selection: own({ field: 'price × units', fields: ['price', 'units'], kind: 'cell', value: [[2, 5], [25, 75]] }), want: { x: { start: 150, span: 200 }, y: { start: 160, span: 84 }, notes: [] } },
    { name: 'a cell side of one value', selection: own({ field: 'units × price', fields: ['units', 'price'], kind: 'cell', value: [50, [2, 5]] }), want: { x: { start: 250, span: 0 }, y: { start: 160, span: 84 }, notes: [] } },
    { name: 'a cell with a side outside is not drawn, and says that side', selection: own({ field: 'units × price', fields: ['units', 'price'], kind: 'cell', value: [[25, 75], [20, 30]] }), want: { notes: ['the selected range of Price (€), 20 – 30, lies outside the drawn axis'] } },
    { name: 'a cell with an empty side', selection: own({ field: 'units × price', fields: ['units', 'price'], kind: 'cell', value: [null, [2, 5]] }), want: { notes: ['the selected Units is an empty value, which has no place on this axis'] } },
    { name: 'a cell on a field no axis draws', selection: own({ field: 'units × weight', fields: ['units', 'weight'], kind: 'cell', value: [[1, 2], [3, 4]] }), want: { notes: ['the selected range is on units and weight, which no axis here draws'] } },
  ])('$name', ({ selection, want }) => {
    const got = inForceOn(selection, axes);
    expect(got.notes).toEqual(want.notes);
    for (const channel of ['x', 'y'] as const) {
      const span = (want as { x?: { start: number; span: number }; y?: { start: number; span: number } })[channel];
      if (span === undefined) expect(got[channel]).toBeUndefined();
      else {
        expect(got[channel]!.start).toBeCloseTo(span.start);
        expect(got[channel]!.span).toBeCloseTo(span.span);
      }
    }
  });
  it('a cell on one field twice is not a box: it is said, never drawn on one axis', () => {
    const got = inForceOn(own({ field: 'units × units', fields: ['units', 'units'], kind: 'cell', value: [[25, 75], [30, 40]] }), axes);
    expect(got).toEqual({ notes: ['the selected range is on units and units, which no axis here draws'] });
  });
  it('the words for a field no axis draws name it by its declared title (`titleOf`, the axis titles’ owner)', () => {
    const title = (field: string): string => (field === 'weight' ? 'Weight (kg)' : field);
    expect(inForceOn(own({ field: 'weight', kind: 'interval', value: [1, 2] }), axes, title).notes).toEqual(['the selected range is on Weight (kg), which no axis here draws']);
    expect(inForceOn(own({ field: 'units × weight', fields: ['units', 'weight'], kind: 'cell', value: [[1, 2], [3, 4]] }), axes, title).notes).toEqual(['the selected range is on units and Weight (kg), which no axis here draws']);
  });
  it('the keys read the range in force with its bounds, drawn or wholly past one end', () => {
    // `ends`: where each bound stands, past the plot too (the scale's image of the bound, never cut)
    expect(inForceOn(own({ field: 'units', kind: 'interval', value: [25, 75] }), axes).held).toEqual({ x: { start: 150, span: 200, bounds: [25, 75], ends: [150, 350] } });
    // past the high end of x (drawn left to right): at its right edge; past the high end of y (drawn bottom-up): at its top
    expect(inForceOn(own({ field: 'units', kind: 'interval', value: [200, 300] }), axes).held).toEqual({ x: { start: X.scale.range[1], span: 0, continues: 'high', bounds: [200, 300], outside: true, ends: [850, 1250] } });
    expect(inForceOn(own({ field: 'price', kind: 'interval', value: [-9, -8] }), axes).held).toEqual({ y: { start: Y.scale.range[0], span: 0, continues: 'low', bounds: [-9, -8], outside: true, ends: [552, 524] } });
    // an open end has no place, so it has no position; a cut end keeps its true one
    expect(inForceOn(own({ field: 'units', kind: 'interval', value: [null, 150] }), axes).held!.x!.ends).toEqual([null, 650]);
    // a box with a side outside is not drawn, but the keys hold both sides
    const box = inForceOn(own({ field: 'units × price', fields: ['units', 'price'], kind: 'cell', value: [[25, 75], [20, 30]] }), axes);
    expect(box.x).toBeUndefined();
    expect(box.held!.x!.bounds).toEqual([25, 75]);
    expect(box.held!.y!.outside).toBe(true);
    // a side that cannot be placed leaves the keys nothing to hold
    expect(inForceOn(own({ field: 'units', kind: 'interval', value: ['a', 'b'] }), axes).held).toBeUndefined();
    expect(inForceOn(own({ field: 'units × price', fields: ['units', 'price'], kind: 'cell', value: [null, [2, 5]] }), axes).held).toBeUndefined();
  });
  it('a chart with no axis to draw on reads nothing, and says nothing', () => {
    expect(inForceOn(own({ field: 'units', kind: 'interval', value: [1, 2] }), {})).toEqual({ notes: [] });
  });
});

describe('the band and the box as drawn', () => {
  it('a held range is marked in force; a cut end is dashed and named in data terms on either axis', () => {
    const x = render(<svg><BrushBand axis="x" range={{ start: 10, span: 40, continues: 'low' }} crossStart={5} crossSpan={50} held /></svg>);
    const band = x.container.querySelector('rect.vzf-brush')!;
    expect([band.getAttribute('data-brush'), band.getAttribute('data-continues')]).toEqual(['in-force', 'low']);
    expect(x.container.querySelector('.vzf-brush-cut')!.getAttribute('x1')).toBe('10');
    cleanup();
    // on y the low-value end is the bottom edge
    const y = render(<svg><BrushBand axis="y" range={{ start: 10, span: 40, continues: 'both' }} crossStart={5} crossSpan={50} held /></svg>);
    expect([...y.container.querySelectorAll('.vzf-brush-cut')].map((cut) => cut.getAttribute('y1'))).toEqual(['50', '10']);
    cleanup();
    const high = render(<svg><BrushBand axis="x" range={{ start: 10, span: 40, continues: 'high' }} crossStart={5} crossSpan={50} held /></svg>);
    expect(high.container.querySelector('.vzf-brush-cut')!.getAttribute('x1')).toBe('50');
  });
  it('a held range of one value is a line; a preview of no length is nothing', () => {
    const one = render(<svg><BrushBand axis="x" range={{ start: 10, span: 0 }} crossStart={5} crossSpan={50} held /></svg>);
    expect(one.container.querySelector('line.vzf-brush')).not.toBeNull();
    cleanup();
    const flat = render(<svg><BrushBand axis="y" range={{ start: 10, span: 0 }} crossStart={5} crossSpan={50} held /></svg>);
    expect(flat.container.querySelector('line.vzf-brush')!.getAttribute('x2')).toBe('55');
    cleanup();
    const none = render(<svg><BrushBand axis="x" range={{ start: 10, span: 0 }} crossStart={5} crossSpan={50} /></svg>);
    expect(none.container.querySelector('.vzf-brush')).toBeNull();
  });
  it('a box keeps each axis’s cut marks', () => {
    const { container } = render(<svg><BrushBox x={{ start: 10, span: 40, continues: 'high' }} y={{ start: 20, span: 30, continues: 'low' }} held /></svg>);
    const box = container.querySelector('rect.vzf-brush')!;
    expect([box.getAttribute('data-continues-x'), box.getAttribute('data-continues-y'), box.getAttribute('data-brush')]).toEqual(['high', 'low', 'in-force']);
    expect(container.querySelectorAll('.vzf-brush-cut')).toHaveLength(2);
    cleanup();
    const preview = render(<svg><BrushBox x={{ start: 10, span: 40 }} y={{ start: 20, span: 30 }} /></svg>);
    expect(preview.container.querySelector('rect.vzf-brush')!.hasAttribute('data-brush')).toBe(false);
  });
});

describe('a range wholly past one end of the plot, as drawn: the marker at that end', () => {
  it('a band: one dashed line on the end it lies past, in force or a preview, with words for a pointer', () => {
    const held = render(<svg><BrushBand axis="x" range={{ start: 450, span: 0, continues: 'high', outside: true }} crossStart={5} crossSpan={50} held /></svg>);
    const mark = held.container.querySelector('.vzf-brush-beyond')!;
    expect([mark.getAttribute('x1'), mark.getAttribute('y1'), mark.getAttribute('y2'), mark.getAttribute('data-continues'), mark.getAttribute('data-brush')]).toEqual(['450', '5', '55', 'high', 'beyond']);
    expect(mark.querySelector('title')!.textContent).toBe('the selected range continues past this end of the drawn axis');
    // it is no band: a reader of the band in force finds none
    expect(held.container.querySelector('.vzf-brush')).toBeNull();
    cleanup();
    const preview = render(<svg><BrushBand axis="y" range={{ start: 300, span: 0, continues: 'low', outside: true }} crossStart={5} crossSpan={50} /></svg>);
    const line = preview.container.querySelector('.vzf-brush-beyond')!;
    expect([line.getAttribute('y1'), line.getAttribute('x1'), line.getAttribute('x2'), line.hasAttribute('data-brush')]).toEqual(['300', '5', '55', false]);
  });
  it('a box with a side past the plot draws no box, only that side’s marker, across the other side (or a short one at a corner)', () => {
    const { container } = render(<svg><BrushBox x={{ start: 10, span: 40 }} y={{ start: 20, span: 0, continues: 'high', outside: true }} held /></svg>);
    expect(container.querySelector('rect.vzf-brush')).toBeNull();
    const y = container.querySelector('.vzf-brush-beyond')!;
    expect([y.getAttribute('x1'), y.getAttribute('x2'), y.getAttribute('y1')]).toEqual(['10', '50', '20']);
    cleanup();
    const corner = render(<svg><BrushBox x={{ start: 450, span: 0, continues: 'high', outside: true }} y={{ start: 20, span: 0, continues: 'high', outside: true }} /></svg>);
    expect([...corner.container.querySelectorAll('.vzf-brush-beyond')].map((m) => [m.getAttribute('x1'), m.getAttribute('x2'), m.getAttribute('y1'), m.getAttribute('y2')])).toEqual([['450', '450', '20', '26'], ['450', '456', '20', '20']]);
    cleanup();
    const xOnly = render(<svg><BrushBox x={{ start: 450, span: 0, continues: 'high', outside: true }} y={{ start: 20, span: 30 }} /></svg>);
    expect(xOnly.container.querySelectorAll('.vzf-brush-beyond')).toHaveLength(1);
  });
});

describe('endsOnAxis — where each bound stands, past the plot too', () => {
  it('the scale’s image of each bound, uncut; no place for an open end, an end a logarithm cannot place, or one the axis cannot read', () => {
    expect(endsOnAxis([-50, 150], X)).toEqual([-150, 650]);
    expect(endsOnAxis([null, { exclusive: 50 }], X)).toEqual([null, 250]);
    const log = { scale: scaleFor('log')(1, 100, 0, 200), kind: 'log' as const };
    expect(endsOnAxis([0, 10], log)).toEqual([null, 100]);
    expect(endsOnAxis(['a', 10], X)).toEqual([null, 90]);
  });
});

describe('a cell whose side leaves an end out (a heatmap press), in force', () => {
  it('is drawn as a box at its values, the left-out edge named on its side, and its keys hold the range as recorded', () => {
    const axes: { x: DrawnAxis; y: DrawnAxis } = { x: { ...X, field: 'units', label: 'Units' }, y: { ...Y, field: 'price', label: 'Price (€)' } };
    const value = [[25, { exclusive: 75 }], [2, 5]];
    const got = inForceOn(selectionForView([{ viewId: 'v', field: 'units × price', fields: ['units', 'price'], kind: 'cell', value } as never], 'v'), axes);
    expect(got.notes).toEqual([]);
    expect(got.x).toEqual({ start: 150, span: 200, excludes: 'high' });
    expect(got.y!.excludes).toBeUndefined();
    expect(got.held!.x!.bounds).toEqual([25, { exclusive: 75 }]);
  });
});

describe('an end that leaves its value out, in force', () => {
  it.each([
    { bounds: [25, { exclusive: 75 }], want: { start: 150, span: 200, excludes: 'high' } },
    { bounds: [{ exclusive: 25 }, 75], want: { start: 150, span: 200, excludes: 'low' } },
    { bounds: [{ exclusive: 25 }, { exclusive: 75 }], want: { start: 150, span: 200, excludes: 'both' } },
    // a cut end goes on past the plot: it is dashed, never hollow
    { bounds: [{ exclusive: -50 }, { exclusive: 75 }], want: { start: 50, span: 300, continues: 'low', excludes: 'high' } },
    { bounds: [{ exclusive: 25 }, null], want: { start: 150, span: 300, continues: 'high', excludes: 'low' } },
    { bounds: [{ exclusive: -50 }, { exclusive: 150 }], want: { start: 50, span: 400, continues: 'both' } },
  ] as const)('$bounds is drawn at its values, the left-out end named', ({ bounds, want }) => {
    expect(spanOnAxis(bounds, X)).toEqual({ drawn: want });
  });

  it('one value an end leaves out holds no value, and says so', () => {
    for (const bounds of [[25, { exclusive: 25 }], [{ exclusive: 25 }, { exclusive: 25 }], [{ exclusive: 25 }, 25]] as const) {
      expect(spanOnAxis(bounds, X)).toEqual({ missing: 'empty' });
    }
    expect(spanOnAxis([25, 25], X)).toEqual({ drawn: { start: 150, span: 0 } });
    expect(rangeNote('empty', 'units', [25, { exclusive: 25 }])).toBe('the selected range of units, at least 25, less than 25, holds no value');
  });

  it('the words are the library\'s: "at least 20, less than 30", and each end by the chart\'s own format', () => {
    expect(rangeNote('outside', 'units', [800, { exclusive: 900 }])).toBe('the selected range of units, at least 800, less than 900, lies outside the drawn axis');
    expect(rangeNote('outside', 'units', [{ exclusive: 800 }, null])).toBe('the selected range of units, more than 800, lies outside the drawn axis');
    // an end of no kind a range holds is said end by end, by the format
    expect(rangeNote('unplaced', 'units', [true, null])).toBe('the selected range of units, true – no upper limit, cannot be placed on this axis');
    expect(rangeNote('unplaced', 'units', [null, true])).toBe('the selected range of units, no lower limit – true, cannot be placed on this axis');
  });

  it('positionTest keeps what the range keeps; endValue reads through the marker; endSaid says a left-out end', () => {
    const inside = positionTest([20, { exclusive: 30 }]);
    expect([19, 20, 29.9, 30].map(inside)).toEqual([false, true, true, false]);
    expect([0, 1e9].map(positionTest([{ exclusive: 0 }, null]))).toEqual([false, true]);
    expect([endValue({ exclusive: 30 }), endValue(30), endValue(null)]).toEqual([30, 30, null]);
    expect(endSaid([null, 30], 0)).toBeNull();
    expect(endSaid([null, 30], 1)!.words('30')).toBe('30');
    expect(endSaid([20, 30], 0)!.words('20')).toBe('20');
    expect(endSaid([null, { exclusive: 30 }], 1)).toMatchObject({ value: 30 });
    expect(endSaid([null, { exclusive: 30 }], 1)!.words('30.0')).toBe('less than 30.0');
    expect(endSaid([{ exclusive: 20 }, null], 0)!.words('20')).toBe('more than 20');
    expect(endSaid([{ exclusive: '2026-01-01T06:00:00Z' }, null], 0)!.words('1 Jan, 06:00')).toBe('after 1 Jan, 06:00');
    // an end of no kind a range holds has no range words: the chart's own words stand
    expect(endSaid([null, { exclusive: true }], 1)!.words('yes')).toBe('yes');
  });

  // CHANGED ON PURPOSE (the owner adds the moment outside the chart's words): a thumb on a date-only end said the
  // chart's day alone, "after 1 Jan", and the sentence beside it "after 2026-01-01 00:00 UTC". One rule for both.
  it('a thumb on a date-only end says the chart\'s day, then the moment, exactly where the range\'s sentence does', () => {
    const day = (text: string) => `D(${text})`;
    const thumb = (bounds: readonly [unknown, unknown], k: 0 | 1): string => {
      const end = endSaid(bounds, k)!;
      return end.words(day(String(end.value)));
    };
    // a low end left out, and a kept high end: the moment
    expect(thumb([{ exclusive: '2026-01-01' }, null], 0)).toBe('after D(2026-01-01) 00:00 UTC');
    expect(thumb([null, '2026-05-31'], 1)).toBe('D(2026-05-31) 00:00 UTC');
    expect(thumb(['2026-05-01', '2026-05-31'], 1)).toBe('D(2026-05-31) 00:00 UTC');
    // a kept low end and a high end left out: the day means what it says
    expect(thumb(['2026-05-01', '2026-05-31'], 0)).toBe('D(2026-05-01)');
    expect(thumb([null, { exclusive: '2026-05-31' }], 1)).toBe('before D(2026-05-31)');
    // beside an end that names a time, every date-only end says its moment
    expect(thumb(['2026-05-01', '2026-05-31T18:00:00Z'], 0)).toBe('D(2026-05-01) 00:00 UTC');
    expect(thumb(['2026-05-01T18:00:00Z', { exclusive: '2026-05-31' }], 1)).toBe('before D(2026-05-31) 00:00 UTC');
    // one day, both ends kept: one moment, on both thumbs
    expect(thumb(['2026-05-31', '2026-05-31'], 0)).toBe('D(2026-05-31) 00:00 UTC');
    expect(thumb(['2026-05-31', '2026-05-31'], 1)).toBe('D(2026-05-31) 00:00 UTC');
    // the chart's words reach the owner whole: its formatter was handed the value, never the sentence's words
    for (const bounds of [[{ exclusive: '2026-01-01' }, null], [null, '2026-05-31'], ['2026-05-31', '2026-05-31']] as const) {
      for (const k of [0, 1] as const) expect(endSaid(bounds, k)?.value ?? '2026-01-01').toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('the band draws a hollow end on each edge that leaves its value out, on either axis and in a box', () => {
    const x = render(<svg><BrushBand axis="x" range={{ start: 10, span: 40, excludes: 'high' }} crossStart={5} crossSpan={50} held /></svg>);
    expect(x.container.querySelector('rect.vzf-brush')!.getAttribute('data-excludes')).toBe('high');
    expect([...x.container.querySelectorAll('circle.vzf-brush-excluded')].map((c) => [c.getAttribute('cx'), c.getAttribute('cy')])).toEqual([['50', '5']]);
    cleanup();
    // on y the low-value end is the bottom edge
    const y = render(<svg><BrushBand axis="y" range={{ start: 10, span: 40, excludes: 'both' }} crossStart={5} crossSpan={50} held /></svg>);
    expect([...y.container.querySelectorAll('circle.vzf-brush-excluded')].map((c) => [c.getAttribute('cx'), c.getAttribute('cy')])).toEqual([['5', '50'], ['5', '10']]);
    cleanup();
    const box = render(<svg><BrushBox x={{ start: 10, span: 40, excludes: 'low' }} y={{ start: 20, span: 30, excludes: 'high' }} held /></svg>);
    expect([...box.container.querySelectorAll('circle.vzf-brush-excluded')].map((c) => [c.getAttribute('cx'), c.getAttribute('cy')])).toEqual([['10', '20'], ['10', '20']]);
    cleanup();
    const kept = render(<svg><BrushBand axis="x" range={{ start: 10, span: 40 }} crossStart={5} crossSpan={50} held /></svg>);
    expect(kept.container.querySelector('circle.vzf-brush-excluded')).toBeNull();
    expect(kept.container.querySelector('rect.vzf-brush')!.hasAttribute('data-excludes')).toBe(false);
  });

  it('inForceOn hands the chart the left-out end with the range', () => {
    const axes: { x: DrawnAxis } = { x: { ...X, field: 'units', label: 'Units' } };
    const own = selectionForView([{ viewId: 'v', field: 'units', kind: 'interval', value: [25, { exclusive: 75 }] } as never], 'v');
    const got = inForceOn(own, axes);
    expect(got.x).toEqual({ start: 150, span: 200, excludes: 'high' });
    expect(got.held!.x!.bounds).toEqual([25, { exclusive: 75 }]);
  });
});
