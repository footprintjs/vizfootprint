// @vitest-environment jsdom
import { useLayoutEffect } from 'react';
import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { exportView, scatterRenderer } from '../index.js';
import { mountedChart, scatterState } from './stock.coverage.helpers.js';

it('refuses a push queued inside another React commit while the previous SVG is still visible', async () => {
  const session = buildDashboard({ data: { points: { rows: [] } }, actors: { plot: { actor: 'user' } } }).createSession();
  const provenance = { viewId: 'plot', overview: await session.overview(), revision: session.revision };
  const a = mountedChart(scatterRenderer);
  const state = scatterState([{ x: 1, y: 1 }, { x: 2, y: 2 }]);
  const first = a.view.updateForExport({ state, provenance });
  const next = { ...state, rows: [{ x: 3, y: 1 }, { x: 4, y: 2 }, { x: 5, y: 3 }] };
  const attempt = vi.fn(() => {
    expect(a.element.querySelectorAll('circle')).toHaveLength(2);
    expect(() => a.view.updateForExport({ state: next, provenance })).toThrow('not committed');
  });
  function DuringCommit() { useLayoutEffect(attempt, []); return null; }
  const warn = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const other = render(<DuringCommit />);
    expect(attempt).toHaveBeenCalledOnce();
    expect(() => exportView(a.view, { format: 'svg', paint: first })).toThrow('paint');
    expect(a.element.querySelectorAll('circle')).toHaveLength(3);
    const paint = a.view.updateForExport({ state: next, provenance });
    expect(exportView(a.view, { format: 'svg', paint })).toContain('Host provenance');
    other.unmount();
  } finally { warn.mockRestore(); a.dispose(); }
});
