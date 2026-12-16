// @vitest-environment jsdom
import { useEffect, useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Workspace, type WorkspaceProps, type WorkspaceSplit } from './index.js';

const latency = { id: 'a', label: 'Latency' };
const workload = { id: 'b', label: 'Workload' };
const storage = { id: 'c', label: 'Storage' };
const sheets = [latency, workload, storage];
const tab = (name: string) => screen.getByRole('tab', { name });
const press = (target: Element, key: string) => fireEvent.keyDown(target, { key });
const splitButton = () => screen.getByRole('button', { name: 'Split view' });
const resize = () => screen.getByRole('separator', { name: 'Resize sheets' });
const action = vi.fn();
const mounted = vi.fn();
const disposed = vi.fn();

function Desk({ id, active, visible }: { id: string; active: boolean; visible: boolean }) {
  useEffect(() => {
    mounted(id);
    return () => { disposed(id); };
  }, [id]);
  const [n, set] = useState(0);
  return (
    <button type="button" data-testid={id}
      onClick={() => { set(x => x + 1); action(id); }}>{[id, n, active, visible].join(':')}</button>
  );
}

function Sheets(props: Partial<WorkspaceProps>) {
  const [active, set] = useState('a');
  return <Workspace sheets={sheets} activeId={active} onActivate={set}
    renderSheet={(id, active, visible) => <Desk id={id} active={active} visible={visible} />} {...props} />;
}

function wide() {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1016);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('Dashboard sheets', () => {
  it('rejects ambiguous addresses and never chooses a different sheet for an unknown address', () => {
    const props = { activeId: 'a', onActivate: vi.fn(), renderSheet: vi.fn() };
    expect(() => Workspace({ ...props, sheets: [latency, latency] })).toThrow(/unique/);
    expect(() => Workspace({ ...props, sheets: [{ id: ' ', label: 'Unknown' }] })).toThrow(/unique/);
    expect(() => Workspace({ ...props, sheets: [workload] })).toThrow(/active sheet/);
    render(<Sheets sheets={[]} />);
    expect(mounted).not.toHaveBeenCalled();
  });

  it('keeps each visited dashboard by stable ID and cleans up removed sheets', () => {
    const { rerender } = render(<Sheets tools={<b>Save</b>} sidebar={<p>Story</p>} />);
    expect(screen.getByText('Save')).toBeTruthy();
    expect(screen.getByText('Story')).toBeTruthy();
    expect(mounted.mock.calls).toEqual([['a']]);
    expect(screen.queryByRole('separator')).toBeNull();
    fireEvent.click(screen.getByTestId('a'));
    fireEvent.click(tab('Workload'));
    expect(screen.getByTestId('a').textContent).toBe('a:1:false:false');
    expect(screen.getByTestId('b').textContent).toBe('b:0:true:true');
    expect(screen.queryByTestId('c')).toBeNull();
    rerender(<Sheets sheets={[storage, workload, { ...latency, label: 'Renamed' }]} />);
    fireEvent.click(tab('Renamed'));
    expect(screen.getByTestId('a').textContent).toBe('a:1:true:true');
    expect(mounted.mock.calls).toEqual([['a'], ['b']]);
    rerender(<Sheets sheets={[latency]} />);
    expect(disposed.mock.calls).toEqual([['b']]);
    expect(screen.queryByTestId('b')).toBeNull();
    rerender(<Sheets />);
    fireEvent.click(tab('Workload'));
    expect(mounted.mock.calls).toEqual([['a'], ['b'], ['b']]);
  });

  it('keeps a single keyboard stop, wraps through tabs and uses instance-local DOM ids', () => {
    const other = render(<Sheets />);
    render(<Sheets />);
    const all = screen.getAllByRole('tab');
    expect(new Set(all.map(x => x.id)).size).toBe(6);
    other.unmount();
    const current = () => screen.getByRole('tab', { selected: true });
    expect(current().tabIndex).toBe(0);
    expect(tab('Storage').tabIndex).toBe(-1);
    fireEvent.click(current());
    expect(press(current(), 'x')).toBe(true);
    for (const [key, label] of [['ArrowLeft', 'Storage'], ['ArrowRight', 'Latency'], ['End', 'Storage'], ['Home', 'Latency']] as const) {
      expect(press(current(), key)).toBe(false);
      expect(document.activeElement).toBe(tab(label));
      expect(current()).toBe(tab(label));
      expect(screen.getByRole('tabpanel', { name: label }).id).toBe(current().getAttribute('aria-controls'));
    }
  });
});

