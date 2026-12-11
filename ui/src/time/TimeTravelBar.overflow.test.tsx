// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VizCockpit } from '../layout/VizCockpit.js';
import type { CommitView } from '../adapter/types.js';
import { TimeTravelBar } from './TimeTravelBar.js';
import { timeTravelModel } from './model.js';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('moves applicable controls into one menu, preserving actions, refusal, and the confirmed step', () => {
  let width = 375;
  let resize!: () => void;
  const disconnect = vi.fn();
  vi.spyOn(HTMLElement.prototype, 'clientWidth','get').mockImplementation(() => width);
  vi.stubGlobal('ResizeObserver', class {
    constructor(private readonly measure: () => void) {}
    observe(el: HTMLElement) { if (el.dataset['vzf'] === 'time-travel-bar') resize = this.measure; }
    disconnect = disconnect;
  });
  const commits = [{ id: 'one', parent: null, actor: 'user', label: 'First', value: 1, field: 'x', viewId: 'plot', kind: 'point' } as CommitView];
  const onPresent = vi.fn();
  const shell = (flag: boolean, cursor: string, presenting = false, paths = 2) => {
    const model = timeTravelModel({commits, cursor, head: 'one', pathCount: paths, bookmarks: flag ? [{label: 'Start', commitId: 'one', ts: 1, by: 'user', madeAt: ''}] : []});
    return <VizCockpit menu={[{id:'settings', label:'Settings', onSelect: vi.fn()}]} top={
      <TimeTravelBar model={model} presenting={presenting} onPresent={onPresent} pathPill={<button disabled>Path</button>} />
    } />;
  };
  const view = render(shell(false, 'one'));
  const button = screen.getByRole('button', {name:'Dashboard menu'});
  const count = () => view.container.querySelector('[data-vzf="step-count"]')?.textContent;
  expect(count()).toBe('1/1');
  expect(screen.queryByText('Present')).toBeNull();
  fireEvent.click(button);
  const menu = screen.getByRole('menu');
  fireEvent.click(within(menu).getByText(/steps ·/));
  fireEvent.click(within(menu).getByRole('button', {name:'Path'}));
  const present = within(menu).getByRole('menuitem', {name:/Present/});
  fireEvent.click(present);
  expect(onPresent).toHaveBeenCalledTimes(0);
  expect(button.getAttribute('aria-expanded')).toBe('true');
  view.rerender(shell(true, 'missing'));
  expect(count()).toBe('–/1');
  fireEvent.click(present);
  expect(onPresent).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(button);
  expect(screen.queryByRole('menu')).toBeNull();
  width = 280; act(resize);
  expect(count()).toBeUndefined();
  view.rerender(shell(true, 'one', true, 1));
  fireEvent.click(button);
  expect(within(screen.getByRole('menu')).queryByText('Present')).toBeNull();
  expect(screen.getByRole('button', {name:'Stop presenting'})).toBeTruthy();
  width = 900; act(resize);
  view.rerender(shell(true, 'one'));
  expect(screen.getByRole('button', {name:'Present'})).toBeTruthy();
  width = 0; act(resize);
  expect(count()).toContain('Step 1');
  view.unmount();
  expect(disconnect).toHaveBeenCalled();
});
