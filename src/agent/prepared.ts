/**
 * PREPARE, THEN LAND. A call is read first (`prepare`: nothing lands) and
 * landed second (`land`). `call` is the two in a row, so there is one route.
 */
import type { DispatchAction } from '../session/index.js';
import { heldCopy } from './heldCopy.js';
import type { VizPrepared, VizShowing, VizToolResult } from './port.js';

/** A call the port refuses before anything lands. */
export const refusedCall = (result: VizToolResult): VizPrepared => Object.freeze({ status: 'refused', result });

/**
 * A call the port could read. `land` runs `perform` once: a second `land`
 * answers the first one's promise. The `act` handed out is a deeply frozen
 * copy (`heldCopy`); `perform` lands the port's own act, built from what
 * `prepare` held, so nothing a host does to either changes what lands.
 * The prepared object is frozen too.
 */
export function readyCall(tool: string, perform: () => VizToolResult | Promise<VizToolResult>, act?: DispatchAction, shows?: readonly VizShowing[]): VizPrepared {
  let landed: Promise<VizToolResult> | undefined;
  return Object.freeze({
    status: 'ready',
    tool,
    ...(act !== undefined ? { act: heldCopy(act, true) } : {}),
    // `act` and `shows` are never set together: a tool that lands one dispatch says so with `act`
    ...(act === undefined && shows !== undefined ? { shows: heldCopy(shows, true) } : {}),
    // an async step, so a throw in `perform` is a rejection, as it was from `call`; it runs at once, up to its first await
    land: () => (landed ??= (async () => perform())()),
  });
}

/** The result of a prepared call: its `land`, or its refusal. */
export function landPrepared(prepared: VizPrepared): Promise<VizToolResult> | VizToolResult {
  return prepared.status === 'ready' ? prepared.land() : prepared.result;
}
