/**
 * `checkSchedulerAdapter`: our five adapters pass it, and a source that breaks
 * one law fails exactly the step for that law, in a sentence naming its case.
 *
 * | adapter                                             | fails          | sentence names                                  |
 * |-----------------------------------------------------|----------------|-------------------------------------------------|
 * | `manual`, `timer` (real timers), `animationFrame`, `idle`, `postTask` (stubbed hosts) | nothing | —                       |
 * | not an object; no name, now or request; a throwing getter | `shape` only | what it lacks, or what threw              |
 * | no cases; cases not a list; a case with no name or a turn that is not a function | `shape` | the case                    |
 * | a clock that goes back, reads NaN or throws         | `clock`        | the readings                                    |
 * | a request that returns no cancel                    | `slice`, `cancel`, `scheduler` | "not a cancel"                  |
 * | a slice run inside the request                      | `slice`, `rearm`, `scheduler` | "inside request itself"          |
 * | one request run twice                               | `slice`        | "ran 2 times"                                   |
 * | a request never answered                            | `slice`, `rearm`, `scheduler` | "nothing came within 20 turns"   |
 * | a cancel that is ignored                            | `cancel`       | "a cancelled request still ran"                 |
 * | a deadline that is NaN, or before the clock          | `slice`        | the deadline                                    |
 * | a cancel that throws                                | `slice`, `cancel` | what it threw                                |
 * | a request inside a run answered inside that run      | `rearm`        | "inside that same run"                          |
 * | a request that throws; a turn that throws           | the steps it reaches | what threw                                |
 * | a host with no timer and a case with no turn         | the steps that wait | "nothing came"                             |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { animationFrame, checkSchedulerAdapter, idle, manual, postTask, SCHEDULER_ADAPTER_STEPS, timer, type FrameSource, type SchedulerAdapterCase, type SchedulerAdapterReport } from '../index.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

const failed = (report: SchedulerAdapterReport) => Object.fromEntries(report.steps.filter((step) => !step.ok).map((step) => [step.step, step.detail]));

/** A queue host: `request` queues a run, `turn` runs what is queued. Each option breaks one law. */
function queueSource(options: { cancel?: 'none' | 'ignored' | 'throws'; runs?: 'inside' | 'twice' | 'never' | 'nestedInside' | 'notNested'; deadline?: (now: number) => unknown; now?: () => number; request?: 'throws' } = {}) {
  const queue: { run: (deadline: number) => void; live: boolean }[] = [];
  let clock = 0;
  let running = false;
  const source = {
    name: 'queue',
    now: options.now ?? (() => clock),
    request(run: (deadline: number) => void) {
      if (options.request === 'throws') throw new Error('no slices');
      const entry = { run, live: true };
      const deadline = () => (options.deadline ? options.deadline(clock) : Infinity) as number;
      if (options.runs === 'inside' || (options.runs === 'nestedInside' && running)) run(deadline());
      else if (options.runs !== 'never' && !(options.runs === 'notNested' && running)) {
        queue.push(entry);
        if (options.runs === 'twice') queue.push(entry);
      }
      if (options.cancel === 'none') return undefined;
      return () => {
        if (options.cancel === 'throws') throw new Error('stuck');
        if (options.cancel !== 'ignored') entry.live = false;
      };
    },
  } as unknown as FrameSource;
  const turn = () => {
    clock += 1;
    const now = queue.splice(0);
    running = true;
    for (const entry of now) if (entry.live) entry.run((options.deadline ? options.deadline(clock) : Infinity) as number);
    running = false;
  };
  return { source, cases: [{ name: 'by hand', turn }] satisfies SchedulerAdapterCase[] };
}

describe('our adapters pass', () => {
  it('manual, turned by hand', async () => {
    const frames = manual();
    const report = await checkSchedulerAdapter(frames, [{ name: 'by hand', turn: () => { frames.advance(1); while (frames.runSlice(frames.now() + 4)); } }]);
    expect(failed(report)).toEqual({});
    expect(report.ok).toBe(true);
    expect(report.steps.map((step) => step.step)).toEqual(SCHEDULER_ADAPTER_STEPS);
    expect(report.steps.find((step) => step.step === 'scheduler')?.detail).toBe('a scheduler on it ran a job of three slices to done.');
  });

  it('timer, on the real clock with no turn', async () => {
    const report = await checkSchedulerAdapter(timer(), [{ name: 'real time' }]);
    expect(failed(report)).toEqual({});
  });

  it('animationFrame, idle and postTask on stubbed hosts', async () => {
    const pending: (() => void)[] = [];
    const take = (callback: () => void) => pending.push(callback);
    const drop = () => undefined;
    const flush = () => {
      for (const callback of pending.splice(0)) callback();
    };
    vi.stubGlobal('requestAnimationFrame', take);
    vi.stubGlobal('cancelAnimationFrame', drop);
    vi.stubGlobal('requestIdleCallback', (callback: (deadline: { timeRemaining(): number }) => void) => take(() => callback({ timeRemaining: () => 5 })));
    vi.stubGlobal('cancelIdleCallback', drop);
    vi.stubGlobal('scheduler', { postTask: (callback: () => void, options: { signal: AbortSignal }) => new Promise((resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(options.signal.reason));
      take(() => resolve(callback()));
    }) });
    for (const source of [animationFrame(), idle(), postTask()]) {
      const report = await checkSchedulerAdapter(source, [{ name: 'stubbed', turn: flush }]);
      expect([source.name, failed(report)]).toEqual([source.name, {}]);
    }
  });
});

