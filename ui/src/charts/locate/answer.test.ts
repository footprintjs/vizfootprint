/**
 * THE ANSWER IN USER UNITS, AS A TABLE. Each row is one question against one
 * geometry and the place it must give; the expected numbers are worked by hand
 * from the domain and range, never by calling the scale under test.
 */
import { describe, expect, it } from 'vitest';
import type { LocateQuestion } from '../../contract/locate.js';
import { linearScale, logScale } from '../../primitives/scales.js';
import { answerIn, circleBox, findMark, namesRow, rectBox, type PlotGeometry, type SvgPlace } from './answer.js';

const plot = { left: 10, right: 110, top: 20, bottom: 220 };
// x: 0..100 over 10..110 (1 px a unit); y: 0..50 over 220..20 (4 px a unit, upwards)
const linear: PlotGeometry = { plot, x: { type: 'number', scale: linearScale(0, 100, 10, 110) }, y: { type: 'number', scale: linearScale(0, 50, 220, 20) } };
// x: 1..1000 on a logarithm over 10..310 (100 px a decade)
const log: PlotGeometry = { plot, x: { type: 'number', scale: logScale(1, 1000, 10, 310), kind: 'log' } };
// x: three slots of 100/3 px from 10 to 110
const band: PlotGeometry = { plot, yAxis: 'right', x: { type: 'band', categories: ['a', 'b', 'c'], from: 10, to: 110 }, y: { type: 'number', scale: linearScale(0, 50, 220, 20) } };
const named: PlotGeometry = { plot, x: { type: 'number', scale: linearScale(0, 100, 10, 110), field: 'price' } };
const twoNamed: PlotGeometry = { plot, x: { type: 'number', scale: linearScale(0, 100, 10, 110), field: 'price' }, y: { type: 'number', scale: linearScale(0, 50, 220, 20), field: 'weight' } };
const dated: PlotGeometry = { plot, x: { type: 'number', scale: linearScale(0, 1000, 10, 110), read: (v) => (typeof v === 'number' ? v : v === 'late' ? 500 : null) } };

const value = (channel: 'x' | 'y', v: number | string): LocateQuestion => ({ kind: 'value', channel, value: v });
const at = (x: number, y: number): SvgPlace => ({ found: true, kind: 'position', x, y });
const box = (left: number, top: number, right: number, bottom: number): SvgPlace => ({ found: true, kind: 'box', box: { left, top, right, bottom } });
const none = (reason: string): SvgPlace => ({ found: false, reason } as SvgPlace);

const third = 100 / 3;

