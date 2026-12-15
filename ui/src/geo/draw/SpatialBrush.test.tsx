// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SpatialBrush, type SpatialBrushProps } from './index.js';

afterEach(cleanup);

const base: SpatialBrushProps = {
  width: 224, height: 152, coordinates: 'planar', layers: ['roads'], predicate: 'intersects',
  revision: 'current', invert: ([x, y]) => [(x - 12) / 10, (112 - y) / 10], onApply() {},
};

function setup(changes: Partial<SpatialBrushProps> = {}) {
  const apply = vi.fn();
  const draw = (props = changes) => <SpatialBrush {...base} {...props} onApply={apply}/>;
  const view = render(draw());
  const button = (name: string) => view.getByRole('button', { name });
  const confirm = () => fireEvent.click(button('Apply filter'));
  const type = (value: string) => fireEvent.change(view.getByRole('textbox'), { target: { value } });
  return { view, apply, button, confirm, draw, type };
}

it('offers a viewport request only on demand, from the padded map and with the inverse y axis', () => {
  const { view, apply, button, confirm } = setup({ predicate: 'contained' });
  expect(view.queryByRole('textbox')).toBeNull();
  fireEvent.click(button('Filter to view'));
  expect(view.container.querySelector('svg')).toBeNull();
  const field = view.getByRole('textbox') as HTMLInputElement;
  expect([field.value, field.readOnly]).toEqual(['0 0 20 10', true]);
  expect(view.getByRole('group').textContent).toContain('Fully contained');
  expect(apply).not.toHaveBeenCalled();
  confirm();
  expect(apply.mock.calls).toEqual([[{
    layers: ['roads'], coordinates: 'planar', predicate: 'contained', shape: { kind: 'viewport', bounds: [0, 0, 20, 10] },
  }]]);
  expect(view.queryByRole('textbox')).toBeNull();
});

it('supports typed coordinates, retires drafts and refuses invalid numbers or incomplete shapes', () => {
  const { view, apply, button, confirm, type, draw } = setup();
  fireEvent.keyDown(button('Box'), { key: 'Escape' });
  fireEvent.click(button('Box'));
  for (const entry of ['1, 3', '0x10 0 2 3', '1 2 1 3', '2,,3 4 5', '1e999 2 3 4', '0 0 1 1'.padEnd(8193, ' ')]) {
    type(entry);
    confirm();
    expect(button('Apply filter').hasAttribute('disabled')).toBe(true);
  }
  type('-2 -5, 3 1.5e1');
  expect(fireEvent.keyDown(view.getByRole('textbox'), { key: 'Enter' })).toBe(false);
  view.rerender(draw({ layers: ['sites'] }));
  expect(view.queryByRole('textbox')).toBeNull();
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(button('Radius'));
  type('1 2');
  confirm();
  type('1 2 .5');
  confirm();
  expect(apply.mock.calls).toEqual([[{
    layers: ['sites'], predicate: 'intersects', coordinates: 'planar',
    shape: { kind: 'radius', center: [1, 2], radius: 0.5, unit: 'planar' },
  }]]);
  fireEvent.click(button('Lasso'));
  type('0 0, 1 0, 1');
  confirm();
  type('0 0, 1 0, 1 1');
  confirm();
  expect(apply.mock.calls[1]![0].shape.points).toEqual([[0, 0], [1, 0], [1, 1]]);
  expect(apply).toHaveBeenCalledTimes(2);
});

it('prevents applying stale drafts after dismissal, interruption, revision or tool change', () => {
  const { view, apply, button, type, draw } = setup();
  for (const action of ['Cancel', 'Escape', 'Blur', 'Box', 'Revision']) {
    fireEvent.click(button('Box'));
    type('0 0 2 4');
    if (action === 'Escape') fireEvent.keyDown(view.getByRole('textbox'), { key: 'Escape' });
    else if (action === 'Blur') fireEvent.blur(window);
    else if (action === 'Revision') view.rerender(draw({ revision: 'later' }));
    else fireEvent.click(button(action));
    expect(view.queryByRole('textbox')).toBeNull();
  }
  fireEvent.click(button('Box'));
  type('0 0 2 4');
  fireEvent.click(button('Lasso'));
  expect((view.getByRole('textbox') as HTMLInputElement).value).toBe('');
  expect(apply).not.toHaveBeenCalled();
});

it('shows a refusal when the plot, scope or inverse is unavailable', () => {
  const { view, draw, apply, button, confirm } = setup({ invert: () => { throw Error('inset'); } });
  fireEvent.click(button('Filter to view'));
  expect(view.getByRole('status').textContent).toContain('Cannot read');
  confirm();
  expect(apply).not.toHaveBeenCalled();
  for (const props of [{ width: NaN }, { height: Infinity }, { width: 24 }, { height: 52 }, { revision: ' ' }, { layers: [] }]) {
    view.rerender(draw(props));
    expect(view.getByRole('status').textContent).toContain('unavailable');
  }
});
