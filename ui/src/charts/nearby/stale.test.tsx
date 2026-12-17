// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createPickPreview } from 'vizfootprint/selection';
import { PickControls } from './PickControls.js';

afterEach(cleanup);

it('recovers keyboard navigation when the highlighted mark disappears without a blur', () => {
  const draft = createPickPreview();
  const choose = vi.fn(() => true);
  const marks = Array.from({ length: 6 }, (_, x) => ({ id: 'point-' + x, x, y: 1 }));
  const draw = (count: number) => (
    <svg>
      <PickControls mode="nearest" draft={draft} marks={() => marks.slice(0, count)} choose={choose} />
    </svg>
  );
  const screen = render(draw(6));
  const slider = screen.getByRole('slider');
  const key = (key: string) => fireEvent.keyDown(slider, { key });
  act(() => slider.focus());
  key('End');
  expect(slider.getAttribute('aria-valuetext')).toContain('point-5');

  screen.rerender(draw(2));
  expect(document.activeElement).toBe(slider);
  expect(slider.getAttribute('aria-valuenow')).toBe('2');
  expect(slider.getAttribute('aria-valuemax')).toBe('2');
  key('Enter');
  expect(choose).not.toHaveBeenCalled();
  act(() => draft.show([], 'Preview'));
  key('Escape');
  expect(draft.read().message).toBe('');
  key('ArrowLeft');
  expect(slider.getAttribute('aria-valuetext')).toContain('point-1');
  key('Home');
  expect(slider.getAttribute('aria-valuetext')).toContain('point-0');
  key('End');
  key('Enter');
  expect(choose).toHaveBeenCalledExactlyOnceWith('point-1');
});
