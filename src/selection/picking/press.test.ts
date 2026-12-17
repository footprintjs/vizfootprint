import { expect, it, vi } from 'vitest';
import { createPickPreview, pressTracker } from '../index.js';

const at = { x: 2, y: 4 };
const plot = { left: 0, top: 0, right: 12, bottom: 8 };
const end = { x: 8, y: 8 };

it('owns a single release and hands either its exact ID or the starting point to the caller', () => {
  const press = pressTracker();
  expect(press.pointerId).toBeUndefined();
  expect(press.down(1, at)).toBe('brush');
  expect(press.tracking(1)).toBe(true);
  expect(press.drawsBrush(1)).toBe(true);
  expect(press.drawsBrush(2)).toBe(false);
  press.move(1, { x: 4, y: 7 });
  press.move(2, end);
  press.cancel(2);
  press.cancel(1, true);
  press.up(2, at);
  press.up(1, { x: 3, y: 3 });
  expect(press.takeTap()).toEqual(at);
  expect(press.takeTap()).toBeUndefined();
  press.down(1, at);
  press.up(1, at);
  expect(press.takeTap('dot', true)).toBe('dot');
  press.down(1, at);
  press.up(1, at);
  expect(press.takeTap(null, true)).toBeUndefined();
});

it.each([{ x: 6, y: 4 }, { x: 2, y: 0 }])('cannot turn a flat drag through %o into a pick on return', point => {
  const press = pressTracker();
  press.down(1, at);
  press.move(1, point);
  expect(press.tracking(1)).toBe(false);
  press.up(1, at);
  expect(press.takeTap('dot')).toBeUndefined();
});

it('handles denied, nonprimary, malformed and cancelled inputs without creating a pick', () => {
  const press = pressTracker({ mode: 'box', plot });
  const bad = { x: 2, y: NaN };
  expect(press.down(1, bad)).toBe('ignore');
  expect(press.down(1, at, { button: 2 })).toBe('ignore');
  expect(press.down(1, at, { held: true })).toBe('ignore');
  expect(press.down(1, at, { draws: false })).toBe('brush');
  expect(press.down(1, { x: 14, y: 8 })).toBe('brush');
  expect(press.down(1, at)).toBe('draw');
  expect(press.drawsBrush(1)).toBe(false);
  press.move(1, bad);
  expect(press.up(1, end)).toBeUndefined();
  press.down(1, at);
  press.cancel(1, true);
  expect(press.preview.read().path).toEqual([]);
  expect(press.down(1, at, { touch: true, primary: false })).toBe('pinch');
});

it.each([true, undefined])('retires the draft on a second finger with capture %s', held => {
  const press = pressTracker({ mode: 'box', plot });
  press.down(1, at, { touch: true });
  expect(press.down(2, end, { touch: true, held })).toBe('pinch');
  expect(press.up(1, end)).toBeUndefined();
  expect(press.preview.read().path).toEqual([]);
});

it('shares the draft with other controls and returns the exact box once', () => {
  const preview = createPickPreview();
  const press = pressTracker({ mode: 'box', plot, preview });
  const changed = vi.fn();
  const unsubscribe = preview.subscribe(changed);
  press.down(1, at);
  press.move(1, end);
  expect(preview.read().path).toEqual([at, end]);
  expect(press.up(1, end)).toEqual({ mode: 'box', box: { left: 2, right: 8, top: 4, bottom: 8 } });
  expect(press.up(1, end)).toBeUndefined();
  expect(press.takeTap()).toBeUndefined();
  unsubscribe();
  press.down(1, at);
  expect(press.up(1, at)).toBeUndefined();
  expect(preview.read()).toEqual({ path: [], message: 'Draw a region. No change.' });
  expect(changed).toHaveBeenCalledTimes(2);
});
