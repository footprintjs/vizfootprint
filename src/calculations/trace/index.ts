import type { RuntimeSnapshot } from 'footprintjs';
import type { RunSlice, RunTrace } from '../../why/types.js';
import { engine } from '../engine/index.js';
import { recordedScalarKey } from '../scalarProvenance/index.js';
import type { ScalarOutput } from '../../analysis/types.js';
import { sliceLimits } from './limits.js';

/** What a run of footprintjs recorded, in the shape that the core and `why` ask. */
export function traceOf(snapshot: RuntimeSnapshot): RunTrace {
  return {
    runId: (snapshot as Partial<RuntimeSnapshot>).runId ?? null, // a record from before footprintjs 9.11 has none
    state: snapshot.sharedState,
    keyOf: (answer: ScalarOutput) => recordedScalarKey(snapshot, answer),
    leadTo: (key) => leadTo(snapshot, key),
  };
}

function leadTo({ commitLog, executionTree }: RuntimeSnapshot, key: string): RunSlice | undefined {
  const { sliceForKey, keysReadFromExecutionTree, sliceToJSON } = engine(); // the run that left the record loaded it
  const slice = sliceToJSON(sliceForKey(commitLog, key, keysReadFromExecutionTree(executionTree)));
  const nodes = slice.nodes ?? {};
  const commitIds = Object.keys(nodes);
  if (slice.missing || commitIds.length === 0) return undefined;
  return { writerId: slice.writerId ?? '', commitIds, stageIds: commitIds.map((id) => nodes[id]!.stageId), limits: sliceLimits(slice) };
}
