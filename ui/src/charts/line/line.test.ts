import { expect, it, vi } from 'vitest';
import { linearScale } from '../../primitives/scales.js';
import { runPositionOf as publicPosition } from '../VizLine.js';
import { bandGeometry, runGeometry, runPositionOf, slotRowOf } from './geometry.js';
import { lineBrush } from './brush.js';
import { describeLineMarks } from './description.js';

const plot = {
  width: 100, height: 100, pad: { l: 0, r: 0, b: 0 }, top: 0, xLabel: 'Day', dateField: 'day',
  titleOf: String, formatDate: String, set: { values: [], exclude: false },
};

it('orders the means by position and brushes exact numeric bounds without snapping to the means', () => {
  expect(publicPosition).toBe(runPositionOf);
  const { series, positions } = runGeometry([
    { at: 8, value: 12 }, { at: 2, value: 2, rowIds: ['a'] }, { at: 2, value: 4, rowIds: ['b'] },
  ]);
  expect(series[0]!.points.map(p => [p.at, p.mean, p.ids])).toEqual([[2, 3, ['a', 'b']], [8, 12, []]]);
  const { options } = lineBrush({
    ...plot, kind: 'numbers', x: linearScale(0, 10, 0, 100), positions, slotRows: [], slot: 0,
  });
  expect(options.snap(15, 80)).toEqual([1.5, 8]);
  expect(options.select).toBeUndefined();
  expect(options.keys).toBeUndefined();
});

it('draws a mean of more rows than one call takes arguments', () => {
  const rowIds = Array.from({ length: 200_000 }, (_, i) => String(i));
  const { series } = runGeometry([{ at: 1, value: 2, rowIds }]);
  expect(series[0]!.points[0]!.ids).toEqual(rowIds);
});

it('uses typed cells under the band labels for a press and a drag, even with a reversed order', () => {
  const data = [{ at: 1, value: 20 }, { at: 2, value: 10 }];
  const band = ['2', '1'];
  const { series, positions } = bandGeometry(data, band);
  expect(series[0]!.points.map(p => [p.key, p.mean])).toEqual([['2', 10], ['1', 20]]);
  const onEmit = vi.fn();
  const { options } = lineBrush({
    ...plot, kind: 'band', x: linearScale(0, 1, 0, 100), positions, band, slotRows: data.map(slotRowOf), slot: 50, onEmit,
  });
  expect(options.keys?.stops).toEqual([0, 50, 100]);
  options.onTap!(25);
  expect(onEmit).toHaveBeenCalledWith({ encoding: { kind: 'point', field: 'day' }, rawValue: 2 });
  expect(options.select!(0, 100)).toEqual({ encoding: { kind: 'match', field: 'day' }, rawValue: { values: [2, 1] } });
});

it('keeps the scope and capabilities while withholding an uncertain visible count', () => {
  const draw = {
    painted: 3, draw: 'whole', zoomed: false, hasOutside: false, series: 2, data: 8, scoped: 6, contributors: 5,
    canEmit: true, canSelect: true, canZoom: true, canReencode: false, canHover: false,
  } as const;
  expect(describeLineMarks(draw)).toMatchObject({
    marks: 3, omitted: 1, details: { outsideScope: 2, aggregate: 'mean' }, actions: ['brush', 'select', 'zoom'],
  });
  expect(describeLineMarks({ ...draw, draw: 'drawing' })).toMatchObject({ partial: true, marks: undefined });
  expect(describeLineMarks({ ...draw, dots: 'none' }).marks).toBeUndefined();
  expect(describeLineMarks({ ...draw, hasOutside: true }).marks).toBeUndefined();
  expect(describeLineMarks({ ...draw, zoomed: true }).marks).toBeUndefined();
  expect(describeLineMarks({ ...draw, painted: 0 }).actions).toEqual(['zoom']);
});
