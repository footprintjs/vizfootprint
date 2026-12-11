/**
 * The pointer's laws over generated schedules. The repository does not use
 * fast-check, so schedules are drawn from a seeded generator (mulberry32) or
 * swept in full: the same on every run, and a failure names its case.
 *
 * TWO SCHEDULES. (1) Random sequences of play, wait, point, stop, clear and
 * frames, with random microtask flushes between them. (2) THE INTERRUPT
 * SWEEP: for each scenario, an interrupt at EVERY call the pointer makes into
 * a port: every function of the options it is handed (each stage method, the
 * `Where`, the frame source's `now` and `request`, the cancel a request hands
 * back, `speed`, `reducedMotion`, `announce`), the act's `land`, a play's
 * `stale` and a wait's `until` (a wait that holds the pointer). The
 * interrupt is a stop of the act's signal, `clear()`, `dispose()`, a new
 * play, wait or point, run inside the call or 1 to 5 microtasks after it, or
 * the call THROWING. The ports are wrapped by one generic wrapper, every
 * function at any depth and every function a call hands back, so a call the
 * pointer makes cannot go unwrapped; a census then asks that every port was
 * called in the sweep. Four of the scenarios run on a frame source that ignores a
 * cancel. A stale play ends `moved` and never lands, the one end besides
 * `stopped` and `overtaken` that does not.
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
import { locatePort } from '../contract/locate.js';
import { countingSignal, flush, handFrames, recordingStage, runFrames } from './fakes.coverage.helpers.js';
import { createPointer, type FrameSource, type Placement, type PlayResult, type PointerOptions, type PointerStage, type PointResult, type Speed, type Spot, type WaitResult } from './index.js';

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
// | law, for every scenario, port call and depth                                                              |
// |-----------------------------------------------------------------------------------------------------------|
// | the act's `land` is called at most once, never after the interrupt, and with nobody listening on its signal |
// | `landed: true` exactly when `land` was called; `stopped`/`overtaken` exactly when it was not                 |
// | ended by a stop, a clear or a dispose: `stopped`; by a new act: `overtaken`                                 |
// | an interrupt inside any call of the act but `land` ends it (once it lands, a stop cannot un-land it)        |
// | a port that throws: the act REJECTS with that very error, and its stage is cleared                         |
// | after a stop, a clear, a dispose or a throw, no port is called (but the stage's clear and a frame's cancel) |
// | after a new act, nothing is asked, drawn or announced for the older one                                     |
// | afterwards nothing listens on the signal, no frame is asked for, a last clear leaves nothing drawn, and a   |
// | clear and two disposes are harmless                                                                         |
// ---------------------------------------------------------------------------------------------------------------

type Interrupt = 'abort' | 'clear' | 'dispose' | 'play' | 'wait' | 'point' | 'throws';
const INTERRUPTS: readonly Interrupt[] = ['abort', 'clear', 'dispose', 'play', 'wait', 'point', 'throws'];
const DEPTHS = [0, 1, 2, 3, 4, 5];

/** Every port call there is: the census the sweep must reach, by the wrapper's names. */
const PORT_CALLS = [
  'land',
  'options.announce',
  'options.frames.now',
  'options.frames.request',
  'options.frames.request()',
  'options.reducedMotion',
  'options.speed',
  'options.stage.arrow',
  'options.stage.band',
  'options.stage.clear',
  'options.stage.highlight',
  'options.stage.highlightMany',
  'options.stage.label',
  'options.stage.press',
  'options.where',
  'stale',
  'until',
];
/** The calls an ended act still makes on its way out: its stage cleared, its frame let go. */
const ON_THE_WAY_OUT = new Set(['options.stage.clear', 'options.frames.request()']);

interface Scenario {
  readonly name: string;
  readonly act: 'play' | 'wait' | 'point';
  readonly gesture: Placement['gesture'];
  readonly rows?: readonly string[];
  readonly first: Spot;
  readonly again?: Spot;
  readonly speed?: Speed;
  readonly reduced?: boolean;
  readonly frames: 'honest' | 'deaf' | null;
  /** A play handed `stale`, answering this. */
  readonly stale?: boolean;
  /** A wait handed the signal and `until`, which settles a few microtasks after it is called. */
  readonly hold?: true;
}

