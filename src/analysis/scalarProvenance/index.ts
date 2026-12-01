import type { RuntimeSnapshot } from 'footprintjs';
import type { ScalarOutput } from '../types.js';

const sourceKeys = new WeakMap<RuntimeSnapshot, WeakMap<ScalarOutput, string>>();

/**
 * Return a scalar read directly from this run's state and bind it to that key
 * for `why`. Return the output itself from `readOutput` to retain its binding.
 * A missing or nonscalar key has no scalar output.
 */
export function readRecordedScalar(snapshot: RuntimeSnapshot, key: string, name: string): ScalarOutput | undefined {
  if (!Object.hasOwn(snapshot.sharedState, key)) return undefined;
  const value = snapshot.sharedState[key];
  if (typeof value !== 'number' && typeof value !== 'string' && typeof value !== 'boolean') return undefined;

  const output: ScalarOutput = Object.freeze({ as: 'scalar', name, value });
  let keys = sourceKeys.get(snapshot);
  if (keys === undefined) {
    keys = new WeakMap();
    sourceKeys.set(snapshot, keys);
  }
  keys.set(output, key);
  return output;
}

/** A copied or independently produced output cannot borrow another run's key. */
export function recordedScalarKey(snapshot: RuntimeSnapshot | undefined, output: ScalarOutput): string | undefined {
  return snapshot === undefined ? undefined : sourceKeys.get(snapshot)?.get(output);
}
