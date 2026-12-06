// @vitest-environment jsdom
/**
 * THE DASHBOARD'S ONE HOVER.
 *
 * | case | before | after |
 * |---|---|---|
 * | a new hover | no shared hover existed | `null` |
 * | set keys | — | read back; listeners told once |
 * | set the same keys again | — | no change: nobody is told |
 * | set `[]` | — | `null` (an empty hover is no hover), told once |
 * | unsubscribe | — | that listener is told nothing more |
 * | `useDashboardHover` | — | re-renders with each change |
 */
import { describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import type { JSX } from 'react';
import { createDashboardHover, useDashboardHover, type DashboardHover } from './dashboardHover.js';

describe('createDashboardHover', () => {
  it('starts at nothing, reads back what was set, and tells each listener once per change', () => {
    const hover = createDashboardHover();
    const heard = vi.fn();
    const off = hover.subscribe(heard);
    expect(hover.get()).toBeNull();
    hover.set(['r1', 'r2']);
    expect(hover.get()).toEqual(['r1', 'r2']);
    hover.set(['r1', 'r2']);
    expect(heard).toHaveBeenCalledTimes(1);
    hover.set(['r2', 'r1']);
    expect(heard).toHaveBeenCalledTimes(2);
    hover.set([]);
    expect(hover.get()).toBeNull();
    hover.set(null);
    expect(heard).toHaveBeenCalledTimes(3);
    off();
    hover.set(['r3']);
    expect(heard).toHaveBeenCalledTimes(3);
  });

  it('a list of another length is a change', () => {
    const hover = createDashboardHover();
    hover.set(['r1']);
    const heard = vi.fn();
    hover.subscribe(heard);
    hover.set(['r1', 'r2']);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('useDashboardHover re-renders with each change', () => {
    const hover: DashboardHover = createDashboardHover();
    function Keys(): JSX.Element {
      return <span>{JSON.stringify(useDashboardHover(hover))}</span>;
    }
    const { container } = render(<Keys />);
    expect(container.textContent).toBe('null');
    act(() => hover.set(['r4']));
    expect(container.textContent).toBe('["r4"]');
  });
});
