import { expect, it, vi } from 'vitest';
import { createSessionView, pollingSource } from '../adapter/sessionView.js';
import { historyActions, timeTravelOf } from './index.js';
import { fork, skip } from './fork.test.helper.js';

it('retries the same visible ID after a refusal and follows the confirmed path after access returns', async () => {
  const seeks: string[] = [];
  let allowed = false;
  let cursor = fork.cursor;
  const fetchImpl: typeof fetch = async (url, init) => {
    if (init?.method !== 'POST') return Response.json({ ...fork, cursor });
    if (url === '/api/bookmark') return Response.json({ ok: false, rejection: { detail: 'Cannot name this step' } });
    const { commitId } = JSON.parse(String(init.body));
    seeks.push(commitId);
    if (!allowed) return Response.json({ ok: false, gap: { detail: 'Access withdrawn' } });
    cursor = commitId;
    return Response.json({ ok: true });
  };
  const view = createSessionView(pollingSource({ fetchImpl }), { bookmarkReplies: true });
  try {
    await view.refresh();
    const read = () => timeTravelOf(view.getState(), { skip });
    const before = read();
    const actions = historyActions(view, before.explore);
    expect(await actions.onStepForward()).toEqual({ ok: false, sentence: 'Access withdrawn' });
    expect(await actions.onNameBookmark('Note')).toEqual({ ok: false, sentence: 'Cannot name this step' });
    expect(read()).toEqual(before);

    allowed = true;
    expect(await actions.onStepForward()).toEqual({ ok: true });
    expect(read().cursor).toBe('last');
    const atHead = historyActions(view, read().explore);
    expect(await atHead.onStepForward()).toEqual({ ok: true });
    expect(seeks).toEqual(['last', 'last']);
    await atHead.onStepBack();
    expect(read().cursor).toBe('start');

    await actions.onSeek('other');
    expect(read().explore.bars.map(bar => bar.id)).toEqual(['start', 'other']);
    expect(read().explore.coverage.offLane).toBe(true);
    await actions.onReturnToNow();
    expect(read().cursor).toBe('last');
    expect(seeks).toEqual(['last', 'last', 'start', 'other', 'last']);
    expect(view.getState().commits).toHaveLength(4);
  } finally {
    view.dispose();
  }
});

it('lets the view judge unfiltered steps and keeps a legacy bookmark response empty', async () => {
  const view = createSessionView(pollingSource({ fetchImpl: async () => Response.json(fork) }));
  try {
    await view.refresh();
    const back = vi.spyOn(view, 'stepBack');
    const forward = vi.spyOn(view, 'stepForward');
    const bookmark = vi.spyOn(view, 'bookmark');
    const actions = historyActions(view);
    await actions.onStepBack();
    await historyActions(view, timeTravelOf(view.getState()).explore).onStepForward();
    expect(back).toHaveBeenCalledOnce();
    expect(forward).toHaveBeenCalledOnce();
    expect(await actions.onNameBookmark('Note')).toBeUndefined();
    expect(bookmark).toHaveBeenCalledExactlyOnceWith('Note');
  } finally {
    view.dispose();
  }
});
