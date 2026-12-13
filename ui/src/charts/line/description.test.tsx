// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import { VizLine, type VizLineProps } from '../VizLine.js';

it('replaces the previous scale and refusal when the same line changes axes or loses its data', () => {
  const context = createDashboardContext();
  const line = (props: VizLineProps) => <DashboardContextProvider context={context}><VizLine {...props} /></DashboardContextProvider>;
  const chart = () => context.read().charts[0]!;
  const dates = [
    { date: '2026-04-01T23:00:00-05:00', value: 2 },
    { date: '2026-04-02T01:00:00Z', value: 4 },
  ];
  const { rerender, unmount } = render(line({ data: dates, height: 90 }));
  try {
    expect(chart().unavailable).toMatch(/date-order/);
    rerender(line({ data: dates }));
    expect(chart().unavailable).toBeUndefined();
    expect(chart().channels.x?.scale).toBe('date');
    rerender(line({ data: [{ category: 'Feb', value: 7 }] }));
    expect(chart().channels.x).toMatchObject({ scale: 'band', domain: ['Feb'] });
    rerender(line({ data: [{ at: 2, value: 7 }], domain: { transform: { x: 'log' } } }));
    expect(chart().channels.x?.scale).toBe('log');
    rerender(line({ data: [] }));
    expect(chart().channels.x?.domain).toBeUndefined();
    expect(chart().channels.y?.domain).toBeUndefined();
    expect(chart().marks).toBe(0);
  } finally {
    unmount();
  }
});
