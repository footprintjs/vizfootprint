/**
 * PREPARE, THEN LAND. A call is read first (`prepare`: nothing lands) and
 * landed second (`land`). `call` is the two in a row, so there is one route.
 */
import type { DispatchAction } from '../session/index.js';
import type { VizPrepared, VizToolResult } from './port.js';

/** A call the port refuses before anything lands. */
export const refusedCall = (result: VizToolResult): VizPrepared => ({ status: 'refused', result });

/**
 * A call the port could read. `land` runs `perform` once: a second `land`
 * answers the first one's promise. The `act` handed out is a copy, so a host
 * that edits it cannot change what lands.
 */
export function readyCall(tool: string, perform: () => VizToolResult | Promise<VizToolResult>, act?: DispatchAction): VizPrepared {
  let landed: Promise<VizToolResult> | undefined;
  return {
    status: 'ready',
    tool,
    ...(act !== undefined ? { act: structuredClone(act) } : {}),
    // an async step, so a throw in `perform` is a rejection, as it was from `call`; it runs at once, up to its first await
    land: () => (landed ??= (async () => perform())()),
  };
}

/** The result of a prepared call: its `land`, or its refusal. */
export function landPrepared(prepared: VizPrepared): Promise<VizToolResult> | VizToolResult {
  return prepared.status === 'ready' ? prepared.land() : prepared.result;
}
