// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StorySlides } from './index.js';

afterEach(cleanup);
const steps = [{ id: 0, title: 'North' }, { id: '0', title: 'East' }, { id: 1, title: 'West' }];
function setup() {
  const onIndexChange = vi.fn();
  const slides = (index: number, items = steps) =>
    <StorySlides steps={items} index={index} onIndexChange={onIndexChange}
      renderStep={s => <input aria-label="Finding" defaultValue={s.title} />}
      actions={<button>Save</button>} />;
  const view = render(slides(0));
  const page = view.getByRole('region', { name: 'Story slide' });
  const previous = view.getByRole('button', { name: 'Previous' }) as HTMLButtonElement;
  const next = view.getByRole('button', { name: 'Next' }) as HTMLButtonElement;
  const change = (index: number, items = steps) => view.rerender(slides(index, items));
  return { ...view, onIndexChange, change, page, previous, next };
}

describe('StorySlides', () => {
  it('allows a report label without changing the numeric position', () => {
    const page = render(<StorySlides steps={steps} index={1} onIndexChange={vi.fn()}
      stepLabel="Finding" renderStep={s => s.title} />);
    expect(page.getByRole('status').textContent).toBe('Finding 2 of 3');
  });
  it('requests only valid neighbors and waits for the host to change the visible step', () => {
    const { getByRole, onIndexChange, change, previous, next } = setup();
    expect(getByRole('navigation', { name: 'Story navigation' }).lastChild?.textContent).toBe('Save');
    expect(previous.disabled).toBe(true);
    fireEvent.click(previous);
    fireEvent.click(next);
    fireEvent.click(next);
    expect(getByRole('status').textContent).toBe('Step 1 of 3');
    change(1);
    expect(getByRole('status').textContent).toBe('Step 2 of 3');
    fireEvent.click(previous);
    change(2);
    expect(next.disabled).toBe(true);
    fireEvent.click(next);
    expect(onIndexChange.mock.calls).toEqual([[1], [1], [0]]);
  });

  it('moves from the focused viewport, retaining focus and stopping at both ends', () => {
    const { change, page, onIndexChange } = setup();
    page.focus();
    const key = (key: string) => fireEvent.keyDown(page, { key });
    expect(key('ArrowLeft')).toBe(false);
    key('Home');
    key('End');
    change(2);
    key('ArrowRight');
    key('End');
    key('ArrowLeft');
    change(1);
    key('Home');
    key('ArrowRight');
    expect(document.activeElement).toBe(page);
    expect(onIndexChange.mock.calls).toEqual([[2], [1], [0], [2]]);
  });

  it('does not take keys from fields, host actions, composition or browser shortcuts', () => {
    const { getByRole, onIndexChange, page } = setup();
    for (const element of [getByRole('textbox'), getByRole('button', { name: 'Save' })]) {
      expect(fireEvent.keyDown(element, { key: 'End' })).toBe(true);
    }
    for (const modifier of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey', 'isComposing']) {
      expect(fireEvent.keyDown(page, { key: 'ArrowRight', [modifier]: true })).toBe(true);
    }
    expect(fireEvent.keyDown(page, { key: 'PageDown' })).toBe(true);
    page.addEventListener('keydown', event => event.preventDefault(), { once: true });
    fireEvent.keyDown(page, { key: 'End' });
    expect(onIndexChange).not.toHaveBeenCalled();
  });

  it('preserves the same finding after reordering and resets local state on a different typed ID', () => {
    const { change, page, getByRole } = setup();
    const input = getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Edited' } });
    page.scrollTop = 120;
    page.scrollLeft = 45;
    change(2, steps.slice().reverse());
    expect(getByRole('textbox')).toBe(input);
    expect(page.scrollTop).toBe(120);
    change(1);
    expect((getByRole('textbox') as HTMLInputElement).value).toBe('East');
    expect([page.scrollTop, page.scrollLeft]).toEqual([0, 0]);
  });

  it('clamps after removal and shows no navigation or host actions for an empty story', () => {
    const { page, change, onIndexChange, getByRole, queryByRole, previous, next } = setup();
    for (const bad of [-1, 0.9, NaN]) {
      change(bad);
      expect(getByRole('status').textContent).toBe('Step 1 of 3');
    }
    change(2, steps.slice(0, 1));
    expect(getByRole('status').textContent).toBe('Step 1 of 1');
    expect(previous.disabled && next.disabled).toBe(true);
    change(0, []);
    expect(page.textContent).toBe('No steps yet.');
    expect(queryByRole('navigation')).toBeNull();
    expect(queryByRole('button')).toBeNull();
    fireEvent.keyDown(page, { key: 'End' });
    expect(onIndexChange).not.toHaveBeenCalled();
  });

  it('allows a host empty message and local viewport and navigation classes', () => {
    const slides = (items: typeof steps) =>
      <StorySlides index={0} steps={items} onIndexChange={vi.fn()} renderStep={s => s.title}
        empty={<strong>Save a finding first</strong>} pageClassName="canvas" toolsClassName="controls" />;
    const { container, rerender } = render(slides([]));
    expect(container.querySelector('.canvas strong')?.textContent).toBe('Save a finding first');
    rerender(slides(steps));
    expect(container.querySelector('nav.controls')).toBeTruthy();
  });
});
