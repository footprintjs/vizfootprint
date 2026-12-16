// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DataTime, type DataTimeProps } from './index.js';

afterEach(cleanup);

function pointer(el: HTMLElement, type: string, id = 9, button = 0, ctrlKey = false) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button, ctrlKey });
  Object.defineProperty(event, 'pointerId', { value: id });
  return fireEvent(el, event);
}

function setup() {
  const onCommit = vi.fn(), onPreview = vi.fn();
  const draw = (change?: Partial<DataTimeProps<string>>) => <DataTime label="Quarter" periods={['Q1', 'Q2', 'Q4']}
    value="Q1" onPreview={onPreview} onCommit={onCommit} {...change}/>;
  const view = render(draw());
  const slider = view.getByRole('slider');
  const move = (value: number) => fireEvent.input(slider, { target: { value } });
  return { view, slider, move, onCommit, onPreview, draw };
}

it('previews the drag, ignores a second pointer, survives equal renders and writes once', () => {
  const { view, slider, move, onCommit, onPreview, draw } = setup();
  // the second button, or Ctrl, which opens the menu on a Mac: the thumb stays
  expect(pointer(slider, 'pointerdown', 1, 2)).toBe(false);
  expect(pointer(slider, 'pointerdown', 1, 0, true)).toBe(false);
  expect(pointer(slider, 'pointerdown')).toBe(true);
  move(1);
  expect(slider.getAttribute('aria-valuetext')).toBe('Q2 (preview)');
  expect(pointer(slider, 'pointerdown', 10)).toBe(false);
  pointer(slider, 'pointercancel', 10);
  pointer(slider, 'pointerup', 10);
  fireEvent.keyDown(slider, { key: 'Enter' });
  view.rerender(draw());
  move(2);
  expect(onPreview.mock.calls.flat()).toEqual(['Q2', 'Q4']);
  expect(onCommit).not.toHaveBeenCalled();
  pointer(slider, 'pointerup');
  pointer(slider, 'lostpointercapture');
  pointer(slider, 'pointerup');
  expect(onPreview.mock.calls.flat()).toEqual(['Q2', 'Q4', null]);
  expect(onCommit.mock.calls).toEqual([['Q4']]);
});

it('does not record a press or drag ending where it began', () => {
  const { slider, move, onCommit, onPreview } = setup();
  pointer(slider, 'pointerdown');
  pointer(slider, 'pointerup');
  pointer(slider, 'pointerdown');
  move(2);
  move(0);
  pointer(slider, 'pointerup');
  expect(onPreview.mock.calls.flat()).toEqual(['Q4', null]);
  expect(onCommit).not.toHaveBeenCalled();
});

it.each(['pointercancel', 'lostpointercapture', 'Escape', 'blur'])('ignores late input after %s', reason => {
  const { slider, view, move, onCommit, onPreview } = setup();
  pointer(slider, 'pointerdown');
  move(1);
  if (reason === 'Escape') fireEvent.keyDown(slider, { key: reason });
  else if (reason === 'blur') fireEvent.blur(slider);
  else pointer(slider, reason);
  move(2);
  pointer(slider, 'pointerup');
  expect(onPreview.mock.calls.flat()).toEqual(['Q2', null]);
  expect(onCommit).not.toHaveBeenCalled();
  const current = view.getByRole('slider');
  expect(current.getAttribute('aria-valuetext')).toBe('Q1');
  if (reason === 'Escape') expect(document.activeElement).toBe(current);
});

it.each<Partial<DataTimeProps<string>>>([
  { periods: ['Q1', 'Q3'] }, { revision: 3 }, { disabled: true }, { value: 'Q4' },
  { format: p => 'FY ' + p }, { periods: [] },
])('retires the preview when its context changes (%o)', change => {
  const { slider, move, onCommit, onPreview, view, draw } = setup();
  pointer(slider, 'pointerdown');
  move(1);
  view.rerender(draw(change));
  move(2);
  pointer(slider, 'pointerup');
  expect(onPreview.mock.calls.flat()).toEqual(['Q2', null]);
  expect(onCommit).not.toHaveBeenCalled();
  view.rerender(draw());
  expect(view.getByRole('slider').getAttribute('aria-valuetext')).toBe('Q1');
});
