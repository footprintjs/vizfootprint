/**
 * TWO OPTIONS OF THE ORDER OF PLAY: a play's `stale` (asked just before the act is drawn as done) and a wait's
 * `signal` and `until` (the wait holds the pointer at the place until the promise settles).
 *
 * | case                                              | drawn                                        | result                     | lands |
 * |---------------------------------------------------|----------------------------------------------|----------------------------|-------|
 * | `stale` false at the press, the drag, the point   | as with no `stale`                           | as with no `stale`         | yes   |
 * | `stale` true at the press (glide, or none)        | NO press, NO highlight of the place; the sentence alone | `moved`, `sessionMoved` | NO, whatever `landOn` says |
 * | no place, not seen, moved on the page             | `stale` is not asked                         | as with no `stale`         | as with no `stale` |
 * | `stale` throws, or stops the play inside it        | the play rejects / ends `stopped`            |                            | no    |
 * | a wait's signal, before or on the way             | nothing more drawn, stage cleared            | `stopped`                  |       |
 * | `until` given                                     | arrow and words stay; the pointer is held    | `waiting` once it settles (answered, rejected or thrown) | |
 * | while held: another act, `clear()`, `dispose()`, the signal | the newer act draws               | `overtaken` / `stopped`    |       |
 * | no place found, not seen                          | the sentence; the pointer is held all the same | `no-place` / `not-seen` once it settles |  |
 * | no placement given (`null`)                       | nothing drawn or told; the pointer is held   | `no-place` once it settles; a stop, a dispose or another act ends it |  |
 * | ended on the way                                  | `until` is never called                      | as with no `until`         |       |
 */
import { describe, expect, it, vi } from 'vitest';
import type { ScreenBox, ScreenPoint } from '../contract/locate.js';
import { flush, handFrames, recordingStage, runFrames, scriptedWhere } from './fakes.coverage.helpers.js';
import { said } from './words.js';
import { createPointer, type Placement, type Spot } from './index.js';

const BOX: ScreenBox = { left: 30, top: 30, width: 20, height: 20 };
const AT: ScreenPoint = { x: 40, y: 40 };
const PRESS: Spot = { found: true, box: BOX, from: AT, to: AT };
const MOVED: Spot = { found: true, box: BOX, from: { x: 90, y: 90 }, to: { x: 90, y: 90 } };
const HERE: Placement = { target: { on: 'element', selector: '#here' }, gesture: 'press' };
const THERE: Placement = { target: { on: 'element', selector: '#there' }, gesture: 'press' };
const MOVED_ON = said.sessionMoved(HERE.target);

function rig(answer: (ask: 'first' | 'again', placement: Placement) => Spot = () => PRESS, glide = true) {
  const log: string[] = [];
  const frames = handFrames();
  const stage = recordingStage(log);
  const pointer = createPointer({ stage, where: scriptedWhere(log, answer), frames: glide ? frames : null, reducedMotion: () => false, start: { x: 0, y: 0 } });
  return { log, frames, stage, pointer };
}

/** Turn frames until `promise` settles. */
async function settled<T>(frames: ReturnType<typeof handFrames>, promise: Promise<T>): Promise<T> {
  let done = false;
  void promise.then(() => (done = true), () => (done = true));
  for (let i = 0; i < 60 && !done; i++) {
    await runFrames(frames);
    await flush(4);
  }
  return promise;
}

