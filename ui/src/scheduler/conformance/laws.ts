import { fixed } from '../budget.js';
import { createScheduler } from '../scheduler.js';
import type { JobEnd } from '../types.js';
import { thrownWords } from '../words.js';
import type { WatchedSource } from './read.js';
import { QUIET_TURNS, WAIT_TURNS, turnOnce, turnUntil } from './turns.js';

type Turn = (() => void | Promise<void>) | undefined;

/** What one law found on one case: nothing, or the sentence of what broke it. */
export type Finding = string | undefined;

/** One request, watched: how many times it ran, whether one ran inside the request, and each run's deadline and clock. */
interface Watched {
  readonly runs: { readonly deadline: unknown; readonly at: number }[];
  readonly inside: boolean;
  readonly cancel: unknown;
}

function watch(source: WatchedSource, onRun?: () => void): Watched {
  const runs: Watched['runs'] = [];
  let requesting = true;
  let inside = false;
  const cancel = source.request((deadline) => {
    if (requesting) inside = true;
    runs.push({ deadline, at: source.now() });
    onRun?.();
  });
  requesting = false;
  return { runs, inside, cancel };
}

function deadlineFinding(deadline: unknown, at: number): Finding {
  if (typeof deadline !== 'number' || Number.isNaN(deadline)) return `its run was handed the deadline ${String(deadline)}, not a time`;
  if (deadline !== Infinity && deadline < at) return `its run was handed the deadline ${deadline}, before the clock's ${at} when it ran`;
  return undefined;
}

/** `slice`: one request, one later run, a readable deadline, and a cancel that is safe after the run. Answers the turns the run took too. */
export async function sliceLaw(source: WatchedSource, turn: Turn): Promise<{ readonly finding: Finding; readonly turns: number }> {
  const seen = watch(source);
  if (typeof seen.cancel !== 'function') return { finding: `request returned ${String(seen.cancel)}, not a cancel`, turns: 0 };
  if (seen.inside) return { finding: 'it ran the slice inside request itself; a slice must come later', turns: 0 };
  const waited = await turnUntil(turn, () => seen.runs.length > 0, WAIT_TURNS);
  if ('failed' in waited) return { finding: `a request was not answered: ${waited.failed}`, turns: WAIT_TURNS };
  for (let quiet = 0; quiet < QUIET_TURNS; quiet += 1) {
    const failed = await turnOnce(turn);
    if (failed !== undefined) return { finding: failed, turns: waited.turns };
  }
  if (seen.runs.length > 1) return { finding: `one request ran ${seen.runs.length} times`, turns: waited.turns };
  const [run] = seen.runs as [Watched['runs'][number]];
  const late = deadlineFinding(run.deadline, run.at);
  if (late !== undefined) return { finding: late, turns: waited.turns };
  try {
    (seen.cancel as () => void)();
    (seen.cancel as () => void)();
  } catch (thrown) {
    return { finding: `cancelling after the run threw ${thrownWords(thrown)}`, turns: waited.turns };
  }
  return { finding: undefined, turns: waited.turns };
}

/** `cancel`: a request cancelled at once never runs, watched for as long as an answer took and a little more. */
export async function cancelLaw(source: WatchedSource, turn: Turn, answeredIn: number): Promise<Finding> {
  const seen = watch(source);
  if (typeof seen.cancel !== 'function') return `request returned ${String(seen.cancel)}, not a cancel`;
  try {
    (seen.cancel as () => void)();
    (seen.cancel as () => void)();
  } catch (thrown) {
    return `cancelling threw ${thrownWords(thrown)}`;
  }
  for (let quiet = 0; quiet < answeredIn + QUIET_TURNS; quiet += 1) {
    const failed = await turnOnce(turn);
    if (failed !== undefined) return failed;
  }
  return seen.runs.length > 0 ? 'a cancelled request still ran' : undefined;
}

/** `rearm`: a request made inside a run is answered, by a later run. */
export async function rearmLaw(source: WatchedSource, turn: Turn): Promise<Finding> {
  let second: Watched | undefined;
  const first = watch(source, () => {
    if (second === undefined) second = watch(source);
  });
  const waited = await turnUntil(turn, () => second !== undefined && second.runs.length > 0, WAIT_TURNS * 2);
  if (typeof first.cancel === 'function') (first.cancel as () => void)();
  if (typeof second?.cancel === 'function') (second.cancel as () => void)();
  if (second === undefined) return 'the first request was not answered, so no request was made inside a run';
  if (second.inside) return 'a request made inside a run was answered inside that same run; it must come later';
  if ('failed' in waited) return `a request made inside a run was not answered: ${waited.failed}`;
  return undefined;
}

/** How many slices the scheduler's job takes: three, so the source must give a slice, then another, then another. */
const JOB_SLICES = 3;

/** `scheduler`: the scheduler, on this source, runs a job of three slices to `done`. */
export async function schedulerLaw(source: WatchedSource, turn: Turn): Promise<Finding> {
  const scheduler = createScheduler({ frames: source, budget: fixed() });
  const owner = new AbortController();
  let steps = 0;
  const job = scheduler.startJob(owner.signal, () => {
    steps += 1;
    return steps / JOB_SLICES;
  }, { priority: 'draw' });
  const waited = await turnUntil(turn, () => job.end() !== undefined, WAIT_TURNS * JOB_SLICES);
  if ('failed' in waited) {
    owner.abort();
    return `a job of ${JOB_SLICES} slices did not end: ${waited.failed}`;
  }
  const end = job.end() as JobEnd;
  if (end.outcome !== 'done') return `a job of ${JOB_SLICES} slices did not finish: ${end.words}`;
  const said = scheduler.log().entries.filter((entry) => entry.kind === 'port');
  return said.length > 0 ? `the scheduler said: ${said.map((entry) => entry.words).join(' ')}` : undefined;
}
