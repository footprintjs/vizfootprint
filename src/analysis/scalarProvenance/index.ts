import type { RuntimeSnapshot } from 'footprintjs';
import { engine } from '../engine/index.js';
import type { ScalarOutput } from '../types.js';

interface ScalarRun {
  readonly commitLog: RuntimeSnapshot['commitLog'];
  readonly runId: RuntimeSnapshot['runId'];
  readonly keys: WeakMap<ScalarOutput, string>;
}

const scalarRuns = new WeakMap<RuntimeSnapshot, ScalarRun>();

/** Keep the engine's immutable commit array before giving the snapshot to author callbacks. */
export function retainScalarRun(snapshot: RuntimeSnapshot): void {
  scalarRuns.set(snapshot, {
    commitLog: snapshot.commitLog,
    runId: snapshot.runId,
    keys: new WeakMap(),
  });
}

/**
 * Return a scalar read from this run's state. Return the output itself from
 * `readOutput` so `why` can check it against the recorded value at that key.
 * A missing or nonscalar key has no scalar output.
 */
export function readRecordedScalar(snapshot: RuntimeSnapshot, key: string, name: string): ScalarOutput | undefined {
  const value = Object.getOwnPropertyDescriptor(snapshot.sharedState, key)?.value;
  if (typeof value !== 'number' && typeof value !== 'string' && typeof value !== 'boolean') return undefined;

  const output: ScalarOutput = Object.freeze({ as: 'scalar', name, value });
  scalarRuns.get(snapshot)?.keys.set(output, key);
  return output;
}

/** A scalar can name a writer only if the producer's recorded value agrees. */
export function recordedScalarKey(snapshot: RuntimeSnapshot | undefined, output: ScalarOutput): string | undefined {
  if (snapshot === undefined) return undefined;
  const run = scalarRuns.get(snapshot);
  if (run === undefined || snapshot.commitLog !== run.commitLog || snapshot.runId !== run.runId) return undefined;
  const key = run.keys.get(output);
  if (key === undefined) return undefined;
  const recorded = engine().commitValueAt(run.commitLog, run.commitLog.length - 1, key);
  return Object.is(recorded, output.value) ? key : undefined;
}
