import type { RuntimeSnapshot } from 'footprintjs';
import type { RunSlice, RunTrace } from '../../why/types.js';
import { engine } from '../engine/index.js';
import { sliceLimits } from './limits.js';

/** What a run of footprintjs recorded, in the shape that the core and `why` ask. A run hands this over; a host with a flowchart of its own can make it for `why()`. */
export function traceOf(snapshot: RuntimeSnapshot, answerKey?: string): RunTrace {
  return {
    runId: (snapshot as Partial<RuntimeSnapshot>).runId ?? null, // a record from before footprintjs 9.11 has none
    state: snapshot.sharedState,
    ...(answerKey !== undefined ? { answerKey } : {}),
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
