// @vitest-environment jsdom
/**
 * The cockpit's top strip in the one control style: the layout choice is a
 * small segmented group of icons (each named for a screen reader and on
 * hover), the menu is a ⋯ overflow button, and a second row is drawn under
 * them only when the host gives one. Light and dark come from the theme.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import { VizCockpit, type CockpitChart } from './VizCockpit.js';
import type { LayoutView } from '../adapter/types.js';

afterEach(cleanup);

const CHARTS: CockpitChart[] = [
  { id: 'a', render: () => <svg data-chart="a" /> },
  { id: 'b', render: () => <svg data-chart="b" /> },
];
const LAYOUT: LayoutView = { preset: 'flow', order: [], focusId: null };

describe('the layout choice', () => {
  it('is a segmented group of icons, each named by its preset', () => {
    const { container } = render(<VizCockpit charts={CHARTS} layout={LAYOUT} onLayoutChange={vi.fn()} />);
    const group = container.querySelector('[data-vzf="layout-switch"]')!;
    expect(group.classList.contains('vzf-segmented')).toBe(true);
    const options = [...group.querySelectorAll('[role="radio"]')];
    expect(options.map((o) => o.querySelector('svg')?.getAttribute('data-icon'))).toEqual(['flow', 'grid', 'focus']);
    expect(options.map((o) => o.getAttribute('title'))).toEqual(['Flow', 'Grid', 'Focus']);
    expect(screen.getByRole('radio', { name: 'Grid' })).toBeTruthy();
    for (const svg of group.querySelectorAll('svg')) expect(svg.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('the menu', () => {
  it('is a ⋯ button in the one control style, still named for what it opens', () => {
    const { container } = render(<VizCockpit charts={CHARTS} menu={[{ id: 'x', label: 'X', onSelect: vi.fn() }]} />);
    const button = screen.getByRole('button', { name: 'Dashboard menu' });
    expect([...button.classList]).toEqual(expect.arrayContaining(['vzf-control', 'vzf-control-icon']));
    expect(button.getAttribute('title')).toBe('More');
    expect(button.querySelector('[data-icon="more"]')).not.toBeNull();
    expect(container.textContent).not.toContain('☰');
  });
});

describe('the row below the top strip', () => {
  it('is drawn inside the top strip, after the controls, only when the host gives one', () => {
    const { container, rerender } = render(<VizCockpit charts={CHARTS} top={<span>bar</span>} topBelow={<span data-x="chips">chips</span>} />);
    const top = container.querySelector('[data-vzf="cockpit-top"]')!;
    expect(top.lastElementChild?.getAttribute('data-vzf')).toBe('cockpit-below');
    expect(top.querySelector('[data-x="chips"]')).not.toBeNull();
    for (const none of [undefined, null, false]) {
      rerender(<VizCockpit charts={CHARTS} top={<span>bar</span>} topBelow={none} />);
      expect(container.querySelector('[data-vzf="cockpit-below"]')).toBeNull();
    }
  });

  it('alone, it still opens the top strip', () => {
    const { container } = render(<VizCockpit charts={CHARTS} topBelow={<span>only this</span>} />);
    expect(container.querySelector('[data-vzf="cockpit-top"] [data-vzf="cockpit-below"]')!.textContent).toBe('only this');
  });
});

describe('both themes', () => {
  it('the strip is drawn the same way under a forced light and a forced dark mode: the tokens decide the colours', () => {
    for (const mode of ['light', 'dark'] as const) {
      const { container } = render(<VizCockpit charts={CHARTS} mode={mode} layout={LAYOUT} onLayoutChange={vi.fn()} menu={[{ id: 'x', label: 'X', onSelect: vi.fn() }]} />);
      expect(container.querySelector('.vzf-cockpit-root')!.getAttribute('data-theme')).toBe(mode);
      expect(container.querySelector('.vzf-menu-button')!.getAttribute('style')).toBeNull();
      expect(container.querySelector('[data-vzf="layout-switch"]')!.getAttribute('style')).toBeNull();
      cleanup();
    }
  });
});
