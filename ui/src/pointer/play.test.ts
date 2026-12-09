/**
 * THE ORDER OF PLAY, with a stage that records, a scripted `Where` and frames
 * turned by hand (50 ms apart, so the clock reads whole glide times).
 *
 * | case                                   | order                                                              | result     | lands |
 * |----------------------------------------|--------------------------------------------------------------------|------------|-------|
 * | a press                                | ask, glide to the spot, rest, ask again, press, land at the press  | `pressed`  | yes   |
 * | a drag                                 | ask, glide to its start, drag (the band grows), ask again, press   | `pressed`  | yes   |
 * | a point (no gesture)                   | ask, glide, rest, ask again, highlight; no press                   | `shown`    | yes   |
 * | no place                               | ask; the sentence alone                                            | `no-place` | yes   |
 * | a place not seen                       | ask; the sentence alone                                            | `not-seen` | yes   |
 * | moved, gone or covered at the press    | … ask again; nothing pressed; the sentence alone                   | `moved`    | yes   |
 * | stopped (signal, clear) at any moment  | nothing more is asked or drawn                                     | `stopped`  | never |
 * | another act begins                     | nothing more is asked or drawn                                     | `overtaken`| never |
 * | reduced motion, `instant`, no frames   | ask; a short highlight on the place                                | `shown`    | yes   |
 * | `landOn` leaves an end out             | as above                                                           | that end   | no    |
 * | disposed, during a play or before one  | nothing more is asked or drawn                                     | `stopped`  | never |
 * | stopped inside the words' drawing      | the words are not announced                                        | `stopped`  | never |
 * | a host port throws                     | the act rejects with that error; the stage is cleared              | rejects    | never |
 * | `land` answers                         | as above; its answer (awaited) comes back as `answer`              | that end   | yes   |
 * | `land` rejects                         | the act rejects with that error, once; the stage is cleared        | rejects    | once  |
 */
import { describe, expect, it, vi } from 'vitest';
import type { ScreenBox, ScreenPoint } from '../contract/locate.js';
import { countingSignal, flush, handFrames, recordingStage, runFrames, scriptedWhere } from './fakes.coverage.helpers.js';
import { said, withArticle } from './words.js';
import { createPointer, LANDS_ON, SAME_PLACE, SPEEDS, TIMES, type Placement, type Shown, type Speed, type Spot } from './index.js';

const BOX: ScreenBox = { left: 30, top: 30, width: 20, height: 20 };
const AT: ScreenPoint = { x: 40, y: 40 };
const RANGE: ScreenBox = { left: 10, top: 0, width: 80, height: 100 };
const PRESS: Spot = { found: true, box: BOX, from: AT, to: AT };
const DRAG: Spot = { found: true, box: RANGE, from: { x: 10, y: 50 }, to: { x: 90, y: 50 } };
const placement = (gesture: Placement['gesture'] = 'press', words?: string): Placement => ({ target: { on: 'element', selector: '#here' }, gesture, ...(words === undefined ? {} : { words }) });
const SAID = 'The arrow performed the act on the control "#here" at its place on screen.';
const SHOWN = 'the control "#here" was highlighted at its place on screen, with no gesture.';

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
    expect(await playing).toEqual({ status: 'shown', says: SHOWN, landed: true });
    expect(r.log.slice(-3)).toEqual(['where again', 'highlight 30,30,20,20: see', `land shown @${TIMES.normal.glide + TIMES.normal.hold}`]);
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
    expect(LANDS_ON).toEqual(['pressed', 'shown', 'no-place', 'not-seen', 'moved']);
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

