// @vitest-environment node
import { expect, it } from 'vitest';
import { createSessionView, pollingSource, summarizeAdopt } from '../sessionView.js';

it('keeps the reason for a failed adoption and reports only returned counts', () => {
  expect(summarizeAdopt('draft', { ok: false, gap: { detail: 'archived' } })).toMatchObject({ reason: 'archived' });
  expect(summarizeAdopt('draft', { ok: false })).toMatchObject({ reason: 'the adopt was refused' });
  expect(summarizeAdopt('draft', { ok: true })).toEqual({
    ok: true, path: 'draft', applied: 0, skipped: 0, conflicts: 0, skippedReasons: [],
  });
});

it('reconciles the adopted path through the same poll source and distinguishes service and network failures', async () => {
  let calls = 0;
  const fetchImpl: typeof fetch = async (url, init) => {
    if (!init) return Response.json({ records: [], paths: { current: calls === 0 ? 'main' : 'draft' } });
    expect(url).toBe('/api/paths');
    expect(JSON.parse(String(init.body))).toEqual({ action: 'adopt', name: 'draft' });
    calls++;
    if (calls === 1) return Response.json({
      ok: true, path: 'draft', applied: 1, skipped: 2, conflicts: ['1'],
      steps: [{ applied: true }, { applied: false, skippedReason: 'moved' }, { applied: false }],
    });
    if (calls === 2) return new Response(null, { status: 503 });
    throw new Error('offline');
  };
  const view = createSessionView(pollingSource({ fetchImpl }));
  try {
    await view.refresh();
    expect(view.getState().paths.current).toBe('main');
    expect(await view.adoptPath('draft')).toEqual({
      ok: true, path: 'draft', applied: 1, skipped: 2, conflicts: 1, skippedReasons: ['moved', 'skipped'],
    });
    expect(view.getState().paths.current).toBe('draft');
    expect(await view.adoptPath('draft')).toMatchObject({ ok: false, status: 'unknown', reason: 'the paths endpoint answered 503 — it is not known whether this was recorded, so check before trying again' });
    expect(await view.adoptPath('draft')).toMatchObject({ ok: false, status: 'unknown', reason: 'the paths endpoint did not answer — it is not known whether this was recorded, so check before trying again' });
  } finally {
    view.dispose();
  }
});

it('distinguishes discarding from the displayed cursor and an explicit commit', async () => {
  const requests: unknown[] = [];
  const fetchImpl: typeof fetch = async (_url, init) => {
    if (init?.body) requests.push(JSON.parse(String(init.body)));
    return Response.json({ records: [] });
  };
  const view = createSessionView(pollingSource({ fetchImpl }));
  try {
    await view.discardFromHere();
    await view.discardFromHere('first');
    expect(requests).toEqual([{ action: 'discard' }, { action: 'discard', commitId: 'first' }]);
  } finally {
    view.dispose();
  }
});
