/**
 * THE ORDER OF PLAY, with a stage that records, a scripted `Where` and frames
 * turned by hand (50 ms apart, so the clock reads whole glide times).
 *
 * | case                                   | order                                                              | result     | lands |
 * |----------------------------------------|--------------------------------------------------------------------|------------|-------|
 * | a press                                | ask, glide to the spot, rest, ask again, press, land at the press  | `pressed`  | yes   |
 * | a drag                                 | ask, glide to its start, drag (the band grows), ask again, press   | `pressed`  | yes   |
 * | a point (no gesture)                   | ask, glide, rest, ask again, highlight; no press                   | `pressed`  | yes   |
 * | no place                               | ask; the sentence alone                                            | `no-place` | yes   |
 * | a place not seen                       | ask; the sentence alone                                            | `not-seen` | yes   |
 * | moved, gone or covered at the press    | … ask again; nothing pressed; the sentence alone                   | `moved`    | yes   |
 * | stopped before it began, or mid-glide  | nothing more is drawn                                              | `stopped`  | never |
 * | taken over by a clear or another act   | nothing more is drawn                                              | `stopped`  | never |
 * | reduced motion, `instant`, no frames   | ask; a short highlight on the place                                | `pressed`  | yes   |
 * | `landOn` leaves an end out             | as above                                                           | that end   | no    |
 */
import { describe, expect, it, vi } from 'vitest';
import type { ScreenBox, ScreenPoint } from '../contract/locate.js';
import { flush, handFrames, recordingStage, runFrames, scriptedWhere } from './fakes.coverage.helpers.js';
import { createPointer, LANDS_ON, SAME_PLACE, SPEEDS, TIMES, type Placement, type Shown, type Speed, type Spot } from './index.js';

const BOX: ScreenBox = { left: 30, top: 30, width: 20, height: 20 };
const AT: ScreenPoint = { x: 40, y: 40 };
const RANGE: ScreenBox = { left: 10, top: 0, width: 80, height: 100 };
const PRESS: Spot = { found: true, box: BOX, from: AT, to: AT };
const DRAG: Spot = { found: true, box: RANGE, from: { x: 10, y: 50 }, to: { x: 90, y: 50 } };
const placement = (gesture: Placement['gesture'] = 'press', words?: string): Placement => ({ target: { on: 'element', selector: '#here' }, gesture, ...(words === undefined ? {} : { words }) });
const SAID = 'the control "#here" was shown at its place on screen.';

interface Rig {
  readonly log: string[];
  readonly frames: ReturnType<typeof handFrames>;
  readonly land: (shown: Shown) => void;
  readonly pointer: ReturnType<typeof createPointer>;
  readonly stage: ReturnType<typeof recordingStage>;
  readonly told: string[];
}

function rig(first: Spot, again: Spot = first, options: { readonly speed?: Speed; readonly reducedMotion?: boolean; readonly frames?: null } = {}): Rig {
  const log: string[] = [];
  const source = handFrames();
  const stage = recordingStage(log, () => source.now());
  const told: string[] = [];
  const pointer = createPointer({
    stage,
    where: scriptedWhere(log, (ask) => (ask === 'first' ? first : again)),
    frames: options.frames === null ? null : source,
    speed: () => options.speed ?? 'normal',
    reducedMotion: () => options.reducedMotion ?? false,
    announce: (text) => told.push(text),
    start: { x: 0, y: 0 },
  });
  return { log, frames: source, stage, told, pointer, land: (shown) => void log.push(`land ${shown.status} @${source.now()}`) };
}