describe('what land answered', () => {
  const NO_PLACE: Spot = { found: false, status: 'no-place', says: 'none' };

  it('comes back as `answer`, awaited, whenever the act landed', async () => {
    const r = rig(PRESS, PRESS, { frames: null });
    const result = await r.pointer.play(placement(), async (shown) => {
      await flush();
      return { landedAt: shown.status };
    });
    expect(result).toStrictEqual({ status: 'shown', says: SHOWN, landed: true, answer: { landedAt: 'shown' } });
    expect(await r.pointer.play(placement(), () => 7)).toStrictEqual({ status: 'shown', says: SHOWN, landed: true, answer: 7 });
  });

  it('a land that answers nothing still answers: the key is there, with no value', async () => {
    const result = await rig(NO_PLACE).pointer.play(placement(), () => undefined);
    expect(result).toStrictEqual({ status: 'no-place', says: 'none', landed: true, answer: undefined });
    expect('answer' in result).toBe(true);
  });

  it('an act that did not land has no `answer`: an end landOn leaves out, a stop, an overtake', async () => {
    const left = await rig(NO_PLACE).pointer.play(placement(), () => 'no', { landOn: ['pressed'] });
    expect(left).toStrictEqual({ status: 'no-place', says: 'none', landed: false });
    const stop = new AbortController();
    stop.abort();
    const stopped = await rig(PRESS).pointer.play(placement(), () => 'no', { signal: stop.signal });
    expect('answer' in stopped).toBe(false);
    const r = rig(PRESS);
    const older = r.pointer.play(placement(), () => 'no');
    const newer = r.pointer.play(placement(), () => 'yes');
    await runFrames(r.frames);
    expect(await older).toStrictEqual({ status: 'overtaken', says: said.overtaken(placement().target), landed: false });
    expect((await newer).answer).toBe('yes');
  });

  it('a land whose promise rejects: the play rejects with that error, land is called once, and the stage is cleared', async () => {
    const stage = recordingStage();
    const error = new Error('the session refused at the land');
    const pointer = createPointer({ stage, where: () => PRESS, frames: null });
    let lands = 0;
    await expect(pointer.play(placement(), async () => {
      lands += 1;
      await flush();
      throw error;
    })).rejects.toBe(error);
    expect(lands).toBe(1);
    expect(stage.empty()).toBe(true);
  });
});