const PRESS_AT: Spot = SPOTS[0]!;
const DRAG_AT: Spot = SPOTS[1]!;
const SCENARIOS: readonly Scenario[] = [
  { name: 'a group of six rows', act: 'play', gesture: 'press', first: PRESS_AT, frames: null, rows: ['1', '2', '3', '4', '5', '6'] },
  { name: 'two row presses', act: 'play', gesture: 'press', first: PRESS_AT, frames: 'honest', rows: ['1', '2'] },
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
  { name: 'a wait with no place', act: 'wait', gesture: 'press', first: SPOTS[4]!, frames: 'honest' },
  { name: 'a point for a person', act: 'point', gesture: 'press', first: PRESS_AT, frames: 'honest' },
  { name: 'a point with no place', act: 'point', gesture: 'press', first: SPOTS[3]!, frames: 'honest' },
  { name: 'a press asked whether it is stale, and it is not', act: 'play', gesture: 'press', first: PRESS_AT, frames: 'honest', stale: false },
  { name: 'a press asked whether it is stale, and it is', act: 'play', gesture: 'drag', first: DRAG_AT, frames: 'honest', stale: true },
  { name: 'a press with no glide, stale', act: 'play', gesture: 'press', first: PRESS_AT, speed: 'instant', frames: 'honest', stale: true },
  { name: 'a wait that holds the pointer until a promise settles', act: 'wait', gesture: 'press', first: PRESS_AT, frames: 'honest', hold: true },
  { name: 'a wait with no glide that holds the pointer', act: 'wait', gesture: 'press', first: PRESS_AT, reduced: true, frames: 'honest', hold: true },
];

const MINE: Placement = { target: { on: 'element', selector: '#mine' }, gesture: 'press', words: 'mine' };
const OTHER: Placement = { target: { on: 'element', selector: '#other' }, gesture: 'press', words: 'other' };
const OTHER_SPOT: Spot = { found: true, box: { left: 500, top: 500, width: 10, height: 10 }, from: { x: 505, y: 505 }, to: { x: 505, y: 505 } };

interface Hook {
  /** Before a port call: the call is checked against the laws. */
  before(name: string, args: readonly unknown[]): void;
  /** After it: counted, and the interrupt may fire inside it. */
  after(name: string): void;
}

/** `value` with every function in it wrapped through `hook`, at any depth, and every function a call hands back as well. */
function wired<T>(name: string, value: T, hook: Hook): T {
  if (typeof value === 'function') {
    const call = value as (...args: unknown[]) => unknown;
    return ((...args: unknown[]) => {
      hook.before(name, args);
      const out = call(...args);
      hook.after(name);
      return typeof out === 'function' ? wired(`${name}()`, out, hook) : out;
    }) as T;
  }
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, part]) => [key, wired(`${name}.${key}`, part, hook)])) as T;
  return value;
}

const isMineText = (text: unknown): boolean => typeof text === 'string' && (text.startsWith('Showing ') || text === 'mine' || text.includes('"#mine"'));
const isMineBox = (box: unknown): boolean => box !== null && typeof box === 'object' && (box as { readonly left: number }).left < 400;
const isMinePoint = (point: unknown): boolean => point !== null && typeof point === 'object' && (point as { readonly x: number }).x < 400;

/** Whether a port call, by its name and arguments, is made for the older act (once a new one began). */
function forTheOlderAct(name: string, args: readonly unknown[]): boolean {
  switch (name) {
    case 'options.stage.highlightMany': return true;
    case 'options.where':
      if ((args[0] as Placement).target.on === 'chart') return true;
      return (args[0] as Placement).target.on === 'element' && (args[0] as { target: { selector: string } }).target.selector === '#mine';
    case 'options.stage.label':
    case 'options.announce':
      return isMineText(args[0]);
    case 'options.stage.highlight':
      return args[0] === null ? isMineText(args[1]) : isMineBox(args[0]);
    case 'options.stage.band':
      return isMineBox(args[0]);
    case 'options.stage.press':
      return isMinePoint(args[0]);
    default:
      return false;
  }
}

interface Run {
  readonly faults: string[];
  readonly calls: number;
  readonly names: ReadonlySet<string>;
}