describe('the order of play', () => {
  it('a press: ask, glide to the spot, rest on it, ask again, press, and land at the press', async () => {
    const r = rig(PRESS);
    const playing = r.pointer.play(placement('press', 'press here'), r.land);
    await runFrames(r.frames);
    expect(await playing).toEqual({ status: 'pressed', says: SAID, landed: true });
    expect(r.log).toEqual(['clear', 'where first', 'label press here', 'arrow 40,40', 'where again', `press 40,40 @${TIMES.normal.glide + TIMES.normal.hold}`, `land pressed @${TIMES.normal.glide + TIMES.normal.hold}`]);
    expect(r.told).toEqual(['press here']);
  });

  it('the glide is timed by the clock and eased: it starts where the arrow is and ends on the spot', async () => {
    const r = rig(PRESS);
    const playing = r.pointer.play(placement(), r.land);
    await runFrames(r.frames);
    await playing;
    const glide = r.stage.path.slice(0, TIMES.normal.glide / 50);
    expect(glide.at(-1)).toEqual(AT);
    // eased: the first frame moves less than an even share of the way, and every frame moves on
    expect(glide[0]!.x).toBeLessThan(AT.x / glide.length);
    for (let i = 1; i < glide.length; i++) expect(glide[i]!.x).toBeGreaterThanOrEqual(glide[i - 1]!.x);
    // the next act starts from where this one left the arrow
    const second = r.pointer.play(placement(), r.land);
    r.frames.advance(50);
    r.frames.runSlice();
    expect(r.stage.path.at(-1)).toEqual(AT);
    await runFrames(r.frames);
    await second;
  });

  it('a drag: glide to where it begins, drag to where it ends with the band growing behind, ask again, press', async () => {
    const r = rig(DRAG);
    const playing = r.pointer.play(placement('drag'), r.land);
    await runFrames(r.frames);
    expect(await playing).toMatchObject({ status: 'pressed', landed: true });
    const t = TIMES.normal.glide + TIMES.normal.drag;
    expect(r.log.filter((line) => !/^(arrow|band) /.test(line))).toEqual(['clear', 'where first', 'where again', `press 90,50 @${t}`, `land pressed @${t}`]);
    // the glide ends where the drag begins, the drag ends where it presses, and the band is the whole range by then
    const glideEnd = TIMES.normal.glide / 50 - 1;
    expect(r.stage.path[glideEnd]).toEqual({ x: 10, y: 50 });
    expect(r.stage.path.at(-1)).toEqual({ x: 90, y: 50 });
    expect(r.stage.drawn.band).toEqual(RANGE);
  });

  it('the band of a drag up a y range fills the place across and grows from the floor', async () => {
    const up: Spot = { found: true, box: RANGE, from: { x: 50, y: 100 }, to: { x: 50, y: 0 } };
    const r = rig(up);
    const playing = r.pointer.play(placement('drag'), r.land);
    // to the start, then half the drag
    for (let i = 0; i < 20; i++) {
      r.frames.advance(50);
      r.frames.runSlice();
      await flush();
    }
    expect(r.stage.drawn.band).toMatchObject({ left: 10, width: 80 });
    expect(r.stage.drawn.band!.top + r.stage.drawn.band!.height).toBe(100);
    await runFrames(r.frames);
    await playing;
    expect(r.stage.drawn.band).toEqual({ left: 10, top: 0, width: 80, height: 100 });
  });

  it('a point: glide, rest, ask again, then a highlight with the words in place of a press', async () => {
    const r = rig(PRESS);
    const playing = r.pointer.play(placement('point', 'see'), r.land);
    await runFrames(r.frames);
    expect(await playing).toMatchObject({ status: 'pressed', landed: true });
    expect(r.log.slice(-3)).toEqual(['where again', 'highlight 30,30,20,20: see', `land pressed @${TIMES.normal.glide + TIMES.normal.hold}`]);
    expect(r.log.some((line) => line.startsWith('press'))).toBe(false);
  });

  it('every speed sets the times; slow is slowest, instant has none', () => {
    expect(SPEEDS).toEqual(['slow', 'normal', 'fast', 'instant']);
    for (let i = 1; i < SPEEDS.length; i++) expect(TIMES[SPEEDS[i]!].glide).toBeLessThan(TIMES[SPEEDS[i - 1]!].glide);
    expect(TIMES.instant).toEqual({ glide: 0, drag: 0, hold: 0 });
  });
});

