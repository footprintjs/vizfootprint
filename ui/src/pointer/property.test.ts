/**
 * The pointer's laws over generated schedules. The repository does not use
 * fast-check, so schedules are drawn from a seeded generator (mulberry32) or
 * swept in full: the same on every run, and a failure names its case.
 *
 * TWO SCHEDULES. (1) Random sequences of play, wait, point, stop, clear and
 * frames, with random microtask flushes between them. (2) THE INTERRUPT
 * SWEEP: for each scenario, an interrupt (a stop, a clear, a dispose, or a new
 * play, wait or point) at EVERY call the pointer makes into its ports (its
 * stage, its `Where`, its `announce`, its frame source, its speed and motion
 * questions), run right there inside the call or 1 to 5 microtasks after it,
 * so it lands between any two steps of a play, inside every await's gap, not
 * only between frames. Half the scenarios run on a frame source that ignores a
 * cancel.
 *
 * | law, for every sequence                                                       |
 * |-------------------------------------------------------------------------------|
 * | `land` is called at most once per play                                          |
 * | `land` is never called once that play's signal has stopped it                   |
 * | a play answers `landed: true` exactly when its `land` was called                |
 * | a play that answers `stopped` or `overtaken` never landed                       |
 * | after a clear, nothing is on the stage until the next act begins, whatever runs |
 * | after the last clear and every frame run, nothing is on the stage, no frame waits |
 */
import { describe, expect, it } from 'vitest';
import { countingSignal, flush, handFrames, recordingStage, runFrames } from './fakes.coverage.helpers.js';
import { createPointer, type Placement, type PlayResult, type PointerStage, type PointResult, type Speed, type Spot, type WaitResult } from './index.js';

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
    if (played.result!.status === 'stopped' || played.result!.status === 'overtaken') expect(played.lands, at).toBe(0);
  }
}