const CASES: readonly [string, PlotGeometry, LocateQuestion, SvgPlace][] = [
  ['linear x value on the floor', linear, value('x', 25), at(35, 220)],
  ['linear y value on the left edge', linear, value('y', 10), at(10, 180)],
  ['a domain end is inside', linear, value('x', 100), at(110, 220)],
  ['log x value', log, value('x', 100), at(210, 220)],
  ['band slot middle', band, value('x', 'b'), at(10 + 1.5 * third, 220)],
  ['y on a right axis', band, value('y', 25), at(110, 120)],
  ['date read as its own number', dated, value('x', 'late'), at(60, 220)],
  ['linear x range, either order', linear, { kind: 'range', channel: 'x', from: 60, to: 20 }, box(30, 20, 70, 220)],
  ['linear y range spans the plot across', linear, { kind: 'range', channel: 'y', from: 0, to: 50 }, box(10, 20, 110, 220)],
  ['band range covers whole slots', band, { kind: 'range', channel: 'x', from: 'c', to: 'b' }, box(10 + third, 20, 110, 220)],
  ['a box on two channels', linear, { kind: 'box', x: [0, 50], y: [25, 50] }, box(10, 20, 60, 120)],
  ['no y scale', log, value('y', 1), none('no-scale')],
  ['no x scale under a box', { plot }, { kind: 'box', x: [0, 1], y: [0, 1] }, none('no-scale')],
  ['a string on numbers', linear, value('x', '3'), none('not-placeable')],
  ['not a finite number', linear, value('x', Number.NaN), none('not-placeable')],
  ['an infinite number', linear, value('x', Number.POSITIVE_INFINITY), none('not-placeable')],
  ['zero on a logarithm', log, value('x', 0), none('not-placeable')],
  ['a number on a band', band, value('x', 1), none('not-placeable')],
  ['a date the axis cannot read', dated, value('x', 'never'), none('not-placeable')],
  ['below the domain', linear, value('x', -0.001), none('outside-domain')],
  ['above the domain on a logarithm', log, value('x', 1001), none('outside-domain')],
  ['a category not on the band', band, value('x', 'z'), none('outside-domain')],
  ['a range with one end outside', linear, { kind: 'range', channel: 'x', from: 10, to: 101 }, none('outside-domain')],
  ['a range whose first end cannot be placed', linear, { kind: 'range', channel: 'x', from: 'a', to: 1 }, none('not-placeable')],
  ['a box whose y is outside', linear, { kind: 'box', x: [0, 1], y: [0, 51] }, none('outside-domain')],
  ['a mark on a chart that names none', linear, { kind: 'mark', mark: { by: 'row', id: 'r' } }, none('not-answered')],
  // a question that names its field is answered only where the channel shows that field
  ['a value of the field the channel shows', named, { kind: 'value', channel: 'x', value: 25, field: 'price' }, at(35, 220)],
  ['a value of another field', named, { kind: 'value', channel: 'x', value: 25, field: 'weight' }, none('other-field')],
  ['a value of a field, on a channel that does not say which it shows', linear, { kind: 'value', channel: 'x', value: 25, field: 'price' }, none('other-field')],
  ['the field is asked before the value: a value of another field outside the domain', named, { kind: 'value', channel: 'x', value: 1e9, field: 'weight' }, none('other-field')],
  ['no scale comes before the field', named, { kind: 'value', channel: 'y', value: 1, field: 'price' }, none('no-scale')],
  ['a range of the field the channel shows', named, { kind: 'range', channel: 'x', from: 20, to: 60, field: 'price' }, box(30, 20, 70, 220)],
  ['a range of another field', named, { kind: 'range', channel: 'x', from: 20, to: 60, field: 'weight' }, none('other-field')],
  ['a band of another field', { ...band, x: { type: 'band', categories: ['a'], from: 10, to: 110, field: 'region' } }, { kind: 'value', channel: 'x', value: 'a', field: 'shop' }, none('other-field')],
  ['a question without a field is answered whatever the channel shows', named, { kind: 'value', channel: 'x', value: 25 }, at(35, 220)],
  // a box names a field per channel
  ['a box of the fields its channels show', twoNamed, { kind: 'box', x: [0, 50], y: [25, 50], xField: 'price', yField: 'weight' }, box(10, 20, 60, 120)],
  ['a box naming only its x field', twoNamed, { kind: 'box', x: [0, 50], y: [25, 50], xField: 'price' }, box(10, 20, 60, 120)],
  ['a box of another x field', twoNamed, { kind: 'box', x: [0, 50], y: [25, 50], xField: 'age', yField: 'weight' }, none('other-field')],
  ['a box of another y field', twoNamed, { kind: 'box', x: [0, 50], y: [25, 50], xField: 'price', yField: 'age' }, none('other-field')],
];