describe('each end of a play', () => {
  const NO_PLACE: Spot = { found: false, status: 'no-place', says: 'the x value 3 has no place on screen: the value lies outside the scale\'s domain.' };
  const NOT_SEEN: Spot = { found: false, status: 'not-seen', says: 'the control "#here" cannot be seen on screen, even brought into view: another element covers it.' };
  const MOVED = 'the control "#here" moved, went or was covered before the press, so nothing was pressed.';

  it.each([
    ['no place', NO_PLACE, 'no-place'],
    ['a place not seen', NOT_SEEN, 'not-seen'],
  ] as const)('%s: nothing glides or is pressed; the sentence is shown alone and told, and the act lands with it', async (_, spot, status) => {
    const r = rig(spot);
    const result = await r.pointer.play(placement('press', 'words'), r.land);
    expect(result).toEqual({ status, says: spot.says, landed: true });
    expect(r.log).toEqual(['clear', 'where first', `highlight none: ${spot.says}`, `land ${status} @0`]);
    expect(r.told).toEqual([spot.says]);
    expect(r.frames.armed()).toBe(0);
  });

  it.each([
    ['moved by more than the same-place margin', { ...PRESS, to: { x: AT.x + SAME_PLACE + 1, y: AT.y } }],
    ['moved along y', { ...PRESS, from: { x: AT.x, y: AT.y - SAME_PLACE - 1 } }],
    ['gone', { found: false, status: 'no-place', says: 'gone' }],
    ['covered', NOT_SEEN],
  ] as const)('%s at the press: nothing is pressed; the act lands with the sentence', async (_, again) => {
    const r = rig(PRESS, again as Spot);
    const playing = r.pointer.play(placement(), r.land);
    await runFrames(r.frames);
    expect(await playing).toEqual({ status: 'moved', says: MOVED, landed: true });
    expect(r.log.slice(-4)).toEqual(['where again', 'clear', `highlight none: ${MOVED}`, `land moved @${TIMES.normal.glide + TIMES.normal.hold}`]);
  });

  it('within the same-place margin it is the same place, and it is pressed', async () => {
    const r = rig(PRESS, { ...PRESS, from: { x: AT.x + SAME_PLACE, y: AT.y - SAME_PLACE }, to: { x: AT.x - SAME_PLACE, y: AT.y + SAME_PLACE } });
    const playing = r.pointer.play(placement(), r.land);
    await runFrames(r.frames);
    expect((await playing).status).toBe('pressed');
  });

  it('a host may leave ends out of landOn: the play ends there and land is not called', async () => {
    const r = rig(NO_PLACE);
    expect(await r.pointer.play(placement(), r.land, { landOn: ['pressed'] })).toEqual({ status: 'no-place', says: NO_PLACE.says, landed: false });
    expect(r.log.some((line) => line.startsWith('land'))).toBe(false);
    expect(LANDS_ON).toEqual(['pressed', 'no-place', 'not-seen', 'moved']);
  });

  it('land is awaited: the play answers once the host has landed the act', async () => {
    const r = rig(NO_PLACE);
    let landed = false;
    const result = await r.pointer.play(placement(), async () => {
      await flush();
      landed = true;
    });
    expect(landed).toBe(true);
    expect(result.landed).toBe(true);
  });
});