describe('the pointer over random sequences', () => {
  it(`holds its laws over ${SEEDS} seeded sequences`, async () => {
    for (let seed = 1; seed <= SEEDS; seed++) await runSequence(seed);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// THE INTERRUPT SWEEP
//
// | law, for every scenario, port call and depth                                                         |
// |------------------------------------------------------------------------------------------------------|
// | the act's `land` is called at most once, never after the interrupt, and with nobody listening on its signal |
// | `landed: true` exactly when `land` was called; `stopped`/`overtaken` exactly when it was not            |
// | ended by a stop, a clear or a dispose: `stopped`; by a new act: `overtaken`                            |
// | after a stop, a clear or a dispose nothing is asked or drawn (the stage is only cleared)               |
// | after a new act, nothing is asked or drawn for the older one                                           |
// | afterwards nothing listens on the signal, no frame is asked for, and a last clear leaves nothing drawn |
// ---------------------------------------------------------------------------------------------------------------

type Interrupt = 'abort' | 'clear' | 'dispose' | 'play' | 'wait' | 'point';
const INTERRUPTS: readonly Interrupt[] = ['abort', 'clear', 'dispose', 'play', 'wait', 'point'];
const DEPTHS = [0, 1, 2, 3, 4, 5];

interface Scenario {
  readonly name: string;
  readonly act: 'play' | 'wait' | 'point';
  readonly gesture: Placement['gesture'];
  readonly first: Spot;
  readonly again?: Spot;
  readonly speed?: Speed;
  readonly reduced?: boolean;
  readonly frames: 'honest' | 'deaf' | null;
}

const PRESS_AT: Spot = SPOTS[0]!;
const DRAG_AT: Spot = SPOTS[1]!;
const SCENARIOS: readonly Scenario[] = [
  { name: 'a press', act: 'play', gesture: 'press', first: PRESS_AT, frames: 'honest' },
  { name: 'a press on a deaf frame source', act: 'play', gesture: 'press', first: PRESS_AT, frames: 'deaf' },
  { name: 'a drag', act: 'play', gesture: 'drag', first: DRAG_AT, frames: 'honest' },
  { name: 'a drag on a deaf frame source', act: 'play', gesture: 'drag', first: DRAG_AT, frames: 'deaf' },
  { name: 'a point', act: 'play', gesture: 'point', first: PRESS_AT, frames: 'deaf' },
  { name: 'a press that moved', act: 'play', gesture: 'press', first: PRESS_AT, again: SPOTS[2]!, frames: 'honest' },
  { name: 'a press with no glide', act: 'play', gesture: 'press', first: PRESS_AT, speed: 'instant', frames: 'honest' },
  { name: 'a press with no place', act: 'play', gesture: 'press', first: SPOTS[3]!, frames: null },
  { name: 'a wait', act: 'wait', gesture: 'drag', first: DRAG_AT, frames: 'honest' },
  { name: 'a wait on a deaf frame source', act: 'wait', gesture: 'press', first: PRESS_AT, frames: 'deaf' },
  { name: 'a wait with no glide', act: 'wait', gesture: 'press', first: PRESS_AT, reduced: true, frames: 'honest' },
  { name: 'a point for a person', act: 'point', gesture: 'press', first: PRESS_AT, frames: 'honest' },
];

const MINE: Placement = { target: { on: 'element', selector: '#mine' }, gesture: 'press', words: 'mine' };
const OTHER: Placement = { target: { on: 'element', selector: '#other' }, gesture: 'press', words: 'other' };
const OTHER_SPOT: Spot = { found: true, box: { left: 500, top: 500, width: 10, height: 10 }, from: { x: 505, y: 505 }, to: { x: 505, y: 505 } };

/** One run: the scenario's act, with `interrupt` at the pointer's `at`-th port call, `depth` microtasks after it. Answers the faults found, and how many port calls the run made. */
async function interruptRun(scenario: Scenario, at: number, depth: number, interrupt: Interrupt): Promise<{ readonly faults: string[]; readonly calls: number }> {
  const faults: string[] = [];
  const source = handFrames(scenario.frames === 'deaf');
  const inner = recordingStage();
  const stop = countingSignal();
  const placement: Placement = { ...MINE, gesture: scenario.gesture };
  let calls = 0;
  let interrupted = false;
  // after a stop, a clear or a dispose, nothing at all may be asked or drawn; after a new act, nothing of the older one
  let quiet = false;
  let lands = 0;
  let disposed = false;
  // a new act the interrupt began, until it answers
  let later: Promise<unknown> | undefined;
  let laterDone = true;
  const track = (act: Promise<unknown>): void => {
    laterDone = false;
    later = act.then(() => void (laterDone = true));
  };
  const fault = (what: string): void => {
    if (!faults.includes(what)) faults.push(what);
  };
  const fire = (): void => {
    interrupted = true;
    switch (interrupt) {
      case 'abort':
        quiet = true;
        stop.abort();
        break;
      case 'clear':
        quiet = true;
        pointer.clear();
        break;
      case 'dispose':
        quiet = true;
        disposed = true;
        pointer.dispose();
        break;
      case 'play':
        track(pointer.play(OTHER, () => undefined));
        break;
      case 'wait':
        track(pointer.wait(OTHER, 'other'));
        break;
      case 'point':
        pointer.point(OTHER, 'other');
        break;
    }
  };
  /** Every call into a port: the `at`-th one fires the interrupt, there or `depth` microtasks later. */
  let sweeping = true;
  const tick = (): void => {
    if (!sweeping) return;
    calls += 1;
    if (calls !== at) return;
    if (depth === 0) return fire();
    let run = fire;
    for (let i = 1; i < depth; i++) {
      const next = run;
      run = () => queueMicrotask(next);
    }
    queueMicrotask(run);
  };
  /** A draw or an ask: refused while quiet, and refused for the older act once a new one began. */
  const watch = (what: string, mine: boolean): void => {
    if (quiet) fault(`${what} after the ${interrupt}`);
    else if (interrupted && mine) fault(`${what} for the older act after the new ${interrupt}`);
  };
  const isMine = (point: { readonly x: number } | null): boolean => point !== null && point.x < 400;
  // each call is checked as it begins, made, and only then may the interrupt fire inside it, as a host's own code reacting to it would
  const stage: PointerStage = {
    arrow(point) {
      if (point !== null && quiet) fault('arrow after the stop');
      inner.arrow(point);
      tick();
    },
    label(text) {
      if (text !== null) watch(`label ${text}`, text !== 'other');
      inner.label(text);
      tick();
    },
    band(box) {
      if (box !== null) watch('band', box.left < 400);
      inner.band(box);
      tick();
    },
    press(point) {
      watch('press', isMine(point));
      inner.press(point);
      tick();
    },
    highlight(box, text) {
      watch(`highlight ${text}`, box === null ? text !== 'other' : box.left < 400);
      inner.highlight(box, text);
      tick();
    },
    clear() {
      inner.clear();
      tick();
    },
  };
  const frames =
    scenario.frames === null
      ? null
      : {
          now: () => source.now(),
          request(run: (deadline: number) => void) {
            if (quiet) fault('a frame asked for after the stop');
            tick();
            return source.request(run);
          },
        };
  const pointer = createPointer({
    stage,
    where: (asked, ask) => {
      const mine = asked.target.on === 'element' && asked.target.selector === '#mine';
      watch(`where ${ask}`, mine);
      tick();
      return mine ? (ask === 'first' ? scenario.first : (scenario.again ?? scenario.first)) : OTHER_SPOT;
    },
    frames,
    speed: () => {
      tick();
      return scenario.speed ?? 'fast';
    },
    reducedMotion: () => {
      tick();
      return scenario.reduced === true;
    },
    announce: () => tick(),
    start: { x: 0, y: 0 },
  });

  let result: PlayResult | WaitResult | PointResult | undefined;
  const acting =
    scenario.act === 'play'
      ? pointer.play(
          placement,
          () => {
            lands += 1;
            if (interrupted) fault('landed after the interrupt');
            if (stop.listening() !== 0) fault('a listener on the signal while it landed');
            tick();
          },
          { signal: stop.signal },
        )
      : scenario.act === 'wait'
        ? pointer.wait(placement, 'mine')
        : Promise.resolve(pointer.point(placement, 'mine'));
  void acting.then((r) => void (result = r));
  // frames are turned until both acts have answered and none is asked for (asked only after a flush: a next move asks in a microtask)
  for (let i = 0; i < 400; i++) {
    await flush(12);
    if (source.armed() > 0) {
      source.advance(50);
      source.runSlice();
    } else if (result !== undefined && laterDone) break;
  }
  await later;
  await flush(12);
  if (result === undefined) return { faults: [...faults, 'never answered'], calls };
  const ended = result.status === 'stopped' || result.status === 'overtaken';
  if (ended) {
    const word = interrupt === 'abort' || interrupt === 'clear' || interrupt === 'dispose' ? 'stopped' : 'overtaken';
    if (!interrupted) fault(`${result.status} with no interrupt`);
    else if (result.status !== word) fault(`${result.status} after a ${interrupt}`);
  }
  if ('landed' in result) {
    if (lands > 1) fault(`landed ${lands} times`);
    if (result.landed !== (lands === 1)) fault(`answered landed: ${result.landed} after ${lands} lands`);
    if (ended === result.landed) fault(`${result.status} with landed: ${result.landed}`);
  }
  if (stop.listening() !== 0) fault('a listener left on the signal');
  // the last clear is the test's own, and fires nothing
  sweeping = false;
  quiet = false;
  interrupted = false;
  if (!disposed) pointer.clear();
  await runFrames(source);
  await flush(12);
  if (!inner.empty()) fault('something drawn after the last clear');
  if (source.armed() !== 0) fault('a frame still asked for');
  return { faults, calls };
}

describe('the interrupt sweep: a stop, a clear, a dispose or a new act at every port call, at every microtask depth', () => {
  for (const scenario of SCENARIOS) {
    it(scenario.name, async () => {
      // a run with no interrupt counts the calls the act makes, so every one of them is swept
      const { faults: clean, calls } = await interruptRun(scenario, 0, 0, 'clear');
      expect(clean.join('\n'), `${scenario.name}, no interrupt`).toBe('');
      expect(calls).toBeGreaterThan(2);
      const found: string[] = [];
      let runs = 0;
      for (let at = 1; at <= calls; at++) {
        for (const depth of DEPTHS) {
          for (const interrupt of INTERRUPTS) {
            if (interrupt === 'abort' && scenario.act !== 'play') continue;
            const { faults } = await interruptRun(scenario, at, depth, interrupt);
            runs += 1;
            for (const f of faults) found.push(`${scenario.name}: ${interrupt} at call ${at}, depth ${depth}: ${f}`);
          }
        }
      }
      expect(found.slice(0, 10).join('\n')).toBe('');
      expect(runs).toBe(calls * DEPTHS.length * (scenario.act === 'play' ? INTERRUPTS.length : INTERRUPTS.length - 1));
    }, 60_000);
  }
});
