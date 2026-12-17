/**
 * `onScreen` prepares a tool call, locates each act with `placementOf`,
 * then asks the pointer to play it. The host chooses when the act lands.
 * The result's `shown` field reports what actually happened.
 *
 * Stop and `revealWithin` bound how long the pointer waits for the host
 * to reveal a chart. Optional approval holds the queue while the pointer
 * waits. Recheck freshness before pressing on yes, decline on no, and
 * leave the call unexecuted if no answer arrives.
 */
import type { VizToolsPort, VizPrepare } from 'vizfootprint/agent';
import type { OnScreenOptions, OnScreenPort } from './onScreen/contract.js';
import { screenPort } from './onScreen/port.js';
export type { OnScreenOptions, OnScreenPort, ShownOnScreen } from './onScreen/contract.js';
export { isScreenCall } from './onScreen/checks.js';
export { bringOnScreen } from './onScreen/reveal.js';
export { screenPort } from './onScreen/port.js';

export function onScreen(port: VizToolsPort & VizPrepare, options: OnScreenOptions): OnScreenPort {
  return screenPort(port, options, false);
}