describe('a stop is a stop', () => {
  const STOPPED = 'Stopped before the press: the control "#here" was not pressed, and nothing landed.';
  const OVERTAKEN = 'Another act took the pointer over before the press: the control "#here" was not pressed, and nothing landed.';

  it('a signal stopped before the play: nothing is asked, drawn or landed', async () => {
    const r = rig(PRESS);
    const stop = new AbortController();
    stop.abort();
    expect(await r.pointer.play(placement(), r.land, { signal: stop.signal })).toEqual({ status: 'stopped', says: STOPPED, landed: false });
    expect(r.log).toEqual(['clear']);
  });

  it.each([['mid-glide', 3], ['mid-rest', 14], ['mid-drag', 20]] as const)('%s: the motion ends at once, the stage is cleared, and land is never called', async (_, after) => {
    const r = rig(DRAG);
    const stop = new AbortController();
    const playing = r.pointer.play(placement(after === 14 ? 'press' : 'drag'), r.land, { signal: stop.signal });
    for (let i = 0; i < after; i++) {
      r.frames.advance(50);
      r.frames.runSlice();
      await flush();
    }
    stop.abort();
    expect(r.frames.armed()).toBe(0);
    expect(r.stage.empty()).toBe(true);
    expect(await playing).toEqual({ status: 'stopped', says: STOPPED, landed: false });
    await runFrames(r.frames);
    expect(r.log.some((line) => line.startsWith('land') || line.startsWith('press'))).toBe(false);
    expect(r.stage.empty()).toBe(true);
  });

  it('a stop after the press changes nothing: the act has landed', async () => {
    const r = rig(PRESS);
    const stop = new AbortController();
    const playing = r.pointer.play(placement(), (shown) => {
      r.land(shown);
      stop.abort();
    }, { signal: stop.signal });
    await runFrames(r.frames);
    expect(await playing).toMatchObject({ status: 'pressed', landed: true });
  });

  it('a clear takes the pointer over: the play ends stopped, nothing more is drawn, land is never called', async () => {
    const r = rig(PRESS);
    const playing = r.pointer.play(placement(), r.land);
    r.frames.advance(50);
    r.frames.runSlice();
    r.pointer.clear();
    expect(r.stage.empty()).toBe(true);
    expect(await playing).toEqual({ status: 'stopped', says: OVERTAKEN, landed: false });
    await runFrames(r.frames);
    expect(r.stage.empty()).toBe(true);
    expect(r.log.some((line) => line.startsWith('land'))).toBe(false);
  });

  it('another play takes the pointer over; a stop of the older play then leaves the newer one alone', async () => {
    const r = rig(PRESS);
    const stop = new AbortController();
    const older = r.pointer.play(placement(), r.land, { signal: stop.signal });
    r.frames.advance(50);
    r.frames.runSlice();
    const newer = r.pointer.play(placement(), r.land);
    expect(await older).toMatchObject({ status: 'stopped', says: OVERTAKEN });
    r.frames.advance(50);
    r.frames.runSlice();
    stop.abort();
    expect(r.stage.drawn.arrow).not.toBeNull();
    await runFrames(r.frames);
    expect(await newer).toMatchObject({ status: 'pressed', landed: true });
    expect(r.log.filter((line) => line.startsWith('land'))).toHaveLength(1);
  });
});

describe('no glide', () => {
  it.each([
    ['reduced motion', { reducedMotion: true }],
    ['the instant speed', { speed: 'instant' }],
    ['no frame source', { frames: null }],
  ] as const)('%s: a short highlight on the place with the words, and the act lands; no frame is asked for', async (_, options) => {
    const r = rig(PRESS, PRESS, options);
    expect(await r.pointer.play(placement('press', 'here'), r.land)).toEqual({ status: 'pressed', says: SAID, landed: true });
    expect(r.log).toEqual(['clear', 'where first', 'highlight 30,30,20,20: here', 'land pressed @0']);
    expect(r.frames.armed()).toBe(0);
    expect(r.told).toEqual(['here']);
  });

  it('with no words of its own, the highlight says what was shown', async () => {
    const r = rig(PRESS, PRESS, { speed: 'instant' });
    await r.pointer.play(placement(), r.land);
    expect(r.log[2]).toBe(`highlight 30,30,20,20: ${SAID}`);
  });

  it('the speed is asked once, at the start of each act', async () => {
    const speed = vi.fn((): Speed => 'instant');
    const pointer = createPointer({ stage: recordingStage(), where: () => PRESS, frames: handFrames(), speed, reducedMotion: () => false });
    await pointer.play(placement(), () => undefined);
    await pointer.wait(placement(), 'w');
    expect(speed).toHaveBeenCalledTimes(2);
  });
});