describe('Side by side', () => {
  it('selects the other pane without swapping their order or forwarding the activation press', () => {
    wide();
    render(<Sheets />);
    const first = screen.getByTestId('a');
    fireEvent.click(first);
    fireEvent.click(splitButton());
    const second = screen.getByTestId('b');
    expect(screen.getByRole('region', { name: 'Workload' }).style.gridColumn).toBe('3');
    expect(getComputedStyle(document.querySelector('[data-sheet-id="c"]')!).display).toBe('none');
    expect(second.textContent).toBe('b:0:false:true');
    fireEvent.click(second);
    expect(action).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(second);
    expect(document.activeElement).toBe(screen.getByRole('tabpanel', { name: 'Workload' }));
    fireEvent.click(second, { detail: 1 });
    expect(action).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('tabpanel', { name: 'Workload' }).style.gridColumn).toBe('3');
    fireEvent.pointerDown(second);
    fireEvent.click(second, { detail: 1 });
    expect(second.textContent).toBe('b:1:true:true');
    expect(first.textContent).toBe('a:1:false:true');
    fireEvent.focus(first);
    expect(first.textContent).toBe('a:1:true:true');
    fireEvent.click(tab('Storage'));
    expect(screen.getByRole('tabpanel', { name: 'Storage' }).style.gridColumn).toBe('1');
    fireEvent.click(tab('Workload'));
    fireEvent.click(tab('Latency'));
    expect(screen.getByRole('tabpanel', { name: 'Latency' }).style.gridColumn).toBe('3');
    fireEvent.click(screen.getByRole('button', { name: 'Close split' }));
    expect(screen.queryByRole('separator')).toBeNull();
    fireEvent.focus(second);
    fireEvent.pointerDown(second);
    expect(screen.getByRole('tabpanel', { name: 'Latency' })).toBeTruthy();
    expect(first.textContent).toBe('a:1:true:true');
    expect(disposed).not.toHaveBeenCalled();
    expect(mounted).toHaveBeenCalledTimes(3);
  });

  it('can reactivate a focused pane after an external change without duplicate activation', () => {
    wide();
    const activate = vi.fn();
    const held = <Sheets initialSplitId="b" activeId="a" onActivate={activate} />;
    const { rerender } = render(held);
    screen.getByRole('tabpanel').focus();
    rerender(<Sheets initialSplitId="b" activeId="b" onActivate={activate} />);
    fireEvent.pointerDown(screen.getByTestId('a'));
    expect(activate.mock.calls).toEqual([['a']]);
  });

  it('reports controlled split changes, clamps keyboard movement and respects host overrides', () => {
    wide();
    const changes = vi.fn();
    function Controlled() {
      const [value, set] = useState<WorkspaceSplit | null>(null);
      return <Sheets split={value} onSplitChange={next => { changes(next); set(next); }} />;
    }
    render(<Controlled />);
    fireEvent.click(tab('Storage'));
    fireEvent.click(splitButton());
    expect(changes).toHaveBeenLastCalledWith({ left: 'c', right: 'a', percent: 50 });
    const handle = resize();
    expect(handle.getAttribute('aria-controls')).toBe(screen.getByRole('tabpanel').id);
    expect(press(handle, 'Escape')).toBe(true);
    for (const [key, percent] of [['ArrowLeft', 45], ['ArrowRight', 50], ['Home', 30], ['ArrowLeft', 30], ['End', 70]] as const) {
      expect(press(handle, key)).toBe(false);
      expect(handle.getAttribute('aria-valuenow')).toBe(String(percent));
    }
    fireEvent.click(screen.getByRole('button', { name: 'Close split' }));
    expect(changes).toHaveBeenLastCalledWith(null);
    expect(screen.queryByRole('separator')).toBeNull();
  });

  it('shares available space after the gutter, tracks a captured drag and ignores unrelated pointers', () => {
    wide();
    render(<Sheets initialSplitId="b" />);
    const handle = resize();
    const moved = vi.fn();
    Object.assign(handle, { setPointerCapture: moved, hasPointerCapture: (id: number) => id === 7 });
    vi.spyOn(handle.parentElement!, 'getBoundingClientRect').mockReturnValue(new DOMRect(50, 0, 1016, 700));
    const pointer = (kind: string, pointerId: number, clientX: number, init: MouseEventInit = {}) =>
      fireEvent(handle, Object.assign(new MouseEvent(kind, { clientX, bubbles: true, cancelable: true, ...init }), { pointerId }));
    // a press that opens a menu is no drag
    expect(pointer('pointerdown', 9, 350, { button: 2 })).toBe(true);
    expect(pointer('pointerdown', 9, 350, { ctrlKey: true })).toBe(true);
    expect(document.activeElement).not.toBe(handle);
    // the press is the separator's: the browser starts no selection and no drag from it, and the focus still moves
    expect(pointer('pointerdown', 7, 558)).toBe(false);
    expect(document.activeElement).toBe(handle);
    expect(moved.mock.calls).toEqual([[7]]);
    pointer('pointermove', 8, 250);
    expect(handle.getAttribute('aria-valuenow')).toBe('50');
    pointer('pointermove', 7, 458);
    expect(handle.getAttribute('aria-valuenow')).toBe('40');
    pointer('pointermove', 7, 1050);
    expect(handle.getAttribute('aria-valuenow')).toBe('70');
  });

  it('collapses on container shrink, returns focus to the selected tab and restores the ratio', () => {
    const disconnect = vi.fn();
    const client = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1016);
    let measure: () => void;
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { measure = callback; }
      observe() {}
      disconnect = disconnect;
    });
    const { unmount } = render(<Sheets initialSplitId="b" />);
    press(resize(), 'ArrowRight');
    fireEvent.click(tab('Workload'));
    resize().focus();
    client.mockReturnValue(375);
    act(() => measure());
    expect(document.activeElement).toBe(tab('Workload'));
    expect(screen.queryByRole('separator')).toBeNull();
    expect(screen.getByTestId('a').textContent).toBe('a:0:false:false');
    expect(screen.getByTestId('b').textContent).toBe('b:0:true:true');
    // Visiting a third tab while collapsed still replaces the active side.
    fireEvent.click(tab('Storage'));
    expect(screen.queryByRole('separator')).toBeNull();
    client.mockReturnValue(1016);
    act(() => measure());
    expect(screen.getByTestId('a').textContent).toBe('a:0:false:true');
    expect(screen.getByTestId('b').textContent).toBe('b:0:false:false');
    expect(screen.getByTestId('c').textContent).toBe('c:0:true:true');
    expect(resize().getAttribute('aria-valuenow')).toBe('55');
    unmount();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it('forgets a closed split and accepts only present, distinct sheet IDs', () => {
    wide();
    const { rerender } = render(<Sheets initialSplitId="b" />);
    expect(resize()).toBeTruthy();
    rerender(<Sheets sheets={[latency, storage]} />);
    rerender(<Sheets />);
    expect(screen.queryByRole('separator')).toBeNull();
    for (const [left, right] of [['a', 'a'], ['c', 'b'], ['a', 'unknown'], ['unknown', 'a']] as const) {
      rerender(<Sheets split={{ left, right, percent: 30 }} />);
      expect(screen.queryByRole('separator')).toBeNull();
    }
    rerender(<Sheets split={{ left: 'a', right: 'c', percent: NaN }} />);
    expect(resize().getAttribute('aria-valuenow')).toBe('50');
    rerender(<Sheets allowSplit={false} />);
    expect(screen.queryByRole('button', { name: 'Split view' })).toBeNull();
  });
});