describe('answerIn', () => {
  it.each(CASES)('%s', (_, geometry, question, expected) => {
    const got = answerIn(geometry, question);
    if (expected.found && got.found && expected.kind === 'position' && got.kind === 'position') {
      expect(got.x).toBeCloseTo(expected.x, 9);
      expect(got.y).toBeCloseTo(expected.y, 9);
    } else if (expected.found && got.found && expected.kind === 'box' && got.kind === 'box') {
      for (const side of ['left', 'top', 'right', 'bottom'] as const) expect(got.box[side]).toBeCloseTo(expected.box[side], 9);
    } else {
      expect(got).toEqual(expected);
    }
  });

  it('a mark answers the box or the reason its chart gives', () => {
    const marked: PlotGeometry = { plot, mark: (name) => (name.by === 'row' ? rectBox(20, 30, 10, 10) : { missing: 'no-mark' }) };
    expect(answerIn(marked, { kind: 'mark', mark: { by: 'row', id: 'r' } })).toEqual(box(20, 30, 30, 40));
    expect(answerIn(marked, { kind: 'mark', mark: { by: 'bin', x0: 0 } })).toEqual(none('no-mark'));
  });

  it.each([
    ['inside the plot', rectBox(20, 30, 10, 10), undefined, box(20, 30, 30, 40)],
    ['reaching past the plot, its middle inside', rectBox(90, 30, 30, 10), undefined, box(90, 30, 120, 40)],
    ['its middle within the 2 px a drawn mark may reach past the plot', rectBox(110, 30, 3.8, 10), undefined, box(110, 30, 113.8, 40)],
    ['its middle past the right of the plot', rectBox(110, 30, 4.2, 10), undefined, none('outside-domain')],
    ['its middle above the plot', rectBox(20, -40, 10, 10), undefined, none('outside-domain')],
    ['its middle below the plot', rectBox(20, 230, 10, 10), undefined, none('outside-domain')],
    ['its middle left of the plot', rectBox(-20, 30, 10, 10), undefined, none('outside-domain')],
    ['covered at its middle by another mark', rectBox(20, 30, 10, 10), false, none('not-answered')],
    ['on top at its middle', rectBox(20, 30, 10, 10), true, box(20, 30, 30, 40)],
    ['outside the plot and covered: outside first', rectBox(200, 30, 10, 10), false, none('outside-domain')],
  ] as const)('a mark %s', (_, drawn, onTop, expected) => {
    const asked: { at?: { readonly x: number; readonly y: number } } = {};
    const geometry: PlotGeometry = { plot, mark: () => drawn, ...(onTop === undefined ? {} : { onTop: (__, at) => { asked.at = at; return onTop; } }) };
    expect(answerIn(geometry, { kind: 'mark', mark: { by: 'row', id: 'r' } })).toEqual(expected);
    // the press is asked at the box's middle
    if (onTop !== undefined && expected.found) expect(asked.at).toEqual({ x: 25, y: 35 });
  });

  it('a cell asked of a chart that draws no scale on a channel yet is not another field: the chart says what it lacks', () => {
    const empty: PlotGeometry = { plot, x: { type: 'number', scale: linearScale(0, 1, 10, 110), field: 'price' }, mark: () => ({ missing: 'no-mark' }) };
    expect(answerIn(empty, { kind: 'mark', mark: { by: 'cell', x: [0, 1], y: 'a', xField: 'price', yField: 'category' } })).toEqual(none('no-mark'));
    expect(answerIn(empty, { kind: 'mark', mark: { by: 'cell', x: [0, 1], y: 'a', xField: 'age', yField: 'category' } })).toEqual(none('other-field'));
  });

  it('a category named with its field is found only on a band that shows that field', () => {
    const bars = (field?: string): PlotGeometry => ({ plot, y: { type: 'band', categories: ['a'], from: 10, to: 110, ...(field === undefined ? {} : { field }) }, mark: (name) => (name.by === 'category' ? rectBox(20, 30, 10, 10) : { missing: 'not-answered' }) });
    const category = (field?: string): LocateQuestion => ({ kind: 'mark', mark: { by: 'category', category: 'a', ...(field === undefined ? {} : { field }) } });
    expect(answerIn(bars('region'), category('region'))).toEqual(box(20, 30, 30, 40));
    expect(answerIn(bars('region'), category('shop'))).toEqual(none('other-field'));
    expect(answerIn(bars(), category('region'))).toEqual(none('other-field'));
    expect(answerIn(bars('region'), category())).toEqual(box(20, 30, 30, 40));
    // a chart that answers no such mark says that first; a number channel is not a band
    expect(answerIn(bars('region'), { kind: 'mark', mark: { by: 'bin', x0: 0 } })).toEqual(none('not-answered'));
    expect(answerIn({ ...linear, x: { type: 'number', scale: linearScale(0, 1, 0, 1), field: 'region' }, mark: () => rectBox(0, 0, 1, 1) }, category('region'))).toEqual(none('other-field'));
  });

  it('a category named with its field is found on a chart whose marks name that field off any band (a map)', () => {
    const map = (categoryField?: string): PlotGeometry => ({ plot, ...(categoryField === undefined ? {} : { categoryField }), mark: () => rectBox(20, 30, 10, 10) });
    expect(answerIn(map('state'), { kind: 'mark', mark: { by: 'category', category: 'a', field: 'state' } })).toEqual(box(20, 30, 30, 40));
    expect(answerIn(map('state'), { kind: 'mark', mark: { by: 'category', category: 'a', field: 'county' } })).toEqual(none('other-field'));
    expect(answerIn(map(), { kind: 'mark', mark: { by: 'category', category: 'a', field: 'state' } })).toEqual(none('other-field'));
  });

  it.each([
    ['no field named', {}, true],
    ['both fields its channels show', { xField: 'price', yField: 'region' }, true],
    ['only the x field', { xField: 'price' }, true],
    ['only the y field', { yField: 'region' }, true],
    ['another x field', { xField: 'age', yField: 'region' }, false],
    ['another y field', { xField: 'price', yField: 'shop' }, false],
    ['the two fields swapped', { xField: 'region', yField: 'price' }, false],
  ] as const)('a cell naming %s: found only where each channel shows its field', (_, fields, found) => {
    const heat: PlotGeometry = { plot, x: { type: 'number', scale: linearScale(0, 100, 10, 110), field: 'price' }, y: { type: 'band', categories: ['a'], from: 20, to: 220, field: 'region' }, mark: (name) => (name.by === 'cell' ? rectBox(20, 30, 10, 10) : { missing: 'not-answered' }) };
    expect(answerIn(heat, { kind: 'mark', mark: { by: 'cell', x: [0, 10], y: 'a', ...fields } })).toEqual(found ? box(20, 30, 30, 40) : none('other-field'));
    // a chart that answers no cell says so before any field is read
    expect(answerIn({ ...heat, mark: () => ({ missing: 'not-answered' }) }, { kind: 'mark', mark: { by: 'cell', x: [0, 10], y: 'a', xField: 'age' } })).toEqual(none('not-answered'));
  });
});

