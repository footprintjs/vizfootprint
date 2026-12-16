// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SpatialBrush, type SpatialBrushProps } from './index.js';

afterEach(cleanup);

function sketch(tool: string, props: Partial<SpatialBrushProps> = {}) {
  const onApply = vi.fn();
  const renderBrush = (revision: string) => <SpatialBrush width={224} height={152} coordinates="planar" revision={revision}
    invert={([x, y]) => [x - 12, y - 12]} layers={['sites']} predicate="intersects" onApply={onApply} {...props}/>;
  const view = render(renderBrush('first'));
  const button = (name: string) => view.getByRole('button', { name });
  fireEvent.click(button(tool));
  const surface = view.container.querySelector('rect')!;
  const capture = vi.fn();
  surface.setPointerCapture = capture;
  // Half-size CSS pixels, scrolled away from the origin.
  const box = { left: 20, top: 30, width: 100, height: 50 };
  surface.getBoundingClientRect = () => box as DOMRect;
  const point = (kind: string, x = 0, y = 0, id = 1, button = 0, ctrlKey = false) => {
    const e = new MouseEvent(kind, { clientX: 20 + x, clientY: 30 + y, bubbles: true, button, ctrlKey, cancelable: true });
    Object.defineProperty(e, 'pointerId', { value: id });
    return fireEvent(surface, e);
  };
  return { box, capture, view, point, onApply, confirm: () => fireEvent.click(button('Apply filter')), renderBrush };
}

it('converts responsive SVG positions once, clamps to the plot, and commits only after confirmation', () => {
  const { point, capture, view, onApply, confirm } = sketch('Box');
  point('pointerdown', 99, 2, 1, 2);
  point('pointerdown', 99, 2, 1, 0, true); // Ctrl opens the menu on a Mac
  expect(capture).not.toHaveBeenCalled();
  point('pointerdown', 20, 15);
  point('pointerdown', 20, 32, 2);
  point('pointerup', 32, 3, 2);
  point('pointermove', 12, 20);
  expect(capture.mock.calls).toEqual([[1]]);
  expect(view.container.querySelector('g rect')!.getAttribute('width')).toBe('16');
  expect(document.activeElement).toBe(view.getByRole('group'));
  point('pointerup', -1, 70);
  point('lostpointercapture');
  point('pointerup', 12, 12);
  expect(onApply).not.toHaveBeenCalled();
  confirm();
  expect(onApply.mock.calls[0]![0].shape).toEqual({ kind: 'box', bounds: [0, 30, 40, 100] });
});

it('samples a freehand lasso, drops jitter and never appends the same release point twice', () => {
  const { point, view, onApply, confirm } = sketch('Lasso');
  point('pointerdown');
  point('pointermove', 1, 0);
  point('pointermove', 3, 0);
  point('pointermove', 3, 3);
  expect(view.container.querySelector('polygon')!.getAttribute('points')).toBe('12,12 18,12 18,18');
  point('pointerup', 3, 3);
  confirm();
  expect(onApply.mock.calls[0]![0].shape.points).toEqual([[0, 0], [6, 0], [6, 6]]);
});

it('refuses a lasso that exceeds the vertex bound without applying a truncated shape', () => {
  const { point, view, onApply, confirm } = sketch('Lasso');
  point('pointerdown');
  for (let i = 0; i < 128; i++) point('pointermove', i % 2 ? 1 : 4, 1);
  point('pointerup', 6, 6);
  expect(view.getByRole('status').textContent).toContain('too long');
  confirm();
  expect(onApply).not.toHaveBeenCalled();
});

it('shows a spoke and measures the radius in source units or spherical kilometres', () => {
  for (const coordinates of ['planar', 'lonlat'] as const) {
    const { point, view, onApply, confirm } = sketch('Radius', { coordinates });
    point('pointerdown');
    point('pointerup', 3, 4);
    expect(view.container.querySelector('line')!.getAttribute('y2')).toBe('20');
    confirm();
    const { center, unit, radius } = onApply.mock.calls[0]![0].shape;
    expect(center).toEqual([0, 0]);
    expect(unit).toBe(coordinates === 'planar' ? 'planar' : 'km');
    expect(radius).toBeCloseTo(coordinates === 'planar' ? 10 : 1110.647, 2);
    view.unmount();
  }
});

it('refuses inaccessible coordinates at input, lost capture, cancellation, hidden plot or new revision', () => {
  const { point, box, view, onApply, confirm, renderBrush } = sketch('Radius', { coordinates: 'lonlat' });
  point('pointerdown');
  point('pointerup', 90, 50);
  expect(view.getByRole('status').textContent).toContain('Cannot read');
  for (const end of ['lostpointercapture', 'pointercancel', 'hidden']) {
    point('pointerdown');
    if (end === 'hidden') box.width = 0;
    else point(end);
    point('pointerup', 3, 4);
    confirm();
  }
  point('pointerdown');
  box.width = 100;
  box.height = 0;
  point('pointerdown');
  box.height = 50;
  point('pointerdown');
  view.rerender(renderBrush('later'));
  point('pointerup', 3, 4);
  expect(view.queryByRole('textbox')).toBeNull();
  expect(onApply).not.toHaveBeenCalled();
});
