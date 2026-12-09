/**
 * THE REVIEW'S RACE: a stop or a clear queued in the microtask gap after the
 * last frame of the gesture, at every depth up to 8. The play used to resume
 * after that gap, ask again, press and land. Now it asks liveness after every
 * await: whichever comes first wins. A stop first: `stopped`, nothing asked,
 * pressed, landed or left drawn after it. The land first: `pressed`, landed,
 * and the later stop changes nothing.
 */
import { describe, expect, it } from 'vitest';
import { flush, handFrames, recordingStage, scriptedWhere } from './fakes.coverage.helpers.js';
import { createPointer, TIMES, type Placement, type Spot } from './index.js';

const AT = { x: 40, y: 40 };
const PRESS: Spot = { found: true, box: { left: 30, top: 30, width: 20, height: 20 }, from: AT, to: AT };
const placement: Placement = { target: { on: 'element', selector: '#here' }, gesture: 'press' };

function rig() {
  const log: string[] = [];
  const frames = handFrames();
  const stage = recordingStage(log);
  const pointer = createPointer({ stage, where: scriptedWhere(log, () => PRESS), frames, speed: () => 'fast', reducedMotion: () => false, start: { x: 0, y: 0 } });
  return { log, frames, stage, pointer };
}

/** Turn frames until only the hold's last frame is left. */
async function finishGlideButLast(r: ReturnType<typeof rig>): Promise<void> {
  for (let i = 0; i < 1000; i++) {
    await flush();
    if (r.frames.now() >= TIMES.fast.glide + TIMES.fast.hold - 50 && r.log.includes('arrow 40,40')) break;
    r.frames.advance(50);
    r.frames.runSlice();
  }
}

/** The law over one log: the stop (`mark`) and the land never both, with the land after the stop. */
function oneWins(log: readonly string[], mark: string, result: { readonly status: string; readonly landed: boolean }, empty: boolean): void {
  const stopAt = log.indexOf(mark);
  const landAt = log.indexOf('LAND');
  expect(stopAt).toBeGreaterThanOrEqual(0);
  if (landAt >= 0 && landAt < stopAt) {
    expect(result).toMatchObject({ status: 'pressed', landed: true });
    return;
  }
  expect(landAt).toBe(-1);
  // after the stop the stage is only cleared: nothing is asked, pressed or drawn
  expect(log.slice(stopAt + 1).filter((line) => line !== 'clear')).toEqual([]);
  expect(result).toMatchObject({ status: 'stopped', landed: false });
  expect(empty).toBe(true);
}

/** `run` queued `depth` microtasks after now. */
function queueAt(depth: number, run: () => void): void {
  let q = run;
  for (let i = 0; i < depth; i++) {
    const inner = q;
    q = () => queueMicrotask(inner);
  }
  queueMicrotask(q);
}

describe('review: a stop in the microtask gap after the last frame', () => {
  for (let depth = 0; depth < 8; depth++) {
    it(`an abort queued at microtask depth ${depth} after the final frame: it wins or the land does, never both`, async () => {
      const r = rig();
      const ctrl = new AbortController();
      const playing = r.pointer.play(placement, () => void r.log.push('LAND'), { signal: ctrl.signal });
      await finishGlideButLast(r);
      r.frames.advance(1000);
      // the last frame of the hold; right after it, an abort comes `depth` microtasks later
      r.frames.runSlice();
      queueAt(depth, () => {
        r.log.push('ABORT');
        ctrl.abort();
      });
      for (let i = 0; i < 1000 && r.frames.armed() > 0; i++) {
        await flush();
        r.frames.advance(50);
        r.frames.runSlice();
      }
      const result = await playing;
      await flush(20);
      oneWins(r.log, 'ABORT', result, r.stage.empty());
    });
  }
  for (let depth = 0; depth < 8; depth++) {
    it(`clear() at microtask depth ${depth} after the final frame: it wins or the land does, never both`, async () => {
      const r = rig();
      const playing = r.pointer.play(placement, () => void r.log.push('LAND'));
      await finishGlideButLast(r);
      r.frames.advance(1000);
      r.frames.runSlice();
      queueAt(depth, () => {
        r.log.push('CLEAR');
        r.pointer.clear();
      });
      const result = await playing;
      await flush(20);
      oneWins(r.log, 'CLEAR', result, r.stage.empty());
    });
  }
});
