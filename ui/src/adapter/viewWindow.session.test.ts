/**
 * A view's window through the adapter, on a REAL session: a renderer's navigate lands one window commit,
 * the view row carries it back, nothing is filtered, and a reset shows the whole range again.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource } from './index.js';

const ROWS = Array.from({ length: 12 }, (_, i) => ({ id: `d${i}`, price: 60 + i * 20, rating: (i % 5) + 1, kind: ['a', 'b'][i % 2]! }));

async function fixture() {
  const dashboard = buildDashboard({
    meta: { title: 'window fixture' },
    data: { data: { rows: ROWS } },
    actors: { scatter: { actor: 'user', label: 'Price × rating' }, bar: { actor: 'user', label: 'Kinds' }, plain: { actor: 'user', label: 'Readout' } },
    encodings: [
      { viewId: 'scatter', chartKind: 'point', channels: ['x', 'y', 'color'], initial: { x: 'price', y: 'rating' } },
      { viewId: 'bar', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'kind', y: 'price' } },
    ],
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

  it.each([
    ['a bar (a category x, a measure read from zero)', 'bar', { x: [0, 1] }, '"kind" on x is a string column'],
    ['a view that shows no column', 'plain', { x: [0, 1] }, 'view "plain" shows no column on x, so it has no x window'],
    ['a state naming a channel that is not a position', 'scatter', { zoom: [1, 2] }, 'the window holds a key a window does not have: "zoom"'],
  ] as const)('a navigate state is read as a window, so on %s it answers ok:false and files the sentence (a stated behaviour change)', async (_name, viewId, state, detail) => {
    const view = await fixture();
    const commits = view.getState().commits.length;
    const gaps = view.getState().gaps.length;
    const outcome = await view.navigate(viewId, state as never);
    expect(outcome.ok).toBe(false);
    expect(view.getState().gaps).toHaveLength(gaps + 1);
    expect(view.getState().gaps.at(-1)!.detail).toContain(detail);
    expect(view.getState().commits.length).toBe(commits);
  });

  it('a navigate with no state lands nothing, and a reset of a view holding no window lands nothing', async () => {
    const view = await fixture();
    const commits = view.getState().commits.length;
    expect((await view.navigate('scatter')).ok).toBe(true);
    expect((await view.navigate('scatter', {})).ok).toBe(true);
    expect(view.getState().commits.length).toBe(commits);
  });

  it('a window recorded on a column the view no longer shows is not applied, and the view says why', async () => {
    const view = await fixture();
    await view.navigate('scatter', { x: [80, 200] });
    await view.reencode('scatter', 'x', 'rating');
    expect(scatter(view).window).toBeUndefined();
    expect(scatter(view).windowNote).toBe('the x window was set on "price"; x shows "rating" now, so it is not applied');
  });
});