describe('a play\'s stale', () => {
  it.each(['press', 'drag', 'point'] as const)('false at the %s: the play is the play with no stale, and lands', async (gesture) => {
    const plain = rig();
    const asked = rig();
    const stale = vi.fn(() => false);
    const a = await settled(plain.frames, plain.pointer.play({ ...HERE, gesture }, () => 'ok'));
    const b = await settled(asked.frames, asked.pointer.play({ ...HERE, gesture }, () => 'ok', { stale }));
    expect(b).toEqual(a);
    expect(asked.log).toEqual(plain.log);
    expect(stale).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])('true at the press (glide: %s): no press, no highlight of the place, the sentence alone, and no land even where landOn holds moved', async (glide) => {
    const r = rig(() => PRESS, glide);
    const land = vi.fn();
    const result = await settled(r.frames, r.pointer.play(HERE, land, { stale: () => true, landOn: ['moved', 'pressed', 'shown'] }));
    expect(result).toEqual({ status: 'moved', says: MOVED_ON, landed: false });
    expect(land).not.toHaveBeenCalled();
    expect(r.log.filter((line) => line.startsWith('press') || line.startsWith('highlight 30'))).toEqual([]);
    expect(r.log.slice(-2)).toEqual(['clear', `highlight none: ${MOVED_ON}`]);
  });

  it('true at a point: nothing is highlighted at the place', async () => {
    const r = rig();
    const result = await settled(r.frames, r.pointer.play({ ...HERE, gesture: 'point' }, () => undefined, { stale: () => true }));
    expect(result).toMatchObject({ status: 'moved', landed: false });
    expect(r.log.filter((line) => line.startsWith('highlight 30'))).toEqual([]);
  });

  it.each([
    ['no place', (): Spot => ({ found: false, status: 'no-place', says: 'none' }), 'no-place'],
    ['not seen', (): Spot => ({ found: false, status: 'not-seen', says: 'covered' }), 'not-seen'],
    ['moved on the page', (ask: 'first' | 'again'): Spot => (ask === 'first' ? PRESS : MOVED), 'moved'],
  ] as const)('%s: stale is not asked, and the play ends as it does with none', async (_, where, status) => {
    const r = rig(where);
    const stale = vi.fn(() => true);
    const result = await settled(r.frames, r.pointer.play(HERE, () => 'ok', { stale }));
    expect(result).toMatchObject({ status, landed: true });
    expect(stale).not.toHaveBeenCalled();
  });

  it('a stale that throws ends the play: it rejects with that error, the stage cleared, nothing landed', async () => {
    const r = rig();
    const error = new Error('cannot read');
    const land = vi.fn();
    await expect(settled(r.frames, r.pointer.play(HERE, land, { stale: () => { throw error; } }))).rejects.toBe(error);
    expect(land).not.toHaveBeenCalled();
    expect(r.stage.empty()).toBe(true);
  });

  it.each([
    ['clear()', 'stopped'],
    ['a new act', 'overtaken'],
  ] as const)('%s inside stale ends the play %s: nothing more is drawn', async (what, status) => {
    const r = rig();
    const land = vi.fn();
    const stale = (): boolean => {
      if (what === 'clear()') r.pointer.clear();
      else r.pointer.point(THERE, 'there');
      return true;
    };
    const result = await settled(r.frames, r.pointer.play(HERE, land, { stale }));
    expect(result.status).toBe(status);
    expect(land).not.toHaveBeenCalled();
    expect(r.log.filter((line) => line.includes(MOVED_ON))).toEqual([]);
  });

  it('a stop inside the stage\'s clear of a stale end: stopped, the sentence never drawn', async () => {
    const log: string[] = [];
    const frames = handFrames();
    const inner = recordingStage(log);
    let stopNext = false;
    const pointer = createPointer({
      stage: { ...inner, clear: () => { inner.clear(); if (stopNext) { stopNext = false; pointer.clear(); } } },
      where: scriptedWhere(log, () => PRESS),
      frames: null,
      reducedMotion: () => false,
    });
    const result = await pointer.play(HERE, () => undefined, { stale: () => (stopNext = true) });
    expect(result.status).toBe('stopped');
    expect(log.filter((line) => line.includes(MOVED_ON))).toEqual([]);
  });

  it('a stop inside the drawing of the sentence: stopped', async () => {
    const r = rig(() => PRESS, false);
    const stop = new AbortController();
    const inner = r.stage;
    const pointer = createPointer({
      stage: { ...inner, highlight: (box, text) => { inner.highlight(box, text); if (text === MOVED_ON) stop.abort(); } },
      where: () => PRESS,
      frames: null,
      reducedMotion: () => false,
    });
    expect((await pointer.play(HERE, () => undefined, { signal: stop.signal, stale: () => true })).status).toBe('stopped');
  });
});

