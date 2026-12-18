// @vitest-environment jsdom
import { act, fireEvent, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource } from '../../adapter/index.js';
import { viewFrameFor } from '../../adapter/frame.js';
import { createDashboardContext } from '../../chartContext/index.js';
import { bindRenderer, lineRenderer, selectionForView } from '../../contract/index.js';
import { WINDOW_SETTLE_MS } from './index.js';

const days = ['2024-02-27', '2024-02-28', '2024-02-29', '2024-03-01', '2024-03-02'];
const rows = [true, false].flatMap(team => days.map((day, i) => ({ day, team, value: i + (team ? 10 : 0) })));
const encodings = { x: 'day', y: 'value', color: 'team' };
const columns = { day: { type: 'date' }, value: { type: 'number' }, team: { type: 'boolean' } } as const;

it('records a calendar zoom and typed legend choices independently and replays them together', async () => {
  const frame = { x: { basis: 'table' } } as const;
  const dashboard = buildDashboard({
    meta: { title: 'Calendar series' }, defaultTable: 'data', data: { data: { rows, columns } },
    actors: { trend: { actor: 'user' } },
    encodings: [{ viewId: 'trend', chartKind: 'line', channels: Object.keys(encodings), initial: encodings, frame }],
  });
  const session = dashboard.createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  const context = createDashboardContext();
  const el = document.createElement('div');
  let pending: Promise<unknown> | undefined;
  const mounted = bindRenderer(lineRenderer({ selectSeries: true }), el, {
    viewId: 'trend', dashboardContext: context,
    callbacks: {
      emit: body => { pending = store.emit('trend', body); },
      navigate: state => (pending = store.navigate('trend', state)),
      hover: vi.fn(), reencodeRequest: vi.fn(),
    },
  });
  if (!mounted.ok) throw Error(mounted.gap.code);
  try {
    await store.refresh();
    const folded = await viewFrameFor(session, { viewId: 'trend', chartKind: 'line', encodings, table: 'data', columns: store.getState().columns, frame });
    const draw = (source = store) => {
      const { views, selections } = source.getState();
      const window = views.find(v => v.viewId === 'trend')!.window;
      expect(mounted.view.update({
        rows, encodings, frame: folded, selection: selectionForView(selections, 'trend'),
        size: { width: 560, height: 320 }, hover: null, theme: {}, ...(window && { window }),
      })).toEqual({ ok: true });
      return window;
    };
    const chart = () => context.read().charts[0]!;
    const positions = () => [...el.querySelectorAll('.vzf-line-dot')].map(dot => dot.getAttribute('cx'));
    const key = () => within(el).getByRole('button', { name: 'Select series false' });
    const start = store.getState().commits.length;
    draw();
    expect(chart().actions).toEqual(expect.arrayContaining(['select', 'brush', 'zoom']));
    expect(chart().channels.x?.scale).toBe('date');
    expect(positions()).toHaveLength(rows.length);
    const whole = positions();

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fireEvent.keyDown(el.querySelector('.vzf-window-keys')!, { key: '+' });
    const live = positions();
    expect(live).not.toEqual(whole);
    expect(pending).toBeUndefined();
    act(() => { vi.advanceTimersByTime(WINDOW_SETTLE_MS); });
    vi.useRealTimers();
    await pending;
    const zoom = { x: ['2024-02-28T00:00:00.000Z', '2024-03-01T00:00:00.000Z'] };
    expect(draw()).toEqual(zoom);
    expect(positions()).toEqual(live);
    expect(chart().channels.x?.domain).toEqual(zoom.x.map(Date.parse));
    expect(chart().details?.zoomed).toBe(true);
    expect(store.getState().selections).toEqual([]);
    expect(store.getState().commits).toHaveLength(start + 1);

    expect(el.querySelector('.vzf-line-legend')?.contains(key())).toBe(true);
    for (const input of ['click', 'Enter', ' ']) {
      if (input === 'click') fireEvent.click(key());
      else fireEvent.keyDown(key(), { key: input });
      await pending;
      expect(draw()).toEqual(zoom);
      const picked = input !== 'Enter';
      expect(key().getAttribute('aria-pressed')).toBe(String(picked));
      expect(store.getState().selections).toMatchObject(picked ? [{ field: 'team', kind: 'point', value: false }] : []);
    }
    expect(store.getState().commits).toHaveLength(start + 4);
    const replay = dashboard.createSession({ as: 'user' });
    expect(await replay.replay(JSON.parse(JSON.stringify(session.log.records)))).toMatchObject({ ok: true, landed: 4 });
    const restored = createSessionView(sessionSource(replay), { as: 'user' });
    try {
      await restored.refresh();
      expect(draw(restored)).toEqual(zoom);
      expect(positions()).toEqual(live);
      expect(key().getAttribute('aria-pressed')).toBe('true');
    } finally { restored.dispose(); }
    fireEvent.click(el.querySelector('.vzf-window-reset')!);
    await pending;
    expect(draw()).toBeUndefined();
    expect(positions()).toEqual(whole);
    expect(key().getAttribute('aria-pressed')).toBe('true');
  } finally {
    vi.useRealTimers();
    mounted.view.unmount();
    store.dispose();
    await dashboard.close();
  }
});
