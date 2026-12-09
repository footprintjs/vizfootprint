/**
 * The pointer's laws over random sequences of play, wait, point, stop, clear
 * and frames. The repository does not use fast-check, so each sequence is
 * drawn from a seeded generator (mulberry32): the same on every run, and a
 * failure names its seed.
 *
 * | law, for every sequence                                                       |
 * |-------------------------------------------------------------------------------|
 * | `land` is called at most once per play                                          |
 * | `land` is never called once that play's signal has stopped it                   |
 * | a play answers `landed: true` exactly when its `land` was called                |
 * | a play that answers `stopped` never landed                                      |
 * | after a clear, nothing is on the stage until the next act begins, whatever runs |
 * | after the last clear and every frame run, nothing is on the stage, no frame waits |
 */
import { describe, expect, it } from 'vitest';
import { flush, handFrames, recordingStage, runFrames } from './fakes.coverage.helpers.js';
import { createPointer, type Placement, type PlayResult, type Speed, type Spot } from './index.js';

const SEEDS = 300;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SPOTS: readonly Spot[] = [
  { found: true, box: { left: 30, top: 30, width: 20, height: 20 }, from: { x: 40, y: 40 }, to: { x: 40, y: 40 } },
  { found: true, box: { left: 10, top: 0, width: 80, height: 100 }, from: { x: 10, y: 50 }, to: { x: 90, y: 50 } },
  { found: true, box: { left: 200, top: 0, width: 10, height: 10 }, from: { x: 205, y: 5 }, to: { x: 205, y: 5 } },
  { found: false, status: 'no-place', says: 'none' },
  { found: false, status: 'not-seen', says: 'covered' },
];
const GESTURES: readonly Placement['gesture'][] = ['press', 'drag', 'point'];
const SPEEDS: readonly Speed[] = ['slow', 'normal', 'fast', 'instant'];

interface Played {
  readonly stop: AbortController;
  lands: number;
  landedAfterStop: boolean;
  result?: PlayResult;
}

async function runSequence(seed: number): Promise<void> {
  const random = mulberry32(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const source = handFrames();
  const stage = recordingStage();
  // the place the page answers moves now and then, so a second ask may differ from the first
  let answer = pick(SPOTS);
  const reduced = random() < 0.2;
  const pointer = createPointer({ stage, where: () => answer, frames: random() < 0.1 ? null : source, speed: () => pick(SPEEDS), reducedMotion: () => reduced });
  const plays: Played[] = [];
  let cleared = false;
  const turns = 5 + Math.floor(random() * 40);
  for (let turn = 0; turn < turns; turn++) {
    const roll = random();
    const placement: Placement = { target: { on: 'element', selector: '#t' }, gesture: pick(GESTURES), ...(random() < 0.5 ? { words: 'w' } : {}) };
    if (roll < 0.25) {
      const played: Played = { stop: new AbortController(), lands: 0, landedAfterStop: false };
      plays.push(played);
      cleared = false;
      void pointer
        .play(placement, async () => {
          played.lands += 1;
          if (played.stop.signal.aborted) played.landedAfterStop = true;
          if (random() < 0.3) await flush(2);
        }, { signal: played.stop.signal })
        .then((result) => void (played.result = result));
    } else if (roll < 0.35) {
      cleared = false;
      void pointer.wait(placement, 'waiting');
    } else if (roll < 0.4) {
      cleared = false;
      pointer.point(placement, 'look');
    } else if (roll < 0.5 && plays.length > 0) {
      pick(plays).stop.abort();
    } else if (roll < 0.6) {
      pointer.clear();
      cleared = true;
    } else if (roll < 0.7) {
      answer = pick(SPOTS);
    } else {
      for (let i = Math.floor(random() * 6); i > 0; i--) {
        source.advance(Math.floor(random() * 120));
        source.runSlice();
        await flush(Math.floor(random() * 4));
      }
    }
    await flush(Math.floor(random() * 3));
    if (cleared) expect(stage.empty(), `seed ${seed}, turn ${turn}: something drawn after a clear`).toBe(true);
  }
  pointer.clear();
  await runFrames(source);
  await flush(20);
  expect(stage.empty(), `seed ${seed}: something drawn after the last clear`).toBe(true);
  expect(source.armed(), `seed ${seed}: a frame still asked for`).toBe(0);
  for (const [i, played] of plays.entries()) {
    const at = `seed ${seed}, play ${i}`;
    expect(played.lands, at).toBeLessThanOrEqual(1);
    expect(played.landedAfterStop, at).toBe(false);
    expect(played.result, `${at} never answered`).toBeDefined();
    expect(played.result!.landed, at).toBe(played.lands === 1);
    if (played.result!.status === 'stopped') expect(played.lands, at).toBe(0);
  }
}

describe('the pointer over random sequences', () => {
  it(`holds its laws over ${SEEDS} seeded sequences`, async () => {
    for (let seed = 1; seed <= SEEDS; seed++) await runSequence(seed);
  });
});
