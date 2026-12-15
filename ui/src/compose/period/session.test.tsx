// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { vizAsTools } from 'vizfootprint/agent';
import { createSessionView, sessionSource, useViewInteractions } from '../../adapter/index.js';
import { DataTime } from './index.js';

afterEach(cleanup);

it('shows the same year from a human or tool, retiring a pending draft on an agent change', async () => {
  const years = [2023, 2024, 2025];
  const rows = years.map(year => ({ id: String(year), year }));
  const session = buildDashboard({
    data: { orders: { key: 'id', rows } }, defaultTable: 'orders',
    actors: { period: { actor: 'user' }, bars: { actor: 'user' } },
    linkDefault: 'none',
    links: [{ source: 'period', kind: 'point', target: 'bars', response: 'filter' }],
  }).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  const agent = vizAsTools(session);
  await view.refresh();
  const select = async (year: number) => {
    const result = await agent.call('viz.dispatch', { verb: 'select', viewId: 'period', field: 'year', value: year });
    expect(result).toMatchObject({ ok: true });
    await view.refresh();
  };
  await select(2023);
  let committed: Promise<unknown> | undefined;
  function Panel() {
    const period = useViewInteractions(view, 'period');
    const bars = useViewInteractions(view, 'bars');
    return <>
      <DataTime label="Year" periods={years} value={Number(period.own!.value)} revision={view.getState().cursor ?? ''}
        onCommit={year => { committed = period.select('year', year); }} />
      <output>{rows.filter(bars.keep).map(r => r.id).join()}</output>
    </>;
  }
  const panel = render(<Panel/>);
  const slider = panel.getByRole('slider');
  const key = (key: string) => fireEvent.keyDown(slider, { key });
  const shown = () => [slider.getAttribute('aria-valuetext'), panel.getByRole('status').textContent, session.log.records.length];
  key('ArrowRight');
  expect(shown()).toEqual(['2024 (preview)', '2023', 1]);
  await act(() => select(2025));
  key('Enter');
  expect(committed).toBeUndefined();
  expect(shown()).toEqual(['2025', '2025', 2]);
  key('ArrowLeft');
  await act(async () => {
    key('Enter');
    expect(await committed).toMatchObject({ ok: true });
  });
  expect(shown()).toEqual(['2024', '2024', 3]);
  expect(session.commits('anywhere').map(entry => entry.cause.requestedBy)).toEqual(['agent', 'agent', 'user']);
  panel.unmount();
  view.dispose();
});
