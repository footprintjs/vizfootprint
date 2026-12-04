/**
 * GET /api/state, after human actions on POST /api/dispatch.
 * Case                              | Before                  | Expected
 * Before any selection              | Clear list missing      | Both lists empty
 * Point and interval both active    | Both active             | Both active, no clears
 * Clear the point, leave the range  | Previous point missing  | Previous value and clearing commit
 * Clear the range too               | Previous range missing  | Both clear records
 * Seek back to the two live picks   | Both active             | Both active again, no clears
 */
import { expect } from 'vitest';

type Post = (url: string, body: unknown) => Promise<Record<string, unknown>>;

export async function checkSelectionState(url: string, post: Post): Promise<void> {
  const state = async () => {
    const response = await fetch(url + '/api/state');
    expect(response.status).toBe(200);
    return response.json();
  };
  const dispatch = async (body: object) => {
    const reply = await post(url + '/api/dispatch', body);
    expect(reply).toMatchObject({ ok: true, commit: { id: expect.any(String) } });
    return (reply['commit'] as { id: string }).id;
  };
  const bar = { verb: 'select', viewId: 'bar', field: 'category' };
  const scatter = { verb: 'filter', viewId: 'scatter', field: 'price' };
  const point = { viewId: 'bar', kind: 'point', field: 'category', value: 'Formal' };
  const interval = { viewId: 'scatter', kind: 'interval', field: 'price', value: [30, 60] };

  await post(url + '/api/reset', {});
  try {
    const fresh = await state();
    expect(fresh.activeSelections).toEqual([]);
    expect.soft(fresh.clearedSelections).toEqual([]);

    await dispatch({ ...bar, value: 'Formal' });
    const liveTip = await dispatch({ ...scatter, range: [30, 60] });
    const live = await state();
    expect(live.activeSelections).toMatchObject([point, interval]);
    expect.soft(live.clearedSelections).toEqual([]);

    const pointClear = await dispatch({ ...bar, value: null });
    const clearedPoint = { ...point, clearedBy: pointClear, released: expect.arrayContaining(['scatter']) };
    const one = await state();
    expect(one.activeSelections).toMatchObject([interval]);
    expect.soft(one.clearedSelections).toMatchObject([clearedPoint]);

    const rangeClear = await dispatch({ ...scatter, range: null });
    const clearedInterval = { ...interval, clearedBy: rangeClear, released: expect.arrayContaining(['bar']) };
    const both = await state();
    expect(both.activeSelections).toEqual([]);
    expect.soft(both.clearedSelections).toMatchObject([clearedPoint, clearedInterval]);

    await post(url + '/api/seek', { commitId: liveTip });
    const earlier = await state();
    expect(earlier.activeSelections).toEqual(live.activeSelections);
    expect.soft(earlier.clearedSelections).toEqual([]);
  } finally {
    await post(url + '/api/reset', {});
  }
}