/** One run: the scenario's act, with `interrupt` inside the pointer's `at`-th port call (or `depth` microtasks after it). */
async function interruptRun(scenario: Scenario, at: number, depth: number, interrupt: Interrupt): Promise<Run> {
  const faults: string[] = [];
  const names = new Set<string>();
  const source = handFrames(scenario.frames === 'deaf');
  const inner = recordingStage();
  const stop = countingSignal();
  const placement: Placement = scenario.rows === undefined ? { ...MINE, gesture: scenario.gesture } : { target: { on: 'chart', element: '#mine', locate: locatePort(), question: {kind: 'mark', mark: { by: 'row', id: '1' }} }, rowIds: scenario.rows, gesture: scenario.gesture };
  const thrown = { thrown: 'by a port' };
  let calls = 0;
  let interrupted = false;
  // the call the interrupt fired inside, when it fired inside one
  let firedIn: string | undefined;
  // after a stop, a clear, a dispose or a throw, no port may be called but on the way out; after a new act, nothing of the older one
  let quiet = false;
  let lands = 0;
  let sweeping = true;
  // a new act the interrupt began, until it answers
  let later: Promise<unknown> | undefined;
  let laterDone = true;
  const track = (act: Promise<unknown>): void => {
    laterDone = false;
    later = act.then(
      () => void (laterDone = true),
      () => void (laterDone = true),
    );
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
      case 'throws':
        quiet = true;
        throw thrown;
    }
  };
  const hook: Hook = {
    before(name, args) {
      if (!sweeping) return;
      names.add(name);
      if (name === 'land' && interrupted) fault('landed after the interrupt');
      if (name === 'land' && stop.listening() !== 0) fault('a listener on the signal while it landed');
      if (quiet && !ON_THE_WAY_OUT.has(name)) fault(`${name} after the ${interrupt}`);
      else if (interrupted && !quiet && forTheOlderAct(name, args)) fault(`${name} for the older act after the new ${interrupt}`);
    },
    after(name) {
      if (!sweeping) return;
      calls += 1;
      if (calls !== at) return;
      if (depth === 0) {
        firedIn = name;
        return fire();
      }
      let run = fire;
      for (let i = 1; i < depth; i++) {
        const next = run;
        run = () => queueMicrotask(next);
      }
      queueMicrotask(run);
    },
  };
  // every option the pointer takes is handed in, so every port it can call is wrapped (`satisfies` keeps the list whole)
  const options = wired(
    'options',
    {
      stage: {
        caption: () => undefined,
        captionTarget: () => undefined,
        arrow: (point) => inner.arrow(point),
        label: (text) => inner.label(text),
        band: (box) => inner.band(box),
        press: (point) => inner.press(point),
        highlight: (box, text) => inner.highlight(box, text),
        highlightMany: (boxes, text) => inner.highlight(boxes[0]!, text),
        clear: () => inner.clear(),
      } satisfies Required<PointerStage>,
      where: (asked: Placement, ask: 'first' | 'again'): Spot => ((asked.target.on === 'chart' || asked.target.selector === '#mine') ? (ask === 'first' ? scenario.first : (scenario.again ?? scenario.first)) : OTHER_SPOT),
      frames: scenario.frames === null ? null : ({ now: () => source.now(), request: (run: (deadline: number) => void) => source.request(run) } satisfies Required<FrameSource>),
      speed: (): Speed => scenario.speed ?? 'fast',
      reducedMotion: () => scenario.reduced === true,
      announce: () => undefined,
      start: { x: 0, y: 0 },
    } satisfies Required<PointerOptions>,
    hook,
  );
  const pointer = createPointer(options);
  const land = wired('land', () => void (lands += 1), hook);
  const stale = wired('stale', () => scenario.stale === true, hook);
  const until = wired('until', () => flush(3), hook);

  let result: PlayResult | WaitResult | PointResult | undefined;
  let rejected: { readonly error: unknown } | undefined;
  const acting: Promise<PlayResult | WaitResult | PointResult> =
    scenario.act === 'play'
      ? pointer.play(placement, land, { signal: stop.signal, ...(scenario.stale !== undefined ? { stale } : {}) })
      : scenario.act === 'wait'
        ? pointer.wait(placement, 'mine', scenario.hold === true ? { signal: stop.signal, until } : {})
        : new Promise((answer) => answer(pointer.point(placement, 'mine')));
  void acting.then(
    (r) => void (result = r),
    (error: unknown) => void (rejected = { error }),
  );
  // frames are turned until both acts have answered and none is asked for (asked only after a flush: a next move asks in a microtask)
  for (let i = 0; i < 400; i++) {
    await flush(12);
    if (source.armed() > 0) {
      source.advance(50);
      source.runSlice();
    } else if ((result !== undefined || rejected !== undefined) && laterDone) break;
  }
  await later;
  await flush(12);
  if (rejected !== undefined) {
    if (interrupt !== 'throws' || !interrupted) fault(`rejected with ${String(rejected.error)} where nothing threw`);
    else if (rejected.error !== thrown) fault('rejected with another error than the one the port threw');
    if (!inner.empty()) fault('something left drawn after the throw');
  } else if (result === undefined) return { faults: [...faults, 'never answered'], calls, names };
  else {
    if (interrupt === 'throws' && interrupted) fault(`answered ${result.status} though a port threw`);
    const ended = result.status === 'stopped' || result.status === 'overtaken';
    if (firedIn !== undefined && firedIn !== 'land' && !ended) fault(`answered ${result.status} after a ${interrupt} inside ${firedIn}`);
    if (ended) {
      const word = interrupt === 'abort' || interrupt === 'clear' || interrupt === 'dispose' ? 'stopped' : 'overtaken';
      if (!interrupted) fault(`${result.status} with no interrupt`);
      else if (result.status !== word) fault(`${result.status} after a ${interrupt}`);
    }
    if ('landed' in result) {
      if (result.landed !== (lands === 1)) fault(`answered landed: ${result.landed} after ${lands} lands`);
      // a stale act ends `moved` and does not land: the one end besides stopped and overtaken that never lands
      const refused = scenario.stale === true && result.status === 'moved';
      if (refused && result.landed) fault('a stale act landed');
      if (!refused && ended === result.landed) fault(`${result.status} with landed: ${result.landed}`);
    }
  }
  if (lands > 1) fault(`landed ${lands} times`);
  if (stop.listening() !== 0) fault('a listener left on the signal');
  // the last clear and the disposes are the test's own, and fire nothing; after any end they are harmless
  sweeping = false;
  try {
    pointer.clear();
    await runFrames(source);
    await flush(12);
    if (!inner.empty()) fault('something drawn after the last clear');
    if (source.armed() !== 0) fault('a frame still asked for');
    pointer.dispose();
    pointer.dispose();
  } catch (error) {
    fault(`the clean-up threw ${String(error)}`);
  }
  return { faults, calls, names };
}