describe('a stop is a stop', () => {
  const STOPPED = 'Stopped before the act on the control "#here" landed: nothing landed.';
  const OVERTAKEN = 'Another act took the pointer over before the act on the control "#here" landed: nothing landed.';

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

  it('a clear stops the play: it ends stopped, nothing more is drawn, land is never called', async () => {
    const r = rig(PRESS);
    const playing = r.pointer.play(placement(), r.land);
    r.frames.advance(50);
    r.frames.runSlice();
    r.pointer.clear();
    expect(r.stage.empty()).toBe(true);
    expect(await playing).toEqual({ status: 'stopped', says: STOPPED, landed: false });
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
    expect(await older).toEqual({ status: 'overtaken', says: OVERTAKEN, landed: false });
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
  ] as const)('%s: a short highlight on the place with the words, and the act lands as shown; no frame is asked for', async (_, options) => {
    const r = rig(PRESS, PRESS, options);
    expect(await r.pointer.play(placement('press', 'here'), r.land)).toEqual({ status: 'shown', says: SHOWN, landed: true });
    expect(r.log).toEqual(['clear', 'where first', 'highlight 30,30,20,20: here', 'land shown @0']);
    expect(r.frames.armed()).toBe(0);
    expect(r.told).toEqual(['here']);
  });

  it('with no words of its own, the highlight says what was shown', async () => {
    const r = rig(PRESS, PRESS, { speed: 'instant' });
    await r.pointer.play(placement(), r.land);
    expect(r.log[2]).toBe(`highlight 30,30,20,20: ${SHOWN}`);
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

  it('stopped by a clear on the way, it draws nothing more', async () => {
    const r = rig(PRESS);
    const waiting = r.pointer.wait(placement(), 'late');
    r.frames.advance(50);
    r.frames.runSlice();
    r.pointer.clear();
    expect(await waiting).toEqual({ status: 'stopped', says: 'Stopped on the way to the control "#here": nothing more was drawn.' });
    await runFrames(r.frames);
    expect(r.stage.empty()).toBe(true);
    expect(r.log).not.toContain('label late');
  });

  it('overtaken by another act on the way, it draws nothing more', async () => {
    const r = rig(PRESS);
    const waiting = r.pointer.wait(placement(), 'late');
    r.frames.advance(50);
    r.frames.runSlice();
    r.pointer.point(placement(), 'look');
    expect(await waiting).toEqual({ status: 'overtaken', says: 'Another act took the pointer over on the way to the control "#here": nothing more was drawn.' });
    await runFrames(r.frames);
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
    expect(await playing).toMatchObject({ status: 'overtaken', landed: false });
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

describe('every result, its one sentence', () => {
  const target = { on: 'element', selector: '#here' } as const;
  it.each([
    ['pressed', said.pressed(target), 'The arrow performed the act on the control "#here" at its place on screen.'],
    ['shown', said.shownInPlay(target), 'the control "#here" was highlighted at its place on screen, with no gesture.'],
    ['no-place, no element', said.noElement(target), 'the control "#here" has no place on screen: no element matches it.'],
    ['no-place, no room', said.noRoom(target), 'the control "#here" has no place on screen: its element takes no room on the page.'],
    ['no-place, no page', said.noPage(target), 'the control "#here" has no place on screen: there is no page to show it on.'],
    ['not-seen', said.unseen(target, 'covered'), 'the control "#here" cannot be seen on screen, even brought into view: another element covers it.'],
    ['moved', said.moved(target), 'the control "#here" moved, went or was covered before the press, so nothing was pressed.'],
    ['stopped', said.stopped(target), 'Stopped before the act on the control "#here" landed: nothing landed.'],
    ['overtaken', said.overtaken(target), 'Another act took the pointer over before the act on the control "#here" landed: nothing landed.'],
    ['stopped, disposed', said.disposed(target), 'The pointer is disposed: nothing was shown for the control "#here", and nothing landed.'],
  ] as const)('%s', (_, sentence, expected) => {
    expect(sentence).toBe(expected);
  });

  it('the article goes by the written rule', () => {
    expect(['annotate', 'link', 'Edit', 'undo', 'zoom'].map(withArticle)).toEqual(['an annotate', 'a link', 'an Edit', 'an undo', 'a zoom']);
  });
});

describe('stopped and overtaken never land, whatever landOn says', () => {
  const anything = ['pressed', 'stopped', 'overtaken'] as never;

  it('a stop mid-glide does not land, though landOn names it', async () => {
    const r = rig(PRESS);
    const stop = new AbortController();
    const playing = r.pointer.play(placement(), r.land, { signal: stop.signal, landOn: anything });
    r.frames.advance(50);
    r.frames.runSlice();
    stop.abort();
    expect(await playing).toMatchObject({ status: 'stopped', landed: false });
  });

  it('an overtaken play does not land, though landOn names it', async () => {
    const r = rig(PRESS);
    const older = r.pointer.play(placement(), r.land, { landOn: anything });
    r.pointer.point(placement(), 'look');
    expect(await older).toMatchObject({ status: 'overtaken', landed: false });
    expect(r.log.some((line) => line.startsWith('land'))).toBe(false);
  });
});

describe('no listener is left on a signal', () => {
  const ends: readonly (readonly [string, Spot, Spot, (r: Rig, stop: ReturnType<typeof countingSignal>) => void | Promise<void>])[] = [
    ['pressed', PRESS, PRESS, () => undefined],
    ['no place', { found: false, status: 'no-place', says: 'none' }, PRESS, () => undefined],
    ['moved', PRESS, { found: false, status: 'no-place', says: 'gone' }, () => undefined],
    ['stopped mid-glide', PRESS, PRESS, (_r, stop) => stop.abort()],
    ['overtaken mid-glide', PRESS, PRESS, (r) => void r.pointer.point(placement(), 'look')],
    ['cleared mid-glide', PRESS, PRESS, (r) => r.pointer.clear()],
    ['disposed mid-glide', PRESS, PRESS, (r) => r.pointer.dispose()],
  ];
  it.each(ends)('%s: one added, none left, and none while it lands', async (_, first, again, during) => {
    const r = rig(first, again);
    const stop = countingSignal();
    let listeningAtLand: number | undefined;
    const playing = r.pointer.play(placement(), () => void (listeningAtLand = stop.listening()), { signal: stop.signal });
    r.frames.advance(50);
    r.frames.runSlice();
    await during(r, stop);
    await runFrames(r.frames);
    const result = await playing;
    expect(stop.added()).toBe(1);
    expect(stop.listening()).toBe(0);
    if (result.landed) expect(listeningAtLand).toBe(0);
  });

  it('an end landOn leaves out, a signal stopped before the play, and a land that throws leave none either', async () => {
    const left = countingSignal();
    expect(await rig({ found: false, status: 'no-place', says: 'none' }).pointer.play(placement(), () => undefined, { signal: left.signal, landOn: ['pressed'] })).toMatchObject({ landed: false });
    expect(left.listening()).toBe(0);

    const early = countingSignal();
    early.abort();
    expect(await rig(PRESS).pointer.play(placement(), () => undefined, { signal: early.signal })).toMatchObject({ status: 'stopped' });
    expect(early.listening()).toBe(0);

    const throws = countingSignal();
    await expect(rig({ found: false, status: 'no-place', says: 'none' }).pointer.play(placement(), () => {
      throw new Error('the host could not land it');
    }, { signal: throws.signal })).rejects.toThrow('the host could not land it');
    expect(throws.listening()).toBe(0);
  });
});

describe('dispose', () => {
  it('ends the play under way as stopped and clears the host\'s stage, which it leaves to the host', async () => {
    const r = rig(PRESS);
    const playing = r.pointer.play(placement('press', 'here'), r.land);
    r.frames.advance(50);
    r.frames.runSlice();
    r.pointer.dispose();
    expect(r.stage.empty()).toBe(true);
    expect(await playing).toEqual({ status: 'stopped', says: 'Stopped before the act on the control "#here" landed: nothing landed.', landed: false });
    await runFrames(r.frames);
    expect(r.stage.empty()).toBe(true);
    expect(r.log.some((line) => line.startsWith('land'))).toBe(false);
  });

  it('afterwards every call answers stopped and nothing is asked or drawn', async () => {
    const r = rig(PRESS);
    r.pointer.dispose();
    r.log.length = 0;
    const DISPOSED = 'The pointer is disposed: nothing was shown for the control "#here", and nothing landed.';
    expect(await r.pointer.play(placement(), r.land)).toEqual({ status: 'stopped', says: DISPOSED, landed: false });
    expect(await r.pointer.wait(placement(), 'w')).toEqual({ status: 'stopped', says: DISPOSED });
    expect(r.pointer.point(placement(), 'w')).toEqual({ status: 'stopped', says: DISPOSED });
    r.pointer.clear();
    r.pointer.dispose();
    expect(r.log).toEqual([]);
  });
});

describe('a stop raised by the host inside its own port', () => {
  it('a stage whose press stops the play: nothing lands', async () => {
    const r = rig(PRESS);
    const stop = new AbortController();
    const press = r.stage.press.bind(r.stage);
    r.stage.press = (at) => {
      press(at);
      stop.abort();
    };
    const playing = r.pointer.play(placement(), r.land, { signal: stop.signal });
    await runFrames(r.frames);
    expect(await playing).toMatchObject({ status: 'stopped', landed: false });
    expect(r.stage.empty()).toBe(true);
  });

  it('a point whose Where clears the pointer draws nothing', () => {
    const stage = recordingStage();
    const pointer = createPointer({
      stage,
      where: () => {
        pointer.clear();
        return PRESS;
      },
    });
    expect(pointer.point(placement(), 'look')).toEqual({ status: 'stopped', says: 'Stopped before the control "#here" was highlighted: nothing more was drawn.' });
    expect(stage.empty()).toBe(true);
  });

  it('a point whose Where begins another act is overtaken', () => {
    const stage = recordingStage();
    let inner = true;
    const pointer = createPointer({
      stage,
      where: () => {
        if (inner) {
          inner = false;
          pointer.point(placement(), 'other');
        }
        return PRESS;
      },
    });
    expect(pointer.point(placement(), 'look')).toEqual({ status: 'overtaken', says: 'Another act took the pointer over before the control "#here" was highlighted: nothing more was drawn.' });
    expect(stage.drawn.highlight?.text).toBe('other');
  });
});

describe('a newer act begun inside the older act\'s first clock read keeps its own motion', () => {
  it('stopping the newer act lets its frame go and settles it at once, with no frame turned', async () => {
    const log: string[] = [];
    const source = handFrames();
    let begun: Promise<unknown> | undefined;
    let reads = 0;
    // the host's clock begins another play the first time a move reads it: the older act is overtaken inside its own `animate`
    const frames = {
      ...source,
      now: (): number => {
        reads += 1;
        if (reads === 1) begun = pointer.play(placement(), () => void log.push('land newer'));
        return source.now();
      },
    };
    const pointer = createPointer({ stage: recordingStage(log), where: scriptedWhere(log, () => PRESS), frames, speed: () => 'normal', reducedMotion: () => false, start: { x: 0, y: 0 } });
    const older = pointer.play(placement(), () => void log.push('land older'));
    await flush();
    expect(begun).toBeDefined();
    // the newer act is gliding: one frame is asked for, and it is the newer act's
    expect(source.armed()).toBe(1);
    pointer.clear();
    // its motion was cancelled with it: no frame stays asked for, and both plays settle without a frame being turned
    expect(source.armed()).toBe(0);
    expect(await older).toMatchObject({ status: 'overtaken', landed: false });
    expect(await begun).toMatchObject({ status: 'stopped', landed: false });
    expect(log.filter((line) => line.startsWith('land'))).toEqual([]);
  });
});

describe('no words are announced for an act that ended', () => {
  it.each([['label', 'play'], ['highlight', 'play'], ['label', 'wait'], ['highlight', 'point']] as const)('the stage\'s %s stops the %s: nothing is announced', async (drawing, act) => {
    const stage = recordingStage();
    const told: string[] = [];
    const frames = handFrames();
    const pointer = createPointer({ stage, where: () => PRESS, frames, speed: () => 'fast', reducedMotion: () => drawing === 'highlight' && act === 'play', announce: (words) => void told.push(words) });
    const draw = stage[drawing].bind(stage) as (...args: unknown[]) => void;
    stage[drawing] = ((...args: unknown[]) => {
      draw(...args);
      pointer.clear();
    }) as never;
    const acting = act === 'play' ? pointer.play(placement('press', 'look'), () => undefined) : act === 'wait' ? pointer.wait(placement(), 'look') : Promise.resolve(pointer.point(placement(), 'look'));
    await runFrames(frames);
    expect((await acting).status).toBe('stopped');
    expect(told).toEqual([]);
  });
});

describe('a host port that throws ends the act', () => {
  it('a stage that throws inside a frame: the play rejects with its own error; nothing listens, no frame stays asked for, the stage is cleared', async () => {
    const r = rig(DRAG);
    const error = new Error('the band could not be drawn');
    const band = r.stage.band.bind(r.stage);
    r.stage.band = (box) => {
      band(box);
      throw error;
    };
    const stop = countingSignal();
    let lands = 0;
    const playing = r.pointer.play(placement('drag'), () => void (lands += 1), { signal: stop.signal });
    const rejected = expect(playing).rejects.toBe(error);
    await runFrames(r.frames);
    await rejected;
    expect(lands).toBe(0);
    expect(stop.listening()).toBe(0);
    expect(r.frames.armed()).toBe(0);
    expect(r.stage.empty()).toBe(true);
    r.pointer.clear();
    r.pointer.dispose();
    r.pointer.dispose();
  });

  it('a land that throws is called once; the stage is cleared; a clear that throws too is swallowed, and the first error wins', async () => {
    const stage = recordingStage();
    const error = new Error('the host could not land it');
    const pointer = createPointer({ stage, where: () => PRESS, frames: null });
    let lands = 0;
    const clear = stage.clear.bind(stage);
    let clears = 0;
    stage.clear = () => {
      clear();
      // the play's own clear at its start is let through; the clear after the throw throws as well
      if ((clears += 1) > 1) throw new Error('the clear failed too');
    };
    await expect(
      pointer.play(placement(), () => {
        lands += 1;
        throw error;
      }),
    ).rejects.toBe(error);
    expect(lands).toBe(1);
    expect(clears).toBe(2);
    expect(stage.empty()).toBe(true);
  });

  it.each([['a clear'], ['the signal'], ['a dispose'], ['a new act']] as const)('a frame cancel that throws when %s ends the play: the play rejects with its error, and the stage is cleared', async (by) => {
    const inner = handFrames();
    const error = new Error('the frame could not be let go');
    const frames = {
      now: () => inner.now(),
      request: (run: (deadline: number) => void) => {
        const cancel = inner.request(run);
        return () => {
          cancel();
          throw error;
        };
      },
    };
    const stage = recordingStage();
    const pointer = createPointer({ stage, where: () => PRESS, frames, speed: () => 'fast', reducedMotion: () => false });
    const stop = new AbortController();
    let lands = 0;
    const playing = pointer.play(placement('press', 'look'), () => void (lands += 1), { signal: stop.signal });
    const rejected = expect(playing).rejects.toBe(error);
    inner.advance(50);
    inner.runSlice();
    if (by === 'a clear') pointer.clear();
    else if (by === 'the signal') stop.abort();
    else if (by === 'a dispose') pointer.dispose();
    else pointer.point(placement(), 'other');
    await rejected;
    expect(lands).toBe(0);
    if (by === 'a new act') expect(stage.drawn.highlight?.text).toBe('other');
    else expect(stage.empty()).toBe(true);
  });

  it('a wait whose frame cancel throws when it is cleared rejects with that error', async () => {
    const inner = handFrames();
    const error = new Error('the frame could not be let go');
    const stage = recordingStage();
    const pointer = createPointer({
      stage,
      where: () => PRESS,
      frames: {
        now: () => inner.now(),
        request: (run) => {
          const cancel = inner.request(run);
          return () => {
            cancel();
            throw error;
          };
        },
      },
      speed: () => 'fast',
      reducedMotion: () => false,
    });
    const waiting = pointer.wait(placement(), 'look');
    const rejected = expect(waiting).rejects.toBe(error);
    inner.advance(50);
    inner.runSlice();
    pointer.clear();
    await rejected;
    expect(stage.empty()).toBe(true);
  });

  it('a point whose Where clears the pointer, on a stage whose clear then throws, throws that error', () => {
    const stage = recordingStage();
    const error = new Error('the stage could not be cleared');
    let clears = 0;
    stage.clear = () => {
      // the point's own clear as it begins is let through; the clear its Where asks for throws
      if ((clears += 1) > 1) throw error;
    };
    const pointer = createPointer({
      stage,
      where: () => {
        pointer.clear();
        return PRESS;
      },
    });
    expect(() => pointer.point(placement(), 'look')).toThrow(error);
    expect(stage.drawn.highlight).toBeNull();
  });

  it('wait and point reject with the error of the stage that threw', async () => {
    const stage = recordingStage();
    const error = new Error('no label');
    stage.label = () => {
      throw error;
    };
    stage.highlight = () => {
      throw error;
    };
    const pointer = createPointer({ stage, where: () => PRESS, frames: null });
    await expect(pointer.wait(placement(), 'look')).rejects.toBe(error);
    expect(() => pointer.point(placement(), 'look')).toThrow(error);
    expect(stage.empty()).toBe(true);
  });
});
