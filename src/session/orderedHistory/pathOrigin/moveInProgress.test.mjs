import { expect, it, vi } from 'vitest';
import { detachEvent } from '../../../branches/switchEvent.js';
import { create, fresh } from './public.fixture.mjs';
import { pathMoveInProgress } from './state.js';

it.each(['named', 'seek'])('tracks the %s paired writer and later nested ordinary moves on its session', async order => {
  const { session, history } = await fresh();
  const { session: independent } = await fresh();
  expect(pathMoveInProgress(create())).toBe(false);
  expect(pathMoveInProgress(session)).toBe(false);
  const assertWriting = () => {
    expect(pathMoveInProgress(session)).toBe(true);
    expect(pathMoveInProgress(independent)).toBe(false);
  };
  const fault = new Error('side did not complete');
  const fail = () => { assertWriting(); throw fault; };
  const stop = order === 'named'
    ? vi.spyOn(crypto, 'randomUUID').mockImplementationOnce(fail)
    : vi.spyOn(session.refs, detachEvent).mockImplementationOnce(fail);
  try {
    const write = () => order === 'named' ? session.switchPath('main','agent') : session.seek('s1','user');
    expect(write).toThrow(fault);
  } finally {
    stop.mockRestore();
  }
  expect(pathMoveInProgress(session)).toBe(false);
  await expect(history.checkpoint()).rejects.toThrow('path-origin recording is incomplete');

  const detach = session.refs[detachEvent].bind(session.refs);
  let enteredNested = false;
  const observe = vi.spyOn(session.refs, detachEvent).mockImplementationOnce(id => {
    assertWriting();
    observe.mockImplementationOnce(nestedId => {
      assertWriting();
      enteredNested = true;
      return detach(nestedId);
    });
    expect(session.seek(id, 'agent').ok).toBe(true);
    assertWriting();
    return detach(id);
  });
  try {
    expect(session.seek('s1','user').ok).toBe(true);
    expect(enteredNested).toBe(true);
  } finally {
    observe.mockRestore();
  }
  expect(pathMoveInProgress(session)).toBe(false);
  await expect(history.checkpoint()).rejects.toThrow('path-origin recording is incomplete');
});