describe('a waiting act', () => {
  it('goes to where the gesture would begin and says its words; it never presses', async () => {
    const r = rig(DRAG);
    const waiting = r.pointer.wait(placement('drag'), 'waiting for you');
    await runFrames(r.frames);
    expect(await waiting).toEqual({ status: 'waiting', says: 'the control "#here": waiting there, not pressed.' });
    expect(r.log).toEqual(['clear', 'where first', 'arrow 10,50', 'label waiting for you']);
    expect(r.told).toEqual(['waiting for you']);
  });

  it('overtaken on the way, it draws nothing when it arrives', async () => {
    const r = rig(PRESS);
    const waiting = r.pointer.wait(placement(), 'late');
    r.frames.advance(50);
    r.frames.runSlice();
    r.pointer.clear();
    expect(await waiting).toEqual({ status: 'overtaken', says: 'Another act took the pointer over on the way to the control "#here": nothing was drawn.' });
    await runFrames(r.frames);
    expect(r.stage.empty()).toBe(true);
    expect(r.log).not.toContain('label late');
  });

  it('with no glide, the arrow is put at the place at once', async () => {
    const r = rig(PRESS, PRESS, { reducedMotion: true });
    expect(await r.pointer.wait(placement(), 'here')).toMatchObject({ status: 'waiting' });
    expect(r.log).toEqual(['clear', 'where first', 'arrow 40,40', 'label here']);
  });

  it('with no speed given, it glides at the normal speed', async () => {
    const source = handFrames();
    const pointer = createPointer({ stage: recordingStage(), where: () => PRESS, frames: source, reducedMotion: () => false });
    const waiting = pointer.wait(placement(), 'w');
    await runFrames(source);
    await waiting;
    expect(source.now()).toBe(TIMES.normal.glide);
  });

  it('with no place, the sentence is shown alone', async () => {
    const r = rig({ found: false, status: 'no-place', says: 'none' });
    expect(await r.pointer.wait(placement(), 'here')).toEqual({ status: 'no-place', says: 'none' });
    expect(r.log).toEqual(['clear', 'where first', 'highlight none: none']);
  });
});

describe('point, for a person', () => {
  it('highlights the place with the words: no glide, no press, nothing lands', () => {
    const r = rig(PRESS);
    expect(r.pointer.point(placement(), 'this step')).toEqual({ status: 'shown', says: 'the control "#here" is highlighted at its place on screen.' });
    expect(r.log).toEqual(['clear', 'where first', 'highlight 30,30,20,20: this step']);
    expect(r.told).toEqual(['this step']);
    expect(r.frames.armed()).toBe(0);
  });

  it.each([['no-place'], ['not-seen']] as const)('%s: says so, with the sentence alone', (status) => {
    const r = rig({ found: false, status, says: 'why' });
    expect(r.pointer.point(placement(), 'this step')).toEqual({ status, says: 'why' });
    expect(r.log).toEqual(['clear', 'where first', 'highlight none: why']);
  });

  it('takes the pointer over from a play under way', async () => {
    const r = rig(PRESS);
    const playing = r.pointer.play(placement(), r.land);
    r.frames.advance(50);
    r.frames.runSlice();
    r.pointer.point(placement(), 'look');
    expect(await playing).toMatchObject({ status: 'stopped', landed: false });
    expect(r.frames.armed()).toBe(0);
  });
});

describe('where the first glide starts', () => {
  it('the middle of the window when no start is given, else at the place itself', async () => {
    const run = async (): Promise<ScreenPoint> => {
      const source = handFrames();
      const stage = recordingStage();
      const pointer = createPointer({ stage, where: () => PRESS, frames: source, reducedMotion: () => false });
      const playing = pointer.play(placement(), () => undefined);
      source.advance(0);
      source.runSlice();
      await runFrames(source);
      await playing;
      return stage.path[0]!;
    };
    vi.stubGlobal('innerWidth', 800);
    vi.stubGlobal('innerHeight', 600);
    expect(await run()).toEqual({ x: 400, y: 300 });
    vi.stubGlobal('innerWidth', undefined);
    expect(await run()).toEqual(AT);
    vi.unstubAllGlobals();
  });
});

describe('the frame scheduler\'s own frames fit the port as they are', () => {
  it('its manual() source drives a play', async () => {
    const { manual } = await import('../scheduler/index.js');
    const source = manual();
    const pointer = createPointer({ stage: recordingStage(), where: () => PRESS, frames: source, reducedMotion: () => false });
    const playing = pointer.play(placement(), () => undefined);
    for (let i = 0; i < 40 && source.armed() > 0; i++) {
      source.advance(50);
      source.runSlice();
      await flush();
    }
    expect(await playing).toMatchObject({ status: 'pressed' });
  });
});