describe('a broken adapter fails the law it breaks', () => {
  it.each([
    [null, 'the adapter is null, not a frame source.'],
    [7, 'the adapter is number, not a frame source.'],
    [{}, 'the adapter lacks a name (a non-empty string), now(), request(run).'],
    [{ name: ' ', now: () => 0, request: () => () => undefined }, 'the adapter lacks a name (a non-empty string).'],
    [{ get name() { throw new Error('secret'); } }, 'reading the adapter threw "secret".'],
  ])('refuses an adapter it cannot read (%#), in `shape` alone', async (adapter, words) => {
    const report = await checkSchedulerAdapter(adapter as unknown as FrameSource, [{ name: 'x' }]);
    expect(failed(report)).toEqual({ shape: words });
    expect(report.steps.find((step) => step.step === 'clock')?.detail).toBe('nothing was checked — not judged');
  });

  it.each([
    [[], 'no case was given: a case says how the host gives the source its turns.'],
    ['cases', 'the cases are not a list.'],
    [new Proxy([], { get() { throw new Error('trap'); } }), 'reading the cases threw "trap".'],
  ])('refuses a list of cases it cannot use (%#)', async (cases, words) => {
    expect(failed(await checkSchedulerAdapter(manual(), cases as unknown as SchedulerAdapterCase[]))).toEqual({ shape: words });
  });

  it('names a case it cannot read, and judges the others', async () => {
    const { source, cases } = queueSource();
    const report = await checkSchedulerAdapter(source, [
      ...cases,
      { name: '' },
      null as unknown as SchedulerAdapterCase,
      { name: 'odd', turn: 'tick' as unknown as () => void },
      { get name(): string { throw new Error('hidden'); } },
    ]);
    expect(failed(report)).toEqual({ shape: '[1]: it has no name; [2]: it has no name; "odd": its turn is not a function; [4]: reading it threw "hidden".' });
  });

  it('fails `clock` for readings that go back, are not finite, or throw', async () => {
    const readings = [5, 3, Number.NaN];
    let at = 0;
    const { source, cases } = queueSource({
      now: () => {
        at += 1;
        if (at <= readings.length) return readings[at - 1] as number;
        if (at === readings.length + 1) throw new Error('stopped');
        return 10 + at;
      },
    });
    expect(failed(await checkSchedulerAdapter(source, cases))).toEqual({ clock: 'now() went back from 5 to 3; now() read NaN, not a finite number; now() threw "stopped".' });
  });

  it('fails `slice`, `cancel` and `scheduler` for a request with no cancel', async () => {
    const { source, cases } = queueSource({ cancel: 'none' });
    expect(failed(await checkSchedulerAdapter(source, cases))).toEqual({
      slice: '"by hand": request returned undefined, not a cancel.',
      cancel: '"by hand": request returned undefined, not a cancel.',
      scheduler: '"by hand": the scheduler said: the frame source "queue" gave no cancel for its slice; the slice cannot be called off. the frame source "queue" gave no cancel for its slice; the slice cannot be called off. the frame source "queue" gave no cancel for its slice; the slice cannot be called off.',
    });
  });

  it('fails a slice run inside its own request', async () => {
    const { source, cases } = queueSource({ runs: 'inside' });
    expect(failed(await checkSchedulerAdapter(source, cases))).toEqual({
      slice: '"by hand": it ran the slice inside request itself; a slice must come later.',
      cancel: '"by hand": a cancelled request still ran.',
      rearm: '"by hand": a request made inside a run was answered inside that same run; it must come later.',
      scheduler: '"by hand": a job of 3 slices did not finish: job 1 failed: the frame source "queue" ran a slice inside its own request, so the order of turns cannot be kept.',
    });
  });

  it('fails one request run twice', async () => {
    const { source, cases } = queueSource({ runs: 'twice' });
    expect(failed(await checkSchedulerAdapter(source, cases))).toMatchObject({ slice: '"by hand": one request ran 2 times.' });
  });

  it('fails a request never answered', async () => {
    const { source, cases } = queueSource({ runs: 'never' });
    expect(failed(await checkSchedulerAdapter(source, cases))).toEqual({
      slice: '"by hand": a request was not answered: nothing came within 20 turns.',
      rearm: '"by hand": the first request was not answered, so no request was made inside a run.',
      scheduler: '"by hand": a job of 3 slices did not end: nothing came within 60 turns.',
    });
  });

  it('fails `rearm` and `scheduler` when a request made inside a run is never answered', async () => {
    const { source, cases } = queueSource({ runs: 'notNested' });
    expect(failed(await checkSchedulerAdapter(source, cases))).toEqual({
      rearm: '"by hand": a request made inside a run was not answered: nothing came within 40 turns.',
      scheduler: '"by hand": a job of 3 slices did not end: nothing came within 60 turns.',
    });
  });

  it.each([
    [() => { throw new Error('no clock'); }, 'now() threw "no clock".'],
    [() => Number.NaN, 'now() read NaN, not a finite number.'],
  ])('fails `clock` for a clock that never gives a reading (%#), and checks the rest on 0', async (now, words) => {
    const { source, cases } = queueSource({ now });
    expect(failed(await checkSchedulerAdapter(source, cases))).toEqual({ clock: words });
  });

  it('fails `cancel` when a cancelled request still runs', async () => {
    const { source, cases } = queueSource({ cancel: 'ignored' });
    expect(failed(await checkSchedulerAdapter(source, cases))).toEqual({ cancel: '"by hand": a cancelled request still ran.' });
  });

  it.each([
    [() => Number.NaN, '"by hand": its run was handed the deadline NaN, not a time.'],
    [(now: number) => now - 1, '"by hand": its run was handed the deadline 0, before the clock\'s 1 when it ran.'],
  ])('fails a deadline that is not a time to work to (%#)', async (deadline, words) => {
    const { source, cases } = queueSource({ deadline });
    expect(failed(await checkSchedulerAdapter(source, cases))).toMatchObject({ slice: words });
  });

  it('fails a cancel that throws', async () => {
    const { source, cases } = queueSource({ cancel: 'throws' });
    expect(failed(await checkSchedulerAdapter(source, cases))).toMatchObject({
      slice: '"by hand": cancelling after the run threw "stuck".',
      cancel: '"by hand": cancelling threw "stuck".',
    });
  });

  it('fails `rearm` for a request inside a run answered inside that run', async () => {
    const { source, cases } = queueSource({ runs: 'nestedInside' });
    expect(failed(await checkSchedulerAdapter(source, cases))).toMatchObject({ rearm: '"by hand": a request made inside a run was answered inside that same run; it must come later.' });
  });

  it('says a request that throws in every step it reaches', async () => {
    const { source, cases } = queueSource({ request: 'throws' });
    const report = failed(await checkSchedulerAdapter(source, cases));
    expect(report).toEqual({
      slice: '"by hand": the adapter threw "no slices".',
      cancel: '"by hand": the adapter threw "no slices".',
      rearm: '"by hand": the adapter threw "no slices".',
      scheduler: '"by hand": a job of 3 slices did not finish: job 1 failed: the frame source "queue" threw "no slices" when asked for a slice.',
    });
  });

  it('says a turn that throws', async () => {
    const { source } = queueSource();
    let turns = 0;
    const report = failed(await checkSchedulerAdapter(source, [{ name: 'tick', turn: () => { turns += 1; throw new Error('tick broke'); } }]));
    expect(report).toEqual({
      slice: '"tick": a request was not answered: its turn threw "tick broke".',
      cancel: '"tick": its turn threw "tick broke".',
      rearm: '"tick": the first request was not answered, so no request was made inside a run.',
      scheduler: '"tick": a job of 3 slices did not end: its turn threw "tick broke".',
    });
    expect(turns).toBe(4);
  });

  it('says a quiet turn that throws after the run came', async () => {
    const frames = manual();
    let turns = 0;
    const turn = () => {
      turns += 1;
      if (turns === 2) throw new Error('late');
      while (frames.runSlice());
    };
    expect(failed(await checkSchedulerAdapter(frames, [{ name: 'flaky', turn }]))).toMatchObject({ slice: '"flaky": its turn threw "late".' });
  });

  it('waits by settling promises on a host with no timer, and says what never came', async () => {
    vi.stubGlobal('setTimeout', undefined);
    const report = failed(await checkSchedulerAdapter(manual(), [{ name: 'no turn' }]));
    expect(report).toMatchObject({ slice: '"no turn": a request was not answered: nothing came within 20 turns.' });
  });
});
