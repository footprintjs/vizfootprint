// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { SelectionView } from '../adapter/types.js';
import { SelectionChips, chipWords } from './SelectionChips.js';
import { compactInterval } from './compactInterval.js';

afterEach(cleanup);

const point: SelectionView = { viewId: 'bar', field: 'category', kind: 'point', value: 'Books' };
const start = '2026-12-12T01:40:46.000Z';
const end = '2026-12-12T05:40:46.123Z';
const interval: SelectionView = { viewId: 'trend', field: 'time', kind: 'interval', value: [start, end] };

it('shortens only a pair of canonical same-day UTC instants and retains the original words', () => {
  const { container, rerender } = render(<SelectionChips selections={[interval]} />);
  expect(container.querySelector('.vzf-selchip-words')?.textContent).toBe(chipWords(interval));
  rerender(<SelectionChips selections={[interval]} strip={{}} />);
  expect(container.querySelector('.vzf-interval-short')?.textContent).toBe('time 2026-12-12 01:40:46 – 05:40:46.123 UTC');
  expect(container.querySelector('.vzf-interval-full')?.textContent).toBe(chipWords(interval));
  expect(screen.queryByRole('button', { name: 'Save as…' })).toBeNull();
});

it('leaves other dates, offsets, numeric ranges and open or exclusive ends to the session formatter', () => {
  for (const value of [
    null, [start], [1, 2], [null, end], [start, null], [start, { value: end, exclusive: true }],
    [start, '2026-12-13T00:00:00.000Z'], [start, '2026-12-12T08:00:00+03:00'],
    ['2026-13-12T01:00:00.000Z', end], [start, '2026-02-30T00:00:00.000Z'],
  ]) expect(compactInterval(value)).toBeUndefined();
});

it('retains a single set of controls, with Escape and outside dismissal', () => {
  const save = vi.fn();
  const saveOne = vi.fn();
  const { container } = render(<>
    <SelectionChips selections={[{ ...point, commitId: 'step1' }, interval]} strip={{ onSaveAll: save }} onSave={saveOne} />
    <button>Outside</button>
  </>);
  const toggle = screen.getByRole('button', { name: 'In force, 2 selections' });
  const track = screen.getByRole('region', { name: 'Selection details' });
  const outside = screen.getByText('Outside');
  const expanded = () => container.querySelector('.vzf-selection-strip')?.getAttribute('data-expanded');
  expect(toggle.getAttribute('aria-controls')).toBe(track.id);
  fireEvent.keyDown(toggle, { key: 'Escape' });
  expect(expanded()).toBe('false');
  fireEvent.click(toggle);
  fireEvent.pointerDown(track);
  fireEvent.keyDown(track, { key: 'ArrowRight' });
  fireEvent.click(screen.getByRole('button', { name: 'save the bar selection under a name' }));
  expect(saveOne).toHaveBeenCalledWith('bar');
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Save as…' }));
  expect(save).toHaveBeenCalledOnce();
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  fireEvent.keyDown(track, { key: 'Escape' });
  expect(expanded()).toBe('false');
  expect(document.activeElement).toBe(toggle);
  fireEvent.click(toggle);
  fireEvent.pointerDown(outside);
  expect(expanded()).toBe('false');
  fireEvent.click(toggle);
  fireEvent.focusIn(outside);
  expect(expanded()).toBe('false');
  fireEvent.click(toggle);
  fireEvent.click(toggle);
  expect(expanded()).toBe('false');
  expect(screen.getByRole('region')).toBe(track);
});

it('keeps focus across removal, closes on the last clear and starts the next selection collapsed', () => {
  const clear = vi.fn();
  const all = vi.fn();
  const chips = (...selections: SelectionView[]) => (
    <SelectionChips selections={selections} strip={{}} onClear={clear} onClearAll={all} />
  );
  const { rerender } = render(chips(point, interval));
  const toggle = screen.getByRole('button', { name: 'In force, 2 selections' });
  fireEvent.click(toggle);
  const remove = screen.getByRole('button', { name: 'clear the bar selection' });
  remove.focus();
  fireEvent.click(remove);
  expect(clear).toHaveBeenCalledWith('bar');
  rerender(chips(interval));
  expect(screen.getByRole('button', { name: 'In force, 1 selection' })).toBe(document.activeElement);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  rerender(chips(point, interval));
  const clearAll = screen.getByRole('button', { name: 'Clear all' });
  clearAll.focus();
  fireEvent.click(clearAll);
  expect(all).toHaveBeenCalledOnce();
  rerender(chips());
  expect(screen.getByRole('button', { name: 'No active selections' })).toBe(document.activeElement);
  expect(toggle.getAttribute('aria-disabled')).toBe('true');
  expect(toggle.tabIndex).toBe(-1);
  fireEvent.click(toggle);
  expect(screen.queryByRole('region')).toBeNull();
  rerender(chips(point));
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
});

it('keeps the reason for a retained filter visible without offering to save a cleared selection', () => {
  render(<SelectionChips selections={[]} cleared={[{ ...point, clearedBy: 'step2' }]}
    strip={{ onSaveAll: vi.fn() }} links={{
      default: 'crossfilter',
      views: [{ viewId: 'bar', voice: ['point'] }, { viewId: 'trend', voice: [] }],
      edges: [{ id: 'bar:point→trend', source: 'bar', kind: 'point', target: 'trend', response: 'highlight', origin: 'declared', onClear: 'leave' }],
    }}
  />);
  expect(screen.getByText(/kept after clearing for trend/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save as…' }).hasAttribute('disabled')).toBe(true);
  expect(screen.queryByRole('button', { name: /clear/i })).toBeNull();
});

it('allows inspection in presentation mode without editing the selections', () => {
  render(<SelectionChips selections={[point, interval]} strip={{ onSaveAll: vi.fn() }}
    onClearAll={vi.fn()} onClear={vi.fn()} readOnly />);
  const toggle = screen.getByRole('button', { name: 'In force, 2 selections' });
  fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(screen.getAllByRole('button').filter(button => !button.hasAttribute('disabled'))).toEqual([toggle]);
});
