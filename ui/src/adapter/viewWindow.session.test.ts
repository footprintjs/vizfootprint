/**
 * A view's window through the adapter, on a REAL session: a renderer's navigate lands one window commit,
 * the view row carries it back, nothing is filtered, and a reset shows the whole range again.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource } from './index.js';

const ROWS = Array.from({ length: 12 }, (_, i) => ({ id: `d${i}`, price: 60 + i * 20, rating: (i % 5) + 1 }));

async function fixture() {
  const dashboard = buildDashboard({
    meta: { title: 'window fixture' },
    data: { data: { rows: ROWS } },
    actors: { scatter: { actor: 'user', label: 'Price × rating' } },
    encodings: [{ viewId: 'scatter', chartKind: 'point', channels: ['x', 'y', 'color'], initial: { x: 'price', y: 'rating' } }],
    defaultTable: 'data',
  });
  const view = createSessionView(sessionSource(dashboard.createSession({ as: 'user' })), { as: 'user' });
  await view.refresh();
  return view;
}

const scatter = (view: Awaited<ReturnType<typeof fixture>>) => view.getState().views.find((v) => v.viewId === 'scatter')!;

describe('a window through the adapter', () => {
  it('lands one commit, comes back on the view, filters nothing, and resets', async () => {
    const view = await fixture();
    const commits = view.getState().commits.length;
    const selections = JSON.stringify(view.getState().selections);
    expect(scatter(view).window).toBeUndefined();

    expect((await view.navigate('scatter', { x: [80, 200] })).ok).toBe(true);
    expect(scatter(view).window).toEqual({ x: [80, 200] });
    expect(view.getState().commits.length).toBe(commits + 1);
    expect(JSON.stringify(view.getState().selections)).toBe(selections);

    expect((await view.navigate('scatter', { y: [1, 3] })).ok).toBe(true);
    expect(scatter(view).window).toEqual({ y: [1, 3] }); // the whole window: x, left out, shows its whole range

    expect((await view.navigate('scatter', {})).ok).toBe(true);
    expect(scatter(view).window).toBeUndefined();
    expect(view.getState().commits.length).toBe(commits + 3);
  });

  it('a window the session refuses lands nothing and files the sentence', async () => {
    const view = await fixture();
    const commits = view.getState().commits.length;
    expect((await view.navigate('scatter', { x: [200, 80] })).ok).toBe(false);
    expect(view.getState().commits.length).toBe(commits);
    expect(view.getState().gaps.at(-1)!.detail).toBe('the x window needs its low end first: [200, 80] is not lo < hi');
    expect(scatter(view).window).toBeUndefined();
  });

  it('a window recorded on a column the view no longer shows is not applied, and the view says why', async () => {
    const view = await fixture();
    await view.navigate('scatter', { x: [80, 200] });
    await view.reencode('scatter', 'x', 'rating');
    expect(scatter(view).window).toBeUndefined();
    expect(scatter(view).windowNote).toBe('the x window was set on "price"; x shows "rating" now, so it is not applied');
  });
});