describe('a wait\'s signal and until', () => {
  it('a signal already stopped: stopped, nothing asked or drawn', async () => {
    const r = rig();
    const stop = new AbortController();
    stop.abort();
    expect(await r.pointer.wait(HERE, 'w', { signal: stop.signal })).toEqual({ status: 'stopped', says: said.waitStopped(HERE.target) });
    expect(r.log).toEqual(['clear']);
  });

  it('a stop on the way: stopped, the stage cleared, the listener let go', async () => {
    const r = rig();
    const stop = new AbortController();
    const remove = vi.spyOn(stop.signal, 'removeEventListener');
    const waiting = r.pointer.wait(HERE, 'w', { signal: stop.signal });
    await flush(4);
    r.frames.advance(50);
    r.frames.runSlice();
    stop.abort();
    expect(await settled(r.frames, waiting)).toMatchObject({ status: 'stopped' });
    expect(r.stage.empty()).toBe(true);
    expect(remove).toHaveBeenCalled();
  });

  it('until: the wait holds the pointer, arrow and words drawn, until the promise settles, then answers waiting', async () => {
    const r = rig();
    let answer!: () => void;
    const until = vi.fn(() => new Promise<void>((resolve) => (answer = resolve)));
    let done = false;
    const waiting = r.pointer.wait(HERE, 'asking', { until });
    void waiting.then(() => (done = true));
    await settled(r.frames, flush(30));
    for (let i = 0; i < 10; i++) await runFrames(r.frames);
    expect(until).toHaveBeenCalledTimes(1);
    expect(done).toBe(false);
    expect(r.stage.drawn.label).toBe('asking');
    answer();
    expect(await waiting).toEqual({ status: 'waiting', says: said.waiting(HERE.target) });
    expect(r.stage.drawn.label).toBe('asking');
  });

  it('until that rejects is settled all the same: waiting', async () => {
    const r = rig(() => PRESS, false);
    expect(await r.pointer.wait(HERE, 'asking', { until: () => Promise.reject(new Error('no')) })).toMatchObject({ status: 'waiting' });
  });

  it('until that throws is a host call that throws: the wait rejects with that error, the stage cleared', async () => {
    const r = rig(() => PRESS, false);
    const error = new Error('no');
    await expect(r.pointer.wait(HERE, 'asking', { until: () => { throw error; } })).rejects.toBe(error);
    expect(r.stage.empty()).toBe(true);
  });

  it('until that ends the wait itself (a clear inside it): stopped', async () => {
    const r = rig(() => PRESS, false);
    expect((await r.pointer.wait(HERE, 'asking', { until: () => (r.pointer.clear(), new Promise(() => undefined)) })).status).toBe('stopped');
  });

  it.each([
    ['another act begins', 'overtaken'],
    ['clear()', 'stopped'],
    ['dispose()', 'stopped'],
    ['the signal stops', 'stopped'],
  ] as const)('while held, %s: it ends %s', async (what, status) => {
    const r = rig(() => PRESS, false);
    const stop = new AbortController();
    const waiting = r.pointer.wait(HERE, 'asking', { signal: stop.signal, until: () => new Promise(() => undefined) });
    await flush(10);
    if (what === 'another act begins') r.pointer.point(THERE, 'there');
    else if (what === 'clear()') r.pointer.clear();
    else if (what === 'dispose()') r.pointer.dispose();
    else stop.abort();
    expect((await waiting).status).toBe(status);
  });

  it('a stop of its signal after another act took it over leaves the newer act\'s drawing alone', async () => {
    const r = rig(() => PRESS, false);
    const stop = new AbortController();
    const waiting = r.pointer.wait(HERE, 'asking', { signal: stop.signal, until: () => new Promise(() => undefined) });
    await flush(10);
    r.pointer.point(THERE, 'there');
    stop.abort();
    expect((await waiting).status).toBe('overtaken');
    expect(r.stage.drawn.highlight).toEqual({ box: BOX, text: 'there' });
  });

  it('ended on the way: until is never called', async () => {
    const until = vi.fn(() => Promise.resolve());
    const r = rig();
    const waiting = r.pointer.wait(HERE, 'asking', { until });
    r.pointer.clear();
    expect((await settled(r.frames, waiting)).status).toBe('stopped');
    expect(until).not.toHaveBeenCalled();
  });

  it.each([
    ['no-place', 'none'],
    ['not-seen', 'covered'],
  ] as const)('a place not found (%s): the sentence is drawn, and the pointer is held until the promise settles', async (status, says) => {
    const r = rig(() => ({ found: false, status, says }), false);
    let answer!: () => void;
    let done = false;
    const waiting = r.pointer.wait(HERE, 'asking', { until: () => new Promise<void>((resolve) => (answer = resolve)) });
    void waiting.then(() => (done = true));
    await flush(10);
    expect(done).toBe(false);
    expect(r.stage.drawn.highlight).toEqual({ box: null, text: says });
    answer();
    expect(await waiting).toEqual({ status, says });
  });

  it('a place not found, then dispose() while held: stopped', async () => {
    const r = rig(() => ({ found: false, status: 'no-place', says: 'none' }), false);
    const waiting = r.pointer.wait(HERE, 'asking', { until: () => new Promise(() => undefined) });
    await flush(10);
    r.pointer.dispose();
    expect(await waiting).toEqual({ status: 'stopped', says: said.waitStopped(HERE.target) });
  });
});

