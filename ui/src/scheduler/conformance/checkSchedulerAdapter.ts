import { thrownWords } from '../words.js';
import { cancelLaw, rearmLaw, schedulerLaw, sliceLaw, type Finding } from './laws.js';
import { readCases, readSource, type ReadCase, type WatchedSource } from './read.js';
import type { FrameSource } from '../types.js';
import type { SchedulerAdapterCase, SchedulerAdapterReport, SchedulerAdapterStep, SchedulerAdapterStepName } from './types.js';

/** The steps, in the order the report gives them. */
export const SCHEDULER_ADAPTER_STEPS: readonly SchedulerAdapterStepName[] = Object.freeze(['shape', 'clock', 'slice', 'cancel', 'rearm', 'scheduler']);

const PASS: Record<SchedulerAdapterStepName, string> = {
  shape: 'it has a name, now() and request(run)',
  clock: 'every reading of now() was a finite number, never below the one before',
  slice: 'each request returned a cancel and was answered by one later run with a readable deadline',
  cancel: 'a request cancelled at once never ran',
  rearm: 'a request made inside a run was answered by a later run',
  scheduler: 'a scheduler on it ran a job of three slices to done',
};

type Findings = Record<Exclude<SchedulerAdapterStepName, 'shape' | 'clock'>, Finding>;

async function guarded(check: () => Promise<Finding>): Promise<Finding> {
  try {
    return await check();
  } catch (thrown) {
    return `the adapter threw ${thrownWords(thrown)}`;
  }
}

async function runCase(source: WatchedSource, one: ReadCase): Promise<Findings | { readonly refused: string }> {
  if ('refused' in one) return { refused: one.refused };
  let turns = 0;
  const slice = await guarded(async () => {
    const found = await sliceLaw(source, one.turn);
    turns = found.turns;
    return found.finding;
  });
  return {
    slice,
    cancel: await guarded(() => cancelLaw(source, one.turn, turns)),
    rearm: await guarded(() => rearmLaw(source, one.turn)),
    scheduler: await guarded(() => schedulerLaw(source, one.turn)),
  };
}

function step(step: SchedulerAdapterStepName, failures: readonly string[]): SchedulerAdapterStep {
  if (failures.length === 0) return { step, ok: true, detail: `${PASS[step]}.` };
  const text = failures.join('; ');
  return { step, ok: false, detail: text.endsWith('.') ? text : `${text}.` };
}

/** The report when the adapter or the cases cannot be read: `shape` says why, and nothing else is judged. */
function unread(sentence: string): SchedulerAdapterReport {
  return {
    ok: false,
    steps: SCHEDULER_ADAPTER_STEPS.map((name) => (name === 'shape' ? { step: name, ok: false, detail: sentence } : { step: name, ok: true, detail: 'nothing was checked — not judged' })),
  };
}

/**
 * THE FRAME SOURCE PORT'S CONFORMANCE CHECK, for any adapter, in its own test
 * suite: each case drives the adapter through the laws the scheduler relies
 * on, and finally a real scheduler on it, and the report says, per law,
 * whether every case held it, in a sentence. It never throws for its inputs:
 * the adapter and the cases are read once, guarded (`read.ts`), and a throw
 * from the adapter or a case's turn is a sentence in the report.
 *
 * A case with no `turn` waits on the host's real timers. What each step
 * checks is in `../README.md`.
 */
export async function checkSchedulerAdapter(adapter: FrameSource, cases: readonly SchedulerAdapterCase[]): Promise<SchedulerAdapterReport> {
  const port = readSource(adapter);
  if ('refused' in port) return unread(port.refused);
  const read = readCases(cases);
  if ('refused' in read) return unread(read.refused);
  const { source } = port;
  const failures: Record<SchedulerAdapterStepName, string[]> = { shape: [], clock: [], slice: [], cancel: [], rearm: [], scheduler: [] };
  for (const one of read) {
    const found = await runCase(source, one);
    if ('refused' in found) {
      failures.shape.push(`${one.label}: ${found.refused}`);
      continue;
    }
    for (const name of ['slice', 'cancel', 'rearm', 'scheduler'] as const) {
      const finding = found[name];
      if (finding !== undefined) failures[name].push(`${one.label}: ${finding}`);
    }
  }
  failures.clock.push(...[...new Set(source.clockIssues)]);
  const steps = SCHEDULER_ADAPTER_STEPS.map((name) => step(name, failures[name]));
  return { ok: steps.every((one) => one.ok), steps };
}
