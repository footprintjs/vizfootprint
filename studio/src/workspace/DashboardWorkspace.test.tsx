// @vitest-environment jsdom
import { StrictMode, useState } from 'react';
import { cleanup, fireEvent, render, screen, act } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DashboardWorkspace, type OpenSheet, type SheetResource } from './DashboardWorkspace.js';

afterEach(cleanup);

const sheets = [{ id: 'one', label: 'First' }, { id: 'two', label: 'Second' }];
function Dashboard({ id }: { id: string }) {
  const [count, set] = useState(0);
  return <button onClick={() => set(count + 1)}>{id}-{count}</button>;
}
const props = {
  scope: 'viewer', activeId: 'one', sheets, onActivate: vi.fn(),
  renderDashboard: (id: string) => <Dashboard id={id} />,
};

it('opens once on demand, survives a rename and reorder, and releases removed or replaced dashboards', async () => {
  const close = vi.fn(), visibility = vi.fn();
  const open = vi.fn(async ({ id }: OpenSheet) => ({ value: id, visibility, dispose: () => close(id) }));
  const board = (activeId: string, scope = 'viewer', order = sheets) =>
    <StrictMode><DashboardWorkspace {...props} activeId={activeId} scope={scope}
      sheets={order} openSheet={sheet => open(sheet)} /></StrictMode>;
  const app = render(board('one'));
  expect(screen.getByRole('status')).toBeTruthy();
  fireEvent.click(await screen.findByText('one-0'));
  expect(open).toHaveBeenCalledTimes(1);
  expect(open.mock.calls[0]![0].namespace).toBe('["viewer","one"]');
  app.rerender(board('two'));
  await screen.findByText('two-0');
  expect(visibility).toHaveBeenCalledWith(false, false);
  expect(visibility).toHaveBeenCalledWith(true, true);
  app.rerender(board('one', 'viewer', [sheets[1]!, { id: 'one', label: 'Renamed' }]));
  expect(screen.getByRole('button', { name: 'one-1' })).toBeTruthy();
  expect(open).toHaveBeenCalledTimes(2);
  app.rerender(board('one', 'viewer', [sheets[0]!]));
  expect(close.mock.calls).toEqual([['two']]);
  app.rerender(board('one', 'next'));
  await screen.findByText('one-0');
  expect(open.mock.calls[0]![0].signal.aborted).toBe(true);
  app.unmount();
  expect(close.mock.calls).toEqual([['two'], ['one'], ['one']]);
});

it.each([true, false])('cancels the open and drains late work once, success = %s', async success => {
  const dispose = vi.fn();
  let complete!: () => void;
  const open = vi.fn(({ signal }: OpenSheet) => new Promise<SheetResource<string>>((resolve, reject) => {
    complete = () => {
      expect(signal.aborted).toBe(true);
      if (success) resolve({ value: 'late', dispose });
      else reject(Error('refused'));
    };
  }));
  const app = render(<DashboardWorkspace {...props} openSheet={open} />);
  await act(async () => {});
  app.unmount();
  await act(async () => complete());
  expect(dispose).toHaveBeenCalledTimes(success ? 1 : 0);
});

it('withholds host errors and allows retry of the same sheet', async () => {
  const open = vi.fn(async () => ({ value: 'ready', dispose: vi.fn() }))
    .mockRejectedValueOnce(new Error('private detail'));
  render(<DashboardWorkspace {...props} openSheet={open} />);
  expect((await screen.findByRole('alert')).textContent).not.toContain('private');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByText('ready-0');
});

it('refuses an empty namespace before mounting', () => {
  expect(() => DashboardWorkspace({ ...props, scope: ' ', openSheet: vi.fn() })).toThrow(/scope/);
});