describe('the interrupt sweep: a stop, a clear, a dispose, a new act or a throw inside every port call, at every microtask depth', () => {
  const census = new Set<string>();
  for (const scenario of SCENARIOS) {
    it(scenario.name, async () => {
      // a run with no interrupt counts the calls the act makes, so every one of them is swept
      const clean = await interruptRun(scenario, 0, 0, 'clear');
      expect(clean.faults.join('\n'), `${scenario.name}, no interrupt`).toBe('');
      expect(clean.calls).toBeGreaterThan(2);
      const found: string[] = [];
      let runs = 0;
      let expected = 0;
      for (let at = 1; at <= clean.calls; at++) {
        for (const interrupt of INTERRUPTS) {
          if (interrupt === 'abort' && scenario.act !== 'play' && scenario.hold !== true) continue;
          // a throw is inside the call, or it is no throw of that call
          for (const depth of interrupt === 'throws' ? [0] : DEPTHS) {
            expected += 1;
            const { faults, names } = await interruptRun(scenario, at, depth, interrupt);
            runs += 1;
            for (const name of names) census.add(name);
            for (const f of faults) found.push(`${scenario.name}: ${interrupt} at call ${at}, depth ${depth}: ${f}`);
          }
        }
      }
      expect(found.slice(0, 10).join('\n')).toBe('');
      expect(runs).toBe(expected);
    }, 60_000);
  }

  it('reached every port call there is, and no other', () => {
    expect([...census].sort()).toEqual(PORT_CALLS);
  });
});
