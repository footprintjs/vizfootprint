// @vitest-environment jsdom
/**
 * The badge follows the WAI-ARIA disclosure pattern.
 *
 * | act                                   | after                                                   |
 * |---------------------------------------|---------------------------------------------------------|
 * | press the button (click, Enter, Space) | open: aria-expanded true, list in sight and in tab order |
 * | press it again                        | closed                                                  |
 * | Escape inside the open badge          | closed, focus back on the button, Escape not passed on  |
 * | Escape while closed, another key open | nothing changes, the key is passed on                   |
 * | focus moves inside the badge          | stays open                                              |
 * | focus leaves the badge                | closed                                                  |
 *
 * Enter and Space reach the badge as a click because the control is a native `<button>`; jsdom does not
 * turn a key into a click, so this file presses with `click` and pins that the control is that element.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { VizFrame, type VizFrameLayer } from '../VizFrame.js';
import { VizScatter } from '../VizScatter.js';

afterEach(cleanup);

const layer = (layerId: string): VizFrameLayer => ({
  layerId, kind: 'point', render: () => <VizScatter data={[{ id: 'one', x: 1, y: 12 }]} domain={{ y: [0, 5] }} />,
});

function badge() {
  const { container } = render(<><VizFrame layers={[layer('dots')]} width={260} height={200} warningPlacement="badge" /><button type="button">outside</button></>);
  const button = container.querySelector<HTMLButtonElement>('button.vzf-warning-toggle')!;
  const list = container.querySelector<HTMLUListElement>('ul.vzf-frame-warnings')!;
  const outside = [...container.querySelectorAll('button')].find(b => b.textContent === 'outside')!;
  const open = () => button.getAttribute('aria-expanded') === 'true';
  return { button, list, outside, open };
}

it('is a native button that opens and closes the same list', () => {
  const { button, list, open } = badge();
  expect(button.tagName).toBe('BUTTON');
  expect(button.getAttribute('type')).toBe('button');
  fireEvent.click(button);
  expect(open()).toBe(true);
  expect(list.className).toBe('vzf-frame-warnings vzf-warning-overlay');
  expect(list.getAttribute('tabindex')).toBe('0');
  expect(list.textContent).toMatch(/^dots — y has 1 value outside/);
  fireEvent.click(button);
  expect(open()).toBe(false);
  expect(list.classList.contains('vzf-sr-only')).toBe(true);
});

it('closes on Escape, returns focus to the button and keeps the key from the chart', () => {
  const { button, list, open } = badge();
  fireEvent.click(button);
  list.focus();
  const heard = vi.fn();
  document.addEventListener('keydown', heard);
  try {
    fireEvent.keyDown(list, { key: 'Escape' });
    expect(open()).toBe(false);
    expect(document.activeElement).toBe(button);
    expect(heard).not.toHaveBeenCalled();
  } finally { document.removeEventListener('keydown', heard); }
});

it('passes Escape on while closed, and any other key while open', () => {
  const { button, open } = badge();
  const heard = vi.fn();
  document.addEventListener('keydown', heard);
  try {
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(open()).toBe(false);
    fireEvent.click(button);
    fireEvent.keyDown(button, { key: 'ArrowDown' });
    expect(open()).toBe(true);
    expect(heard).toHaveBeenCalledTimes(2);
  } finally { document.removeEventListener('keydown', heard); }
});

it('stays open while focus moves inside it and closes when focus leaves', () => {
  const { button, list, outside, open } = badge();
  fireEvent.click(button);
  fireEvent.blur(button, { relatedTarget: list });
  expect(open()).toBe(true);
  fireEvent.blur(list, { relatedTarget: outside });
  expect(open()).toBe(false);
  fireEvent.click(button);
  fireEvent.blur(button, { relatedTarget: null });
  expect(open()).toBe(false);
});