describe('a wait with no placement', () => {
  it('with no until: nothing drawn or told, no place asked, and it answers no-place at once', async () => {
    const r = rig();
    expect(await r.pointer.wait(null, 'asking')).toEqual({ status: 'no-place', says: said.waitingWithNoPlace() });
    expect(r.log).toEqual(['clear']);
  });

  it('with until: held until the promise settles, nothing drawn', async () => {
    const r = rig();
    let answer!: () => void;
    let done = false;
    const waiting = r.pointer.wait(null, 'asking', { until: () => new Promise<void>((resolve) => (answer = resolve)) });
    void waiting.then(() => (done = true));
    await flush(10);
    expect(done).toBe(false);
    answer();
    expect(await waiting).toEqual({ status: 'no-place', says: said.waitingWithNoPlace() });
    expect(r.log).toEqual(['clear']);
  });

  it.each([
    ['another act begins', 'overtaken', said.waitOvertakenWithNoPlace()],
    ['clear()', 'stopped', said.waitStoppedWithNoPlace()],
    ['dispose()', 'stopped', said.waitStoppedWithNoPlace()],
    ['the signal stops', 'stopped', said.waitStoppedWithNoPlace()],
  ] as const)('while held, %s: it ends %s', async (what, status, says) => {
    const r = rig(() => PRESS, false);
    const stop = new AbortController();
    const waiting = r.pointer.wait(null, 'asking', { signal: stop.signal, until: () => new Promise(() => undefined) });
    await flush(10);
    if (what === 'another act begins') r.pointer.point(THERE, 'there');
    else if (what === 'clear()') r.pointer.clear();
    else if (what === 'dispose()') r.pointer.dispose();
    else stop.abort();
    expect(await waiting).toEqual({ status, says });
  });

  it('a signal already stopped, or a pointer disposed: stopped, until never called', async () => {
    const until = vi.fn(() => Promise.resolve());
    const r = rig();
    const stop = new AbortController();
    stop.abort();
    expect(await r.pointer.wait(null, 'asking', { signal: stop.signal, until })).toEqual({ status: 'stopped', says: said.waitStoppedWithNoPlace() });
    r.pointer.dispose();
    expect(await r.pointer.wait(null, 'asking', { until })).toEqual({ status: 'stopped', says: said.disposedWithNoPlace() });
    expect(until).not.toHaveBeenCalled();
  });
});
