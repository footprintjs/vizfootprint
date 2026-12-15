// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VizCockpit } from '../layout/VizCockpit.js';
import type { CommitView } from '../adapter/types.js';
import { TimeTravelBar } from './TimeTravelBar.js';
import { timeTravelModel } from '../history/model.js';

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
      <TimeTravelBar model={model} presenting={presenting} onPresent={onPresent} pathPill={paths > 1 ? <button disabled>Path</button> : undefined} />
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
  expect(count()).toBe('–/1');
  width = 210; act(resize);
  fireEvent.click(button);
  fireEvent.click(screen.getByRole('menuitem', { name: 'Bookmark this step' }));
  expect(screen.queryByRole('menu')).toBeNull();
  expect(screen.getByRole('dialog')).toBeTruthy();
  fireEvent.keyDown(document, { key: 'Escape' });
  width = 280; act(resize);
  view.rerender(shell(true, 'one', true, 1));
  expect(count()).toBe('1/1');
  fireEvent.click(button);
  expect(within(screen.getByRole('menu')).queryByText('Present')).toBeNull();
  expect(screen.getByRole('button', {name:'Stop presenting'})).toBeTruthy();
  width = 900; act(resize);
  view.rerender(shell(true, 'one'));
  expect(screen.getByRole('button', {name:'Present'})).toBeTruthy();
  view.rerender(shell(true, 'one', false, 1));
  expect(screen.getByText('Now')).toBeTruthy();
  width = 0; act(resize);
  expect(count()).toContain('Step 1');
  view.unmount();
  expect(disconnect).toHaveBeenCalled();
});

it('keeps the full empty or missing-path explanation when there is only room for a short hint', () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const bar = (commits: CommitView[]) => <TimeTravelBar model={timeTravelModel({ commits, cursor: null, head: null })} />;
  const mounted = render(bar([]));
  expect(screen.getByText('Empty')).toBeTruthy();
  expect(screen.getByText(/no commits yet/).className).toBe('vzf-sr-only');
  mounted.rerender(bar([{ id:'a', parent:null } as CommitView]));
  expect(screen.getByText('No path')).toBeTruthy();
  expect(screen.getByText(/none of the 1 recorded steps/).className).toBe('vzf-sr-only');
});

it('keeps the full return action and its distance on a narrow bar', () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const commits = [{ id:'a', parent:null }, { id:'b', parent:'a' }] as CommitView[];
  const model = timeTravelModel({ commits, cursor:'a', head:'b' });
  render(<TimeTravelBar model={model} viewingPast />);
  const action = screen.getByRole('button', { name:'Return to now', description:/1 step behind now/ });
  expect(action.textContent).toBe('Now1/2');
  expect(screen.getByRole('status').className).toBe('vzf-sr-only');
});