describe('findMark', () => {
  const marks = ['a', 'b', 'c'];
  const boxOf = (_: string, i: number) => circleBox(i, i, 1);
  it.each([
    ['a drawn mark', 'b', 3, undefined, circleBox(1, 1, 1)],
    ['a mark past the drawn slices', 'c', 2, undefined, { missing: 'not-drawn-yet' }],
    ['a mark the chart holds but did not draw', 'z', 3, (): boolean => true, { missing: 'not-drawn' }],
    ['a mark the chart does not hold', 'z', 3, (): boolean => false, { missing: 'no-mark' }],
    ['no list of given marks to ask', 'z', 3, undefined, { missing: 'no-mark' }],
  ] as const)('%s', (_, name, drawn, given, expected) => {
    expect(findMark(marks, drawn, (m) => m === name, boxOf, given)).toEqual(expected);
  });

  it('a row id names a mark only through its list, and only the same string', () => {
    expect(namesRow(['1', undefined], '1')).toBe(true);
    expect(namesRow(['1'], '2')).toBe(false);
    expect(namesRow(undefined, '1')).toBe(false);
  });

  it.each([
    ['the number 7 is the row "7"', 7, true],
    ['the bigint 7 is the row "7"', 7n, true],
    ['-7 is the row "-7"', -7, true],
    ['minus zero is the row "0"', -0, true],
    ['the text "07" is not the row "7"', '07', false],
    ['a number past 2^53 - 1 names no row', 9007199254740992, false],
    ['NaN names no row', Number.NaN, false],
    ['true names no row', true, false],
  ] as const)('an asked id is read by the one reading of a row id: %s', (_, id, found) => {
    expect(namesRow(['7', '-7', '0', '9007199254740992', 'NaN', 'true', undefined], id)).toBe(found);
  });
});
